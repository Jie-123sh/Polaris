import { z } from 'zod';
import { prisma } from '../../db';
import { env } from '../../env';
import { localeRule, type OutputLocale } from './locale';
import { buildSearchPrompt, generalAskSystemPrompt, searchSystemPrompt } from './prompts';

// 检索当前用户自己的材料：我的库提纲文档 + 卡组原文 + 题目。
// 命中片段交给模型结合材料回答（标注出处）；没命中材料时也可由模型直接作答（scope = 'auto'）。

export interface SearchHit {
  index: number;
  kind: 'outline' | 'material' | 'card';
  documentId: string | null;
  deckId: string | null;
  label: string;
  snippet: string;
  score: number;
}

export type SearchMode = 'material-ai' | 'general-ai' | 'search-only' | 'fallback';

export interface SearchResult {
  query: string;
  answer: string | null;
  citations: number[];
  hits: SearchHit[];
  mode: SearchMode;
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
  for (const run of query.match(/[一-龥]+/g) ?? []) {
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

function snippetAround(text: string, terms: string[], width = 90): string {
  const clean = text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  const lower = clean.toLowerCase();
  let pos = -1;
  for (const term of terms) {
    const at = lower.indexOf(term);
    if (at >= 0 && (pos < 0 || at < pos)) pos = at;
  }
  if (pos < 0) return clean.slice(0, width * 2).trim();

  const start = Math.max(0, pos - width);
  const end = Math.min(clean.length, pos + width);
  const core = clean.slice(start, end).trim();
  return `${start > 0 ? '…' : ''}${core}${end < clean.length ? '…' : ''}`;
}

/** 只搜当前用户自己的内容：提纲/资料文档（不含已保存的问答记录）+ 卡组原文 + 题目 */
export async function retrieve(userId: string, query: string, locale: OutputLocale = 'zh'): Promise<SearchHit[]> {
  const en = locale === 'en';
  const terms = tokenize(query);
  if (terms.length === 0) return [];

  const [documents, decks] = await Promise.all([
    prisma.document.findMany({
      where: { userId, kind: { not: 'search' } },
      select: { id: true, title: true, content: true, subject: true, deckId: true },
      take: 500,
    }),
    prisma.deck.findMany({
      where: { userId },
      select: {
        id: true,
        title: true,
        sourceText: true,
        cards: { select: { id: true, prompt: true, answer: true, type: true }, take: 200 },
      },
      take: 200,
    }),
  ]);

  const docHits: Omit<SearchHit, 'index'>[] = [];
  for (const doc of documents) {
    const bodyScore = scoreText(doc.content, terms).score;
    const titleScore = scoreText(doc.title, terms).score * 3;
    if (bodyScore + titleScore <= 0) continue;
    docHits.push({
      kind: 'outline',
      documentId: doc.id,
      deckId: doc.deckId,
      label: doc.subject ? `${doc.title} · ${doc.subject}` : doc.title,
      snippet: snippetAround(doc.content, terms),
      score: bodyScore + titleScore,
    });
  }

  const materialHits: Omit<SearchHit, 'index'>[] = [];
  const cardHits: Omit<SearchHit, 'index'>[] = [];
  for (const deck of decks) {
    const material = scoreText(deck.sourceText, terms);
    if (material.score > 0) {
      materialHits.push({
        kind: 'material',
        documentId: null,
        deckId: deck.id,
        label: `${deck.title} · ${en ? 'Original' : '原文'}`,
        snippet: snippetAround(deck.sourceText, terms),
        score: material.score,
      });
    }

    deck.cards.forEach((card, i) => {
      const cardScore = scoreText(`${card.prompt}\n${card.answer}`, terms);
      if (cardScore.score > 0) {
        cardHits.push({
          kind: 'card',
          documentId: null,
          deckId: deck.id,
          label: `${deck.title} · ${en ? `Q${i + 1}` : `第 ${i + 1} 题`}`,
          snippet: snippetAround(card.prompt, terms),
          score: cardScore.score + 1, // 题目更聚焦，给一点加成
        });
      }
    });
  }

  const byScore = (a: { score: number }, b: { score: number }) => b.score - a.score;
  const top: Omit<SearchHit, 'index'>[] = [];
  const seenDocs = new Set<string>();
  for (const hit of docHits.sort(byScore)) {
    if (hit.documentId && seenDocs.has(hit.documentId)) continue;
    if (hit.documentId) seenDocs.add(hit.documentId);
    top.push(hit);
    if (top.length >= 4) break;
  }

  const seenDecks = new Set<string>();
  let deckMatCount = 0;
  for (const hit of materialHits.sort(byScore)) {
    if (hit.deckId && seenDecks.has(hit.deckId)) continue;
    if (hit.deckId) seenDecks.add(hit.deckId);
    top.push(hit);
    deckMatCount += 1;
    if (deckMatCount >= 2) break;
  }

  top.push(...cardHits.sort(byScore).slice(0, 3));

  return top
    .sort(byScore)
    .slice(0, 7)
    .map((hit, i) => ({ ...hit, index: i + 1 }));
}

const answerSchema = z.object({
  answer: z.string().trim().min(1),
  used: z.array(z.number().int().positive()).optional(),
});

export type SearchScope = 'auto' | 'materials';

export async function searchMaterials(
  userId: string,
  query: string,
  scope: SearchScope = 'auto',
  locale: OutputLocale = 'zh',
): Promise<SearchResult> {
  const startedAt = Date.now();
  const hits = await retrieve(userId, query, locale);

  // 「只查我的材料」纯检索，不调用 AI
  if (scope === 'materials') {
    return {
      query,
      answer: null,
      citations: [],
      hits,
      mode: 'search-only',
      provider: 'fallback',
      tookMs: Date.now() - startedAt,
    };
  }

  if (env.ai.enabled) {
    try {
      if (hits.length > 0) {
        const parsed = await callModel(
          searchSystemPrompt(locale) + localeRule(locale),
          buildSearchPrompt(
            query,
            hits.map((h) => ({ index: h.index, source: h.label, text: h.snippet })),
            locale,
          ),
        );
        const valid = (parsed.used ?? []).filter((n) => hits.some((h) => h.index === n));
        return {
          query,
          answer: parsed.answer,
          citations: valid,
          hits,
          mode: 'material-ai',
          provider: 'ai',
          tookMs: Date.now() - startedAt,
        };
      }

      const parsed = await callModel(
        generalAskSystemPrompt(locale) + localeRule(locale),
        locale === 'en'
          ? `User question: ${query}\nWrite the answer in English. Output JSON only: {"answer":"Answer text"}`
          : `用户问题：${query}\n请直接输出 JSON：{"answer":"回答正文"}`,
      );
      return {
        query,
        answer: parsed.answer,
        citations: [],
        hits: [],
        mode: 'general-ai',
        provider: 'ai',
        tookMs: Date.now() - startedAt,
      };
    } catch (error) {
      console.warn('[search] AI 回答失败，退回检索片段:', (error as Error).message);
    }
  }

  return {
    query,
    answer: null,
    citations: [],
    hits,
    mode: 'fallback',
    provider: 'fallback',
    tookMs: Date.now() - startedAt,
  };
}

async function callModel(systemPrompt: string, userPrompt: string): Promise<z.infer<typeof answerSchema>> {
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
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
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
