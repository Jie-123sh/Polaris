import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createWorker, type Worker } from 'tesseract.js';
import { z } from 'zod';
import { env } from '../../env';
import { localeRule, type OutputLocale } from './locale';
import { ApiError } from '../../middleware/error';
import { buildSolvePrompt, solveSystemPrompt } from './prompts';
import { draftCardSchema, sanitizeCard, type DraftCard } from './types';

// 拍照学习：先区分单题 / 多题 / 笔记；视觉模型不可用时走本地 OCR，再用文本模型补讲解
export type SolveMode = 'auto' | 'question' | 'notes';
export type SolveContentType = 'question' | 'multi_question' | 'notes';

export interface SolveStep {
  title: string;
  detail: string;
}

export interface SolveResult {
  contentType: SolveContentType;
  question: string;
  hints: string[];
  steps: SolveStep[];
  answer: string;
  knowledge: string[];
  rawText: string;
  summary?: { title: string; points: string[] };
  suggestedCards: DraftCard[];
  candidates: { label: string; text: string }[];
  provider: 'vision' | 'ocr' | 'text';
  degraded: boolean;
  /** true 表示图片文字来自本地 OCR，讲解由文本模型补上 */
  ocrFallback?: boolean;
  durationMs: number;
}

const rawSolveSchema = z.object({
  contentType: z.enum(['question', 'multi_question', 'notes']).default('question'),
  question: z.string().trim().default(''),
  hints: z.array(z.string().trim()).default([]),
  steps: z
    .array(
      z.union([
        z.object({ title: z.string().trim().default(''), detail: z.string().trim().min(1) }),
        z.string().trim().min(1),
      ]),
    )
    .default([]),
  answer: z.string().trim().default(''),
  knowledge: z.array(z.string().trim()).default([]),
  rawText: z.string().trim().default(''),
  summary: z.object({ title: z.string().trim(), points: z.array(z.string().trim().min(1)) }).optional(),
  suggestedCards: z.array(draftCardSchema).default([]),
  candidates: z.array(z.object({ label: z.string().trim(), text: z.string().trim().min(1) })).default([]),
});

type RawSolve = z.infer<typeof rawSolveSchema>;

/** 填空答案太长会被字符串比对判错，过长填空卡直接丢掉 */
function cleanSuggestedCards(cards: DraftCard[]): DraftCard[] {
  const cleaned: DraftCard[] = [];
  for (const card of cards) {
    if (card.type === 'blank' && card.answer.trim().length > 40) continue;
    const ok = sanitizeCard({ ...card, prompt: card.prompt.trim() });
    if (ok) cleaned.push(ok);
  }
  return cleaned.slice(0, 8);
}

export function normalizeSolve(
  raw: RawSolve,
  meta: {
    provider: SolveResult['provider'];
    startedAt: number;
    degraded?: boolean;
    ocrFallback?: boolean;
    fallbackText?: string;
    locale?: OutputLocale;
  },
): SolveResult {
  const en = meta.locale === 'en';
  let contentType = raw.contentType;
  if (contentType === 'multi_question' && raw.candidates.length < 2) contentType = 'question';

  const common = {
    knowledge: raw.knowledge.filter(Boolean).slice(0, 4),
    suggestedCards: cleanSuggestedCards(raw.suggestedCards),
    provider: meta.provider,
    degraded: meta.degraded ?? false,
    ocrFallback: meta.ocrFallback,
    durationMs: Date.now() - meta.startedAt,
  };

  if (contentType === 'notes') {
    const title = (raw.summary?.title || raw.question || (en ? 'Key Notes' : '笔记重点')).slice(0, 30);
    return {
      ...common,
      contentType,
      question: title,
      hints: [],
      steps: [],
      answer: '',
      rawText: (raw.rawText || meta.fallbackText || raw.question).trim(),
      summary: { title, points: (raw.summary?.points ?? []).slice(0, 8) },
      candidates: [],
    };
  }

  const steps: SolveStep[] = raw.steps.slice(0, 8).map((step, index) =>
    typeof step === 'string'
      ? { title: en ? `Step ${index + 1}` : `第 ${index + 1} 步`, detail: step }
      : { title: step.title || (en ? `Step ${index + 1}` : `第 ${index + 1} 步`), detail: step.detail },
  );

  return {
    ...common,
    contentType,
    question: raw.question || meta.fallbackText || (en ? 'Question text not recognized' : '未识别到题干'),
    hints: raw.hints.filter(Boolean).slice(0, 3),
    steps,
    answer: raw.answer,
    rawText: (raw.rawText || meta.fallbackText || raw.question).trim(),
    candidates: contentType === 'multi_question' ? raw.candidates.slice(0, 10) : [],
  };
}

export interface VisionConfig {
  model: string;
  baseUrl: string;
  apiKey: string;
}

type AiEnvLike = {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  visionModel: string;
  visionBaseUrl: string;
  visionApiKey: string;
};

/** 仅在显式配置 AI_VISION_MODEL 且供应商参数齐全时返回视觉模型配置；否则返回 null 直接走本地 OCR */
export function resolveVisionConfig(ai: AiEnvLike = env.ai): VisionConfig | null {
  if (!ai.enabled || !ai.visionModel || !ai.visionBaseUrl || !ai.visionApiKey) return null;
  return { model: ai.visionModel, baseUrl: ai.visionBaseUrl, apiKey: ai.visionApiKey };
}

/** 准备本地 OCR 缓存：预置 .traineddata.gz 原地解压成缓存，免下载；同时确保缓存目录存在（供自动下载后写入） */
export function prepareLanguageCache(ocrDir: string, langs: string[] = ['chi_sim', 'eng']): void {
  fs.mkdirSync(ocrDir, { recursive: true });
  for (const lang of langs) {
    const plain = path.join(ocrDir, `${lang}.traineddata`);
    const gz = path.join(ocrDir, `${lang}.traineddata.gz`);
    if (!fs.existsSync(plain) && fs.existsSync(gz)) {
      fs.writeFileSync(plain, gunzipSync(fs.readFileSync(gz)));
    }
  }
}

export async function analyzeImage(buffer: Buffer, mime: string, mode: SolveMode = 'auto', locale: OutputLocale = 'zh'): Promise<SolveResult> {
  const startedAt = Date.now();

  const vision = resolveVisionConfig();
  if (vision) {
    try {
      const parsed = await callSolveModel({ mode, image: { buffer, mime } }, vision, locale);
      if (!parsed.question && !parsed.rawText) throw new Error('视觉模型未返回有效文字');
      return normalizeSolve(parsed, { provider: 'vision', startedAt, locale });
    } catch (error) {
      console.warn('[vision] 视觉模型不可用，改用本地 OCR + 文本模型:', (error as Error).message);
    }
  }

  const ocrText = (await readTextLocally(buffer)).trim();
  if (!ocrText) {
    throw new ApiError(422, 'OCR_EMPTY', '没从图里读出文字，换一张更清晰的正面照片，或直接把题目贴成文字');
  }

  // 有文本模型就把 OCR 文字接着送去做提示、分步或笔记拆卡，不再只留一坨原文
  if (env.ai.enabled) {
    try {
      const parsed = await callSolveModel({ mode, sourceText: ocrText }, undefined, locale);
      return normalizeSolve(parsed, { provider: 'ocr', startedAt, ocrFallback: true, fallbackText: ocrText, locale });
    } catch (error) {
      console.warn('[vision] OCR 后文本讲解也失败，退回纯文字:', (error as Error).message);
    }
  }

  const raw = rawSolveSchema.parse({
    contentType: mode === 'notes' ? 'notes' : 'question',
    question: mode === 'notes' ? '图片文字转写' : ocrText,
    rawText: ocrText,
  });
  return normalizeSolve(raw, { provider: 'ocr', startedAt, degraded: true, fallbackText: ocrText, locale });
}

export async function analyzeText(text: string, mode: SolveMode = 'question', locale: OutputLocale = 'zh'): Promise<SolveResult> {
  if (!env.ai.enabled) {
    throw new ApiError(503, 'AI_DISABLED', '当前未配置文本模型，无法生成讲解');
  }
  const startedAt = Date.now();
  const parsed = await callSolveModel({ mode, sourceText: text }, undefined, locale);
  if (!parsed.question && !parsed.rawText) {
    throw new ApiError(422, 'SOLVE_EMPTY', '模型没有读懂这段题目，换个说法再试');
  }
  return normalizeSolve(parsed, { provider: 'text', startedAt, fallbackText: text, locale });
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
  const vision = resolveVisionConfig();
  if (vision) {
    try {
      const text = await callExtractModel(buffer, mime, vision);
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

async function callExtractModel(buffer: Buffer, mime: string, vision: VisionConfig): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);

  try {
    const response = await fetch(`${vision.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vision.apiKey}`,
      },
      body: JSON.stringify({
        model: vision.model,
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

async function callSolveModel(
  input: {
    mode: SolveMode;
    sourceText?: string;
    image?: { buffer: Buffer; mime: string };
  },
  vision?: VisionConfig,
  locale: OutputLocale = 'zh',
): Promise<RawSolve> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.image ? 60_000 : 45_000);

  try {
    const userContent = input.image
      ? [
          { type: 'text', text: buildSolvePrompt(input.mode, undefined, locale) },
          {
            type: 'image_url',
            image_url: { url: `data:${input.image.mime};base64,${input.image.buffer.toString('base64')}` },
          },
        ]
      : buildSolvePrompt(input.mode, input.sourceText, locale);

    const endpoint = input.image && vision ? vision : { baseUrl: env.ai.baseUrl, apiKey: env.ai.apiKey, model: env.ai.model };
    const response = await fetch(`${endpoint.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${endpoint.apiKey}`,
      },
      body: JSON.stringify({
        model: endpoint.model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: solveSystemPrompt(locale) + localeRule(locale) },
          { role: 'user', content: userContent },
        ],
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });

    if (!response.ok) throw new Error(`AI 接口返回 ${response.status}`);

    const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const content = payload.choices?.[0]?.message?.content ?? '';
    if (!content) throw new Error('AI 返回内容为空');

    return rawSolveSchema.parse(JSON.parse(extractJson(content)));
  } finally {
    clearTimeout(timer);
  }
}

// OCR worker 初始化要十几秒，进程内复用一个
let workerPromise: Promise<Worker> | null = null;

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    const ocrDir = path.resolve(process.cwd(), '.ocr');
    prepareLanguageCache(ocrDir);
    // 不传 langPath：优先读 cachePath 下的本地缓存；首次无缓存时由 tesseract.js 自动从默认 CDN 下载并写入 .ocr
    workerPromise = createWorker(['chi_sim', 'eng'], 1, {
      cachePath: ocrDir,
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
