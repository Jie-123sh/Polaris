import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { prisma } from '../src/db';
import { createApp } from '../src/index';
import { ensureTestDb, registerUser } from './helpers';

let base: string;
let server: Server;
let tokenA = ''; // 造数据的人
let tokenB = ''; // 越权方
let tokenC = ''; // 空库验证
let longDocId = '';
let longDeckId = '';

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
  tokenA = await registerUser(base, 'alice@polaris.test', '甲');
  tokenB = await registerUser(base, 'bob@polaris.test', '乙');
  tokenC = await registerUser(base, 'carol@polaris.test', '丙');
});

afterAll(async () => {
  server.close();
  await prisma.$disconnect();
});

const headers = (token: string) => ({
  'content-type': 'application/json',
  authorization: `Bearer ${token}`,
});

const post = (path: string, token: string, body: unknown) =>
  fetch(`${base}${path}`, { method: 'POST', headers: headers(token), body: JSON.stringify(body) });

describe('边界一：20000 字超长材料', () => {
  // 每句 30 字上下、句尾带句号，正好落在降级生成器 12-300 字的切句区间
  const content = Array.from(
    { length: 700 },
    (_, i) => `这是第 ${i} 组实验结论：依赖数组决定 effect 重新执行的时机，闭包捕获当次渲染的值。`,
  ).join('\n\n');

  it('入库返回 201，不因超长崩掉', async () => {
    const res = await post('/documents', tokenA, {
      title: '超长材料压测',
      subject: 'React Native',
      content,
    });
    expect(res.status).toBe(201);
    const data = (await res.json()) as { document: { id: string } };
    longDocId = data.document.id;
  });

  it('从超长材料出题返回 201，出题内容先被截到 20000 字', async () => {
    const res = await post(`/documents/${longDocId}/practice`, tokenA, { count: 3 });
    expect(res.status).toBe(201);
    const data = (await res.json()) as { created: boolean; deckId: string; cardCount: number };
    expect(data.created).toBe(true);
    expect(data.cardCount).toBeGreaterThanOrEqual(1);
    longDeckId = data.deckId;
  });

  it('原文全量入库，卡组的出题底稿不超过 20000 字', async () => {
    const doc = await prisma.document.findUnique({ where: { id: longDocId } });
    expect(doc).not.toBeNull();
    expect(doc?.content.length).toBe(content.length);
    const deck = await prisma.deck.findUnique({ where: { id: longDeckId } });
    expect(deck).not.toBeNull();
    expect(deck?.sourceText.length).toBeLessThanOrEqual(20000);
  });

  it('越界值被 zod 拦下：内容超 200000 返回 400', async () => {
    const res = await post('/documents', tokenA, {
      title: '超限材料',
      content: '长'.repeat(200_001),
    });
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: { code: string } };
    expect(data.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('边界二：空库新账号', () => {
  it('个人库为空数组，汇总全为 0', async () => {
    const res = await fetch(`${base}/library`, { headers: headers(tokenC) });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { subjects: unknown[]; summary: { documents: number; dueCards: number } };
    expect(data.subjects).toEqual([]);
    expect(data.summary.documents).toBe(0);
    expect(data.summary.dueCards).toBe(0);
  });

  it('复习方向空库也能给出文案，不返回 500', async () => {
    const res = await fetch(`${base}/library/focus`, { headers: headers(tokenC) });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { headline: string; items: unknown[] };
    expect(typeof data.headline).toBe('string');
    expect(data.headline.length).toBeGreaterThan(0);
    expect(data.items).toEqual([]);
  });

  it('文档列表、复习队列、统计都是空值', async () => {
    const docs = await fetch(`${base}/documents`, { headers: headers(tokenC) });
    expect(docs.status).toBe(200);
    expect(((await docs.json()) as { documents: unknown[] }).documents).toEqual([]);

    const queue = await fetch(`${base}/review/queue`, { headers: headers(tokenC) });
    expect(queue.status).toBe(200);
    const queueData = (await queue.json()) as { total: number; cards: unknown[] };
    expect(queueData.total).toBe(0);
    expect(queueData.cards).toEqual([]);

    const stats = await fetch(`${base}/stats`, { headers: headers(tokenC) });
    expect(stats.status).toBe(200);
    const statsData = (await stats.json()) as { decks: number; attempts: number; accuracy: number };
    expect(statsData.decks).toBe(0);
    expect(statsData.attempts).toBe(0);
    expect(statsData.accuracy).toBe(0);
  });
});

describe('边界三：跨用户越权（必须 404，不能 403 也不能漏）', () => {
  it('乙读不到甲的文档：GET /documents/:id → 404 DOCUMENT_NOT_FOUND', async () => {
    const res = await fetch(`${base}/documents/${longDocId}`, { headers: headers(tokenB) });
    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('DOCUMENT_NOT_FOUND');
  });

  it('乙改不了甲的文档：PATCH → 404', async () => {
    const res = await fetch(`${base}/documents/${longDocId}`, {
      method: 'PATCH',
      headers: headers(tokenB),
      body: JSON.stringify({ title: '被劫持的标题' }),
    });
    expect(res.status).toBe(404);
  });

  it('乙删不掉甲的文档：DELETE → 404，数据还在', async () => {
    const res = await fetch(`${base}/documents/${longDocId}`, {
      method: 'DELETE',
      headers: headers(tokenB),
    });
    expect(res.status).toBe(404);
    const doc = await prisma.document.findUnique({ where: { id: longDocId } });
    expect(doc).not.toBeNull();
  });

  it('乙拿不到甲的卡组：GET /decks/:id → 404 DECK_NOT_FOUND', async () => {
    const res = await fetch(`${base}/decks/${longDeckId}`, { headers: headers(tokenB) });
    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('DECK_NOT_FOUND');
  });

  it('乙不能用甲的卡组建文档：POST /documents 带 deckId → 404', async () => {
    const res = await post('/documents', tokenB, {
      title: '借壳文档',
      content: '这是一段用来测试越权建文档的正文，长度超过五十个字符的下限，凑够字数让它通过校验。',
      deckId: longDeckId,
    });
    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('DECK_NOT_FOUND');
  });

  it('乙对甲的文档出题也拿不到卡组：POST practice → 404', async () => {
    const res = await post(`/documents/${longDocId}/practice`, tokenB, { count: 3 });
    expect(res.status).toBe(404);
  });

  it('没有 token 一律 401，不泄露资源是否存在', async () => {
    const res = await fetch(`${base}/documents/${longDocId}`);
    expect(res.status).toBe(401);
  });
});

describe('测试环境隔离：不调用外部模型', () => {
  it('GET /api/health 报告 aiEnabled=false', async () => {
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { ok: boolean; aiEnabled: boolean };
    expect(data.ok).toBe(true);
    expect(data.aiEnabled).toBe(false);
  });
});
