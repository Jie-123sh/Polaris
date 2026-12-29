import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { currentUserId, requireAuth } from '../middleware/auth';
import { ApiError, wrap } from '../middleware/error';
import { parseLocale } from '../services/ai/locale';
import { createPlanForUser, getOrCreatePlanForUser, loadSerializedPlan } from '../services/learner/engine';

export const planRouter = Router();
planRouter.use(requireAuth);

const querySchema = z.object({
  days: z.coerce.number().int().min(1).max(14).default(7),
  dailyMinutes: z.coerce.number().int().min(15).max(180).default(40),
  refresh: z.enum(['true', 'false']).optional().default('false'),
  locale: z.enum(['zh', 'en']).optional(),
});

const generateSchema = z.object({
  dailyMinutes: z.coerce.number().int().min(15, '每天最少 15 分钟').max(180, '每天最多 180 分钟').default(40),
  days: z.coerce.number().int().min(1).max(14, '计划最多覆盖 14 天').default(7),
  targetDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'targetDate 格式应为 YYYY-MM-DD')
    .optional(),
  locale: z.enum(['zh', 'en']).optional(),
});

// GET /api/plan —— 读取当前专属复习计划（第一次访问自动生成，支持 ?dailyMinutes=&days=&refresh=true）
planRouter.get(
  '/',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const q = querySchema.parse(req.query);
    const result = await getOrCreatePlanForUser(
      userId,
      { dailyMinutes: q.dailyMinutes, days: q.days, locale: parseLocale(q.locale) },
      q.refresh === 'true',
    );
    res.json(result);
  }),
);

// POST /api/plan/generate —— 按每天可用分钟数、天数与目标日期重新生成专属计划
planRouter.post(
  '/generate',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const input = generateSchema.parse(req.body);
    const targetDate = input.targetDate ? new Date(`${input.targetDate}T23:59:59`) : null;
    if (targetDate && Number.isNaN(targetDate.getTime())) {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'targetDate 不是有效日期' } });
      return;
    }
    const result = await createPlanForUser(userId, {
      dailyMinutes: input.dailyMinutes,
      days: input.days,
      targetDate,
      locale: parseLocale(input.locale),
    });
    res.status(201).json(result);
  }),
);

// POST /api/plan/items/:itemId/skip —— 跳过计划里的某项任务：顺延到明天；最后一天跳过也顺延显示在额外顺延日，不静默丢失
planRouter.post(
  '/items/:itemId/skip',
  wrap(async (req, res) => {
    const userId = currentUserId(req);
    const item = await prisma.planItem.findFirst({
      where: { id: req.params.itemId, plan: { userId } },
      include: { plan: { select: { id: true, horizonDays: true, dailyMinutes: true } } },
    });
    if (!item) throw new ApiError(404, 'PLAN_ITEM_NOT_FOUND', '计划任务不存在或无权访问');

    const nextDay = item.dayIndex + 1;
    await prisma.planItem.update({
      where: { id: item.id },
      data: { dayIndex: nextDay },
    });

    // 直接序列化原计划，保留本次顺延调整（不因其他跳过补测标记而重建计划导致任务 ID 失效）
    const plan = await loadSerializedPlan(item.plan.id, userId, parseLocale(req.body?.locale));
    res.json({ ok: true, itemId: item.id, dayIndex: nextDay, plan });
  }),
);
