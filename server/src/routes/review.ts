import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { wrap } from '../middleware/error';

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
