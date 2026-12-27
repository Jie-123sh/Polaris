import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';
import { generateCards } from '../services/ai/provider';
import type { CardType, DraftCard } from '../services/ai/types';
import { parseStringArray } from '../services/learner/kc';
import { draftCardSchema, sanitizeCard } from '../services/ai/types';

export const decksRouter = Router();
decksRouter.use(requireAuth);

const cardTypeSchema = z.enum(['mc', 'blank']);

const directCardsSchema = z.array(draftCardSchema).min(1, '至少选一张卡').max(20, '一次最多存 20 张卡');

const createSchema = z
  .object({
    title: z.string().trim().min(1, '标题不能为空').max(60, '标题最多 60 字'),
    sourceText: z.string().trim().max(50_000, '材料过长').default(''),
    cards: directCardsSchema.optional(),
    count: z.coerce.number().int().min(3, '至少生成 3 道题').max(20, '一次最多 20 道题').default(10),
    types: z.array(cardTypeSchema).min(1, '至少选一种题型').default(['mc', 'blank']),
  })
  .superRefine((value, ctx) => {
    if (!value.cards && value.sourceText.length < 50) {
      ctx.addIssue({ code: 'custom', message: '文本至少 50 个字符，否则出不了题' });
    }
  });

const generateSchema = z.object({
  count: z.coerce.number().int().min(1).max(20).default(5),
  types: z.array(cardTypeSchema).min(1).default(['mc', 'blank']),
});

// GET /api/decks —— 卡组列表，带卡片数与到期数
decksRouter.get(
  '/',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const decks = await prisma.deck.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      include: { _count: { select: { cards: true } } },
    });

    const dueCounts = await prisma.card.groupBy({
      by: ['deckId'],
      where: { deckId: { in: decks.map((d) => d.id) }, dueAt: { lte: new Date() } },
      _count: { _all: true },
    });
    const dueMap = new Map(dueCounts.map((row) => [row.deckId, row._count._all]));

    res.json({
      decks: decks.map((deck) => ({
        id: deck.id,
        title: deck.title,
        cardCount: deck._count.cards,
        dueCount: dueMap.get(deck.id) ?? 0,
        createdAt: deck.createdAt,
        updatedAt: deck.updatedAt,
      })),
    });
  }),
);

function cleanDirectCards(input: z.infer<typeof directCardsSchema>): DraftCard[] {
  const cards = input
    .map((card) => sanitizeCard(card))
    .filter((card): card is DraftCard => card !== null);
  if (cards.length === 0) throw new ApiError(422, 'CARDS_INVALID', '选中的卡没有合法题目，请检查后重试');
  return cards;
}

// POST /api/decks —— 传 cards 直接建卡组存预览卡；传 sourceText 则走 AI 出题（一次事务落库）
decksRouter.post(
  '/',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const input = createSchema.parse(req.body);

    if (input.cards) {
      const cards = cleanDirectCards(input.cards);
      const sourceText = input.sourceText || cards.map((c) => `${c.prompt} ${c.answer}`).join('\n');
      const created = await prisma.deck.create({
        data: { userId, title: input.title, sourceText },
      });
      await prisma.card.createMany({ data: cards.map((card) => toCardRow(card, created.id)) });
      const deck = await prisma.deck.findUniqueOrThrow({
        where: { id: created.id },
        include: { cards: { orderBy: { createdAt: 'asc' } } },
      });
      res.status(201).json({
        deck: deckToJson(deck, deck.cards.map(cardToJson)),
        meta: { provider: 'direct', durationMs: 0 },
      });
      return;
    }

    const generated = await generateCards({
      sourceText: input.sourceText,
      count: input.count,
      types: input.types as CardType[],
    });

    if (generated.cards.length === 0) {
      throw new ApiError(422, 'GENERATION_FAILED', '没有生成出题目，请换一段文本再试');
    }

    const deck = await prisma.$transaction(async (tx) => {
      const created = await tx.deck.create({
        data: { userId, title: input.title, sourceText: input.sourceText },
      });
      await tx.card.createMany({
        data: generated.cards.map((card) => toCardRow(card, created.id)),
      });
      return tx.deck.findUniqueOrThrow({
        where: { id: created.id },
        include: { cards: { orderBy: { createdAt: 'asc' } } },
      });
    });

    res.status(201).json({
      deck: deckToJson(deck, deck.cards.map(cardToJson)),
      meta: { provider: generated.provider, durationMs: generated.durationMs },
    });
  }),
);

// GET /api/decks/:id?kpId=xxx —— 支持按知识点过滤卡片（不传 kpId 返回整副卡组，原行为不变）
decksRouter.get(
  '/:id',
  wrap(async (req, res) => {
    const deck = await prisma.deck.findFirst({
      where: { id: req.params.id, userId: currentUserId(req) },
      include: { cards: { orderBy: { createdAt: 'asc' } } },
    });
    if (!deck) throw new ApiError(404, 'DECK_NOT_FOUND', '卡组不存在或无权访问');

    const kpId = typeof req.query.kpId === 'string' && req.query.kpId.length > 0 ? req.query.kpId : null;
    const filtered = kpId
      ? deck.cards.filter((card) => parseStringArray(card.kpIds).includes(kpId))
      : deck.cards;

    res.json({ deck: deckToJson(deck, filtered.map(cardToJson)) });
  }),
);

// DELETE /api/decks/:id
decksRouter.delete(
  '/:id',
  wrap(async (req, res) => {
    const result = await prisma.deck.deleteMany({
      where: { id: req.params.id, userId: currentUserId(req) },
    });
    if (result.count === 0) throw new ApiError(404, 'DECK_NOT_FOUND', '卡组不存在或无权访问');
    res.status(204).send();
  }),
);

// POST /api/decks/:id/cards —— 把拍照页已预览并勾选的卡直接写进指定卡组，不再让 AI 重新出题
decksRouter.post(
  '/:id/cards',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const input = z.object({ cards: directCardsSchema }).parse(req.body);
    const deck = await prisma.deck.findFirst({ where: { id: req.params.id, userId } });
    if (!deck) throw new ApiError(404, 'DECK_NOT_FOUND', '卡组不存在或无权访问');

    const cards = cleanDirectCards(input.cards);
    await prisma.card.createMany({ data: cards.map((card) => toCardRow(card, deck.id)) });
    const all = await prisma.card.findMany({
      where: { deckId: deck.id },
      orderBy: { createdAt: 'asc' },
    });

    res.status(201).json({ deck: deckToJson(deck, all.map(cardToJson)), added: cards.length });
  }),
);

// POST /api/decks/:id/generate —— 对已有卡组追加题目
decksRouter.post(
  '/:id/generate',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const input = generateSchema.parse(req.body);

    const deck = await prisma.deck.findFirst({ where: { id: req.params.id, userId } });
    if (!deck) throw new ApiError(404, 'DECK_NOT_FOUND', '卡组不存在或无权访问');

    const generated = await generateCards({
      sourceText: deck.sourceText,
      count: input.count,
      types: input.types as CardType[],
    });
    if (generated.cards.length === 0) {
      throw new ApiError(422, 'GENERATION_FAILED', '没有生成出题目，请稍后重试');
    }

    await prisma.card.createMany({
      data: generated.cards.map((card) => toCardRow(card, deck.id)),
    });
    const cards = await prisma.card.findMany({
      where: { deckId: deck.id },
      orderBy: { createdAt: 'asc' },
    });

    res.status(201).json({
      cards: cards.map(cardToJson),
      meta: { provider: generated.provider, durationMs: generated.durationMs },
    });
  }),
);

function toCardRow(card: DraftCard, deckId: string) {
  return {
    deckId,
    type: card.type,
    prompt: card.prompt,
    options: card.type === 'mc' ? JSON.stringify(card.options) : null,
    answer: card.answer,
    explanation: card.explanation,
    dueAt: new Date(),
  };
}

export function cardToJson(card: {
  id: string;
  type: string;
  prompt: string;
  options: string | null;
  answer: string;
  explanation: string | null;
  dueAt: Date;
  intervalDays: number;
  repetitions: number;
  easiness: number;
  kpIds?: string;
}) {
  return {
    id: card.id,
    type: card.type as CardType,
    prompt: card.prompt,
    options: card.options ? (JSON.parse(card.options) as string[]) : [],
    answer: card.answer,
    explanation: card.explanation ?? '',
    dueAt: card.dueAt,
    intervalDays: card.intervalDays,
    repetitions: card.repetitions,
    easiness: card.easiness,
    kpIds: parseStringArray(card.kpIds),
  };
}

export function deckToJson(
  deck: { id: string; title: string; createdAt: Date; updatedAt: Date },
  cards: ReturnType<typeof cardToJson>[],
) {
  return {
    id: deck.id,
    title: deck.title,
    createdAt: deck.createdAt,
    updatedAt: deck.updatedAt,
    cardCount: cards.length,
    dueCount: cards.filter((c) => new Date(c.dueAt).getTime() <= Date.now()).length,
    cards,
  };
}
