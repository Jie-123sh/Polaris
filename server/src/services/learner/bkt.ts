// 知识点级学习状态评估：BKT（Bayesian Knowledge Tracing）纯函数实现
// 设计原则与 srs.ts 一致：不碰数据库、不调用 AI，判分后的状态更新完全可复现、可单测。
// AI 只负责语义层（抽知识点、开放题判分/错因），掌握度概率由这里的公式递推。

export interface BktParams {
  prior: number; // P(L0)：未作答前的初始掌握概率
  learn: number; // P(T)：一次学习/练习机会后「学会」的条件概率
  guess: number; // P(G)：没掌握但蒙对的概率（按题型和选项数取）
  slip: number; // P(S)：已掌握但失误答错的概率
}

export const BKT_DEFAULT_PARAMS: BktParams = {
  prior: 0.25,
  learn: 0.22,
  guess: 0.2,
  slip: 0.1,
};

/** 掌握概率阈值：沿用 BKT 经典口径 0.95 */
export const MASTERY_THRESHOLD = 0.95;

/** 按题型给出 BKT 参数：选择题蒙对概率按 1/选项数（夹在 0.1–0.3），填空题蒙对概率低得多 */
export function paramsForCard(type: string, optionCount = 0): BktParams {
  const guess =
    type === 'mc'
      ? Math.min(0.3, Math.max(0.1, 1 / Math.max(2, optionCount || 4)))
      : 0.05;
  return { ...BKT_DEFAULT_PARAMS, guess };
}

/**
 * 一次作答后更新知识点掌握概率：
 * 1) 贝叶斯后验：区分「真会答对 / 蒙对」与「真会失误 / 确实不会」
 * 2) 学习转移：本题库场景以「考」为主、讲解另看，学习增益 learn 只在答对时触发；
 *    答错只做后验下调——避免出现选择题蒙错后因学习率加回导致「越错掌握度越高」的反直觉结果。
 */
export function updateMastery(
  pMastery: number,
  correct: boolean,
  params: Partial<BktParams> = {},
): number {
  const { learn, guess, slip } = { ...BKT_DEFAULT_PARAMS, ...params };
  const p = clamp(pMastery, 0.001, 0.999);

  const post = correct
    ? (p * (1 - slip)) / (p * (1 - slip) + (1 - p) * guess)
    : (p * slip) / (p * slip + (1 - p) * (1 - guess));

  const next = correct ? post + (1 - post) * learn : post;
  return clamp(next, 0.001, 0.999);
}

export type MasteryLevel = 'untested' | 'weak' | 'consolidating' | 'mastered';

export interface MasteryAssessment {
  pMastery: number; // 0–1 原始概率（保留 4 位小数便于展示与接口输出）
  masteryScore: number; // 0–100 整数评估分
  level: MasteryLevel;
  confidence: number; // 0–1 证据置信度：做满 3 次记满，避免「考 1 题全对就判精通」
}

/** 把 BKT 状态翻译成给用户看的学习状态标签与分数 */
export function assessMastery(pMastery: number, attempts: number): MasteryAssessment {
  const level: MasteryLevel =
    attempts <= 0
      ? 'untested'
      : attempts >= 3 && pMastery >= MASTERY_THRESHOLD
        ? 'mastered'
        : pMastery < 0.5
          ? 'weak'
          : 'consolidating';

  return {
    pMastery: Math.round(pMastery * 10000) / 10000,
    masteryScore: Math.round(pMastery * 100),
    level,
    confidence: Math.round(Math.min(1, Math.max(0, attempts) / 3) * 100) / 100,
  };
}

export type ErrorType = 'concept_gap' | 'memory_decay' | 'careless';

export interface ErrorContext {
  prevAttempts: number;
  prevConsecutiveCorrect: number;
  daysSinceLastPractice: number | null;
  usedExplanation: boolean;
  givenEmpty: boolean;
}

/**
 * 错因分类（无 key 也能跑的规则版）：
 * - 以前连续答对过、这次错了：隔得久是遗忘（memory_decay），刚练过就是粗心（careless）
 * - 其余（从来没做对过、反复错、看了提示仍错、空白且没掌握过）归为概念缺口（concept_gap）
 */
export function classifyError(ctx: ErrorContext): ErrorType {
  if (ctx.prevConsecutiveCorrect >= 2) {
    return (ctx.daysSinceLastPractice ?? 0) >= 3 ? 'memory_decay' : 'careless';
  }
  if (ctx.givenEmpty && ctx.prevConsecutiveCorrect < 2) return 'concept_gap';
  if (ctx.usedExplanation) return 'concept_gap';
  return 'concept_gap';
}

export const ERROR_TYPE_LABEL: Record<ErrorType, string> = {
  concept_gap: '概念没理解透',
  memory_decay: '间隔太久遗忘',
  careless: '粗心/审题失误',
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
