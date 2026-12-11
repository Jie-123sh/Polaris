import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';
import { generateOutline } from '../services/ai/outline';

export const outlineRouter = Router();
outlineRouter.use(requireAuth);

const bodySchema = z.object({ deckId: z.string().min(1) });

// POST /api/outline —— 基于卡组原文生成复习提纲
outlineRouter.post(
  '/',
  wrap(async (req, res) => {
    const { deckId } = bodySchema.parse(req.body);

    const deck = await prisma.deck.findFirst({
      where: { id: deckId, userId: currentUserId(req) },
    });
    if (!deck) throw new ApiError(404, 'DECK_NOT_FOUND', '卡组不存在或无权访问');

    const outline = await generateOutline(deck.title, deck.sourceText);
    res.json(outline);
  }),
);
