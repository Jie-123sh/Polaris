// 知识点（Knowledge Component）抽取与题目归属
// AI 配置好时让模型抽「知识点 + 要点摘要 + 先修关系」并做 zod 校验；
// 无 key 或模型失败时退回纯规则：按 Markdown 小节切分知识点、关键词匹配给题目标知识点。

import { z } from 'zod';
import { env } from '../../env';
import { prisma } from '../../db';

export interface DraftKc {
  name: string;
  sectionHeading: string;
  summary: string;
  keywords: string[];
  prerequisiteNames: string[];
}

const aiKcSchema = z.object({
  knowledgePoints: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(40),
        sectionHeading: z.string().trim().max(60).optional().default(''),
        summary: z.string().trim().max(200).optional().default(''),
        keywords: z.array(z.string().trim().min(1)).max(12).optional().default([]),
        prerequisites: z.array(z.string().trim()).max(5).optional().default([]),
      }),
    )
    .min(1)
    .max(20),
});

const MAX_KPS_PER_DOC = 12;
const SKIP_HEADINGS = new Set(['回答', '出处', '参考', '参考资料', '参考来源', '小结', '总结', '参考文献', '附录', '目录']);

export function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string' && x.length > 0) : [];
  } catch {
    return [];
  }
}

/** 无 key 降级：优先按提纲 Markdown 的 ## / ### 小节拆知识点；没有标题时按句子组块 */
export function extractKcFallback(title: string, markdown: string): DraftKc[] {
  const lines = markdown.split('\n');
  const sections: { heading: string; body: string[] }[] = [];
  let current: { heading: string; body: string[] } | null = null;
  const preamble: string[] = [];

  for (const line of lines) {
    const m = /^(#{2,3})\s+(.+)$/.exec(line.trim());
    if (m) {
      const clean = cleanHeading(m[2]!);
      current = { heading: clean, body: [] };
      sections.push(current);
    } else if (current) {
      current.body.push(line);
    } else {
      preamble.push(line);
    }
  }

  const valid = sections.filter((s) => s.heading && !SKIP_HEADINGS.has(s.heading));
  const drafts: DraftKc[] = [];

  for (const s of valid) {
    const points = s.body
      .map((l) => stripMd(l))
      .filter((l) => l.length >= 4 && !/^[-*+]$/.test(l));
    const summary = (points[0] ?? s.heading).slice(0, 90);
    drafts.push({
      name: s.heading.slice(0, 40),
      sectionHeading: s.heading.slice(0, 60),
      summary,
      keywords: keywordsFromText(`${s.heading} ${points.slice(0, 3).join(' ')}`),
      prerequisiteNames: [],
    });
  }

  // 正文没有可用小节标题时，把有效句子按 3–4 句一组兜底成 3–6 个知识点
  if (drafts.length === 0) {
    const plain = stripMd(`${preamble.join(' ') || markdown}`);
    const sentences = plain
      .split(/(?<=[。！？；;])\s*|(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 8);
    const chunkSize = Math.max(2, Math.ceil(sentences.length / 5));
    for (let i = 0; i < sentences.length; i += chunkSize) {
      const group = sentences.slice(i, i + chunkSize);
      const head = shortName(group[0]!, `要点 ${drafts.length + 1}`);
      drafts.push({
        name: head,
        sectionHeading: head,
        summary: group[0]!.slice(0, 90),
        keywords: keywordsFromText(group.join(' ')),
        prerequisiteNames: [],
      });
    }
  }

  return dedupeNames(drafts).slice(0, MAX_KPS_PER_DOC);
}

export async function extractKnowledgePoints(
  title: string,
  markdown: string,
): Promise<{ items: DraftKc[]; provider: 'ai' | 'fallback' }> {
  if (env.ai.enabled) {
    try {
      const items = await callKcModel(title, markdown.slice(0, 20_000));
      if (items.length > 0) return { items, provider: 'ai' };
    } catch (error) {
      console.warn('[learner] 知识点抽取 AI 失败，改用规则抽取:', (error as Error).message);
    }
  }
  return { items: extractKcFallback(title, markdown), provider: 'fallback' };
}

async function callKcModel(title: string, text: string): Promise<DraftKc[]> {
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
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content:
              '你是课程知识工程师。从学生的复习材料中抽取 4–10 个可考核的核心知识点，不要把标题套话当知识点。' +
              '返回 JSON：{"knowledgePoints":[{"name":"知识点名（2–18字）","sectionHeading":"对应小节标题","summary":"一句话讲清考什么","keywords":["3–6个判别关键词"],"prerequisites":["必须先掌握的本列表内其他知识点名称"]}]}。' +
              'prerequisites 只能填列表里真实存在的知识点 name，没有先后依赖就给空数组。',
          },
          { role: 'user', content: `材料标题：${title}\n\n材料正文：\n${text}` },
        ],
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`AI 接口返回 ${response.status}`);
    const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const content = payload.choices?.[0]?.message?.content ?? '';
    if (!content) throw new Error('AI 返回为空');

    const parsed = aiKcSchema.parse(JSON.parse(extractJsonObject(content)));
    const items = dedupeNames(
      parsed.knowledgePoints.map((k) => ({
        name: k.name.slice(0, 40),
        sectionHeading: k.sectionHeading.slice(0, 60),
        summary: k.summary.slice(0, 90),
        keywords: k.keywords.length ? k.keywords : keywordsFromText(`${k.name} ${k.summary}`),
        prerequisiteNames: k.prerequisites,
      })),
    ).slice(0, MAX_KPS_PER_DOC);

    const names = new Set(items.map((k) => k.name));
    return items.map((k) => ({
      ...k,
      prerequisiteNames: k.prerequisiteNames.filter((p) => p !== k.name && names.has(p)),
    }));
  } finally {
    clearTimeout(timer);
  }
}

export interface KpTagInfo {
  id: string;
  name: string;
  sectionHeading: string;
  keywords: string;
}

/**
 * 把一道题映射到 1–2 个知识点（确定性关键词打分，测试与无 key 环境结果完全可复现）：
 * 题干里直接出现知识点名权重最高；都没有命中时按序号确定性分摊，保证每张卡都有知识点可追踪。
 */
export function matchCardToKps(
  card: { prompt: string; options?: string | null; answer?: string },
  kps: KpTagInfo[],
  fallbackIndex = 0,
): string[] {
  if (kps.length === 0) return [];
  const promptTokens = new Set(tokenize(card.prompt));
  const scored = kps.map((kp) => {
    let score = 0;
    const cleanName = kp.name.replace(/\s+/g, '');
    if (cleanName.length >= 2 && card.prompt.replace(/\s+/g, '').includes(cleanName)) score += 12;
    const nameTokens = new Set(tokenize(kp.name));
    const kws = new Set(parseStringArray(kp.keywords));
    for (const token of kws) {
      if (promptTokens.has(token)) score += 3;
      else if (nameTokens.has(token) && promptTokens.has(token)) score += 2;
    }
    for (const t of nameTokens) {
      if (promptTokens.has(t)) score += 2;
    }
    return { id: kp.id, score };
  });

  const hits = scored
    .filter((s) => s.score >= 6)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, 2)
    .map((s) => s.id);

  if (hits.length > 0) return hits;
  return [kps[fallbackIndex % kps.length]!.id];
}

/** 检索式分词：英文按单词、中文按二元组（与项目 AI 检索口径一致） */
export function tokenize(text: string): string[] {
  const out: string[] = [];
  const lower = text.toLowerCase();
  for (const w of lower.match(/[a-z][a-z0-9_]{1,}/g) ?? []) out.push(w);
  const runs = lower.match(/[一-龥]{2,}/g) ?? [];
  const stop = new Set(['什么', '怎么', '怎样', '我们', '这个', '那个', '一个', '可以', '进行', '以及', '或者', '不是', '就是']);
  for (const run of runs) {
    for (let i = 0; i < run.length - 1; i += 1) {
      const bg = run.slice(i, i + 2);
      if (!stop.has(bg)) out.push(bg);
    }
  }
  return out;
}

function keywordsFromText(text: string): string[] {
  const freq = new Map<string, number>();
  for (const token of tokenize(text)) {
    if (token.length < 2 || /^\d+$/.test(token)) continue;
    freq.set(token, (freq.get(token) ?? 0) + 1);
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 6)
    .map(([t]) => t);
}

/** 幂等：为指定提纲建好知识点并给还没打标签的卡片补上 kpIds */
export async function ensureKpsForDocument(documentId: string, userId?: string) {
  const doc = await prisma.document.findFirst({
    where: { id: documentId, ...(userId ? { userId } : {}) },
    select: { id: true, userId: true, title: true, content: true, deckId: true },
  });
  if (!doc) return [];

  let kps = await prisma.knowledgePoint.findMany({
    where: { documentId: doc.id },
    orderBy: { orderIndex: 'asc' },
  });

  if (kps.length === 0) {
    const extracted = await extractKnowledgePoints(doc.title, doc.content);
    const nameToId = new Map<string, string>();
    for (let i = 0; i < extracted.items.length; i += 1) {
      const item = extracted.items[i]!;
      const created = await prisma.knowledgePoint.create({
        data: {
          documentId: doc.id,
          userId: doc.userId,
          name: item.name,
          sectionHeading: item.sectionHeading,
          summary: item.summary,
          keywords: JSON.stringify(item.keywords),
          prerequisites: '[]',
          orderIndex: i,
        },
      });
      nameToId.set(item.name, created.id);
    }
    for (let i = 0; i < extracted.items.length; i += 1) {
      const item = extracted.items[i]!;
      const preIds = item.prerequisiteNames
        .map((n) => nameToId.get(n))
        .filter((id): id is string => Boolean(id));
      if (preIds.length > 0) {
        await prisma.knowledgePoint.update({
          where: { id: nameToId.get(item.name)! },
          data: { prerequisites: JSON.stringify(preIds) },
        });
      }
    }
    kps = await prisma.knowledgePoint.findMany({
      where: { documentId: doc.id },
      orderBy: { orderIndex: 'asc' },
    });
  }

  if (kps.length > 0 && doc.deckId) {
    const untagged = await prisma.card.findMany({
      where: { deckId: doc.deckId, kpIds: '[]' },
      orderBy: { createdAt: 'asc' },
    });
    if (untagged.length > 0) {
      const tagInfos: KpTagInfo[] = kps.map((k) => ({
        id: k.id,
        name: k.name,
        sectionHeading: k.sectionHeading,
        keywords: k.keywords,
      }));
      for (let i = 0; i < untagged.length; i += 1) {
        const card = untagged[i]!;
        const ids = matchCardToKps(card, tagInfos, i);
        await prisma.card.update({
          where: { id: card.id },
          data: { kpIds: JSON.stringify(ids) },
        });
      }
    }
  }

  return kps;
}

/** 为用户最近的有内容提纲补齐知识点（冷启动时即使没有建卡组也能按小节出摸底计划） */
export async function ensureKpsForUser(userId: string, limit = 8) {
  const docs = await prisma.document.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    take: limit,
    select: { id: true, content: true },
  });
  // 并发补齐（最多同时抽 4 篇），避免多篇提纲串行等 AI 导致首页拉计划过慢
  const missing = docs.filter((d) => d.content.trim().length >= 20).slice(0, 4);
  await Promise.all(
    missing.map(async (doc) => {
      try {
        await ensureKpsForDocument(doc.id, userId);
      } catch (error) {
        console.warn('[learner] 单篇提纲知识点准备失败:', (error as Error).message);
      }
    }),
  );
}

function cleanHeading(raw: string): string {
  return raw
    .replace(/[*_`]/g, '')
    .replace(/^\d+(?:\.\d+)*[.、]?\s*/, '')
    .trim();
}

function stripMd(line: string): string {
  return line
    .replace(/^>\s*/, '')
    .replace(/^\s*[-+*]\s+/, '')
    .replace(/[#*_`~>]/g, '')
    .trim();
}

function shortName(sentence: string, fallback: string): string {
  const clause = sentence.split(/[，,、：:（(]/)[0]?.trim() ?? '';
  const picked = clause.length >= 4 && clause.length <= 18 ? clause : sentence.slice(0, 16);
  return picked.replace(/[。．.！？!?；;]$/, '').trim() || fallback;
}

function dedupeNames(items: DraftKc[]): DraftKc[] {
  const seen = new Set<string>();
  const out: DraftKc[] = [];
  for (const item of items) {
    const name = item.name.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({ ...item, name });
  }
  return out;
}

function extractJsonObject(text: string): string {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  return start >= 0 && end > start ? text.slice(start, end + 1) : text;
}
