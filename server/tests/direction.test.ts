import { describe, expect, it } from 'vitest';
import { planFor } from '../src/routes/library';

type Entry = Parameters<typeof planFor>[0];

const base: Entry = {
  id: 'doc-1',
  title: 'React 状态管理',
  kind: 'outline',
  subject: 'React Native',
  content: '## 第一节\n内容',
  charCount: 10,
  updatedAt: new Date('2026-12-20T00:00:00Z'),
  deckId: 'deck-1',
  cardCount: 5,
  dueCards: 0,
  attemptCount: 2,
  accuracy: 80,
  lastPracticedAt: new Date('2026-12-20T00:00:00Z'),
  daysSince: 1,
  mastery: 80,
};

const make = (over: Partial<Entry> = {}): Entry => ({ ...base, ...over });

describe('planFor：复习方向七条规则', () => {
  it('规则 1：有未消化的错题优先级最高，每多一处错题再加 5', () => {
    const one = planFor(make({ accuracy: 50, dueCards: 3 }), 1);
    expect(one.priority).toBe(125);
    expect(one.action).toBe('practice');
    expect(one.reason).toContain('1 处错题');
    expect(one.short).toContain('React 状态管理');

    const three = planFor(make(), 3);
    expect(three.priority).toBe(135);
    expect(three.reason).toContain('3 处错题');
  });

  it('规则 2：最近正确率低于 60% 建议先重看提纲', () => {
    const plan = planFor(make({ accuracy: 50, daysSince: 2 }), 0);
    expect(plan.priority).toBe(110);
    expect(plan.action).toBe('read');
    expect(plan.reason).toContain('50%');
  });

  it('规则 2 边界：正确率正好 60% 不触发重看，落入健康档', () => {
    const plan = planFor(make({ accuracy: 60, daysSince: 2 }), 0);
    expect(plan.priority).toBe(10);
    expect(plan.action).toBe('practice');
  });

  it('规则 3：还没有卡组的提纲先摸底', () => {
    const plan = planFor(make({ deckId: null, accuracy: null, attemptCount: 0, daysSince: null, mastery: null }), 0);
    expect(plan.priority).toBe(85);
    expect(plan.action).toBe('practice');
    expect(plan.reason).toContain('还没测过');
  });

  it('规则 4：有到期卡片时按到期数加分，最多加 20', () => {
    const few = planFor(make({ dueCards: 3 }), 0);
    expect(few.priority).toBe(93);
    expect(few.reason).toContain('3 张卡');

    const many = planFor(make({ dueCards: 30 }), 0);
    expect(many.priority).toBe(110);
  });

  it('规则 5：卡组建好但一次没做过，提示先做一遍', () => {
    const plan = planFor(make({ accuracy: null, attemptCount: 0, daysSince: null, mastery: null }), 0);
    expect(plan.priority).toBe(75);
    expect(plan.action).toBe('practice');
    expect(plan.reason).toContain('一次没做过');
  });

  it('规则 6：超过 7 天没碰按天数加分（封顶 30），正好 7 天即触发', () => {
    const week = planFor(make({ daysSince: 7 }), 0);
    expect(week.priority).toBe(67);
    expect(week.reason).toContain('7 天没碰');

    const long = planFor(make({ daysSince: 45 }), 0);
    expect(long.priority).toBe(90);

    const sixDays = planFor(make({ daysSince: 6 }), 0);
    expect(sixDays.priority).toBe(10);
  });

  it('规则 7：状态健康时只建议抽查', () => {
    const plan = planFor(make({ daysSince: 2 }), 0);
    expect(plan.priority).toBe(10);
    expect(plan.action).toBe('practice');
    expect(plan.reason).toContain('状态不错');
  });
});
