import path from 'node:path';
import { createWorker, type Worker } from 'tesseract.js';
import { z } from 'zod';
import { env } from '../../env';
import { ApiError } from '../../middleware/error';
import { SOLVE_SYSTEM_PROMPT, buildSolvePrompt } from './prompts';

// 拍照解题：有视觉模型就直接读图并讲解，没有就退回本地 OCR 只取文字
// 两条路都返回同一结构，前端不用区分

export interface SolveResult {
  question: string;
  steps: string[];
  answer: string;
  knowledge: string[];
  provider: 'vision' | 'ocr';
  degraded: boolean;
  durationMs: number;
}

const solveSchema = z.object({
  question: z.string().trim().min(1),
  steps: z.array(z.string().trim()).default([]),
  answer: z.string().trim().default(''),
  knowledge: z.array(z.string().trim()).default([]),
});

export async function analyzeImage(buffer: Buffer, mime: string): Promise<SolveResult> {
  const startedAt = Date.now();

  if (env.ai.enabled) {
    try {
      const parsed = await callVisionModel(buffer, mime);
      return { ...parsed, provider: 'vision', degraded: false, durationMs: Date.now() - startedAt };
    } catch (error) {
      console.warn('[vision] 视觉模型不可用，改用本地 OCR:', (error as Error).message);
    }
  }

  const question = (await readTextLocally(buffer)).trim();
  if (!question) {
    throw new ApiError(422, 'OCR_EMPTY', '没从图里读出文字，换一张更清晰的正面照片，或直接把题目贴成文字');
  }

  return { question, steps: [], answer: '', knowledge: [], provider: 'ocr', degraded: true, durationMs: Date.now() - startedAt };
}

// 拍讲义/课件只是要把字抄下来，不能走解题那套（会把正文改写成「题干 + 答案」）
export interface ExtractResult {
  text: string;
  provider: 'vision' | 'ocr' | 'document';
  kind?: 'pdf' | 'docx' | 'pptx';
}

const extractSchema = z.object({ text: z.string().trim().min(1) });

const EXTRACT_PROMPT = [
  '把图片里的文字完整转写成纯文本。',
  '保留原有的标题、编号、列表层级和段落顺序，一行一个自然段。',
  '不要总结，不要改写，不要补全看不清的字，不要解题或给答案。',
  '只输出一个 JSON 对象：{"text": "转写结果"}。',
].join('\n');

export async function extractDocumentText(buffer: Buffer, mime: string): Promise<ExtractResult> {
  if (env.ai.enabled) {
    try {
      const text = await callExtractModel(buffer, mime);
      if (text.trim()) return { text: text.trim(), provider: 'vision' };
    } catch (error) {
      console.warn('[vision] 转写不可用，改用本地 OCR:', (error as Error).message);
    }
  }

  const text = (await readTextLocally(buffer)).trim();
  if (!text) {
    throw new ApiError(422, 'OCR_EMPTY', '没从图里读出文字，换一张更清晰的正面照片，或直接把内容贴成文字');
  }
  return { text, provider: 'ocr' };
}

async function callExtractModel(buffer: Buffer, mime: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);

  try {
    const response = await fetch(`${env.ai.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.ai.apiKey}`,
      },
      body: JSON.stringify({
        model: env.ai.visionModel,
        temperature: 0,
        messages: [
          { role: 'system', content: EXTRACT_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: '转写这张图里的全部文字。' },
              { type: 'image_url', image_url: { url: `data:${mime};base64,${buffer.toString('base64')}` } },
            ],
          },
        ],
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });

    if (!response.ok) throw new Error(`视觉模型返回 ${response.status}`);

    const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const content = payload.choices?.[0]?.message?.content ?? '';
    if (!content) throw new Error('视觉模型返回内容为空');

    return extractSchema.parse(JSON.parse(extractJson(content))).text;
  } finally {
    clearTimeout(timer);
  }
}

async function callVisionModel(buffer: Buffer, mime: string): Promise<z.infer<typeof solveSchema>> {  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);

  try {
    const response = await fetch(`${env.ai.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.ai.apiKey}`,
      },
      body: JSON.stringify({
        model: env.ai.visionModel,
        temperature: 0.2,
        messages: [
          { role: 'system', content: SOLVE_SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: buildSolvePrompt() },
              { type: 'image_url', image_url: { url: `data:${mime};base64,${buffer.toString('base64')}` } },
            ],
          },
        ],
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });

    if (!response.ok) throw new Error(`视觉模型返回 ${response.status}`);

    const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const content = payload.choices?.[0]?.message?.content ?? '';
    if (!content) throw new Error('视觉模型返回内容为空');

    return solveSchema.parse(JSON.parse(extractJson(content)));
  } finally {
    clearTimeout(timer);
  }
}

// OCR worker 初始化要十几秒，进程内复用一个
let workerPromise: Promise<Worker> | null = null;

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker(['chi_sim', 'eng'], 1, {
      langPath: path.resolve(process.cwd(), '.ocr'),
      gzip: true,
      logger: () => {},
    }).catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

async function readTextLocally(buffer: Buffer): Promise<string> {
  try {
    const worker = await getWorker();
    const { data } = await worker.recognize(buffer);
    return cleanOcrText(data.text);
  } catch (error) {
    console.warn('[ocr] 本地识别失败:', (error as Error).message);
    return '';
  }
}

function cleanOcrText(text: string): string {
  return text
    .split('\n')
    .map((line) =>
      line
        .replace(/\s+/g, ' ')
        // Tesseract 会在每个汉字之间插空格，中文句子要合并回去
        .replace(/(?<=[\u4e00-\u9fa5]) (?=[\u4e00-\u9fa5])/g, '')
        .trim(),
    )
    .filter((line) => line.length > 1)
    .join('\n');
}

function extractJson(text: string): string {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  return start >= 0 && end > start ? text.slice(start, end + 1) : text;
}
