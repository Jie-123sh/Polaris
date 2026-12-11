import { describe, expect, it } from 'vitest';
import { DEFAULT_EASINESS, MIN_EASINESS, qualityFromAnswer, scheduleReview } from './srs';

const NOW = new Date('2026-12-11T10:00:00.000Z');
const daysBetween = (from: Date, to: Date) =>
  Math.round((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));

describe('qualityFromAnswer', () => {
  it('答错给 2 分，触发重置', () => {
    expect(qualityFromAnswer(false, false)).toBe(2);
  });

  it('答对但看过解析给 4 分', () => {
    expect(qualityFromAnswer(true, true)).toBe(4);
  });

  it('独立答对给 5 分', () => {
    expect(qualityFromAnswer(true, false)).toBe(5);
  });
});

describe('scheduleReview', () => {
  it('首次答对：间隔 1 天，重复次数 1，难度不变', () => {
    const result = scheduleReview({ easiness: DEFAULT_EASINESS, intervalDays: 0, repetitions: 0 }, 5, NOW);
    expect(result.repetitions).toBe(1);
    expect(result.intervalDays).toBe(1);
    expect(result.easiness).toBe(DEFAULT_EASINESS);
    expect(daysBetween(NOW, result.dueAt)).toBe(1);
  });

  it('第二次答对：间隔跳到 3 天', () => {
    const result = scheduleReview({ easiness: DEFAULT_EASINESS, intervalDays: 1, repetitions: 1 }, 5, NOW);
    expect(result.repetitions).toBe(2);
    expect(result.intervalDays).toBe(3);
    expect(daysBetween(NOW, result.dueAt)).toBe(3);
  });

  it('第三次起按 间隔 × 难度因子 延长', () => {
    const result = scheduleReview({ easiness: 2.5, intervalDays: 3, repetitions: 2 }, 5, NOW);
    // 3 * 2.5 = 7.5 → 8 天
    expect(result.intervalDays).toBe(8);
    expect(result.repetitions).toBe(3);
    expect(result.easiness).toBe(2.6);
    expect(daysBetween(NOW, result.dueAt)).toBe(8);
  });

  it('答错：重复归零、间隔回到 1 天、难度下调', () => {
    const result = scheduleReview({ easiness: 2.5, intervalDays: 12, repetitions: 4 }, 2, NOW);
    expect(result.repetitions).toBe(0);
    expect(result.intervalDays).toBe(1);
    expect(result.easiness).toBe(2.3);
    expect(daysBetween(NOW, result.dueAt)).toBe(1);
  });

  it('难度因子不会低于下限', () => {
    let state = { easiness: MIN_EASINESS, intervalDays: 1, repetitions: 0 };
    for (let i = 0; i < 5; i += 1) {
      state = { ...state, ...scheduleReview(state, 1, NOW) };
    }
    expect(state.easiness).toBe(MIN_EASINESS);
  });

  it('难度因子不会高于上限', () => {
    let state = { easiness: 2.8, intervalDays: 3, repetitions: 3 };
    for (let i = 0; i < 5; i += 1) {
      state = { ...state, ...scheduleReview(state, 5, NOW) };
    }
    expect(state.easiness).toBe(2.8);
  });

  it('状态缺字段时按默认值处理', () => {
    const result = scheduleReview({}, 5, NOW);
    expect(result.repetitions).toBe(1);
    expect(result.intervalDays).toBe(1);
    expect(result.easiness).toBe(DEFAULT_EASINESS);
  });
});
