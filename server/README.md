# server — Express + Prisma

```bash
cp .env.example .env
npm install
npx prisma migrate dev --name init
npm run dev        # http://localhost:4000/api/health
npm test           # Vitest，覆盖 SM-2
npm run db:studio  # 可视化看数据
```

## 分层

| 目录 | 职责 |
|---|---|
| `src/index.ts` | 组装 app、挂路由、错误处理 |
| `src/routes/` | 只做「收参数 → 调逻辑 → 返回」，不写复杂业务 |
| `src/services/ai/` | `provider` 调模型并校验，`prompts` 管提示词，`fallback` 无 key 时兜底 |
| `src/lib/srs.ts` | SM-2 纯函数，可单测 |
| `src/middleware/` | `auth` 验 JWT，`error` 统一错误体 |

## 约定

- 入参一律过 zod，不在路由里手写 if 校验
- 业务错误抛 `ApiError(status, code, message)`，别自己 res.status().json()
- 异步路由包 `wrap()`，否则 Express 4 接不住 promise 的异常
- 涉及多表写入的操作用 `prisma.$transaction`
- 越权检查写在查询条件里（`where: { id, userId }`），不靠先查再判断

## 环境变量

| 变量 | 必填 | 说明 |
|---|---|---|
| `PORT` | 否 | 默认 4000 |
| `DATABASE_URL` | 是 | `file:./dev.db` |
| `JWT_SECRET` | 是 | 生产环境必须换成随机长串 |
| `AI_BASE_URL` | 否 | OpenAI 兼容的 base url，如 `https://api.deepseek.com/v1` |
| `AI_API_KEY` | 否 | 留空则用降级生成器 |
| `AI_MODEL` | 否 | 默认 `deepseek-chat` |
