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

export async function generateOutline(deckTitle: string, sourceText: string): Promise<Outline> {
  if (env.ai.enabled) {
    try {
      const parsed = await callModel(deckTitle, sourceText);
      return { ...parsed, sections: parsed.sections.slice(0, 6), provider: 'ai' };
    } catch (error) {
      console.warn('[outline] AI 归纳失败，退回规则整理:', (error as Error).message);
    }
  }
  return fallbackOutline(deckTitle, sourceText);
}

async function callModel(deckTitle: string, sourceText: string): Promise<z.infer<typeof outlineSchema>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);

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
        messages: [
          { role: 'system', content: OUTLINE_SYSTEM_PROMPT },
          { role: 'user', content: buildOutlinePrompt(deckTitle, sourceText) },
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
