import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { createApp } from '../src/index';
import { ensureTestDb, registerUser } from './helpers';

let base = '';
let server: Server;
let tokenA = '';
let tokenB = '';
let docId = '';

const headers = (token: string) => ({ 'content-type': 'application/json', authorization: `Bearer ${token}` });
const post = (path: string, token: string, body: unknown) =>
  fetch(`${base}${path}`, { method: 'POST', headers: headers(token), body: JSON.stringify(body) });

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
  tokenA = await registerUser(base, 'pack-a@polaris.test', '甲');
  tokenB = await registerUser(base, 'pack-b@polaris.test', '乙');

  const res = await post('/documents', tokenA, {
    title: '多媒体通信导论',
    subject: 'CS380FZ 多媒体通信',
    content:
      '## 采样定理\n- 奈奎斯特条件：采样频率 fs ≥ 2fm 才能无失真恢复原始信号\n- 混叠现象发生在采样率不足时\n\n## 量化编码\n- 均匀量化步长固定，非均匀量化对小信号更友好\n- 量化位数每增加 1 位，信噪比提升约 6dB\n\n## 多路复用\n- 时分复用按时间片轮流传输，频分复用按频段划分信道',
  });
  const data = (await res.json()) as { document: { id: string } };
  docId = data.document.id;
});

afterAll(async () => {
  server.close();
  await prisma.$disconnect();
});

describe('POST /api/documents/:id/derive 学习包衍生接口', () => {
  it('五种 type 都能生成并落入源提纲同一科目文件夹', async () => {
    const cases = [
      ['mindmap', 'mindmap', '思维导图'],
      ['compare', 'compare', '易混对比表'],
      ['cheatsheet', 'cheatsheet', '速记单'],
      ['podcast', 'podcast', '音频播客'],
      ['video', 'video', '讲解概览'],
    ] as const;
    for (const [type, kind, suffix] of cases) {
      const res = await post(`/documents/${docId}/derive`, tokenA, { type });
      expect(res.status).toBe(201);
      const body = (await res.json()) as { document: { id: string; title: string; kind: string; subject: string } };
      expect(body.document.kind).toBe(kind);
      expect(body.document.subject).toBe('CS380FZ 多媒体通信');
      expect(body.document.title).toBe(`多媒体通信导论 · ${suffix}`);
    }
  });

  it('默认复用已有产物不重复生成，force=true 原地更新', async () => {
    const before = await prisma.document.count({ where: { kind: 'cheatsheet' } });
    const r1 = await post(`/documents/${docId}/derive`, tokenA, { type: 'cheatsheet' });
    expect(r1.status).toBe(200);
    const b1 = (await r1.json()) as { document: { id: string }; reused: boolean };
    expect(b1.reused).toBe(true);

    const r2 = await post(`/documents/${docId}/derive`, tokenA, { type: 'cheatsheet', force: true });
    expect(r2.status).toBe(200);
    const b2 = (await r2.json()) as { document: { id: string }; reused: boolean };
    expect(b2.document.id).toBe(b1.document.id);
    expect(b2.reused).toBe(true);
    expect(await prisma.document.count({ where: { kind: 'cheatsheet' } })).toBe(before);
  });

  it('衍生文档不新增知识点，不干扰 BKT 画像基本单位', async () => {
    const kps = await prisma.knowledgePoint.count({ where: { document: { kind: { not: 'outline' } } } });
    expect(kps).toBe(0);
  });

  it('衍生产物支持 Markdown / Word / PDF 导出', async () => {
    const list = await fetch(`${base}/documents`, { headers: headers(tokenA) }).then((r) => r.json()) as {
      documents: { id: string; kind: string }[];
    };
    const mindmap = list.documents.find((d) => d.kind === 'mindmap')!;
    for (const format of ['md', 'docx', 'pdf']) {
      const res = await fetch(`${base}/documents/${mindmap.id}/export?format=${format}`, { headers: headers(tokenA) });
      expect(res.status).toBe(200);
    }
  });

  it('他人提纲返回 404，未登录返回 401，非法 type 返回 400', async () => {
    const r404 = await post(`/documents/${docId}/derive`, tokenB, { type: 'mindmap' });
    expect(r404.status).toBe(404);
    const r401 = await fetch(`${base}/documents/${docId}/derive`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'mindmap' }),
    });
    expect(r401.status).toBe(401);
    const r400 = await post(`/documents/${docId}/derive`, tokenA, { type: 'unknown-type' });
    expect(r400.status).toBe(400);
  });
});
