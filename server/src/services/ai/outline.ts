import { z } from 'zod';
import { env } from '../../env';
import { OUTLINE_SYSTEM_PROMPT, buildOutlinePrompt } from './prompts';

// 把卡组原文归纳成「章节 → 要点」。没配 AI 时按句子分组，只做最粗的整理

export interface Outline {
  title: string;
  sections: { heading: string; points: string[] }[];
  provider: 'ai' | 'fallback';
}

const outlineSchema = z.object({
  title: z.string().trim().min(1),
  sections: z
    .array(
      z.object({
        heading: z.string().trim().min(1),
        points: z.array(z.string().trim().min(1)).min(1),
      }),
    )
    .min(1),
});

// 单次请求最多送 5 万字（DeepSeek 64K+ 上下文放得下）；更长材料按换行切成多段并发归纳再按序合并
const SINGLE_CALL_CHARS = 50_000;
const CHUNK_CHARS = 45_000;
const MAX_CHUNKS = 4;
const MAX_SECTIONS = 24; // 防异常死循环的宽上限，不再按老规则砍成 6 节

/** 超长材料切分：优先在换行处断开，带 300 字重叠防止边界考点被切断（导出供单测） */
export function splitSourceForOutline(text: string): string[] {
  if (text.length <= SINGLE_CALL_CHARS) return [text];
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length && chunks.length < MAX_CHUNKS) {
    let end = Math.min(text.length, start + CHUNK_CHARS);
    if (end < text.length) {
      const nl = text.lastIndexOf('\n', end);
      if (nl > start + CHUNK_CHARS * 0.7) end = nl;
    }
    chunks.push(text.slice(start, end));
    if (end >= text.length) break;
    start = Math.max(end - 300, start + 1);
  }
  return chunks;
}

export async function generateOutline(deckTitle: string, sourceText: string): Promise<Outline> {
  if (env.ai.enabled) {
    const chunks = splitSourceForOutline(sourceText);
    try {
      if (chunks.length === 1) {
        const parsed = await callModel(deckTitle, chunks[0]!);
        return { title: parsed.title, sections: parsed.sections.slice(0, MAX_SECTIONS), provider: 'ai' };
      }
      const parts = await Promise.all(
        chunks.map((chunk, i) =>
          callModel(
            deckTitle,
            chunk,
            `这是整份材料的第 ${i + 1}/${chunks.length} 段，只归纳本段出现的考点块，块序按本段顺序，跨段重复的标题不要重复造词`,
          ),
        ),
      );
      const seen = new Set<string>();
      const merged: Outline['sections'] = [];
      for (const part of parts) {
        for (const section of part.sections) {
          if (seen.has(section.heading)) continue;
          seen.add(section.heading);
          merged.push(section);
        }
      }
      return { title: parts[0]?.title || deckTitle, sections: merged.slice(0, MAX_SECTIONS), provider: 'ai' };
    } catch (error) {
      console.warn('[outline] AI 归纳失败，退回规则整理:', (error as Error).message);
    }
  }
  return fallbackOutline(deckTitle, sourceText);
}

async function callModel(
  deckTitle: string,
  sourceText: string,
  partNote?: string,
): Promise<z.infer<typeof outlineSchema>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);

  try {
    const response = await fetch(`${env.ai.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.ai.apiKey}`,
      },
      body: JSON.stringify({
        model: env.ai.model,
        temperature: 0.3,
        max_tokens: 8000, // 默认 4096 出 12–15 块带标签提纲时会被截成半截 JSON
        messages: [
          { role: 'system', content: OUTLINE_SYSTEM_PROMPT },
          { role: 'user', content: buildOutlinePrompt(deckTitle, sourceText, partNote) },
        ],
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });

    if (!response.ok) throw new Error(`AI 接口返回 ${response.status}`);

    const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const content = payload.choices?.[0]?.message?.content ?? '';
    if (!content) throw new Error('AI 返回内容为空');

    return outlineSchema.parse(JSON.parse(extractJson(content)));
  } finally {
    clearTimeout(timer);
  }
}

function fallbackOutline(deckTitle: string, sourceText: string): Outline {
  const sentences = sourceText
    .split(/(?<=[。！？；;])\s*|(?<=[.!?])\s+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 8);

  if (sentences.length === 0) {
    return { title: deckTitle, sections: [{ heading: '材料要点', points: [trimTo(sourceText, 60)] }], provider: 'fallback' };
  }

  const groupSize = 4;
  const sections: Outline['sections'] = [];
  for (let i = 0; i < sentences.length && sections.length < 6; i += groupSize) {
    const group = sentences.slice(i, i + groupSize);
    const heading = shortHeading(group[0]!);
    const points = group.slice(1).map((s) => trimTo(s, 50));
    sections.push({ heading, points: points.length > 0 ? points : [trimTo(group[0]!, 50)] });
  }

  return { title: deckTitle, sections, provider: 'fallback' };
}

function shortHeading(sentence: string): string {
  const clean = sentence.replace(/[。．.！？!?；;]$/, '').trim();
  // 优先在逗号处断开，避免把词组切成半截
  const firstClause = clean.split(/[，,、：:]/)[0]?.trim() ?? '';
  if (firstClause.length >= 4 && firstClause.length <= 18) return firstClause;
  return clean.length <= 18 ? clean : `${clean.slice(0, 16)}…`;
}

function trimTo(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

function extractJson(text: string): string {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  return start >= 0 && end > start ? text.slice(start, end + 1) : text;
}
