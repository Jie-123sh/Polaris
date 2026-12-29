import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';
import { cardToJson } from './decks';

export const cardsRouter = Router();
cardsRouter.use(requireAuth);

const patchSchema = z.object({
  prompt: z.string().trim().min(4, '题干至少 4 个字符').optional(),
  options: z.array(z.string().trim().min(1)).min(2, '选择题至少 2 个选项').optional(),
  answer: z.string().trim().min(1, '答案不能为空').optional(),
  explanation: z.string().trim().max(1000).optional(),
});

// PATCH /api/cards/:id —— AI 出的题允许人工修正
cardsRouter.patch(
  '/:id',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const input = patchSchema.parse(req.body);

    const owned = await prisma.card.findFirst({
      where: { id: req.params.id, deck: { userId } },
    });
    if (!owned) throw new ApiError(404, 'CARD_NOT_FOUND', '题目不存在或无权访问');

    const updated = await prisma.card.update({
      where: { id: owned.id },
      data: {
        prompt: input.prompt,
        answer: input.answer,
        explanation: input.explanation,
        options: input.options ? JSON.stringify(input.options) : undefined,
        // 人工改过题目后旧的另一语言缓存作废
        altPrompt: null,
        altOptions: null,
        altAnswer: null,
        altExplanation: null,
      },
    });
    res.json({ card: cardToJson(updated) });
  }),
);

// DELETE /api/cards/:id
cardsRouter.delete(
  '/:id',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const owned = await prisma.card.findFirst({
      where: { id: req.params.id, deck: { userId } },
    });
    if (!owned) throw new ApiError(404, 'CARD_NOT_FOUND', '题目不存在或无权访问');

    await prisma.card.delete({ where: { id: owned.id } });
    res.status(204).send();
  }),
);
