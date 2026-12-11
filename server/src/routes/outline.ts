import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';
import { generateOutline } from '../services/ai/outline';

export const outlineRouter = Router();
outlineRouter.use(requireAuth);

// 提纲是库里的一等公民，不再必须依附卡组：
// 贴一段材料能直接归纳，也可以拿已有卡组的原文重做一遍
const bodySchema = z
  .object({
    text: z.string().trim().min(50, '文本至少 50 个字符').max(20000, '文本最多 20000 字符').optional(),
    title: z.string().trim().max(60).optional(),
    deckId: z.string().min(1).optional(),
  })
  .refine((value) => Boolean(value.text) !== Boolean(value.deckId), {
    message: 'text 与 deckId 只能给一个',
  });

// POST /api/outline —— 把一段材料归纳成「章节 → 要点」
outlineRouter.post(
  '/',
  wrap(async (req, res) => {
    const input = bodySchema.parse(req.body);
    const userId = currentUserId(req);

    let sourceText = input.text ?? '';
    let sourceTitle = input.title ?? '';

    if (input.deckId) {
      const deck = await prisma.deck.findFirst({
        where: { id: input.deckId, userId },
        select: { title: true, sourceText: true },
      });
      if (!deck) throw new ApiError(404, 'DECK_NOT_FOUND', '卡组不存在或无权访问');
      sourceText = deck.sourceText;
      sourceTitle = sourceTitle || deck.title;
    }

    if (!sourceTitle) {
      const firstLine = sourceText.split('\n').find((line) => line.trim().length > 0) ?? '未命名提纲';
      sourceTitle = firstLine.replace(/^#{1,6}\s*/, '').trim().slice(0, 30) || '未命名提纲';
    }

    const outline = await generateOutline(sourceTitle, sourceText);
    res.json(outline);
  }),
);
