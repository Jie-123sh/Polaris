import { Router } from 'express';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { wrap } from '../middleware/error';
import { buildLearnerProfile } from '../services/learner/engine';

// 这个 App 的本质是「给每个人算出他今天该复习什么」。
// 提纲库是素材，练习题是手段，复习方向才是产品本体。
// 所以这里的每个判断都只用本人数据：他自己的提纲、他自己的错题、他自己卡片的到期时间。

export const libraryRouter = Router();
libraryRouter.use(requireAuth);

const DAY = 86_400_000;
const FOCUS_LIMIT = 4;

interface LibraryEntry {
  id: string;
  title: string;
  kind: string;
  subject: string | null;
  content: string;
  charCount: number;
  updatedAt: Date;
  deckId: string | null;
  cardCount: number;
  dueCards: number;
  attemptCount: number;
  accuracy: number | null;
  lastPracticedAt: Date | null;
  daysSince: number | null;
  mastery: number | null;
}

function toEntry(doc: {
  id: string;
  title: string;
  kind: string;
  subject: string | null;
  content: string;
  updatedAt: Date;
  deck: {
    id: string;
    cards: { dueAt: Date }[];
    attempts: { score: number; total: number; startedAt: Date }[];
  } | null;
}): LibraryEntry {
  const cards = doc.deck?.cards ?? [];
  const dueCards = cards.filter((card) => card.dueAt.getTime() <= Date.now()).length;
  const attempts = doc.deck?.attempts ?? [];

  // 正确率取最近几次平均，单次手滑不该把整篇判死
  const accuracy =
    attempts.length === 0
      ? null
      : Math.round(
          (attempts.reduce((sum, item) => sum + (item.total > 0 ? item.score / item.total : 0), 0) / attempts.length) * 100,
        );

  const lastPracticedAt = attempts[0]?.startedAt ?? null;
  const daysSince = lastPracticedAt ? Math.floor((Date.now() - lastPracticedAt.getTime()) / DAY) : null;

  // 掌握度：正确率打底，到期没复习的卡往下扣
  const mastery = accuracy === null ? null : clamp(accuracy - Math.min(dueCards * 4, 24), 0, 100);

  return {
    id: doc.id,
    title: doc.title,
    kind: doc.kind,
    subject: doc.subject,
    content: doc.content,
    charCount: doc.content.length,
    updatedAt: doc.updatedAt,
    deckId: doc.deck?.id ?? null,
    cardCount: cards.length,
    dueCards,
    attemptCount: attempts.length,
    accuracy,
    lastPracticedAt,
    daysSince,
    mastery,
  };
}

async function loadEntries(userId: string): Promise<LibraryEntry[]> {
  const docs = await prisma.document.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    take: 200,
    select: {
      id: true,
      title: true,
      kind: true,
      subject: true,
      content: true,
      updatedAt: true,
      deck: {
        select: {
          id: true,
          cards: { select: { dueAt: true } },
          attempts: {
            orderBy: { startedAt: 'desc' },
            take: 3,
            select: { score: true, total: true, startedAt: true },
          },
        },
      },
    },
  });
  return docs.map(toEntry);
}

// 没解决的错题，按卡组归堆 —— 这是「复习方向」里最硬的一条依据
async function loadWeakPoints(userId: string, deckIds: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (deckIds.length === 0) return map;

  const wrongItems = await prisma.wrongItem.findMany({
    where: { userId, resolved: false, card: { deckId: { in: deckIds } } },
    orderBy: { wrongCount: 'desc' },
    take: 200,
    select: { card: { select: { prompt: true, answer: true, type: true, deckId: true } } },
  });

  for (const item of wrongItems) {
    const list = map.get(item.card.deckId) ?? [];
    if (list.length < 3) list.push(describeWeakCard(item.card));
    map.set(item.card.deckId, list);
  }
  return map;
}

// 填空题的题干本身就是挖了空的句子，直接显示会变成「常与 ____ 一起用」这种半截话，
// 把空用正确答案补回去，读起来才是「错在哪」而不是「有个洞」
function describeWeakCard(card: { prompt: string; answer: string; type: string }): string {
  const filled =
    card.type === 'blank' && card.answer
      ? card.prompt.replace(/_{2,}/g, `「${card.answer}」`)
      : card.prompt;
  return clampText(filled, 30);
}

// 截断时不能切在「」中间，否则屏幕上会出现一对空引号
function clampText(text: string, max: number): string {
  if (text.length <= max) return text;
  let cut = text.slice(0, max);
  const open = cut.lastIndexOf('「');
  if (open !== -1 && cut.indexOf('」', open) === -1) cut = cut.slice(0, open);
  return cut.trimEnd() + '…';
}

// 从提纲正文里抽小节标题，让复习方向能指到「第几节」而不是「整篇」
const SKIP_HEADINGS = new Set(['回答', '出处', '参考', '小结']);

function extractSections(content: string): string[] {
  return content
    .split('\n')
    .filter((line) => /^#{2,3}\s+\S/.test(line))
    .map((line) => line.replace(/^#{2,3}\s+/, '').replace(/^\d+[.、]\s*/, '').replace(/[*_`]/g, '').trim())
    .filter((line) => line.length > 0 && !SKIP_HEADINGS.has(line))
    .slice(0, 5);
}

// GET /api/library —— 按科目分组的个人库
libraryRouter.get(
  '/',
  wrap(async (req, res) => {
    const entries = await loadEntries(currentUserId(req));

    const groups = new Map<string, LibraryEntry[]>();
    for (const entry of entries) {
      const key = entry.subject?.trim() || '未分类';
      const list = groups.get(key) ?? [];
      list.push(entry);
      groups.set(key, list);
    }

    const subjects = [...groups.entries()]
      .map(([name, documents]) => ({
        name,
        count: documents.length,
        dueCards: documents.reduce((sum, doc) => sum + doc.dueCards, 0),
        documents: documents.map(stripContent),
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-Hans-CN'));

    const dueCards = entries.reduce((sum, entry) => sum + entry.dueCards, 0);
    const scored = entries.filter((entry) => entry.accuracy !== null);

    res.json({
      subjects,
      summary: {
        documents: entries.length,
        subjects: subjects.length,
        practiced: scored.length,
        dueCards,
        untested: entries.filter((entry) => entry.attemptCount === 0).length,
        avgAccuracy:
          scored.length === 0
            ? null
            : Math.round(scored.reduce((sum, entry) => sum + (entry.accuracy ?? 0), 0) / scored.length),
      },
    });
  }),
);

// GET /api/library/focus —— 这个人的复习方向，具体到「哪一节、错在哪」
libraryRouter.get(
  '/focus',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const entries = await loadEntries(userId);
    const weakMap = await loadWeakPoints(
      userId,
      entries.map((entry) => entry.deckId).filter((id): id is string => Boolean(id)),
    );

    const dueCards = entries.reduce((sum, entry) => sum + entry.dueCards, 0);

    const ranked = entries
      .map((entry) => {
        const weakPoints = entry.deckId ? (weakMap.get(entry.deckId) ?? []) : [];
        return { entry, weakPoints, plan: planFor(entry, weakPoints.length) };
      })
      .sort((a, b) => b.plan.priority - a.plan.priority);

    const items = ranked.slice(0, FOCUS_LIMIT).map(({ entry, weakPoints, plan }) => ({
      documentId: entry.id,
      title: entry.title,
      subject: entry.subject,
      reason: plan.reason,
      short: plan.short,
      action: plan.action,
      priority: plan.priority,
      mastery: entry.mastery,
      accuracy: entry.accuracy,
      dueCards: entry.dueCards,
      cardCount: entry.cardCount,
      daysSince: entry.daysSince,
      sections: extractSections(entry.content),
      weakPoints,
    }));

    const headline =
      entries.length === 0
        ? '库里还是空的，先建第一篇提纲'
        : items[0]
          ? items[0].short
          : '库里都很新，挑一篇抽查就行';

    const profile = await buildLearnerProfile(userId);

    res.json({
      headline,
      items,
      summary: {
        documents: entries.length,
        dueCards,
        untested: entries.filter((entry) => entry.attemptCount === 0).length,
      },
      profile,
    });
  }),
);

export function planFor(
  entry: LibraryEntry,
  weakCount: number,
): { priority: number; reason: string; short: string; action: 'read' | 'practice' } {
  // 有未解决的错题，优先级最高：这是这个人真正不会的地方
  if (weakCount > 0) {
    return {
      priority: 120 + weakCount * 5,
      reason: `这篇还有 ${weakCount} 处错题没消化，先把它们弄明白`,
      short: `把《${entry.title}》的错题清掉`,
      action: 'practice',
    };
  }
  if (entry.accuracy !== null && entry.accuracy < 60) {
    return {
      priority: 100 + (60 - entry.accuracy),
      reason: `最近正确率 ${entry.accuracy}%，先重看这篇再来练`,
      short: `《${entry.title}》先重看再练`,
      action: 'read',
    };
  }
  if (!entry.deckId) {
    return {
      priority: 85,
      reason: '存进来了但还没测过，先出十道看看哪里不会',
      short: `《${entry.title}》还没测过，先摸底`,
      action: 'practice',
    };
  }
  if (entry.dueCards > 0) {
    return {
      priority: 90 + Math.min(entry.dueCards, 20),
      reason: `这篇有 ${entry.dueCards} 张卡今天到期`,
      short: `有 ${entry.dueCards} 张卡到期，先清掉`,
      action: 'practice',
    };
  }
  if (entry.daysSince === null) {
    return {
      priority: 75,
      reason: '卡组建好了但一次没做过，先做一遍摸底',
      short: `《${entry.title}》还没做过，先摸底`,
      action: 'practice',
    };
  }
  if (entry.daysSince >= 7) {
    return {
      priority: 60 + Math.min(entry.daysSince, 30),
      reason: `${entry.daysSince} 天没碰这篇了，按遗忘曲线该回头`,
      short: `《${entry.title}》${entry.daysSince} 天没碰，该回头`,
      action: 'practice',
    };
  }
  return {
    priority: 10,
    reason: '状态不错，隔几天抽查一次就够',
    short: '今天状态不错，抽查一篇就行',
    action: 'practice',
  };
}

function stripContent(entry: LibraryEntry) {
  const { content: _content, ...rest } = entry;
  return rest;
}

function trim(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max)}…`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
