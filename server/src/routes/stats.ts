import { Router } from 'express';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { wrap } from '../middleware/error';

export const statsRouter = Router();
statsRouter.use(requireAuth);

// GET /api/stats —— 首页统计与报告 Evaluation 用的原始数据
statsRouter.get(
  '/',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);

    const [deckCount, cardCount, dueCount, attemptAgg, weekAnswers, wrongOpen] = await Promise.all([
      prisma.deck.count({ where: { userId } }),
      prisma.card.count({ where: { deck: { userId } } }),
      prisma.card.count({ where: { deck: { userId }, dueAt: { lte: now } } }),
      prisma.attempt.aggregate({
        where: { userId },
        _count: { _all: true },
        _sum: { score: true, total: true },
      }),
      prisma.answer.findMany({
        where: { attempt: { userId }, createdAt: { gte: weekAgo } },
        select: { isCorrect: true, createdAt: true },
      }),
      prisma.wrongItem.count({ where: { userId, resolved: false } }),
    ]);

    const answeredTotal = attemptAgg._sum.total ?? 0;
    const answeredCorrect = attemptAgg._sum.score ?? 0;

    // 最近 7 天按天聚合，前端直接画柱状图
    const daily = buildDailySeries(weekAnswers, now);

    res.json({
      decks: deckCount,
      cards: cardCount,
      dueToday: dueCount,
      attempts: attemptAgg._count._all,
      accuracy: answeredTotal === 0 ? 0 : Math.round((answeredCorrect / answeredTotal) * 100),
      openWrongItems: wrongOpen,
      last7Days: daily,
    });
  }),
);

function buildDailySeries(
  answers: { isCorrect: boolean; createdAt: Date }[],
  now: Date,
): { date: string; answered: number; correct: number }[] {
  const series: { date: string; answered: number; correct: number }[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(now.getTime() - offset * 24 * 60 * 60 * 1000);
    const key = toDateKey(day);
    const bucket = answers.filter((a) => toDateKey(a.createdAt) === key);
    series.push({
      date: key,
      answered: bucket.length,
      correct: bucket.filter((a) => a.isCorrect).length,
    });
  }
  return series;
}

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}
