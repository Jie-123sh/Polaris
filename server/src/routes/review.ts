import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';

export const reviewRouter = Router();
reviewRouter.use(requireAuth);

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  deckId: z.string().min(1).optional(),
});

// GET /api/review/queue —— 跨卡组的到期题，按到期时间升序
reviewRouter.get(
  '/queue',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const { limit, deckId } = querySchema.parse(req.query);

    const cards = await prisma.card.findMany({
      where: {
        dueAt: { lte: new Date() },
        deck: deckId ? { id: deckId, userId } : { userId },
      },
      include: { deck: { select: { id: true, title: true } } },
      orderBy: { dueAt: 'asc' },
      take: limit,
    });

    res.json({
      total: cards.length,
      cards: cards.map((card) => ({
        id: card.id,
        deckId: card.deckId,
        deckTitle: card.deck.title,
        type: card.type,
        prompt: card.prompt,
        options: card.options ? (JSON.parse(card.options) as string[]) : [],
        answer: card.answer,
        explanation: card.explanation ?? '',
        dueAt: card.dueAt,
      })),
    });
  }),
);

const skipSchema = z.object({
  cardId: z.string().min(1),
  restoreDueAt: z.string().max(64).optional(),
});

// POST /api/review/skip —— 复习队列跳过：顺延到明天 00:01（Anki Bury 思路）；传 restoreDueAt 可撤销恢复原到期时间
reviewRouter.post(
  '/skip',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const { cardId, restoreDueAt } = skipSchema.parse(req.body);

    const card = await prisma.card.findFirst({
      where: { id: cardId, deck: { userId } },
      select: { id: true },
    });
    if (!card) throw new ApiError(404, 'CARD_NOT_FOUND', '题目不存在或无权访问');

    const now = new Date();
    let dueDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 1, 0, 0);
    if (restoreDueAt) {
      const parsed = new Date(restoreDueAt);
      if (Number.isNaN(parsed.getTime())) throw new ApiError(400, 'INVALID_DATE', '恢复日期格式不正确');
      dueDate = parsed;
    }
    const updated = await prisma.card.update({
      where: { id: card.id },
      data: { dueAt: dueDate },
      select: { dueAt: true },
    });

    res.json({ ok: true, dueAt: updated.dueAt });
  }),
);
