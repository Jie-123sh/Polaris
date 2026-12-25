import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { qualityFromAnswer, scheduleReview } from '../lib/srs';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';
import { applyAttemptKpUpdates } from '../services/learner/engine';
import { ensureKpsForDocument, parseStringArray } from '../services/learner/kc';

export const attemptsRouter = Router();
attemptsRouter.use(requireAuth);

const submitSchema = z
  .object({
    deckId: z.string().min(1, '缺少 deckId'),
    answers: z
      .array(
        z.object({
          cardId: z.string().min(1),
          given: z.string().max(500).default(''),
          usedExplanation: z.boolean().default(false),
        }),
      )
      .default([]),
    // 主动跳过的题：不判分、不进错题本、不改 BKT 概率，只登记对应知识点待补测
    skippedCardIds: z.array(z.string().min(1)).max(100).default([]),
  })
  .refine((v) => v.answers.length > 0 || v.skippedCardIds.length > 0, {
    message: '至少要交一道题或标记跳过',
    path: ['answers'],
  });

// POST /api/attempts —— 判分 + 更新遗忘曲线 + 记录错题，一个事务内完成
attemptsRouter.post(
  '/',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const input = submitSchema.parse(req.body);

    const deck = await prisma.deck.findFirst({ where: { id: input.deckId, userId } });
    if (!deck) throw new ApiError(404, 'DECK_NOT_FOUND', '卡组不存在或无权访问');

    const skippedOnlyIds = input.skippedCardIds.filter(
      (id) => !input.answers.some((a) => a.cardId === id),
    );
    const allCardIds = [...new Set([...input.answers.map((a) => a.cardId), ...skippedOnlyIds])];
    const cards = await prisma.card.findMany({ where: { id: { in: allCardIds }, deckId: deck.id } });
    if (cards.length !== allCardIds.length) {
      throw new ApiError(400, 'CARD_MISMATCH', '提交的题目里含有不属于该卡组的条目');
    }

    // 若卡片还没打知识点标签（例如直接走卡组入口追加的题），先借提纲的知识点补齐，失败不影响交卷主链路
    try {
      const linkedDoc = await prisma.document.findFirst({
        where: { deckId: deck.id, userId },
        select: { id: true },
      });
      if (linkedDoc) await ensureKpsForDocument(linkedDoc.id, userId);
    } catch (error) {
      console.warn('[learner] 交卷知识点准备跳过:', (error as Error).message);
    }
    const kpRows = await prisma.card.findMany({
      where: { id: { in: allCardIds } },
      select: { id: true, kpIds: true },
    });
    const kpIdsByCard = new Map(kpRows.map((r) => [r.id, parseStringArray(r.kpIds)]));
    const skippedKpIds = [
      ...new Set(
        cards
          .filter((c) => skippedOnlyIds.includes(c.id))
          .flatMap((c) => kpIdsByCard.get(c.id) ?? []),
      ),
    ];

    const cardMap = new Map(cards.map((card) => [card.id, card]));
    const now = new Date();

    const graded = input.answers.map((item) => {
      const card = cardMap.get(item.cardId);
      if (!card) throw new ApiError(400, 'CARD_MISMATCH', '题目不存在');
      const isCorrect = compareAnswer(item.given, card.answer);
      const next = scheduleReview(card, qualityFromAnswer(isCorrect, item.usedExplanation), now);
      return { card, given: item.given, usedExplanation: item.usedExplanation, isCorrect, next };
    });

    const score = graded.filter((g) => g.isCorrect).length;
    let kpUpdates: Awaited<ReturnType<typeof applyAttemptKpUpdates>>['kpUpdates'] = [];

    const attempt = await prisma.$transaction(async (tx) => {
      const kpResult = await applyAttemptKpUpdates(tx, {
        userId,
        now,
        cardKpIds: graded.map((item) => kpIdsByCard.get(item.card.id) ?? []),
        graded: graded.map((item) => ({
          cardId: item.card.id,
          type: item.card.type,
          optionCount: item.card.options ? (JSON.parse(item.card.options) as string[]).length : 0,
          isCorrect: item.isCorrect,
          usedExplanation: item.usedExplanation,
          given: item.given,
        })),
      });
      kpUpdates = kpResult.kpUpdates;

      // 登记跳过的知识点为「待补测」，下一次拉复习计划时自动优先排入补测任务
      for (const kpId of skippedKpIds) {
        await tx.kpMastery.upsert({
          where: { userId_knowledgePointId: { userId, knowledgePointId: kpId } },
          create: { userId, knowledgePointId: kpId, skippedCount: 1 },
          update: { skippedCount: { increment: 1 } },
        });
      }

      if (graded.length === 0) return null; // 全部跳过：只记录待补测，不生成 0 分答卷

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
        data: graded.map((item, idx) => ({
          attemptId: created.id,
          cardId: item.card.id,
          given: item.given,
          isCorrect: item.isCorrect,
          errorType: kpResult.errorTypes[idx] ?? null,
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
      attempt: attempt
        ? {
            id: attempt.id,
            deckId: attempt.deckId,
            score,
            total: graded.length,
            accuracy: graded.length === 0 ? 0 : Math.round((score / graded.length) * 100),
            finishedAt: attempt.finishedAt,
          }
        : null,
      skippedCount: skippedOnlyIds.length,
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
      kpUpdates,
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
