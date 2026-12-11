import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { qualityFromAnswer, scheduleReview } from '../lib/srs';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';

export const attemptsRouter = Router();
attemptsRouter.use(requireAuth);

const submitSchema = z.object({
  deckId: z.string().min(1, '缺少 deckId'),
  answers: z
    .array(
      z.object({
        cardId: z.string().min(1),
        given: z.string().max(500).default(''),
        usedExplanation: z.boolean().default(false),
      }),
    )
    .min(1, '至少要交一道题'),
});

// POST /api/attempts —— 判分 + 更新遗忘曲线 + 记录错题，一个事务内完成
attemptsRouter.post(
  '/',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const input = submitSchema.parse(req.body);

    const deck = await prisma.deck.findFirst({ where: { id: input.deckId, userId } });
    if (!deck) throw new ApiError(404, 'DECK_NOT_FOUND', '卡组不存在或无权访问');

    const cardIds = input.answers.map((a) => a.cardId);
    const cards = await prisma.card.findMany({ where: { id: { in: cardIds }, deckId: deck.id } });
    if (cards.length !== new Set(cardIds).size) {
      throw new ApiError(400, 'CARD_MISMATCH', '提交的题目里含有不属于该卡组的条目');
    }

    const cardMap = new Map(cards.map((card) => [card.id, card]));
    const now = new Date();

    const graded = input.answers.map((item) => {
      const card = cardMap.get(item.cardId);
      if (!card) throw new ApiError(400, 'CARD_MISMATCH', '题目不存在');
      const isCorrect = compareAnswer(item.given, card.answer);
      const next = scheduleReview(card, qualityFromAnswer(isCorrect, item.usedExplanation), now);
      return { card, given: item.given, isCorrect, next };
    });

    const score = graded.filter((g) => g.isCorrect).length;

    const attempt = await prisma.$transaction(async (tx) => {
      for (const item of graded) {
        await tx.card.update({
          where: { id: item.card.id },
          data: {
            easiness: item.next.easiness,
            intervalDays: item.next.intervalDays,
            repetitions: item.next.repetitions,
            dueAt: item.next.dueAt,
            lastReviewedAt: now,
          },
        });
      }

      const created = await tx.attempt.create({
        data: { userId, deckId: deck.id, score, total: graded.length, finishedAt: now },
      });

      await tx.answer.createMany({
        data: graded.map((item) => ({
          attemptId: created.id,
          cardId: item.card.id,
          given: item.given,
          isCorrect: item.isCorrect,
        })),
      });

      for (const item of graded) {
        if (item.isCorrect) {
          await tx.wrongItem.updateMany({
            where: { userId, cardId: item.card.id, resolved: false },
            data: { resolved: true },
          });
        } else {
          await tx.wrongItem.upsert({
            where: { userId_cardId: { userId, cardId: item.card.id } },
            create: { userId, cardId: item.card.id, lastWrongAt: now },
            update: { wrongCount: { increment: 1 }, lastWrongAt: now, resolved: false },
          });
        }
      }

      return created;
    });

    res.status(201).json({
      attempt: {
        id: attempt.id,
        deckId: deck.id,
        score,
        total: graded.length,
        accuracy: graded.length === 0 ? 0 : Math.round((score / graded.length) * 100),
        finishedAt: attempt.finishedAt,
      },
      items: graded.map((item) => ({
        cardId: item.card.id,
        prompt: item.card.prompt,
        given: item.given,
        correct: item.isCorrect,
        answer: item.card.answer,
        explanation: item.card.explanation ?? '',
        nextDueAt: item.next.dueAt,
        intervalDays: item.next.intervalDays,
      })),
    });
  }),
);

/** 填空题宽松比对：忽略大小写、首尾空白、中英文标点和多余空格 */
export function compareAnswer(given: string, expected: string): boolean {
  return normalize(given) === normalize(expected);
}

function normalize(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\s]+/g, '')
    .replace(/[.,!?;:'"()\[\]{}，。！？；：、"'（）【】《》]/g, '');
}
