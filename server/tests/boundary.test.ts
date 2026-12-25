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

// ---------------- 以下为 2026-12-24 补的鉴权、主链路与社区权限用例 ----------------

const postJson = (path: string, body: unknown, token?: string) =>
  fetch(`${base}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

const errorCode = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;

describe('鉴权：注册、登录与改密边界', () => {
  const email = 'acct@polaris.test';
  const password = 'original123';
  let token = '';
  let userId = '';

  it('注册成功返回 201 与 token；重复邮箱 409，密码不足 8 位 400', async () => {
    const first = await postJson('/auth/register', { email, password, nickname: '账号甲' });
    expect(first.status).toBe(201);
    token = ((await first.json()) as { token: string }).token;

    const dup = await postJson('/auth/register', { email, password, nickname: '账号乙' });
    expect(dup.status).toBe(409);
    expect(await errorCode(dup)).toBe('EMAIL_TAKEN');

    const weak = await postJson('/auth/register', { email: 'weak@polaris.test', password: '1234567' });
    expect(weak.status).toBe(400);
    expect(await errorCode(weak)).toBe('VALIDATION_ERROR');
  });

  it('邮箱不存在与密码错误返回同一条 401，不暴露账号是否存在', async () => {
    const wrong = await postJson('/auth/login', { email, password: 'wrong-password' });
    const missing = await postJson('/auth/login', { email: 'nobody@polaris.test', password });
    expect(wrong.status).toBe(401);
    expect(missing.status).toBe(401);
    const wrongBody = (await wrong.json()) as { error: { code: string; message: string } };
    const missingBody = (await missing.json()) as { error: { code: string; message: string } };
    expect(wrongBody.error.code).toBe('INVALID_CREDENTIALS');
    expect(missingBody.error.code).toBe('INVALID_CREDENTIALS');
    expect(missingBody.error.message).toBe(wrongBody.error.message);
  });

  it('改密码先验旧密码，新旧相同被拒', async () => {
    const wrongOld = await postJson('/auth/password', { currentPassword: 'not-my-password', newPassword: 'newpass123' }, token);
    expect(wrongOld.status).toBe(400);
    expect(await errorCode(wrongOld)).toBe('WRONG_PASSWORD');

    const same = await postJson('/auth/password', { currentPassword: password, newPassword: password }, token);
    expect(same.status).toBe(400);
    expect(await errorCode(same)).toBe('SAME_PASSWORD');
  });

  it('改密码成功后旧密码失效、新密码可登录', async () => {
    const changed = await postJson('/auth/password', { currentPassword: password, newPassword: 'newpass123' }, token);
    expect(changed.status).toBe(204);

    const oldLogin = await postJson('/auth/login', { email, password });
    expect(oldLogin.status).toBe(401);
    const newLogin = await postJson('/auth/login', { email, password: 'newpass123' });
    expect(newLogin.status).toBe(200);

    const me = await fetch(`${base}/auth/me`, { headers: headers(token) });
    expect(me.status).toBe(200);
    userId = ((await me.json()) as { user: { id: string } }).user.id;
  });

  it('注销账号级联删除本人文档，旧 token 随即失效', async () => {
    const doc = await post('/documents', token, {
      title: '注销前的提纲',
      content: '这篇提纲用来验证注销账号时数据会被一并删掉，正文长度超过五十个字符。',
    });
    expect(doc.status).toBe(201);

    const removed = await fetch(`${base}/auth/account`, { method: 'DELETE', headers: headers(token) });
    expect(removed.status).toBe(204);

    const left = await prisma.document.count({ where: { userId } });
    expect(left).toBe(0);
    const me = await fetch(`${base}/auth/me`, { headers: headers(token) });
    expect(me.status).toBe(401);
    expect(await errorCode(me)).toBe('USER_NOT_FOUND');
  });
});

describe('核心主链路：提纲 → 出题 → 交卷 → 错题 → 复习方向', () => {
  const material = [
    'React 组件通过 props 接收父组件传入的数据。',
    'useState 返回当前状态和一个更新函数。',
    'useEffect 在依赖数组变化之后重新执行副作用。',
    '闭包会捕获定义时所在作用域里的变量。',
  ].join('\n');
  let token = '';
  let docId = '';
  let deckId = '';
  let wrongCardId = '';

  it('保存提纲并首次出题：201，创建卡组与 3 道题', async () => {
    token = await registerUser(base, 'flow@polaris.test', '主链路');
    const doc = await post('/documents', token, { title: 'React 状态管理', subject: 'React Native', content: material });
    expect(doc.status).toBe(201);
    docId = ((await doc.json()) as { document: { id: string } }).document.id;

    const practice = await post(`/documents/${docId}/practice`, token, { count: 3, types: ['blank'] });
    expect(practice.status).toBe(201);
    const data = (await practice.json()) as { deckId: string; created: boolean; cardCount: number };
    expect(data.created).toBe(true);
    expect(data.cardCount).toBe(3);
    deckId = data.deckId;
  });

  it('同一篇提纲再次出题复用原卡组：200，不新增题目', async () => {
    const again = await post(`/documents/${docId}/practice`, token, { count: 3, types: ['blank'] });
    expect(again.status).toBe(200);
    const data = (await again.json()) as { deckId: string; created: boolean; cardCount: number };
    expect(data.created).toBe(false);
    expect(data.deckId).toBe(deckId);
    expect(data.cardCount).toBe(3);
    expect(await prisma.card.count({ where: { deckId } })).toBe(3);
  });

  it('新卡组 3 道题全部进入今天的复习队列', async () => {
    const res = await fetch(`${base}/review/queue`, { headers: headers(token) });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { total: number; cards: { id: string; deckId: string; answer: string }[] };
    expect(data.total).toBe(3);
    expect(data.cards.every((card) => card.deckId === deckId)).toBe(true);
    expect(data.cards.every((card) => card.answer.length > 0)).toBe(true);
  });

  it('交卷判分：2 对 1 错，带空格/标点/大小写的答案仍算对', async () => {
    const deckRes = await fetch(`${base}/decks/${deckId}`, { headers: headers(token) });
    const { deck } = (await deckRes.json()) as { deck: { cards: { id: string; answer: string }[] } };
    expect(deck.cards).toHaveLength(3);
    const [first, second, third] = deck.cards;
    wrongCardId = third!.id;

    const res = await post('/attempts', token, {
      deckId,
      answers: [
        { cardId: first!.id, given: first!.answer },
        { cardId: second!.id, given: `  ${second!.answer.toUpperCase()}。 ` },
        { cardId: wrongCardId, given: '肯定不对的答案' },
      ],
    });
    expect(res.status).toBe(201);
    const data = (await res.json()) as {
      attempt: { score: number; total: number; accuracy: number };
      items: { cardId: string; correct: boolean; intervalDays: number }[];
    };
    expect(data.attempt.score).toBe(2);
    expect(data.attempt.total).toBe(3);
    expect(data.attempt.accuracy).toBe(67);
    expect(data.items.map((item) => item.correct)).toEqual([true, true, false]);
    expect(data.items.every((item) => item.intervalDays === 1)).toBe(true);
  });

  it('交卷事务落库：attempt 与 3 条 answer、答对卡重复次数 +1、答错卡难度下调并记入错题', async () => {
    const attempt = await prisma.attempt.findFirstOrThrow({ where: { deckId } });
    expect(attempt.score).toBe(2);
    expect(attempt.total).toBe(3);
    expect(await prisma.answer.count({ where: { attemptId: attempt.id } })).toBe(3);
    expect(await prisma.answer.count({ where: { attemptId: attempt.id, isCorrect: true } })).toBe(2);

    const cards = await prisma.card.findMany({ where: { deckId } });
    const wrong = cards.find((card) => card.id === wrongCardId)!;
    expect(wrong.repetitions).toBe(0);
    expect(wrong.easiness).toBeCloseTo(2.3, 5);
    expect(wrong.intervalDays).toBe(1);
    expect(wrong.dueAt.getTime()).toBeGreaterThan(Date.now());
    const correctOnes = cards.filter((card) => card.id !== wrongCardId);
    expect(correctOnes.every((card) => card.repetitions === 1 && card.easiness === 2.5)).toBe(true);

    const wrongItem = await prisma.wrongItem.findFirstOrThrow({ where: { userId: (await prisma.attempt.findFirstOrThrow({ where: { deckId } })).userId } });
    expect(wrongItem.cardId).toBe(wrongCardId);
    expect(wrongItem.wrongCount).toBe(1);
    expect(wrongItem.resolved).toBe(false);
  });

  it('交卷后今天的复习队列清空（全部推到明天）', async () => {
    const res = await fetch(`${base}/review/queue`, { headers: headers(token) });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { total: number; cards: unknown[] };
    expect(data.total).toBe(0);
    expect(data.cards).toEqual([]);
  });

  it('错题本与统计反映这一轮', async () => {
    const wrongRes = await fetch(`${base}/wrong-items`, { headers: headers(token) });
    expect(wrongRes.status).toBe(200);
    const wrongData = (await wrongRes.json()) as { total: number; items: { card: { id: string } }[] };
    expect(wrongData.total).toBe(1);
    expect(wrongData.items[0]!.card.id).toBe(wrongCardId);

    const statsRes = await fetch(`${base}/stats`, { headers: headers(token) });
    const stats = (await statsRes.json()) as {
      decks: number; cards: number; dueToday: number; attempts: number; accuracy: number; openWrongItems: number;
    };
    expect(stats.decks).toBe(1);
    expect(stats.cards).toBe(3);
    expect(stats.dueToday).toBe(0);
    expect(stats.attempts).toBe(1);
    expect(stats.accuracy).toBe(67);
    expect(stats.openWrongItems).toBe(1);
  });

  it('复习方向把有未消化错题的提纲排在首位，并带出薄弱点', async () => {
    const res = await fetch(`${base}/library/focus`, { headers: headers(token) });
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      headline: string;
      items: { documentId: string; action: string; priority: number; reason: string; short: string; weakPoints: string[] }[];
    };
    expect(data.items).toHaveLength(1);
    const top = data.items[0]!;
    expect(top.documentId).toBe(docId);
    expect(top.action).toBe('practice');
    expect(top.priority).toBe(125);
    expect(top.reason).toContain('1 处错题');
    expect(top.weakPoints).toHaveLength(1);
    expect(data.headline).toBe(top.short);
  });

  it('只重做错题并答对后错题消解，复习方向降为健康档', async () => {
    const res = await post('/attempts', token, {
      deckId,
      answers: [{ cardId: wrongCardId, given: '  ' + (await prisma.card.findUniqueOrThrow({ where: { id: wrongCardId } })).answer + ' ' }],
    });
    expect(res.status).toBe(201);
    const data = (await res.json()) as { attempt: { score: number; total: number } };
    expect(data.attempt.score).toBe(1);
    expect(data.attempt.total).toBe(1);

    const wrongRes = await fetch(`${base}/wrong-items`, { headers: headers(token) });
    expect(((await wrongRes.json()) as { total: number }).total).toBe(0);
    const stats = (await (await fetch(`${base}/stats`, { headers: headers(token) })).json()) as { accuracy: number; openWrongItems: number };
    expect(stats.openWrongItems).toBe(0);
    expect(stats.accuracy).toBe(75);

    const focus = (await (await fetch(`${base}/library/focus`, { headers: headers(token) })).json()) as {
      items: { priority: number; weakPoints: string[]; reason: string; accuracy: number }[];
    };
    expect(focus.items[0]!.weakPoints).toEqual([]);
    expect(focus.items[0]!.priority).toBe(10);
    expect(focus.items[0]!.accuracy).toBe(83);
  });

  it('提交不属于该卡组的 cardId 返回 400 CARD_MISMATCH', async () => {
    const res = await post('/attempts', token, {
      deckId,
      answers: [{ cardId: 'not-a-real-card', given: '随便答' }],
    });
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe('CARD_MISMATCH');
  });

  it('错题本的 includeResolved 按字面解析：false 不返回已消解记录，true 才返回', async () => {
    const off = await fetch(`${base}/wrong-items?includeResolved=false`, { headers: headers(token) });
    expect(((await off.json()) as { total: number }).total).toBe(0);
    const on = await fetch(`${base}/wrong-items?includeResolved=true`, { headers: headers(token) });
    const onData = (await on.json()) as { total: number; items: { resolved: boolean }[] };
    expect(onData.total).toBe(1);
    expect(onData.items[0]!.resolved).toBe(true);
  });
});

describe('社区问答：采纳与删除权限收在服务端', () => {
  let asker = '';
  let helper = '';
  let questionId = '';
  let answerId = '';

  it('提问者发帖 201，另一用户可以回答 201', async () => {
    asker = await registerUser(base, 'asker@polaris.test', '提问者');
    helper = await registerUser(base, 'helper@polaris.test', '回答者');
    const q = await post('/community/questions', asker, {
      title: 'useEffect 依赖数组什么时候会重新执行',
      body: '依赖数组里的值变了就重新执行吗？',
    });
    expect(q.status).toBe(201);
    questionId = ((await q.json()) as { question: { id: string } }).question.id;

    const a = await post(`/community/questions/${questionId}/answers`, helper, { body: '依赖里的值变了就会重新执行。' });
    expect(a.status).toBe(201);
    answerId = ((await a.json()) as { answer: { id: string } }).answer.id;
  });

  it('非提问者采纳回答返回 403 NOT_QUESTION_OWNER', async () => {
    const res = await post(`/community/questions/${questionId}/accept`, helper, { answerId });
    expect(res.status).toBe(403);
    expect(await errorCode(res)).toBe('NOT_QUESTION_OWNER');
  });

  it('提问者采纳后问题标记已解决，被采纳回答 accepted=true', async () => {
    const res = await post(`/community/questions/${questionId}/accept`, asker, { answerId });
    expect(res.status).toBe(204);
    const detail = await fetch(`${base}/community/questions/${questionId}`, { headers: headers(helper) });
    expect(detail.status).toBe(200);
    const data = (await detail.json()) as { resolved: boolean; answers: { id: string; accepted: boolean }[] };
    expect(data.resolved).toBe(true);
    expect(data.answers.filter((a) => a.accepted).map((a) => a.id)).toEqual([answerId]);
  });

  it('非提问者删帖 404，提问者删帖 204 且问题不再存在', async () => {
    const denied = await fetch(`${base}/community/questions/${questionId}`, { method: 'DELETE', headers: headers(helper) });
    expect(denied.status).toBe(404);
    const ok = await fetch(`${base}/community/questions/${questionId}`, { method: 'DELETE', headers: headers(asker) });
    expect(ok.status).toBe(204);
    const gone = await fetch(`${base}/community/questions/${questionId}`, { headers: headers(asker) });
    expect(gone.status).toBe(404);
  });
});

describe('游客模式：跳过登录拿到一次性账号', () => {
  it('POST /auth/guest 201，返回 guest=true，账号不带密码可登录', async () => {
    const res = await fetch(`${base}/auth/guest`, { method: 'POST' });
    expect(res.status).toBe(201);
    const data = (await res.json()) as { token: string; user: { email: string; nickname: string; guest: boolean } };
    expect(data.user.guest).toBe(true);
    expect(data.user.nickname).toMatch(/^游客\d{4}$/);
    expect(data.user.email).toMatch(/^guest-[0-9a-f]{8}@guest\.polaris\.local$/);

    const me = await fetch(`${base}/auth/me`, { headers: headers(data.token) });
    expect(me.status).toBe(200);
    const meData = (await me.json()) as { user: { guest: boolean } };
    expect(meData.user.guest).toBe(true);

    const login = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: data.user.email, password: 'guest1234' }),
    });
    expect(login.status).toBe(401);
  });

  it('两个游客账号互不相同，普通注册用户 guest=false', async () => {
    const one = (await (await fetch(`${base}/auth/guest`, { method: 'POST' })).json()) as { user: { id: string } };
    const two = (await (await fetch(`${base}/auth/guest`, { method: 'POST' })).json()) as { user: { id: string } };
    expect(one.user.id).not.toBe(two.user.id);

    const login = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'alice@polaris.test', password: 'password123' }),
    });
    expect(((await login.json()) as { user: { guest: boolean } }).user.guest).toBe(false);
  });

  it('游客账号注销后 204，原 token 随之失效', async () => {
    const created = (await (await fetch(`${base}/auth/guest`, { method: 'POST' })).json()) as { token: string };
    const del = await fetch(`${base}/auth/account`, { method: 'DELETE', headers: headers(created.token) });
    expect(del.status).toBe(204);
    const me = await fetch(`${base}/auth/me`, { headers: headers(created.token) });
    expect(me.status).toBe(401);
  });
});

describe('长材料不再被 20000 字上限拦截', () => {
  const longText = '这是一句用来凑长度的课程讲义原文，覆盖了章节里的一个知识点。\n'.repeat(1100); // 约 3.3 万字

  it('POST /outline 收下 3 万字以上材料并返回简介结构', async () => {
    expect(longText.length).toBeGreaterThan(30000);
    const res = await post('/outline', tokenA, { text: longText, title: '长讲义' });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { title: string; sections: { heading: string; points: string[] }[] };
    expect(data.title).toBe('长讲义');
    expect(data.sections.length).toBeGreaterThan(0);
    expect(data.sections[0]!.points.length).toBeGreaterThan(0);
  });

  it('POST /decks 收下超长原文并正常出题', async () => {
    const res = await post('/decks', tokenA, { title: '长讲义卡组', sourceText: longText, count: 3, types: ['blank'] });
    expect(res.status).toBe(201);
    const data = (await res.json()) as { deck: { id: string; cards: unknown[] } };
    expect(data.deck.id).toBeTruthy();
    expect(data.deck.cards.length).toBe(3);
  });
});

describe('多格式导出接口', () => {
  let exportDocId = '';

  it('先建一篇带中文标题的提纲用于导出', async () => {
    const res = await post('/documents', tokenA, {
      title: '移动端导出测试',
      content: '# 移动端导出测试\n\n## 章节一\n\n- 要点甲\n- 要点乙',
    });
    expect(res.status).toBe(201);
    exportDocId = ((await res.json()) as { document: { id: string } }).document.id;
  });

  it('md / txt / docx / pdf 四种格式都返回对应类型与可下载文件', async () => {
    const expected = {
      md: { mime: 'text/markdown', magic: '# 移动端导出测试' },
      txt: { mime: 'text/plain', magic: '- 要点甲' },
      docx: { mime: 'wordprocessingml', magic: 'PK' },
      pdf: { mime: 'application/pdf', magic: '%PDF-' },
    } as const;
    for (const format of ['md', 'txt', 'docx', 'pdf'] as const) {
      const res = await fetch(`${base}/documents/${exportDocId}/export?format=${format}`, {
        headers: { authorization: `Bearer ${tokenA}` },
      });
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain(expected[format].mime);
      const disposition = res.headers.get('content-disposition') ?? '';
      expect(disposition).toContain('attachment');
      expect(disposition).toContain(encodeURIComponent(`移动端导出测试.${format}`));
      const buf = Buffer.from(await res.arrayBuffer());
      if (format === 'md' || format === 'txt') {
        expect(buf.toString('utf-8')).toContain(expected[format].magic);
      } else {
        expect(buf.subarray(0, expected[format].magic.length).toString('latin1')).toBe(expected[format].magic);
      }
    }
  });

  it('不传 format 默认导出 md；非法 format 返回 400', async () => {
    const ok = await fetch(`${base}/documents/${exportDocId}/export`, {
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toContain('text/markdown');

    const bad = await fetch(`${base}/documents/${exportDocId}/export?format=csv`, {
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(bad.status).toBe(400);
  });

  it('他人文档导出返回 404，无 token 返回 401', async () => {
    const other = await fetch(`${base}/documents/${exportDocId}/export?format=pdf`, {
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(other.status).toBe(404);
    const anon = await fetch(`${base}/documents/${exportDocId}/export?format=pdf`);
    expect(anon.status).toBe(401);
  });
});

describe('搜索与提问接口', () => {
  it('TC-S01 纯检索模式同时命中库内提纲文档和卡组，且不搜出他人材料', async () => {
    const alice = await prisma.user.findUniqueOrThrow({ where: { email: 'alice@polaris.test' } });
    const doc = await prisma.document.create({
      data: {
        userId: alice.id,
        kind: 'outline',
        subject: '测试科目',
        title: '量子谐振腔笔记',
        content: '量子谐振腔 quantumzeta9 的谐振频率由腔长和折射率决定，常用于激光选频。',
      },
    });
    const deck = await prisma.deck.create({
      data: { userId: alice.id, title: '光学卡组', sourceText: 'nebulakey77 是指模拟测试用的特定滤波器参数组合，带宽为 20 nm。' },
    });
    await prisma.card.create({
      data: { deckId: deck.id, type: 'blank', prompt: 'nebulakey77 对应的带宽是多少？', answer: '20 nm' },
    });

    const docRes = await post('/search', tokenA, { query: 'quantumzeta9', scope: 'materials' });
    expect(docRes.status).toBe(200);
    const docBody = (await docRes.json()) as { mode: string; answer: string | null; hits: { kind: string; documentId: string | null }[] };
    expect(docBody.mode).toBe('search-only');
    expect(docBody.answer).toBeNull();
    expect(docBody.hits.some((h) => h.kind === 'outline' && h.documentId === doc.id)).toBe(true);

    const deckRes = await post('/search', tokenA, { query: 'nebulakey77', scope: 'materials' });
    const deckBody = (await deckRes.json()) as { hits: { kind: string; deckId: string | null }[] };
    expect(deckBody.hits.some((h) => h.deckId === deck.id)).toBe(true);

    // tokenB 搜同样关键词，看不到 tokenA 的文档
    const bobRes = await post('/search', tokenB, { query: 'quantumzeta9', scope: 'materials' });
    const bobBody = (await bobRes.json()) as { hits: { documentId: string | null }[] };
    expect(bobBody.hits.every((h) => h.documentId !== doc.id)).toBe(true);
  });

  it('TC-S02 纯检索无命中时返回空列表，不伪造 AI 回答', async () => {
    const res = await post('/search', tokenA, { query: '不存在词条zxqw9876', scope: 'materials' });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { hits: unknown[]; answer: string | null };
    expect(body.hits).toEqual([]);
    expect(body.answer).toBeNull();
  });

  it('TC-S03 短于 2 字、非法 scope 返回 400，无 token 返回 401', async () => {
    const short = await post('/search', tokenA, { query: 'a' });
    const badScope = await post('/search', tokenA, { query: '合法关键词', scope: 'everything' });
    const anon = await fetch(`${base}/search`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: '合法关键词' }),
    });
    expect(short.status).toBe(400);
    expect(badScope.status).toBe(400);
    expect(anon.status).toBe(401);
  });
});
