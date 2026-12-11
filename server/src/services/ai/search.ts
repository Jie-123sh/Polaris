import { z } from 'zod';
import { prisma } from '../../db';
import { env } from '../../env';
import { SEARCH_SYSTEM_PROMPT, buildSearchPrompt } from './prompts';

// 在自己账号下的卡组原文与题目里做关键词检索，命中片段再交给模型归纳成答案。
// 检索是确定性逻辑（可单测），模型只负责把片段组织成人话。

export interface SearchHit {
  index: number;
  deckId: string;
  deckTitle: string;
  kind: 'material' | 'card';
  label: string;
  snippet: string;
  score: number;
}

export interface SearchResult {
  query: string;
  answer: string | null;
  citations: number[];
  hits: SearchHit[];
  provider: 'ai' | 'fallback';
  tookMs: number;
}

const STOP_TERMS = new Set([
  'the', 'and', 'for', 'are', 'was', 'were', 'what', 'how', 'why', 'does', 'did',
  'is', 'it', 'in', 'on', 'of', 'to', 'a', 'an', 'or', 'do', 'be',
  '什么', '怎么', '为什', '如何', '哪些', '哪个', '这个', '那个', '一个',
  '我们', '你们', '他们', '可以', '是否', '请问', '告诉', '一下',
]);

export function tokenize(query: string): string[] {
  const terms = new Set<string>();

  for (const word of query.match(/[A-Za-z][A-Za-z0-9_+#.-]{1,}/g) ?? []) {
    const lower = word.toLowerCase();
    if (!STOP_TERMS.has(lower)) terms.add(lower);
  }

  // 中文没有空格，退一步用二元组切，长词也能被短片段命中
  for (const run of query.match(/[\u4e00-\u9fa5]+/g) ?? []) {
    if (run.length === 1) {
      terms.add(run);
      continue;
    }
    for (let i = 0; i + 2 <= run.length; i += 1) {
      const gram = run.slice(i, i + 2);
      if (!STOP_TERMS.has(gram)) terms.add(gram);
    }
  }

  return [...terms].slice(0, 24);
}

function scoreText(text: string, terms: string[]): { score: number; hits: number } {
  const lower = text.toLowerCase();
  let score = 0;
  let hits = 0;
  for (const term of terms) {
    let from = 0;
    let count = 0;
    for (;;) {
      const at = lower.indexOf(term, from);
      if (at < 0) break;
      count += 1;
      from = at + term.length;
      if (count >= 6) break; // 同一个词重复太多次没有信息量
    }
    if (count > 0) {
      hits += count;
      score += count * Math.min(term.length, 4);
    }
  }
  return { score, hits };
}

function snippetAround(text: string, terms: string[], width = 80): string {
  const lower = text.toLowerCase();
  let pos = -1;
  for (const term of terms) {
    const at = lower.indexOf(term);
    if (at >= 0 && (pos < 0 || at < pos)) pos = at;
  }
  if (pos < 0) return text.slice(0, width * 2).replace(/\s+/g, ' ').trim();

  const start = Math.max(0, pos - width);
  const end = Math.min(text.length, pos + width);
  const core = text.slice(start, end).replace(/\s+/g, ' ').trim();
  return `${start > 0 ? '…' : ''}${core}${end < text.length ? '…' : ''}`;
}

/** 只搜当前用户自己的材料：卡组原文 + 题目题干/答案 */
export async function retrieve(userId: string, query: string): Promise<SearchHit[]> {
  const terms = tokenize(query);
  if (terms.length === 0) return [];

  const decks = await prisma.deck.findMany({
    where: { userId },
    select: {
      id: true,
      title: true,
      sourceText: true,
      cards: { select: { id: true, prompt: true, answer: true, type: true }, take: 200 },
    },
  });

  const materialHits: Omit<SearchHit, 'index'>[] = [];
  const cardHits: Omit<SearchHit, 'index'>[] = [];

  for (const deck of decks) {
    const material = scoreText(deck.sourceText, terms);
    if (material.score > 0) {
      materialHits.push({
        deckId: deck.id,
        deckTitle: deck.title,
        kind: 'material',
        label: `${deck.title} · 原文`,
        snippet: snippetAround(deck.sourceText, terms),
        score: material.score,
      });
    }

    deck.cards.forEach((card, i) => {
      const cardScore = scoreText(`${card.prompt}\n${card.answer}`, terms);
      if (cardScore.score > 0) {
        cardHits.push({
          deckId: deck.id,
          deckTitle: deck.title,
          kind: 'card',
          label: `${deck.title} · 第 ${i + 1} 题`,
          snippet: snippetAround(card.prompt, terms),
          score: cardScore.score + 1, // 题目更聚焦，给一点加成
        });
      }
    });
  }

  const byScore = (a: { score: number }, b: { score: number }) => b.score - a.score;
  // 原文每本书最多两条，避免一个卡组把结果全占了
  const topMaterials: Omit<SearchHit, 'index'>[] = [];
  const perDeck = new Map<string, number>();
  for (const hit of materialHits.sort(byScore)) {
    const used = perDeck.get(hit.deckId) ?? 0;
    if (used >= 2) continue;
    perDeck.set(hit.deckId, used + 1);
    topMaterials.push(hit);
    if (topMaterials.length >= 4) break;
  }

  return [...topMaterials, ...cardHits.sort(byScore).slice(0, 4)]
    .sort(byScore)
    .map((hit, i) => ({ ...hit, index: i + 1 }));
}

const answerSchema = z.object({
  answer: z.string().trim().min(1),
  used: z.array(z.number().int().positive()).optional(),
});

export async function searchMaterials(userId: string, query: string): Promise<SearchResult> {
  const startedAt = Date.now();
  const hits = await retrieve(userId, query);

  if (hits.length === 0) {
    return {
      query,
      answer: '没有在任何卡组里找到相关内容。换个关键词，或者先把相关材料建成卡组。',
      citations: [],
      hits: [],
      provider: 'fallback',
      tookMs: Date.now() - startedAt,
    };
  }

  if (!env.ai.enabled) {
    return { query, answer: null, citations: [], hits, provider: 'fallback', tookMs: Date.now() - startedAt };
  }

  try {
    const parsed = await callModel(query, hits);
    const valid = (parsed.used ?? []).filter((n) => hits.some((h) => h.index === n));
    return {
      query,
      answer: parsed.answer,
      citations: valid,
      hits,
      provider: 'ai',
      tookMs: Date.now() - startedAt,
    };
  } catch (error) {
    console.warn('[search] AI 归纳失败，退回片段列表:', (error as Error).message);
    return { query, answer: null, citations: [], hits, provider: 'fallback', tookMs: Date.now() - startedAt };
  }
}

async function callModel(query: string, hits: SearchHit[]): Promise<z.infer<typeof answerSchema>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 40_000);

  try {
    const response = await fetch(`${env.ai.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.ai.apiKey}`,
      },
      body: JSON.stringify({
        model: env.ai.model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: SEARCH_SYSTEM_PROMPT },
          {
            role: 'user',
            content: buildSearchPrompt(
              query,
              hits.map((h) => ({ index: h.index, source: h.label, text: h.snippet })),
            ),
          },
        ],
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });

    if (!response.ok) throw new Error(`AI 接口返回 ${response.status}`);

    const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const content = payload.choices?.[0]?.message?.content ?? '';
    if (!content) throw new Error('AI 返回内容为空');

    return answerSchema.parse(JSON.parse(extractJson(content)));
  } finally {
    clearTimeout(timer);
  }
}

function extractJson(text: string): string {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  return start >= 0 && end > start ? text.slice(start, end + 1) : text;
}
