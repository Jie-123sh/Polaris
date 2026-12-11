# 项目大纲与三人分工

课程：CS385FZ Mobile Application Development · 2026-27 S1
选题：个人提纲库 → 每人复习方向（Polaris）
版本：v2（2026-12-11）

---

## 1. 一句话定位

每个人把自己的课件、笔记整理成提纲，存进属于自己的提纲库；App 盯着这个人的库——哪一节错得多、哪篇很久没碰、哪些卡今天到期——算出他今天该复习什么，具体到「哪一篇、哪一节、为什么」。

对标产品：Quizlet、Knowt、RemNote、Anki。差异点在于**它们回答「给你什么题」，Polaris 回答「你今天该看哪儿」**：题只是量掌握程度的尺子，首页第一屏是方向而不是题库。

---

## 2. 目标用户与场景

| 用户 | 场景 | 痛点 |
|---|---|---|
| 大学生（主要） | 考前把 Lecture 笔记变成自测题 | 手抄题太慢，看笔记会产生「我记住了」的错觉 |
| 语言学习者 | 一段英文文章 → 单词填空 | 找不到现成题库 |
| 备考者 | 讲义 PDF 复制文字 → 反复练错题 | 错题散落各处 |

核心价值：从「读」变成「测」。读是被动输入，测才能暴露漏洞。

---

## 3. 功能范围

### 3.1 MVP（必须做完，直接对应 25 分功能分）

| 编号 | 功能 | 验收标准 |
|---|---|---|
| F1 | 邮箱注册 / 登录 | 密码 bcrypt 存储，返回 JWT，token 失效有提示 |
| F2 | 粘贴文本建卡组 | 支持中英文，文本 50-20000 字符，服务端校验长度 |
| F3 | AI 生成题目 | 一次生成 5-20 题，题目类型含选择题与填空题，返回结构化 JSON |
| F4 | 答题 | 逐题作答，即时反馈对错，显示解析 |
| F5 | 成绩页 | 显示得分、用时、错题清单 |
| F6 | 错题本 | 按卡组聚合错题，可单独重练 |
| F7 | 间隔重复复习 | 到期卡片进入「今日待复习」，答对间隔延长，答错重置 |
| F8 | 卡组管理 | 列表、详情、删除、查看已有题目 |
| F9 | 题目手动编辑 | AI 生成的题可改题干/答案/解析，或删掉重生成（AI 质量兜底） |

### 3.2 加分项（时间够再做，对应 15 分完整性）

- 学习统计（连续天数、正确率趋势）
- 题目难度标记（答错 2 次自动标为「难」）
- 卡组导出为 Markdown / 分享文本
- 深色模式

### 3.3 明确不做（写进报告，说明 scope 边界）

- 不做 PDF / 图片上传与 OCR（纯文本粘贴，规避解析链路风险）
- 不做社交、排行榜、卡组市场
- 不做离线缓存与冲突合并
- 不做第三方登录（Google / Apple）
- 不做推送通知（提醒功能只在 App 内显示待复习数）

---

## 4. 技术架构

```
┌─────────────────────────────┐
│  Expo App (React Native)    │
│  expo-router · TypeScript   │
│  SecureStore 存 JWT         │
└──────────────┬──────────────┘
               │ HTTPS / JSON
┌──────────────▼──────────────┐
│  Express API (TypeScript)   │
│  JWT 中间件 · zod 校验       │
│  ├─ routes/   路由层         │
│  ├─ services/ 业务逻辑       │
│  └─ lib/srs   间隔重复算法    │
└───────┬──────────────┬──────┘
        │              │
┌───────▼──────┐  ┌────▼─────────────────┐
│ SQLite       │  │ AI Provider          │
│ via Prisma   │  │ OpenAI 兼容协议       │
│ 6 张表        │  │ 无 key 时降级规则生成  │
└──────────────┘  └──────────────────────┘
```

选型理由（报告里要写）：

- **Expo Router** 文件式路由，页面多了不用手写 navigator，报告里的导航图能与目录结构一一对应
- **SQLite + Prisma** 零配置、单文件，评审 clone 下来不用装数据库；schema 能直接画 ER 图
- **OpenAI 兼容协议** 换供应商只改环境变量，不锁死某一家
- **降级生成器** 没有 API key 也能跑通全流程，避免演示当天网络或额度出问题

---

## 5. 数据模型

| 表 | 字段 | 说明 |
|---|---|---|
| `users` | id, email, password_hash, nickname, created_at | 邮箱唯一索引 |
| `decks` | id, user_id, title, source_text, created_at, updated_at | source_text 存原始粘贴文本，便于重新生成 |
| `cards` | id, deck_id, type, prompt, options, answer, explanation, easiness, interval_days, repetitions, due_at, last_reviewed_at | type ∈ {mc, blank}；options 存 JSON 数组；后四个字段是 SM-2 状态 |
| `attempts` | id, user_id, deck_id, score, total, started_at, finished_at | 一次练习一条 |
| `answers` | id, attempt_id, card_id, given, is_correct, created_at | 逐题作答明细，成绩页与解析用它 |
| `wrong_items` | id, user_id, card_id, wrong_count, last_wrong_at, resolved | 错题本，同一题累计错误次数 |

ER 关系：users 1-N decks 1-N cards；attempts N-1 users、N-1 decks；answers N-1 attempts、N-1 cards；wrong_items N-1 users、N-1 cards。

---

## 6. API 契约

统一前缀 `/api`，除注册登录外都要 `Authorization: Bearer <token>`。错误统一 `{ error: { code, message } }`。

| 方法 | 路径 | 入参 | 出参 | 负责 |
|---|---|---|---|---|
| POST | `/auth/register` | email, password, nickname | token, user | 后端 |
| POST | `/auth/login` | email, password | token, user | 后端 |
| GET | `/auth/me` | — | user | 后端 |
| GET | `/decks` | — | deck 列表（含卡片数、待复习数） | 后端 |
| POST | `/decks` | title, sourceText, count, types[] | deck + 生成的 cards | 后端 + AI |
| GET | `/decks/:id` | — | deck + cards | 后端 |
| DELETE | `/decks/:id` | — | 204 | 后端 |
| POST | `/decks/:id/generate` | count, types[] | 新增 cards | 后端 + AI |
| PATCH | `/cards/:id` | prompt, options, answer, explanation | card | 后端 |
| DELETE | `/cards/:id` | — | 204 | 后端 |
| POST | `/attempts` | deckId, answers[{cardId, given}] | 成绩 + 逐题结果 + 更新后的 due | 后端 |
| GET | `/review/queue` | limit | 到期卡片（跨卡组） | 后端 |
| GET | `/wrong-items` | deckId? | 错题列表 | 后端 |
| POST | `/wrong-items/:id/resolve` | — | 204 | 后端 |

共 14 个端点，其中 3 个是硬性要求，其余支撑功能完整度。

---

## 7. 页面清单与导航

| # | 页面 | 路由 | 内容 |
|---|---|---|---|
| 1 | 登录 | `/login` | 邮箱 + 密码，错误提示，跳注册 |
| 2 | 注册 | `/register` | 邮箱 + 密码 + 昵称，客户端校验 |
| 3 | 卡组列表（首页） | `/` | 卡组卡片、待复习数徽标、新建按钮 |
| 4 | 新建卡组 | `/deck/new` | 标题输入、大文本框、题量与题型选择、生成中状态 |
| 5 | 卡组详情 | `/deck/[id]` | 题目列表、开始练习、重新生成、删除 |
| 6 | 答题 | `/quiz/[deckId]` | 进度条、题干、选项、即时对错、解析 |
| 7 | 成绩页 | `/quiz/[deckId]/result` | 得分环、用时、错题清单、再来一次 |
| 8 | 错题本 | `/wrong` | 按卡组分组，点击重练 |
| 9 | 复习队列 | `/review` | 到期卡片，一张张过 |
| 10 | 我的 | `/profile` | 昵称、学习统计、退出登录 |

导航结构：未登录 → 登录/注册；登录后 → 底部 Tab（首页 / 错题本 / 我的），首页内栈式进入新建、详情、答题、成绩。

---

## 8. AI 设计

### 8.1 调用方式

- 单次请求把 sourceText 切片（超过 6000 字符分段），每段生成对应数量的题
- 输出强制 JSON，用 zod 校验；校验失败重试 1 次，再失败走降级生成器
- 超时 30 秒，失败不清空用户已输入的文本

### 8.2 Prompt 结构（要点）

1. 角色：命题老师
2. 约束：只能用原文信息，不得引入外部知识；选择题 4 个选项且只有 1 个正确；填空题挖掉的是关键词
3. 输出 schema：`{ "cards": [{ "type": "mc|blank", "prompt": "", "options": [], "answer": "", "explanation": "" }] }`
4. 语言跟随原文语言

### 8.3 降级生成器（无 key 时）

- 按标点切句，过滤长度 < 20 字符的句子
- 填空题：取句中一个长度 ≥ 4 的实词（英文按词长，中文按 2-4 字词）挖空
- 选择题：正确项为该词，干扰项从同一文本的其他句子随机取词
- 解析：直接引用原句

不追求质量，只保证「没有 key 也能演示完整流程」。

### 8.4 成本

按 DeepSeek 价格粗算，一次生成 10 题约 1500 token 输入 + 800 输出，成本可忽略；`ai_logs` 表记录调用耗时与 token 数，作为报告 Evaluation 的数据来源。

---

## 9. 间隔重复规则（SM-2 简化版）

每次作答按对错映射为质量分 q：答对且首次即对 = 5，答对但看过解析 = 4，答错 = 2。

| 情况 | repetitions | interval | easiness |
|---|---|---|---|
| q < 3（答错） | 归零 | 1 天 | -0.2，下限 1.3 |
| q ≥ 3 且 repetitions = 0 | 1 | 1 天 | 不变 |
| q ≥ 3 且 repetitions = 1 | 2 | 3 天 | 不变 |
| q ≥ 3 且 repetitions ≥ 2 | +1 | round(上次 interval × easiness) | +0.1，上限 2.8 |

`due_at = 本次作答时间 + interval 天`。这套逻辑写成纯函数 `lib/srs.ts`，配单元测试（输入历史 → 期望间隔），是 Testing 一节的主要素材。

---

## 10. 里程碑

按「剩余 4 周」排，实际截止日期填进来后按比例压缩。

| 周 | 目标 | 交付 |
|---|---|---|
| W1 | 骨架跑通：注册登录 + 一条真数据落库 | 仓库可 clone 能启动，Postman 能调通 3 个端点 |
| W2 | 主链路：建卡组 → AI 出题 → 答题 → 成绩页 | App 能完整走一遍，AI 真调通 |
| W3 | 错题本 + 复习队列 + SM-2 + 单测 | 测试通过率 100%，错题能重练 |
| W4 | 收尾：统计、打磨 UI、README、录视频、写报告 | 全部交付物 |

每周一次 30 分钟同步，只看「跑通了吗」和「卡在哪」，不做进度汇报。

---

## 11. 三人分工

按「一个人能独立完成并能自测」的原则切，不按前端/后端硬切，避免互相等。

### 成员 A — 前端与交互（约 40% 工作量）

| 序号 | 任务 | 产出文件 | 依赖 | 验收 |
|---|---|---|---|---|
| A1 | Expo 脚手架、目录结构、TypeScript 配置 | `client/`、`app.json`、`tsconfig.json` | 无 | `npx expo start` 能起 |
| A2 | 设计 token（颜色、字号、间距、圆角） | `client/theme.ts` | 无 | 所有页面统一引用，无硬编码色值 |
| A3 | API 客户端 + JWT 存取 + 401 拦截 | `client/lib/api.ts`、`client/lib/auth.tsx` | B1、B2 | token 过期自动回登录页 |
| A4 | 登录页、注册页 | `app/(auth)/login.tsx`、`register.tsx` | A3 | 错误提示正确，能注册成功 |
| A5 | 卡组列表、卡组详情 | `app/(tabs)/index.tsx`、`app/deck/[id].tsx` | B4 | 数据来自接口，下拉刷新可用 |
| A6 | 新建卡组页（粘贴 + 题量 + 生成中状态） | `app/deck/new.tsx` | B3、C1 | 生成期间有明确 loading，失败可重试 |
| A7 | 答题页、成绩页 | `app/quiz/[deckId]/index.tsx`、`result.tsx` | B6 | 对错反馈即时，成绩与后端一致 |
| A8 | 错题本、复习队列、我的 | `app/(tabs)/wrong.tsx`、`app/review.tsx`、`profile.tsx` | B7、B8 | 空状态有文案，不是白屏 |

### 成员 B — 后端、数据库与算法（约 35%）

| 序号 | 任务 | 产出文件 | 依赖 | 验收 |
|---|---|---|---|---|
| B1 | Express 骨架、错误处理中间件、zod 校验统一封装 | `server/src/index.ts`、`middleware/` | 无 | 错误返回格式统一 |
| B2 | Prisma schema + 迁移 + 种子数据 | `server/prisma/schema.prisma`、`seed.ts` | 无 | `prisma migrate dev` 一条命令建库 |
| B3 | 注册登录 + JWT 中间件 + bcrypt | `routes/auth.ts`、`middleware/auth.ts` | B1 | 密码错误返回 401，token 伪造被拒 |
| B4 | 卡组 CRUD | `routes/decks.ts` | B2 | 只能访问自己的数据（越权测试） |
| B5 | SM-2 算法纯函数 + 单元测试 | `src/lib/srs.ts`、`srs.test.ts` | 无 | 覆盖 4 种分支，边界值有测 |
| B6 | 判分与提交（写 attempts / answers / 更新 due） | `routes/attempts.ts` | B5 | 事务保证，半途失败不留脏数据 |
| B7 | 错题本接口 | `routes/wrongItems.ts` | B6 | 同一题累计错误次数正确 |
| B8 | 复习队列接口 | `routes/review.ts` | B5 | 只返回 `due_at <= now` |

### 成员 C — AI、测试与交付物（约 25%）

| 序号 | 任务 | 产出文件 | 依赖 | 验收 |
|---|---|---|---|---|
| C1 | AI Provider 抽象 + OpenAI 兼容调用 + zod 校验 + 重试 | `server/src/services/ai/` | B1 | 换 base_url 即可换供应商 |
| C2 | Prompt 设计 + 中英文各 5 组真实文本调优 | `services/ai/prompts.ts`、`samples/` | C1 | 中文 90% 以上题目通顺可用 |
| C3 | 降级生成器（无 key 可用） | `services/ai/fallback.ts` | 无 | 删掉 API key 全流程仍能跑 |
| C4 | 集成测试（supertest：注册→建卡组→答题→错题） | `server/tests/e2e.test.ts` | B6 | 一条命令跑完，覆盖主链路 |
| C5 | `ai_logs` 统计与耗时数据整理 | `routes/stats.ts` | C1 | 报告 Evaluation 有真实数据 |
| C6 | README（说明、启动步骤、截图、视频链接） | `README.md` | A6、A7 | 新人照做能跑起来 |
| C7 | 报告 PDF 撰写与排版（七节结构） | `docs/report/` | 全部 | 20-25 页，含架构图、ER 图、测试表 |

分工原则：C 的三块（AI / 测试 / 文档）都能独立推进，不会因为 A、B 没做完就空等；C4 要等 B6，但 C1-C3 可以先做。

---

## 12. 每个人需要准备什么

### 三人共同

- **Node.js 20 或 22**（`node -v` 确认，不要用 18）
- **npm 可用源**：当前本机 npm 官方源与镜像都连不上（详见第 14 节阻塞项），必须先解决
- **Expo Go** App（iOS 或 Android 手机装一个，扫码调试）
- **Git** + GitHub 账号，已加入仓库协作者
- **VS Code** 或 WebStorm，装 ESLint + Prisma 插件
- 一个共享的 `.env.example`（真 key 不提交）

### 成员 A 额外

- 手机与电脑同一 Wi-Fi（Expo 局域网模式）
- 不需要 Android Studio / Xcode，除非要打包 APK

### 成员 B 额外

- 会用 Prisma Studio（`npx prisma studio` 看数据，调试神器）
- 会用 Postman 或 VS Code REST Client 手测接口

### 成员 C 额外

- **AI API key**：DeepSeek 或任意 OpenAI 兼容服务，团队共用一个，写进 `server/.env`
- 至少 10 段真实文本素材（中英各半，从 Lecture 笔记里取，长度 500-3000 字）
- 录屏工具：手机自带录屏即可，或用 `npx expo start` 的网页模式录

### 需要立刻确认的四件事

| 事项 | 为什么现在要定 |
|---|---|
| 团队编号（teamX） | 提交文件名 `CS385_final_project_teamX_MU-student-number.zip`，晚改要重命名一堆文件 |
| 三人的学号与姓名 | 报告封面、提交文件名 |
| 真实截止日期 | 现在按 4 周排，要按实际剩余时间压缩 |
| 是否统一用 TypeScript | 影响 A、B 两人的脚手架，中途改成本高（建议：是） |

---

## 13. 协作规范

- 分支：`main` 保护，功能分支 `feat/a-login`、`feat/b-attempts`，命名带成员字母
- 提交信息：`feat(scope): 说明` / `fix(scope): 说明`，一次提交只做一件事。评分明确看「提交历史是否有意义」
- 合并：走 Pull Request，至少一人 review，禁止直接推 main
- 每日结束前推一次，不攒到周末
- 共用文件（README、schema、API 契约）改动先群里说一声

---

## 14. 当前阻塞项

1. **npm 源不可达**：本机 `curl registry.npmjs.org` 与 `registry.npmmirror.com` 都超时（返回 000）。这意味着 `npm install`、`npx create-expo-app` 全部跑不了。需要在各自终端执行 `npm ping` 确认，若是网络限制就配代理，若是镜像问题就 `npm config set registry https://registry.npmmirror.com`。
2. **git 连不上 GitHub**：`git clone` 报 `schannel: failed to receive handshake`，与上一条同源。仓库已建好但远端为空。
3. **仓库目前只有本地一次提交**，等网络通了再推。

---

## 15. 交付物清单

| 交付物 | 负责人 | 状态 |
|---|---|---|
| GitHub 仓库（代码 + 提交历史） | 全员 | 仓库已建，待首次推送 |
| README（说明 + 截图 + 视频链接） | C | ⬜ |
| 1-3 分钟演示视频 | C（A 配合录屏） | ⬜ |
| 报告 PDF（七节，20-25 页） | C 主笔，A、B 各写自己那节的原始素材 | ⬜ |
| `CS385_final_project_teamX_MU-student-number.zip` | B 打包 | ⬜ |
