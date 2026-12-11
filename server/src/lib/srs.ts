// SM-2 的简化实现：只保留决定「下次什么时候再问」需要的三个状态
// 纯函数，不碰数据库，方便单测（见 srs.test.ts）

export interface SrsState {
  easiness: number; // 难度因子，越小说明这题对用户越难
  intervalDays: number; // 当前间隔（天）
  repetitions: number; // 连续答对次数
}

export interface SrsOutcome extends SrsState {
  dueAt: Date;
}

export const MIN_EASINESS = 1.3;
export const MAX_EASINESS = 2.8;
export const DEFAULT_EASINESS = 2.5;

/** 把一次作答折算成 0-5 的质量分 */
export function qualityFromAnswer(isCorrect: boolean, usedExplanation: boolean): number {
  if (!isCorrect) return 2;
  return usedExplanation ? 4 : 5;
}

export function scheduleReview(
  state: Partial<SrsState>,
  quality: number,
  now: Date = new Date(),
): SrsOutcome {
  const q = Math.max(0, Math.min(5, Math.round(quality)));
  const easiness = clampEasiness(state.easiness ?? DEFAULT_EASINESS);
  const repetitions = Math.max(0, state.repetitions ?? 0);
  const intervalDays = Math.max(0, state.intervalDays ?? 0);

  // 答错：从头开始，明天再问
  if (q < 3) {
    return {
      easiness: clampEasiness(easiness - 0.2),
      intervalDays: 1,
      repetitions: 0,
      dueAt: addDays(now, 1),
    };
  }

  if (repetitions === 0) {
    return { easiness, intervalDays: 1, repetitions: 1, dueAt: addDays(now, 1) };
  }

  if (repetitions === 1) {
    return { easiness, intervalDays: 3, repetitions: 2, dueAt: addDays(now, 3) };
  }

  const nextInterval = Math.max(1, Math.round(intervalDays * easiness));
  return {
    easiness: clampEasiness(easiness + 0.1),
    intervalDays: nextInterval,
    repetitions: repetitions + 1,
    dueAt: addDays(now, nextInterval),
  };
}

export function isDue(dueAt: Date, now: Date = new Date()): boolean {
  return dueAt.getTime() <= now.getTime();
}

function clampEasiness(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Math.min(MAX_EASINESS, Math.max(MIN_EASINESS, rounded));
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + days);
  return next;
}
