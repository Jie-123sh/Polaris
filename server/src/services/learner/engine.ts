// 学习状态引擎的数据库编排层：把纯函数（BKT / planner / 关键词匹配）与 Prisma 事务接起来

import type { Prisma } from '@prisma/client';
import { prisma } from '../../db';
import { qualityFromAnswer, scheduleReview } from '../../lib/srs';
import {
  type ErrorType,
  BKT_DEFAULT_PARAMS,
  assessMastery,
  classifyError,
  ERROR_TYPE_LABEL,
  paramsForCard,
  updateMastery,
} from './bkt';
import { buildStudyPlan, type PlanKpInput, type PlanTaskType } from './planner';
import { ensureKpsForUser, parseStringArray } from './kc';

const DAY_MS = 86_400_000;

export interface GradedForKp {
  cardId: string;
  type: string;
  optionCount: number;
  isCorrect: boolean;
  usedExplanation: boolean;
  given: string;
}

export interface KpAttemptSummary {
  kpId: string;
  name: string;
  before: number;
  after: number;
  delta: number;
  masteryScore: number;
  level: string;
}

interface MutableKpState {
  pMastery: number;
  attempts: number;
  correct: number;
  consecutiveCorrect: number;
  lastErrorType: string | null;
  lastPracticedAt: Date | null;
  nextReviewAt: Date | null;
}

/**
 * 在交卷事务内调用：把本次作答按卡片关联的 kpIds 递推 BKT 掌握度，
 * 同时复用 SM-2 计算知识点级下次复习时间、记录错因，并回写 KpMastery 与 Answer.errorType。
 */
export async function applyAttemptKpUpdates(
  tx: Prisma.TransactionClient,
  input: { userId: string; graded: GradedForKp[]; cardKpIds: string[][]; now: Date },
): Promise<{ kpUpdates: KpAttemptSummary[]; errorTypes: (ErrorType | null)[] }> {
  const allIds = [...new Set(input.cardKpIds.flat())];
  const errorTypes: (ErrorType | null)[] = input.graded.map(() => null);
  if (allIds.length === 0) return { kpUpdates: [], errorTypes };

  const [kps, existing] = await Promise.all([
    tx.knowledgePoint.findMany({ where: { id: { in: allIds }, userId: input.userId } }),
    tx.kpMastery.findMany({ where: { userId: input.userId, knowledgePointId: { in: allIds } } }),
  ]);
  if (kps.length === 0) return { kpUpdates: [], errorTypes };

  const kpName = new Map(kps.map((k) => [k.id, k.name]));
  const beforeMap = new Map<string, number>();
  const stateMap = new Map<string, MutableKpState>();
  for (const row of existing) {
    stateMap.set(row.knowledgePointId, {
      pMastery: row.pMastery,
      attempts: row.attempts,
      correct: row.correct,
      consecutiveCorrect: row.consecutiveCorrect,
      lastErrorType: row.lastErrorType,
      lastPracticedAt: row.lastPracticedAt,
      nextReviewAt: row.nextReviewAt,
    });
  }
  for (const id of allIds) {
    const cur = stateMap.get(id);
    if (cur) beforeMap.set(id, cur.pMastery);
  }

  for (let i = 0; i < input.graded.length; i += 1) {
    const item = input.graded[i]!;
    const kpIds = input.cardKpIds[i] ?? [];
    let firstErr: ErrorType | null = null;

    for (const kpId of kpIds) {
      if (!kpName.has(kpId)) continue;
      const prev = stateMap.get(kpId) ?? {
        pMastery: BKT_DEFAULT_PARAMS.prior,
        attempts: 0,
        correct: 0,
        consecutiveCorrect: 0,
        lastErrorType: null,
        lastPracticedAt: null,
        nextReviewAt: null,
      };
      if (!beforeMap.has(kpId)) beforeMap.set(kpId, prev.pMastery);

      const daysSinceLast =
        prev.lastPracticedAt !== null
          ? Math.floor((input.now.getTime() - prev.lastPracticedAt.getTime()) / DAY_MS)
          : null;

      const errorType = item.isCorrect
        ? null
        : classifyError({
            prevAttempts: prev.attempts,
            prevConsecutiveCorrect: prev.consecutiveCorrect,
            daysSinceLastPractice: daysSinceLast,
            usedExplanation: item.usedExplanation,
            givenEmpty: item.given.trim().length === 0,
          });
      if (!firstErr) firstErr = errorType;

      const nextP = updateMastery(
        prev.pMastery,
        item.isCorrect,
        paramsForCard(item.type, item.optionCount),
      );
      const consecutiveCorrect = item.isCorrect ? prev.consecutiveCorrect + 1 : 0;
      const prevInterval =
        prev.nextReviewAt && prev.lastPracticedAt
          ? Math.max(1, Math.round((prev.nextReviewAt.getTime() - prev.lastPracticedAt.getTime()) / DAY_MS))
          : 0;
      const srs = scheduleReview(
        { easiness: 2.5, intervalDays: prevInterval, repetitions: isCorrectRepetitions(consecutiveCorrect, item.isCorrect) },
        qualityFromAnswer(item.isCorrect, item.usedExplanation),
        input.now,
      );

      stateMap.set(kpId, {
        pMastery: nextP,
        attempts: prev.attempts + 1,
        correct: prev.correct + (item.isCorrect ? 1 : 0),
        consecutiveCorrect,
        lastErrorType: errorType ?? prev.lastErrorType,
        lastPracticedAt: input.now,
        nextReviewAt: srs.dueAt,
      });
    }
    errorTypes[i] = firstErr;
  }

  const touchedIds: string[] = [];
  for (const id of allIds) {
    if (!stateMap.has(id)) continue;
    touchedIds.push(id);
    const s = stateMap.get(id)!;
    await tx.kpMastery.upsert({
      where: { userId_knowledgePointId: { userId: input.userId, knowledgePointId: id } },
      create: {
        userId: input.userId,
        knowledgePointId: id,
        pMastery: s.pMastery,
        attempts: s.attempts,
        correct: s.correct,
        consecutiveCorrect: s.consecutiveCorrect,
        lastErrorType: s.lastErrorType,
        lastPracticedAt: s.lastPracticedAt,
        nextReviewAt: s.nextReviewAt,
      },
      update: {
        pMastery: s.pMastery,
        attempts: s.attempts,
        correct: s.correct,
        consecutiveCorrect: s.consecutiveCorrect,
        lastErrorType: s.lastErrorType,
        lastPracticedAt: s.lastPracticedAt,
        nextReviewAt: s.nextReviewAt,
      },
    });
  }

  const kpUpdates: KpAttemptSummary[] = touchedIds.map((id) => {
    const s = stateMap.get(id)!;
    const before = beforeMap.get(id) ?? BKT_DEFAULT_PARAMS.prior;
    const assess = assessMastery(s.pMastery, s.attempts);
    return {
      kpId: id,
      name: kpName.get(id) ?? '',
      before: round4(before),
      after: assess.pMastery,
      delta: round4(s.pMastery - before),
      masteryScore: assess.masteryScore,
      level: assess.level,
    };
  });

  return { kpUpdates, errorTypes };
}

/** 汇总用户全部知识点的学习状态画像（供 GET /api/library/focus 的 profile 字段使用） */
export async function buildLearnerProfile(userId: string) {
  const kps = await prisma.knowledgePoint.findMany({
    where: { userId },
    include: { document: { select: { title: true } } },
    orderBy: [{ orderIndex: 'asc' }, { id: 'asc' }],
  });
  if (kps.length === 0) {
    return {
      kpCount: 0,
      overallMastery: 0,
      testedMastery: null,
      distribution: { mastered: 0, consolidating: 0, weak: 0, untested: 0 },
      weakKps: [],
    };
  }

  const masteryRows = await prisma.kpMastery.findMany({ where: { userId } });
  const mMap = new Map(masteryRows.map((m) => [m.knowledgePointId, m]));

  const distribution = { mastered: 0, consolidating: 0, weak: 0, untested: 0 };
  let sumAll = 0;
  let sumTested = 0;
  let testedCount = 0;
  const weakList: {
    id: string;
    name: string;
    documentId: string;
    documentTitle: string;
    pMastery: number;
    masteryScore: number;
    level: string;
    attempts: number;
    lastErrorType: string | null;
    lastErrorLabel: string | null;
    nextReviewAt: Date | null;
  }[] = [];

  for (const kp of kps) {
    const m = mMap.get(kp.id);
    const assess = assessMastery(m?.pMastery ?? BKT_DEFAULT_PARAMS.prior, m?.attempts ?? 0);
    distribution[assess.level] += 1;
    sumAll += assess.pMastery;
    if ((m?.attempts ?? 0) > 0) {
      sumTested += m!.pMastery;
      testedCount += 1;
    }
    if ((m?.attempts ?? 0) > 0 && (assess.level === 'weak' || assess.level === 'consolidating')) {
      weakList.push({
        id: kp.id,
        name: kp.name,
        documentId: kp.documentId,
        documentTitle: kp.document.title,
        pMastery: assess.pMastery,
        masteryScore: assess.masteryScore,
        level: assess.level,
        attempts: m!.attempts,
        lastErrorType: m!.lastErrorType,
        lastErrorLabel: m!.lastErrorType ? ERROR_TYPE_LABEL[m!.lastErrorType as ErrorType] ?? null : null,
        nextReviewAt: m!.nextReviewAt,
      });
    }
  }

  weakList.sort((a, b) => a.pMastery - b.pMastery || b.attempts - a.attempts);

  return {
    kpCount: kps.length,
    overallMastery: Math.round((sumAll / kps.length) * 100),
    testedMastery: testedCount > 0 ? Math.round((sumTested / testedCount) * 100) : null,
    distribution,
    weakKps: weakList.slice(0, 6),
  };
}

export interface PlanGenerateParams {
  dailyMinutes: number;
  days: number;
  targetDate?: Date | null;
  locale?: 'zh' | 'en';
}

/** 为用户生成并落库一份专属复习计划（先确保提纲的知识点已经抽出来，冷启动也能出摸底计划） */
export async function createPlanForUser(userId: string, params: PlanGenerateParams) {
  await ensureKpsForUser(userId);

  const [kps, masteryRows] = await Promise.all([
    prisma.knowledgePoint.findMany({
      where: { userId },
      include: { document: { select: { title: true } } },
      orderBy: [{ documentId: 'asc' }, { orderIndex: 'asc' }],
    }),
    prisma.kpMastery.findMany({ where: { userId } }),
  ]);
  const mMap = new Map(masteryRows.map((m) => [m.knowledgePointId, m]));

  const planInput: PlanKpInput[] = kps.map((kp) => {
    const m = mMap.get(kp.id);
    return {
      id: kp.id,
      name: kp.name,
      documentId: kp.documentId,
      documentTitle: kp.document.title,
      orderIndex: kp.orderIndex,
      pMastery: m?.pMastery ?? BKT_DEFAULT_PARAMS.prior,
      attempts: m?.attempts ?? 0,
      lastErrorType: m?.lastErrorType ?? null,
      nextReviewAt: m?.nextReviewAt ?? null,
      prerequisites: parseStringArray(kp.prerequisites),
      skippedCount: m?.skippedCount ?? 0,
    };
  });

  const result = buildStudyPlan(planInput, { dailyMinutes: params.dailyMinutes, days: params.days });

  const plan = await prisma.studyPlan.create({
    data: {
      userId,
      dailyMinutes: result.dailyMinutes,
      horizonDays: result.days,
      targetDate: params.targetDate ?? null,
      items: {
        create: result.items.map((item) => ({
          knowledgePointId: item.knowledgePointId,
          dayIndex: item.dayIndex,
          type: item.type,
          title: item.title,
          reason: item.reason,
          estMinutes: item.estMinutes,
          targetMastery: item.targetMastery,
          sortOrder: item.sortOrder,
        })),
      },
    },
  });

  return loadSerializedPlan(plan.id, userId, params.locale ?? 'zh');
}

/** 读取最新计划；若用户还没生成过则按默认参数自动生成一份 */
export async function getOrCreatePlanForUser(userId: string, params: PlanGenerateParams, forceRefresh = false) {
  if (!forceRefresh) {
    const latest = await prisma.studyPlan.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    const pendingSkip = await prisma.kpMastery.findFirst({
      where: { userId, skippedCount: { gt: 0 } },
      select: { id: true },
    });
    if (latest && !pendingSkip) return loadSerializedPlan(latest.id, userId, params.locale ?? 'zh');
    if (latest && pendingSkip) {
      // 有新登记的跳过题：保持原计划预算/天数重排一次优先补测，并重置跳过计数避免反复重排
      const fresh = await createPlanForUser(userId, {
        dailyMinutes: latest.dailyMinutes,
        days: latest.horizonDays,
        locale: params.locale,
      });
      await prisma.kpMastery.updateMany({
        where: { userId, skippedCount: { gt: 0 } },
        data: { skippedCount: 0 },
      });
      return fresh;
    }
  }
  return createPlanForUser(userId, params);
}

const TYPE_LABEL: Record<PlanTaskType, string> = {
  review: '间隔复习',
  relearn: '重看+专项练',
  practice: '专项巩固',
  diagnose: '摸底测试',
};

const EN_TYPE_LABEL: Record<PlanTaskType, string> = {
  review: 'Spaced Review',
  relearn: 'Relearn + Practice',
  practice: 'Targeted Practice',
  diagnose: 'Diagnostic Test',
};

function localizePlanItem(
  type: PlanTaskType,
  kpName: string,
  origTitle: string,
  origReason: string,
  en: boolean,
): { title: string; reason: string } {
  if (!en) return { title: origTitle, reason: origReason };
  const titleByType: Record<PlanTaskType, string> = {
    review: `Spaced review: ${kpName}`,
    relearn: `Review & targeted practice: ${kpName}`,
    practice: `Targeted practice: ${kpName}`,
    diagnose: `Diagnostic quiz: ${kpName}`,
  };
  const reasonByType: Record<PlanTaskType, string> = {
    review: 'Scheduled spaced review to keep this knowledge point fresh',
    relearn: 'Mastery is still low — revisit the material and practice this point',
    practice: 'Below the mastery target — reinforce this point with targeted questions',
    diagnose: 'Not tested yet — a few questions will establish your baseline',
  };
  return { title: titleByType[type] ?? origTitle, reason: reasonByType[type] ?? origReason };
}

export async function loadSerializedPlan(planId: string, userId: string, locale: 'zh' | 'en' = 'zh') {
  const en = locale === 'en';
  const plan = await prisma.studyPlan.findFirstOrThrow({
    where: { id: planId, userId },
    include: {
      items: {
        orderBy: [{ dayIndex: 'asc' }, { sortOrder: 'asc' }],
        include: {
          knowledgePoint: {
            include: { document: { select: { id: true, title: true, deckId: true } } },
          },
        },
      },
    },
  });

  const now = new Date();
  const deckIds = [
    ...new Set(
      plan.items
        .map((it) => it.knowledgePoint.document.deckId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const cards = deckIds.length
    ? await prisma.card.findMany({
        where: { deckId: { in: deckIds } },
        select: { id: true, deckId: true, kpIds: true, dueAt: true },
      })
    : [];
  const kpIdByKp = new Map<string, string[]>();
  for (const card of cards) {
    for (const kpId of parseStringArray(card.kpIds)) {
      const list = kpIdByKp.get(kpId) ?? [];
      list.push(card.id);
      kpIdByKp.set(kpId, list);
    }
  }
  const cardDue = new Map(cards.map((c) => [c.id, c.dueAt.getTime()]));

  const baseDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  // 若最后一天的任务又被跳过顺延，自动把顺延日也包含进返回天数里，保证任务不静默丢失
  const totalDays = Math.max(
    plan.horizonDays,
    ...plan.items.map((it) => it.dayIndex + 1),
  );
  const days = Array.from({ length: totalDays }, (_, dayIndex) => {
    const items = plan.items
      .filter((it) => it.dayIndex === dayIndex)
      .map((it) => {
        const doc = it.knowledgePoint.document;
        const candidateIds = (kpIdByKp.get(it.knowledgePointId) ?? [])
          .slice()
          .sort((a, b) => (cardDue.get(a) ?? 0) - (cardDue.get(b) ?? 0))
          .slice(0, 6);
        return {
          id: it.id,
          knowledgePointId: it.knowledgePointId,
          kpName: it.knowledgePoint.name,
          sectionHeading: it.knowledgePoint.sectionHeading,
          documentId: doc.id,
          documentTitle: doc.title,
          deckId: doc.deckId,
          cardIds: candidateIds,
          type: it.type,
          typeLabel: en
            ? EN_TYPE_LABEL[it.type as PlanTaskType] ?? it.type
            : TYPE_LABEL[it.type as PlanTaskType] ?? it.type,
          title: localizePlanItem(it.type as PlanTaskType, it.knowledgePoint.name, it.title, it.reason, en).title,
          reason: localizePlanItem(it.type as PlanTaskType, it.knowledgePoint.name, it.title, it.reason, en).reason,
          estMinutes: it.estMinutes,
          targetMastery: it.targetMastery,
          completed: it.completed,
        };
      });
    return {
      dayIndex,
      date: new Date(baseDay + dayIndex * DAY_MS).toISOString().slice(0, 10),
      totalMinutes: items.reduce((s, i) => s + i.estMinutes, 0),
      items,
    };
  });

  const headline =
    plan.items.length === 0
      ? en
        ? 'All knowledge points look solid — freely spot-check or add new material today'
        : '当前知识点状态良好，今天可以自由抽查或补充新材料'
      : en
        ? `Next ${plan.horizonDays}-day plan: review due content first, then shore up ${new Set(plan.items.map((i) => i.knowledgePointId)).size} knowledge points by weakness`
        : `未来 ${plan.horizonDays} 天计划：优先复习到期内容，再按薄弱程度补 ${new Set(plan.items.map((i) => i.knowledgePointId)).size} 个知识点`;

  return {
    plan: {
      id: plan.id,
      dailyMinutes: plan.dailyMinutes,
      days: plan.horizonDays,
      targetDate: plan.targetDate,
      createdAt: plan.createdAt,
    },
    headline,
    days,
    summary: {
      totalTasks: plan.items.length,
      totalMinutes: plan.items.reduce((s, i) => s + i.estMinutes, 0),
      kpCount: plan.items.length > 0 ? new Set(plan.items.map((i) => i.knowledgePointId)).size : 0,
    },
  };
}

function isCorrectRepetitions(consecutiveCorrect: number, isCorrect: boolean): number {
  return isCorrect ? Math.max(0, consecutiveCorrect - 1) : 0;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
