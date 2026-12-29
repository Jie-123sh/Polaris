import { Router } from 'express';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { wrap } from '../middleware/error';
import { buildLearnerProfile } from '../services/learner/engine';
import { parseLocale } from '../services/ai/locale';
import { buildReviewPresets } from '../services/reviewPresets';
import { localizeDeckTitles, localizeTitles } from '../services/titleL10n';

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
  language: string;
  titleEn: string | null;
  titleZh: string | null;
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
  language: string;
  titleEn: string | null;
  titleZh: string | null;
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
    language: doc.language,
    titleEn: doc.titleEn,
    titleZh: doc.titleZh,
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
      language: true,
      titleEn: true,
      titleZh: true,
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
    const userId = currentUserId(req);
    const locale = parseLocale(req.query.locale);
    const rawEntries = await loadEntries(userId);
    const localeTitleMap = await localizeTitles(rawEntries, locale);
    const entries = rawEntries.map((e) => ({ ...e, title: localeTitleMap.get(e.id) ?? e.title }));

    const groups = new Map<string, LibraryEntry[]>();
    for (const entry of entries) {
      const key = entry.subject?.trim() || '未分类';
      const list = groups.get(key) ?? [];
      list.push(entry);
      groups.set(key, list);
    }

    // 把由提纲生成的题目卡组归到同一个科目文件夹；未被任何提纲关联的散卡组归入「未分类」
    const userDecks = await prisma.deck.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        language: true,
        titleEn: true,
        titleZh: true,
        cards: { select: { dueAt: true } },
        attempts: { orderBy: { startedAt: 'desc' }, take: 3, select: { score: true, total: true } },
      },
    });
    const deckTitleMap = await localizeDeckTitles(userDecks, locale);
    for (const deck of userDecks) deck.title = deckTitleMap.get(deck.id) ?? deck.title;
    const deckById = new Map(userDecks.map((d) => [d.id, d]));
    const assignedDeckIds = new Set<string>();
    const groupDecks = new Map<string, typeof userDecks>();
    const pushDeck = (groupName: string, deckId: string) => {
      if (assignedDeckIds.has(deckId)) return;
      const deck = deckById.get(deckId);
      if (!deck) return;
      assignedDeckIds.add(deckId);
      const list = groupDecks.get(groupName) ?? [];
      list.push(deck);
      groupDecks.set(groupName, list);
    };
    for (const entry of entries) {
      if (entry.deckId) pushDeck(entry.subject?.trim() || '未分类', entry.deckId);
    }
    for (const deck of userDecks) {
      if (!assignedDeckIds.has(deck.id)) {
        pushDeck('未分类', deck.id);
        if (!groups.has('未分类')) groups.set('未分类', []);
      }
    }

    const subjects = [...groups.entries()]
      .map(([name, documents]) => ({
        name,
        count: documents.length,
        dueCards: documents.reduce((sum, doc) => sum + doc.dueCards, 0),
        documents: documents.map(stripContent),
        decks: (groupDecks.get(name) ?? []).map((deck) => ({
          id: deck.id,
          title: deck.title,
          cardCount: deck.cards.length,
          dueCards: deck.cards.filter((card) => card.dueAt.getTime() <= Date.now()).length,
          accuracy:
            deck.attempts.length === 0
              ? null
              : Math.round(
                  (deck.attempts.reduce((sum, a) => sum + (a.total > 0 ? a.score / a.total : 0), 0) /
                    deck.attempts.length) *
                    100,
                ),
        })),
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

// GET /api/library/focus —— 今日复习：源提纲条目 + 3 套动态预设复习方案（presets）+ 学习画像
libraryRouter.get(
  '/focus',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const locale = parseLocale(req.query.locale);
    const allEntries = await loadEntries(userId);
    // 只把源提纲当作复习对象；衍生出的导图、播客、对比表是复习工具，不是“还没测过的材料”
    const rawEntries = allEntries.filter((entry) => entry.kind === 'outline' || entry.kind === 'search');
    const derivedDocs = await prisma.document.findMany({
      where: { userId, kind: { in: ['mindmap', 'compare', 'cheatsheet', 'podcast'] } },
      select: { id: true, kind: true, title: true, language: true, titleEn: true, titleZh: true },
    });
    // 首页方案和推荐理由里的文档标题按当前界面语言展示（只翻标题，缓存到 titleEn/titleZh）
    const titleMap = await localizeTitles([...rawEntries, ...derivedDocs], locale);
    const entries = rawEntries.map((entry) => ({ ...entry, title: titleMap.get(entry.id) ?? entry.title }));
    const localizedDerived = derivedDocs.map((doc) => ({ ...doc, title: titleMap.get(doc.id) ?? doc.title }));
    const weakMap = await loadWeakPoints(
      userId,
      entries.map((entry) => entry.deckId).filter((id): id is string => Boolean(id)),
    );

    const dueCards = allEntries.reduce((sum, entry) => sum + entry.dueCards, 0);

    const ranked = entries
      .map((entry) => {
        const weakPoints = entry.deckId ? (weakMap.get(entry.deckId) ?? []) : [];
        return { entry, weakPoints, plan: planFor(entry, weakPoints.length, locale) };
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
        ? locale === 'en'
          ? 'Your library is empty — create your first outline'
          : '库里还是空的，先建第一篇提纲'
        : items[0]
          ? items[0].short
          : locale === 'en'
            ? 'Everything is fresh — just pick one to spot-check'
            : '库里都很新，挑一篇抽查就行';

    const profile = await buildLearnerProfile(userId);

    const me = await prisma.user.findUnique({ where: { id: userId }, select: { dailyMinutes: true } });
    const presets = buildReviewPresets({
      sources: ranked.map(({ entry, weakPoints, plan }) => ({
        documentId: entry.id,
        title: entry.title,
        subject: entry.subject,
        deckId: entry.deckId,
        dueCards: entry.dueCards,
        cardCount: entry.cardCount,
        accuracy: entry.accuracy,
        daysSince: entry.daysSince,
        weakCount: weakPoints.length,
        priority: plan.priority,
      })),
      derivedDocs: localizedDerived,
      dailyMinutes: me?.dailyMinutes ?? 40,
      locale,
    });

    res.json({
      headline,
      items,
      summary: {
        documents: allEntries.length,
        dueCards,
        untested: entries.filter((entry) => entry.attemptCount === 0).length,
      },
      profile,
      presets,
    });
  }),
);

export function planFor(
  entry: LibraryEntry,
  weakCount: number,
  locale: 'zh' | 'en' = 'zh',
): { priority: number; reason: string; short: string; action: 'read' | 'practice' } {
  const en = locale === 'en';
  // 有未解决的错题，优先级最高：这是这个人真正不会的地方
  if (weakCount > 0) {
    return {
      priority: 120 + weakCount * 5,
      reason: en
        ? `${weakCount} mistake${weakCount > 1 ? 's' : ''} from this material still unresolved — clear them first`
        : `这篇还有 ${weakCount} 处错题没消化，先把它们弄明白`,
      short: en ? `Clear the mistakes from "${entry.title}"` : `把《${entry.title}》的错题清掉`,
      action: 'practice',
    };
  }
  if (entry.accuracy !== null && entry.accuracy < 60) {
    return {
      priority: 100 + (60 - entry.accuracy),
      reason: en
        ? `Recent accuracy is ${entry.accuracy}% — review this material before practicing`
        : `最近正确率 ${entry.accuracy}%，先重看这篇再来练`,
      short: en ? `Review "${entry.title}" first, then practice` : `《${entry.title}》先重看再练`,
      action: 'read',
    };
  }
  if (!entry.deckId) {
    return {
      priority: 85,
      reason: en
        ? 'Saved but not tested yet — generate 10 questions to see what you are missing'
        : '存进来了但还没测过，先出十道看看哪里不会',
      short: en ? `"${entry.title}" is untested — take a diagnostic quiz` : `《${entry.title}》还没测过，先摸底`,
      action: 'practice',
    };
  }
  if (entry.dueCards > 0) {
    return {
      priority: 90 + Math.min(entry.dueCards, 20),
      reason: en ? `${entry.dueCards} card${entry.dueCards > 1 ? 's' : ''} from this material due today` : `这篇有 ${entry.dueCards} 张卡今天到期`,
      short: en ? `${entry.dueCards} cards are due — clear them first` : `有 ${entry.dueCards} 张卡到期，先清掉`,
      action: 'practice',
    };
  }
  if (entry.daysSince === null) {
    return {
      priority: 75,
      reason: en ? 'Deck created but never practiced — do a diagnostic run first' : '卡组建好了但一次没做过，先做一遍摸底',
      short: en ? `"${entry.title}" has never been practiced — take a diagnostic quiz` : `《${entry.title}》还没做过，先摸底`,
      action: 'practice',
    };
  }
  if (entry.daysSince >= 7) {
    return {
      priority: 60 + Math.min(entry.daysSince, 30),
      reason: en
        ? `Untouched for ${entry.daysSince} days — the forgetting curve says it is time to revisit`
        : `${entry.daysSince} 天没碰这篇了，按遗忘曲线该回头`,
      short: en ? `"${entry.title}" untouched for ${entry.daysSince} days — time to revisit` : `《${entry.title}》${entry.daysSince} 天没碰，该回头`,
      action: 'practice',
    };
  }
  return {
    priority: 10,
    reason: en ? 'Looking good — a quick spot-check every few days is enough' : '状态不错，隔几天抽查一次就够',
    short: en ? 'You are in good shape — spot-check one material today' : '今天状态不错，抽查一篇就行',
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
