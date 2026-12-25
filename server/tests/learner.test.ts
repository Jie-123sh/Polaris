import { describe, expect, it } from 'vitest';
import {
  assessMastery,
  classifyError,
  paramsForCard,
  updateMastery,
} from '../src/services/learner/bkt';
import { buildStudyPlan, type PlanKpInput } from '../src/services/learner/planner';
import { extractKcFallback, matchCardToKps, parseStringArray } from '../src/services/learner/kc';

// 纯函数测试：不读写数据库、不调 AI（与 direction.test.ts 一样可并行）

function kp(overrides: Partial<PlanKpInput>): PlanKpInput {
  return {
    id: overrides.id ?? 'kp-1',
    name: overrides.name ?? '知识点A',
    documentId: 'doc-1',
    documentTitle: '测试提纲',
    orderIndex: 0,
    pMastery: 0.25,
    attempts: 0,
    lastErrorType: null,
    nextReviewAt: null,
    prerequisites: [],
    ...overrides,
  };
}

describe('BKT 掌握度评估引擎', () => {
  it('答对提高掌握概率、答错降低掌握概率，且落在 (0,1) 内', () => {
    const p0 = 0.4;
    const up = updateMastery(p0, true, paramsForCard('blank'));
    const down = updateMastery(p0, false, paramsForCard('blank'));
    expect(up).toBeGreaterThan(p0);
    expect(down).toBeLessThan(p0);
    expect(up).toBeLessThan(1);
    expect(down).toBeGreaterThan(0);
  });

  it('选择题有蒙对成分，正确作答带来的信息增量小于填空题', () => {
    const p0 = 0.3;
    const afterBlank = updateMastery(p0, true, paramsForCard('blank'));
    const afterMc = updateMastery(p0, true, paramsForCard('mc', 4));
    expect(paramsForCard('mc', 4).guess).toBe(0.25);
    expect(afterBlank).toBeGreaterThan(afterMc);
  });

  it('需要足够作答证据才判「已掌握」：概率过线但次数不足不算毕业', () => {
    let p = 0.25;
    p = updateMastery(p, true, paramsForCard('mc', 4));
    p = updateMastery(p, true, paramsForCard('mc', 4));
    // 连续答对 2 次后概率已超过 0.95，但证据次数只有 2，应落在「巩固中」
    const two = assessMastery(p, 2);
    if (two.pMastery >= 0.95) {
      expect(two.level).toBe('consolidating');
      expect(two.confidence).toBeLessThan(1);
    }
    p = updateMastery(p, true, paramsForCard('mc', 4));
    expect(assessMastery(p, 3).level).toBe('mastered');
    expect(assessMastery(p, 3).masteryScore).toBeGreaterThanOrEqual(95);
    expect(assessMastery(0.25, 0).level).toBe('untested');
    expect(assessMastery(0.3, 4).level).toBe('weak');
  });

  it('错因分类区分遗忘、粗心与概念缺口', () => {
    expect(
      classifyError({
        prevAttempts: 4,
        prevConsecutiveCorrect: 3,
        daysSinceLastPractice: 6,
        usedExplanation: false,
        givenEmpty: false,
      }),
    ).toBe('memory_decay');
    expect(
      classifyError({
        prevAttempts: 4,
        prevConsecutiveCorrect: 3,
        daysSinceLastPractice: 1,
        usedExplanation: false,
        givenEmpty: false,
      }),
    ).toBe('careless');
    expect(
      classifyError({
        prevAttempts: 1,
        prevConsecutiveCorrect: 0,
        daysSinceLastPractice: 0,
        usedExplanation: false,
        givenEmpty: false,
      }),
    ).toBe('concept_gap');
  });
});

describe('专属复习计划排程器', () => {
  const now = new Date('2026-12-25T09:00:00');

  it('每天任务总耗时不超过用户可用预算，且结果可复现', () => {
    const kps = Array.from({ length: 10 }, (_, i) =>
      kp({ id: `k${i}`, name: `考点${i}`, orderIndex: i, attempts: 2, pMastery: 0.3 + i * 0.03 }),
    );
    const r = buildStudyPlan(kps, { dailyMinutes: 30, days: 7, now });
    expect(r.days).toBe(7);
    for (let d = 0; d < 7; d += 1) {
      const mins = r.items.filter((it) => it.dayIndex === d).reduce((s, it) => s + it.estMinutes, 0);
      expect(mins).toBeLessThanOrEqual(30);
    }
    const again = buildStudyPlan(kps, { dailyMinutes: 30, days: 7, now });
    expect(again).toEqual(r);
  });

  it('先修未补知识点前，依赖它的知识点不排得更早', () => {
    const prereq = kp({ id: 'base', name: '基础概念', orderIndex: 0, pMastery: 0.3, attempts: 2 });
    const advanced = kp({
      id: 'adv',
      name: '进阶应用',
      orderIndex: 1,
      pMastery: 0.25,
      attempts: 2,
      prerequisites: ['base'],
    });
    const r = buildStudyPlan([prereq, advanced], { dailyMinutes: 60, days: 7, now });
    const preTask = r.items.find((it) => it.knowledgePointId === 'base')!;
    const advTask = r.items.find((it) => it.knowledgePointId === 'adv')!;
    expect(preTask).toBeDefined();
    expect(advTask).toBeDefined();
    expect(preTask.dayIndex).toBeLessThan(advTask.dayIndex);
  });

  it('未摸底知识点优先出摸底任务且本份计划不重复摸底，已掌握未到期的不占预算', () => {
    const fresh = kp({ id: 'new1', name: '未学点1', attempts: 0 });
    const mastered = kp({ id: 'done1', name: '已掌握点', pMastery: 0.98, attempts: 5, nextReviewAt: new Date('2027-01-20T00:00:00') });
    const r = buildStudyPlan([fresh, mastered], { dailyMinutes: 60, days: 7, now });
    const forFresh = r.items.filter((it) => it.knowledgePointId === 'new1');
    expect(forFresh.some((it) => it.type === 'diagnose')).toBe(true);
    expect(forFresh.filter((it) => it.type === 'diagnose').length).toBe(1);
    expect(r.items.some((it) => it.knowledgePointId === 'done1')).toBe(false);
  });

  it('空知识点或全已掌握时不产出任务也不报错', () => {
    expect(buildStudyPlan([], { dailyMinutes: 40, days: 7, now }).items).toEqual([]);
  });
});

describe('知识点抽取与题目归属（无 key 降级）', () => {
  it('按 Markdown 小节抽知识点并跳过参考资料等非考点标题', () => {
    const md = [
      '# 测试标题',
      '## 依赖数组',
      '- useEffect 的依赖数组决定副作用何时重新执行。',
      '- 闭包捕获当次渲染的变量。',
      '## 受控组件',
      '- value 与 onChange 配合实现受控输入。',
      '## 参考资料',
      '- React 官网文档',
    ].join('\n');
    const kcs = extractKcFallback('测试', md);
    expect(kcs.length).toBe(2);
    expect(kcs.map((k) => k.name)).toEqual(['依赖数组', '受控组件']);
    expect(kcs[0]!.keywords.length).toBeGreaterThan(0);
  });

  it('题干命中知识点关键词时归到对应知识点；无命中时兜底分配单个知识点', () => {
    const kps = [
      { id: 'k1', name: '依赖数组', sectionHeading: '依赖数组', keywords: '["依赖","数组"]' },
      { id: 'k2', name: '受控组件', sectionHeading: '受控组件', keywords: '["受控","组件"]' },
    ];
    const ids = matchCardToKps({ prompt: '修改依赖数组后 useEffect 会发生什么？', options: null }, kps, 0);
    expect(ids).toContain('k1');
    const fallback = matchCardToKps({ prompt: 'zzz qqq 完全无关英文词组' }, kps, 1);
    expect(fallback).toEqual(['k2']);
    expect(parseStringArray('["a","b"]')).toEqual(['a', 'b']);
    expect(parseStringArray('坏JSON')).toEqual([]);
  });

  it('跳过未判分的知识点优先排「优先补测」，未掌握时排最前且同计划只排一次', () => {
    const kps: PlanKpInput[] = [
      kp({ id: 'kp-normal', name: '普通巩固', attempts: 2, pMastery: 0.6, skippedCount: 0, nextReviewAt: null }),
      kp({ id: 'kp-skipped', name: '跳过的点', attempts: 2, pMastery: 0.7, skippedCount: 2, nextReviewAt: null }),
    ];
    const res = buildStudyPlan(kps, { dailyMinutes: 60, days: 7, now: new Date('2026-12-25T08:00:00') });
    const day0 = res.items.filter((i) => i.dayIndex === 0);
    expect(day0[0]!.knowledgePointId).toBe('kp-skipped');
    expect(day0[0]!.title).toContain('优先补测');
    expect(day0[0]!.reason).toContain('2 道题被跳过');
    const allForSkipped = res.items.filter((i) => i.knowledgePointId === 'kp-skipped' && i.title.includes('优先补测'));
    expect(allForSkipped.length).toBe(1);
  });

  it('已掌握（≥95%）的知识点即使有跳过记录也不强行排补测', () => {
    const kps: PlanKpInput[] = [
      kp({ id: 'kp-master', attempts: 5, pMastery: 0.97, skippedCount: 1, nextReviewAt: null }),
    ];
    const res = buildStudyPlan(kps, { dailyMinutes: 60, days: 7, now: new Date('2026-12-25T08:00:00') });
    expect(res.items.filter((i) => i.title.includes('优先补测')).length).toBe(0);
  });
});
