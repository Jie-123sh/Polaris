// 专属复习计划排程器（纯函数，不碰数据库、不调 AI）
// 输入：知识点掌握概率 + 先修关系 + 到期时间 + 用户每天可用分钟数
// 输出：未来 N 天排好序的任务清单。硬约束：
//   1. 每天任务总耗时不超过 dailyMinutes（装不下顺延到后续天）
//   2. 先修知识点未学过/未补过之前，依赖它的知识点不提前排进计划
//   3. 同一天同一个知识点最多一个任务；到期复习优先，其次薄弱重学、巩固、未摸底测试

export type PlanTaskType = 'relearn' | 'practice' | 'review' | 'diagnose';

export interface PlanKpInput {
  id: string;
  name: string;
  documentId: string;
  documentTitle: string;
  orderIndex: number;
  pMastery: number; // BKT 掌握概率 0–1
  attempts: number; // 累计作答次数
  lastErrorType: string | null;
  nextReviewAt: Date | null; // 知识点级下次复习时间
  prerequisites: string[]; // 先修知识点 id 列表
  skippedCount?: number; // 被跳过未判分的题数：>0 且未掌握时优先安排补测（不直接判错）
}

export interface PlanConfig {
  dailyMinutes: number; // 每天可投入分钟数（15–180）
  days: number; // 计划覆盖天数（1–14）
  now?: Date;
}

export interface PlannedTask {
  knowledgePointId: string;
  dayIndex: number; // 0 = 今天
  type: PlanTaskType;
  title: string;
  reason: string;
  estMinutes: number;
  targetMastery: number;
  priority: number;
  sortOrder: number;
}

export interface PlanResult {
  dailyMinutes: number;
  days: number;
  items: PlannedTask[];
  totalTasks: number;
  totalMinutes: number;
}

const DAY_MS = 86_400_000;
const TASK_MINUTES: Record<PlanTaskType, number> = {
  review: 8,
  relearn: 15,
  practice: 10,
  diagnose: 10,
};

export function buildStudyPlan(kps: PlanKpInput[], config: PlanConfig): PlanResult {
  const dailyMinutes = Math.min(180, Math.max(15, Math.round(config.dailyMinutes)));
  const days = Math.min(14, Math.max(1, Math.round(config.days)));
  const now = config.now ?? new Date();
  const todayStart = startOfDay(now).getTime();

  const byId = new Map<string, PlanKpInput>();
  for (const kp of kps) if (!byId.has(kp.id)) byId.set(kp.id, kp);
  const all = [...byId.values()].sort(
    (a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id),
  );

  // 模拟未来几天的状态演化，避免把同一个任务在 7 天里天天重复排
  const simMastery = new Map<string, number>(all.map((k) => [k.id, k.pMastery]));
  const simAttempts = new Map<string, number>(all.map((k) => [k.id, k.attempts]));
  const simNextReviewDay = new Map<string, number | null>();
  const prereqReady = new Set<string>(); // 今天及之前已安排过「学习类任务」的先修知识点
  const diagnosedOnce = new Set<string>(); // 本份计划里同一个未摸底知识点只安排一次摸底

  for (const kp of all) {
    if (kp.attempts > 0 && kp.pMastery >= 0.85) prereqReady.add(kp.id);
    if (kp.nextReviewAt) {
      const diff = Math.floor((startOfDay(kp.nextReviewAt).getTime() - todayStart) / DAY_MS);
      simNextReviewDay.set(kp.id, Math.max(0, diff));
    } else {
      simNextReviewDay.set(kp.id, null);
    }
  }

  const items: PlannedTask[] = [];

  for (let day = 0; day < days; day += 1) {
    let remaining = dailyMinutes;
    let sortOrder = 0;
    const readyNextDay = new Set<string>();

    // 当天候选：每个未毕业的知识点给出今天最该做的一件事（只取优先级最高的类型）
    const candidates: { kp: PlanKpInput; task: Omit<PlannedTask, 'sortOrder'> }[] = [];
    for (const kp of all) {
      const p = simMastery.get(kp.id) ?? kp.pMastery;
      const att = simAttempts.get(kp.id) ?? 0;
      const dueDay = simNextReviewDay.get(kp.id) ?? null;
      const isDue = att > 0 && dueDay !== null && dueDay <= day;

      // 被跳过的知识点优先补测：不直接算答错，但也不能靠只答简单题把掌握度刷虚高
      if ((kp.skippedCount ?? 0) > 0 && p < 0.95 && !diagnosedOnce.has(kp.id)) {
        const task = {
          ...makeTask(kp, 'diagnose', day, p, 0, 230),
          title: `优先补测：${kp.name}`,
          reason: `上次练习有 ${kp.skippedCount} 道题被跳过未判分，先出几道题把这块掌握情况测清楚`,
        };
        candidates.push({ kp, task });
        continue;
      }

      if (isDue) {
        const overdueDays = dueDay !== null ? Math.max(0, day - dueDay) : 0;
        const task = makeTask(kp, 'review', day, p, overdueDays, 200 + overdueDays * 10);
        candidates.push({ kp, task });
        continue;
      }

      if (att === 0) {
        if (diagnosedOnce.has(kp.id)) continue; // 摸底已排进后续计划的不重复摸底
        candidates.push({ kp, task: makeTask(kp, 'diagnose', day, p, 0, 80) });
        continue;
      }

      if (p >= 0.95) continue; // 已达标且未到期：不占用户当天时间预算

      const prereqsReady = kp.prerequisites
        .filter((preId) => preId !== kp.id && byId.has(preId))
        .every((preId) => prereqReady.has(preId));

      if (!prereqsReady) continue; // 先修还没学，顺延到先修排上之后再练

      const needsRelearn = p < 0.5 || kp.lastErrorType === 'concept_gap';
      const type: PlanTaskType = needsRelearn ? 'relearn' : 'practice';
      const base = needsRelearn ? 150 : 110;
      const priority = Math.round(base + (1 - p) * 40);
      candidates.push({ kp, task: makeTask(kp, type, day, p, 0, priority) });
    }

    candidates.sort(
      (a, b) =>
        b.task.priority - a.task.priority ||
        a.kp.orderIndex - b.kp.orderIndex ||
        a.kp.id.localeCompare(b.kp.id),
    );

    for (const { kp, task } of candidates) {
      if (task.estMinutes > remaining) continue; // 预算不够就放后续天，不砍断流程

      items.push({ ...task, sortOrder: sortOrder++ });
      remaining -= task.estMinutes;

      if (task.type === 'diagnose') {
        diagnosedOnce.add(kp.id);
        simAttempts.set(kp.id, 1); // 模拟测过一次，后续天按薄弱/巩固而不是反复摸底
        const after = Math.min(0.75, simMastery.get(kp.id) ?? kp.pMastery);
        simMastery.set(kp.id, after);
        simNextReviewDay.set(kp.id, day + 1); // 摸底后隔天紧跟着安排针对性巩固/重学
        continue;
      }

      // 学习类任务：让先修知识点从明天起解锁后继知识点
      readyNextDay.add(kp.id);
      if (task.type === 'relearn') {
        simMastery.set(kp.id, Math.max(simMastery.get(kp.id) ?? 0, 0.88));
        simNextReviewDay.set(kp.id, day + 2);
      } else if (task.type === 'practice') {
        const cur = simMastery.get(kp.id) ?? kp.pMastery;
        simMastery.set(kp.id, Math.min(0.97, Math.max(cur + 0.25, cur * 1.25)));
        simNextReviewDay.set(kp.id, day + 4);
      } else {
        // review：间隔拉长到 3 天后再到期，7 天窗口内能看到合理的二次复习
        simNextReviewDay.set(kp.id, day + 3);
      }
      simAttempts.set(kp.id, (simAttempts.get(kp.id) ?? 0) + 1);
    }

    // 当天排完学习类任务后，统一在明天解锁
    for (const id of readyNextDay) prereqReady.add(id);
  }

  return {
    dailyMinutes,
    days,
    items,
    totalTasks: items.length,
    totalMinutes: items.reduce((sum, item) => sum + item.estMinutes, 0),
  };
}

function makeTask(
  kp: PlanKpInput,
  type: PlanTaskType,
  dayIndex: number,
  pMastery: number,
  overdueDays: number,
  priority: number,
): Omit<PlannedTask, 'sortOrder'> {
  const pct = Math.round(pMastery * 100);
  const labels: Record<PlanTaskType, { label: string; title: string; reason: string }> = {
    review: {
      label: '间隔复习',
      title: `间隔复习：${kp.name}`,
      reason:
        overdueDays > 0
          ? `这份复习已逾期 ${overdueDays} 天，用几分钟快速回忆防止遗忘`
          : `已到复习间隔（当前掌握约 ${pct}%），用少量题目巩固记忆`,
    },
    relearn: {
      label: '重看+专项练',
      title: `重看并专项练习：${kp.name}`,
      reason:
        kp.lastErrorType === 'concept_gap'
          ? `当前掌握约 ${pct}%，之前存在概念理解缺口，先回看《${kp.documentTitle}》对应小节再练`
          : `当前掌握约 ${pct}%，基础还不牢，先补讲解再做题`,
    },
    practice: {
      label: '专项巩固',
      title: `专项巩固：${kp.name}`,
      reason: `当前掌握约 ${pct}%，通过一组针对性练习推向掌握线（95%）`,
    },
    diagnose: {
      label: '摸底测试',
      title: `摸底测试：${kp.name}`,
      reason: '这个知识点还没测过，先出几道题摸清掌握情况',
    },
  };

  return {
    knowledgePointId: kp.id,
    dayIndex,
    type,
    title: labels[type].title,
    reason: labels[type].reason,
    estMinutes: TASK_MINUTES[type],
    targetMastery: 0.95,
    priority,
  };
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
