/**
 * 非 AI 接口响应时间基准（NFR-03 / 报告 6.1）
 *
 * 用法（先启动一个指向副本库的后端，别对着 dev.db 跑写接口）：
 *   cp prisma/dev.db prisma/perf.db
 *   PORT=4399 DATABASE_URL="file:./perf.db" AI_API_KEY="" AI_BASE_URL="" npx tsx src/index.ts
 *   BASE_URL=http://127.0.0.1:4399 npx tsx scripts/bench.ts [每个接口的样本数，默认 50]
 *
 * 每个接口先发 5 次预热（不计入），再顺序发 N 次，记录墙钟毫秒：
 * 输出 min / p50 / p95（nearest-rank）/ max / 平均值 与异常状态码次数。
 * 只打非 AI 路径：出题（/documents/:id/practice）、拍题、AI 搜索不在此脚本里。
 */
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4000';
const N = Number(process.argv[2] ?? 50);
const WARMUP = 5;

type Call = {
  id: string;
  name: string;
  method: 'GET' | 'POST' | 'PATCH';
  path: string;
  auth?: boolean;
  body?: () => unknown;
  ok?: (status: number) => boolean;
};

function pct(sorted: number[], p: number): number {
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))];
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

async function request(token: string | null, call: Call): Promise<Response> {
  const headers: Record<string, string> = {};
  if (call.auth && token) headers.Authorization = `Bearer ${token}`;
  let body: string | undefined;
  if (call.body) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(call.body());
  }
  return fetch(`${BASE}${call.path}`, { method: call.method, headers, body });
}

async function main() {
  const health = await fetch(`${BASE}/api/health`);
  if (!health.ok) throw new Error(`健康检查失败: ${health.status}`);
  const healthBody = (await health.json()) as { aiEnabled: boolean };
  if (healthBody.aiEnabled) {
    console.warn('[bench] 警告：服务端 AI 已启用，请确认这里只测了非 AI 接口');
  }

  const loginRes = await request(null, {
    id: 'login',
    name: 'POST /api/auth/login',
    method: 'POST',
    path: '/api/auth/login',
    body: () => ({ email: 'demo@mu.ie', password: 'demo1234' }),
  });
  if (!loginRes.ok) throw new Error(`登录失败: ${loginRes.status} ${await loginRes.text()}`);
  const { token } = (await loginRes.json()) as { token: string };

  const docsBody = (await (await request(token, { id: 'd', name: '', method: 'GET', path: '/api/documents', auth: true })).json()) as Record<string, unknown>;
  const docs = (Array.isArray(docsBody.documents) ? docsBody.documents : Array.isArray(docsBody.items) ? docsBody.items : []) as Array<{ id: string }>;
  const decksBody = (await (await request(token, { id: 'k', name: '', method: 'GET', path: '/api/decks', auth: true })).json()) as Record<string, unknown>;
  const decks = (Array.isArray(decksBody.decks) ? decksBody.decks : Array.isArray(decksBody.items) ? decksBody.items : []) as Array<{ id: string }>;
  if (!docs[0] || !decks[0]) throw new Error('演示账号缺少文档或卡组，先跑 npx tsx scripts/seed-demo.ts');
  const docId = docs[0].id;
  const deckId = decks[0].id;

  const deckDetail = (await (await request(token, { id: 'kd', name: '', method: 'GET', path: `/api/decks/${deckId}`, auth: true })).json()) as {
    deck: { cards?: Array<{ id: string }> };
  };
  const cardId = deckDetail.deck.cards?.[0]?.id;

  let titleFlip = false;
  let nickFlip = false;
  const calls: Call[] = [
    { id: 'R1', name: 'GET /api/health', method: 'GET', path: '/api/health' },
    { id: 'R2', name: 'POST /api/auth/login', method: 'POST', path: '/api/auth/login', body: () => ({ email: 'demo@mu.ie', password: 'demo1234' }) },
    { id: 'R3', name: 'GET /api/auth/me', method: 'GET', path: '/api/auth/me', auth: true },
    { id: 'R4', name: 'GET /api/documents', method: 'GET', path: '/api/documents', auth: true },
    { id: 'R5', name: 'GET /api/documents/:id', method: 'GET', path: `/api/documents/${docId}`, auth: true },
    { id: 'R6', name: 'GET /api/library', method: 'GET', path: '/api/library', auth: true },
    { id: 'R7', name: 'GET /api/library/focus', method: 'GET', path: '/api/library/focus', auth: true },
    { id: 'R8', name: 'GET /api/review/queue', method: 'GET', path: '/api/review/queue', auth: true },
    { id: 'R9', name: 'GET /api/stats', method: 'GET', path: '/api/stats', auth: true },
    { id: 'R10', name: 'GET /api/wrong-items', method: 'GET', path: '/api/wrong-items', auth: true },
    { id: 'R11', name: 'GET /api/community/questions', method: 'GET', path: '/api/community/questions', auth: true },
    { id: 'R12', name: 'GET /api/decks/:id', method: 'GET', path: `/api/decks/${deckId}`, auth: true },
    {
      id: 'W1',
      name: 'POST /api/documents',
      method: 'POST',
      path: '/api/documents',
      auth: true,
      body: () => ({ title: 'p95 bench note', content: '# bench\n\nA short outline used to time an insert.', subject: 'Bench' }),
    },
    {
      id: 'W2',
      name: 'PATCH /api/documents/:id',
      method: 'PATCH',
      path: `/api/documents/${docId}`,
      auth: true,
      body: () => {
        titleFlip = !titleFlip;
        return { title: titleFlip ? 'Bench Title A' : 'Bench Title B' };
      },
    },
    {
      id: 'W3',
      name: 'PATCH /api/auth/profile',
      method: 'PATCH',
      path: '/api/auth/profile',
      auth: true,
      body: () => {
        nickFlip = !nickFlip;
        return { nickname: nickFlip ? 'demo-a' : 'demo-b' };
      },
    },
  ];
  if (cardId) {
    calls.push({
      id: 'W4',
      name: 'POST /api/attempts',
      method: 'POST',
      path: '/api/attempts',
      auth: true,
      body: () => ({ deckId, answers: [{ cardId, given: 'bench', usedExplanation: false }] }),
    });
  }

  console.log(`# 非 AI 接口响应时间（N=${N}，预热 ${WARMUP} 次不计，顺序请求，单向墙钟 ms）\n`);
  console.log(`- 地址：${BASE}　Node ${process.version}　时间：${new Date().toISOString()}`);
  console.log(`- 样本：演示账号 demo@mu.ie（${docs.length} 篇文档 / ${decks.length} 个卡组），每接口 ${N} 次\n`);
  console.log('| ID | Endpoint | n | min | p50 | p95 | max | mean | non-2xx |');
  console.log('|---|---|---:|---:|---:|---:|---:|---:|---:|');

  let overBudget = 0;
  for (const call of calls) {
    for (let i = 0; i < WARMUP; i++) await (await request(token, call)).text();
    const samples: number[] = [];
    let bad = 0;
    for (let i = 0; i < N; i++) {
      const started = performance.now();
      const res = await request(token, call);
      const ms = performance.now() - started;
      await res.text();
      samples.push(ms);
      if (res.status < 200 || res.status >= 300) bad += 1;
    }
    const sorted = [...samples].sort((a, b) => a - b);
    const mean = samples.reduce((sum, v) => sum + v, 0) / samples.length;
    const p95 = pct(sorted, 95);
    if (p95 > 300) overBudget += 1;
    console.log(
      `| ${call.id} | ${call.name} | ${samples.length} | ${round1(sorted[0])} | ${round1(pct(sorted, 50))} | ${round1(p95)} | ${round1(sorted[sorted.length - 1])} | ${round1(mean)} | ${bad} |`,
    );
  }
  console.log(`\nP95 超过 300 ms 的接口数：${overBudget}/${calls.length}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
