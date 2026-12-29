import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { createApp } from '../src/index';
import { buildReviewPresets, type ReviewSourceInput } from '../src/services/reviewPresets';
import { ensureTestDb, registerUser } from './helpers';

function src(overrides: Partial<ReviewSourceInput> = {}): ReviewSourceInput {
  return {
    documentId: 'doc-a',
    title: 'React Hooks 的依赖与闭包',
    subject: '前端基础',
    deckId: 'deck-a',
    dueCards: 3,
    cardCount: 10,
    accuracy: 78,
    daysSince: 2,
    weakCount: 0,
    priority: 50,
    ...overrides,
  };
}

describe('buildReviewPresets 预设复习方案生成规则', () => {
  it('没有源提纲时返回空数组，不报错', () => {
    expect(buildReviewPresets({ sources: [], derivedDocs: [], dailyMinutes: 40 })).toEqual([]);
  });

  it('只有 1 篇源提纲也能配出 3 套方案且每套步骤非空、预算字段一致', () => {
    const presets = buildReviewPresets({ sources: [src()], derivedDocs: [], dailyMinutes: 40 });
    expect(presets.map((p) => p.id)).toEqual(['balanced', 'light', 'intensive']);
    for (const p of presets) {
      expect(p.steps.length).toBeGreaterThanOrEqual(3);
      expect(p.estMinutes).toBe(p.steps.reduce((s, x) => s + x.estMinutes, 0));
      expect(p.steps.every((s) => s.documentTitle === 'React Hooks 的依赖与闭包')).toBe(true);
    }
    expect(presets.filter((p) => p.recommended)).toHaveLength(1);
  });

  it('错题多或正确率低时推荐薄弱攻坚包；学得稳且无错题时推荐碎片轻松包；默认推荐均衡提分包', () => {
    const weakMany = buildReviewPresets({
      sources: [src({ weakCount: 3, priority: 130 })],
      derivedDocs: [],
      dailyMinutes: 40,
    });
    expect(weakMany.find((p) => p.recommended)?.id).toBe('intensive');

    const good = buildReviewPresets({
      sources: [src({ weakCount: 0, accuracy: 92, dueCards: 0, cardCount: 10, priority: 10 })],
      derivedDocs: [],
      dailyMinutes: 40,
    });
    expect(good.find((p) => p.recommended)?.id).toBe('light');

    const mixed = buildReviewPresets({
      sources: [src({ weakCount: 0, accuracy: 80, cardCount: 5, priority: 20 })],
      derivedDocs: [],
      dailyMinutes: 40,
    });
    expect(mixed.find((p) => p.recommended)?.id).toBe('balanced');
  });

  it('能按标题后缀匹配已生成的学习包 targetDocId，剥掉源标题后缀避免拼接重复', () => {
    const presets = buildReviewPresets({
      sources: [src({ title: '多媒体通信采样量化编码考点' })],
      derivedDocs: [
        { id: 'mm-1', kind: 'mindmap', title: '多媒体通信采样量化编码考点 · 思维导图' },
        { id: 'mm-2', kind: 'mindmap', title: '别的提纲 · 思维导图' },
        { id: 'pod-1', kind: 'podcast', title: '多媒体通信采样量化编码考点 · 音频播客' },
      ],
      dailyMinutes: 40,
    });
    const balanced = presets.find((p) => p.id === 'balanced')!;
    expect(balanced.steps.find((s) => s.type === 'mindmap')?.targetDocId).toBe('mm-1');
    expect(balanced.steps.find((s) => s.type === 'compare')?.targetDocId).toBeNull();
    const light = presets.find((p) => p.id === 'light')!;
    expect(light.steps.find((s) => s.type === 'podcast')?.targetDocId).toBe('pod-1');
  });

  it('每日时间预算放大时 quiz 题量和总分钟数随之增加', () => {
    const small = buildReviewPresets({ sources: [src()], derivedDocs: [], dailyMinutes: 15 });
    const large = buildReviewPresets({ sources: [src()], derivedDocs: [], dailyMinutes: 90 });
    const quizOf = (ps: ReturnType<typeof buildReviewPresets>) =>
      ps.find((p) => p.id === 'balanced')!.steps.find((s) => s.type === 'quiz')!;
    expect(quizOf(large).count).toBeGreaterThan(quizOf(small).count);
    expect(
      large.find((p) => p.id === 'balanced')!.estMinutes,
    ).toBeGreaterThan(small.find((p) => p.id === 'balanced')!.estMinutes);
  });
});

let base = '';
let server: Server;
let token = '';
let userId = '';
let docId = '';

const headers = (t: string) => ({ 'content-type': 'application/json', authorization: `Bearer ${t}` });
const patch = (path: string, t: string, body: unknown) =>
  fetch(`${base}${path}`, { method: 'PATCH', headers: headers(t), body: JSON.stringify(body) });

beforeAll(async () => {
  ensureTestDb();
  const app = createApp();
  server = app.listen(0) as Server;
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('端口分配失败');
  base = `http://127.0.0.1:${address.port}/api`;
  token = await registerUser(base, 'review-preset@polaris.test', '复习方案测试');
  const me = (await (await fetch(`${base}/auth/me`, { headers: headers(token) })).json()) as { user: { id: string } };
  userId = me.user.id;

  const res = await fetch(`${base}/documents`, {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify({
      title: '多媒体通信抽样定理',
      subject: 'CS380FZ',
      content: '## 抽样定理\n- 奈奎斯特采样频率必须大于信号最高频率的两倍\n- 欠采样会产生频谱混叠失真\n\n## 量化\n- 均匀量化与非均匀量化的噪声差异',
    }),
  });
  const data = (await res.json()) as { document: { id: string } };
  docId = data.document.id;
});

afterAll(async () => {
  server.close();
  await prisma.$disconnect();
});

describe('复习偏好持久化与 /library/focus 预设方案接口', () => {
  it('新用户默认偏好开箱即用（balanced / 40 分钟 / 开关默认值）', async () => {
    const me = (await (await fetch(`${base}/auth/me`, { headers: headers(token) })).json()) as {
      user: Record<string, unknown>;
    };
    expect(me.user.reviewPreset).toBe('balanced');
    expect(me.user.reviewTypes).toEqual([]);
    expect(me.user.dailyMinutes).toBe(40);
    expect(me.user.reviewMindmapRecall).toBe(true);
    expect(me.user.reviewCompareMask).toBe(true);
    expect(me.user.reviewCheatsheetMask).toBe(true);
    expect(me.user.reviewPodcastPause).toBe(false);
  });

  it('PATCH /auth/profile 部分更新复习偏好并持久化到 User，昵称不传不受影响', async () => {
    const res = await patch('/auth/profile', token, {
      reviewPreset: 'intensive',
      reviewTypes: ['quiz', 'podcast', 'quiz'],
      dailyMinutes: 60,
      reviewPodcastPause: true,
      reviewCompareMask: false,
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { user: Record<string, unknown> };
    expect(body.user.reviewPreset).toBe('intensive');
    expect(body.user.reviewTypes).toEqual(['quiz', 'podcast']);
    expect(body.user.dailyMinutes).toBe(60);
    expect(body.user.reviewPodcastPause).toBe(true);
    expect(body.user.reviewCompareMask).toBe(false);

    const me = (await (await fetch(`${base}/auth/me`, { headers: headers(token) })).json()) as {
      user: Record<string, unknown>;
    };
    expect(me.user.reviewPreset).toBe('intensive');
    expect(me.user.nickname).toBe('复习方案测试');
  });

  it('非法 reviewPreset 或超出范围的 dailyMinutes 返回 400，不写入脏数据', async () => {
    expect((await patch('/auth/profile', token, { reviewPreset: 'unknown-mode' })).status).toBe(400);
    expect((await patch('/auth/profile', token, { dailyMinutes: 5 })).status).toBe(400);
  });

  it('/library/focus 过滤衍生文档（不再把导图当未测材料），并返回 3 套预设方案与匹配好的 targetDocId', async () => {
    await prisma.document.create({
      data: {
        userId,
        title: '多媒体通信抽样定理 · 思维导图',
        kind: 'mindmap',
        subject: 'CS380FZ',
        content: '# 多媒体通信抽样定理\n## 抽样\n- 2fm',
        deckId: null,
      },
    });

    const focus = (await (await fetch(`${base}/library/focus`, { headers: headers(token) })).json()) as {
      items: { documentId: string; title: string }[];
      presets: {
        id: string;
        steps: { type: string; targetDocId: string | null; documentTitle: string }[];
      }[];
    };
    expect(focus.items).toHaveLength(1);
    expect(focus.items[0]!.documentId).toBe(docId);
    expect(focus.presets).toHaveLength(3);
    const b = focus.presets.find((p) => p.id === 'balanced')!;
    const mm = b.steps.find((s) => s.type === 'mindmap')!;
    expect(mm.targetDocId).toBeTruthy();
    expect(mm.documentTitle).toBe('多媒体通信抽样定理');
  });
});
