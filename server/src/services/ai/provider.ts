import { env } from '../../env';
import { fallbackGenerate } from './fallback';
import { buildPrompt, cardSystemPrompt } from './prompts';
import { localeRule } from './locale';
import { aiResponseSchema, sanitizeCard, type DraftCard, type GenerateInput, type GenerateResult } from './types';

// 只依赖 fetch，不引第三方 SDK：换供应商只改 AI_BASE_URL / AI_MODEL

export async function generateCards(input: GenerateInput): Promise<GenerateResult> {
  const startedAt = Date.now();

  if (!env.ai.enabled) {
    return {
      cards: fallbackGenerate(input),
      provider: 'fallback',
      durationMs: Date.now() - startedAt,
    };
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const cards = await callModel(input);
      if (cards.length > 0) {
        return { cards, provider: 'ai', durationMs: Date.now() - startedAt };
      }
      lastError = new Error('AI 返回的题目为空');
    } catch (error) {
      lastError = error;
    }
  }

  console.warn('[ai] 调用失败，改用降级生成器:', lastError);
  return {
    cards: fallbackGenerate(input),
    provider: 'fallback',
    durationMs: Date.now() - startedAt,
  };
}

async function callModel(input: GenerateInput): Promise<DraftCard[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);

  try {
    const response = await fetch(`${env.ai.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.ai.apiKey}`,
      },
      body: JSON.stringify({
        model: env.ai.model,
        temperature: 0.4,
        messages: [
          { role: 'system', content: cardSystemPrompt(input.locale) + localeRule(input.locale) },
          { role: 'user', content: buildPrompt(input.sourceText, input.count, input.types, input.locale) },
        ],
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`AI 接口返回 ${response.status}`);
    }

    const payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = payload.choices?.[0]?.message?.content ?? '';
    if (!content) throw new Error('AI 返回内容为空');

    const parsed = aiResponseSchema.parse(JSON.parse(extractJson(content)));
    const cards = parsed.cards
      .map(sanitizeCard)
      .filter((card): card is DraftCard => card !== null)
      .slice(0, input.count);

    if (cards.length === 0) throw new Error('AI 返回的题目全部不合法');
    return cards;
  } finally {
    clearTimeout(timer);
  }
}

/** 模型偶尔会包一层 ```json，取第一个 { 到最后一个 } */
function extractJson(text: string): string {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  return start >= 0 && end > start ? text.slice(start, end + 1) : text;
}
