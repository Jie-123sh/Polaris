# 项目大纲与三人分工

课程：CS385FZ Mobile Application Development · 2026-27 S1
组号：14
选题：个人提纲库 → 每人复习方向（Polaris）
版本：v3（2026-12-11）

> 注：本文是 2026-12-11 的分工与计划底稿；§2.1 的现状数字已于 2026-12-29 按源码同步，§2.2 的缺口、§4–§7 的图与清单（9 张表 / 39 个接口 / 21 个页面）保留 12-11 原样。后续完成状态以 `README.md`、`docs/rubric-checklist.md` 与 `docs/logs/worklog-2026-12-26.md` / `worklog-2026-12-27.md` 为准。

---

## 1. 一句话定位

每个人把自己的课件、笔记整理成提纲，存进属于自己的提纲库；App 盯着这个人的库——哪一节错得多、哪篇很久没碰、哪些卡今天到期——算出他今天该复习什么，具体到「哪一篇、哪一节、为什么」。

对标产品：Quizlet、Knowt、RemNote、Anki。差异在于**它们回答「给你什么题」，Polaris 回答「你今天该看哪儿」**。题只是量掌握度的尺子，首页第一屏是方向而不是题库。

---

## 2. 现在到哪一步了

这一节是分工的前提，所以放最前。

### 2.1 已经做完的

| 模块 | 状态 | 证据 |
|---|---|---|
| 数据库 | 13 张表，12 个 Prisma 迁移 | `server/prisma/schema.prisma` |
| 后端 | 49 个 REST 接口（另 `GET /api/health`），zod 校验，统一错误格式 | `server/src/routes/` 14 个路由文件 |
| 前端 | 22 个页面（`client/app/` 24 个 tsx 含 2 个 `_layout`），Expo Router 文件路由 | `client/app/` |
| SM-2 排期 | 纯函数 + 10 个 Vitest 用例 | `server/src/lib/srs.ts` |
| 自动化测试 | 11 个测试文件 150 例（文件串行）：SM-2、BKT 与计划排程、文档解析、复习方向七条规则、多格式导出、提纲分段、拍照结果归一化、学习包衍生与复习方案、接口边界 / 主链路 / 权限 / 画像计划 / 数字账号 / 跳过与分享 | `server/tests/`、`server/src/lib/srs.test.ts` |
| AI 层 | OpenAI 兼容调用、vision、提纲、检索，无 key 自动降级 | `server/src/services/ai/` |
| 复习方向引擎 | 按个人数据排序，输出理由、薄弱点、小节名 | `server/src/routes/library.ts` |
| 类型检查 | 前后端 `tsc --noEmit` 均 0 报错 | — |
| 本地跑通 | Expo Web `:8081`、API `:4000`，全流程可走 | 演示账号 `demo@mu.ie` |
| 文档 | README、设计文档、进度报告中英两版 | `README.md`、`Design_Plan.md`、`03_Submission/` |

### 2.2 还没做完的（分工就分这些）

（12 月 29 日更新；12 月 11 日原表里的 G1–G6 已全部落地，明细见 `docs/remaining-checklist.md` 与 `docs/logs/`。）

| 编号 | 缺口 | 影响 | 负责人 |
|---|---|---|---|
| H1 | 小组 3 人可用性走查没做：三人各开新账号走五步，记录仍是空骨架 | 报告表 6.2、NFR-05 与 Abstract 末句只能写「待测」 | C，两位组员配合 |
| H2 | Android 真机走查没做：APK 已打出来但没人装过 | NFR-06 与测试一节只能写「待真机」 | A / B |
| H3 | 演示视频还是 12 月 26 日的 63 秒版，没含拍照分流、四角裁剪与勾选存卡 | 视频与当前界面对不上 | B |
| H4 | 本地提交没推到 GitHub；最终 zip 要按最新代码重打 | 远端落后、提交包缺新功能 | A（推送前本人确认） |
| H5 | 1 月 22 日课堂展示的 PPT 与讲稿未开始 | 展示环节无材料 | 全组 |
| H6 | 真实截止日期与 Moodle 命名规则未确认 | 最终提交时间与文件名 | 三人共同 |

---

## 3. 功能范围

### 3.1 已交付（对应功能分）

| 编号 | 功能 | 实现要点 |
|---|---|---|
| F1 | 邮箱注册 / 登录 | bcrypt 存储，JWT 7 天，token 失效回登录页 |
| F2 | 建提纲 | 标题、科目可选；材料 ≥50 字符服务端校验，不设上限 |
| F3 | 提纲入库并按科目分组 | `documents` 表带 `subject`，我的库按科目分栏 |
| F4 | 从提纲出题 | 一篇提纲养一个卡组，已有则复用，练习记录不分散 |
| F5 | 答题与判分 | 逐题即时对错，选择题与填空题两类 |
| F6 | 成绩页 | 正确率、逐题结果、下次复习时间 |
| F7 | 错题本 | 答错自动收录，累计次数，可标记已掌握 |
| F8 | 间隔重复 | SM-2 简化版，到期卡进复习队列 |
| F9 | 复习方向 | 首页第一屏，按个人数据排序并给理由 |
| F10 | 掌握度 | 正确率扣掉到期未复习的折扣 |
| F11 | 拍照解题 | 图片上传，OCR 兜底，可分步讲解并存成卡 |
| F12 | AI 检索 | 在自己的材料里检索，命中带出处编号 |
| F13 | 文档导出 | 提纲与检索结果导出 .md / Word (.docx) / PDF / 纯文本 |
| F14 | 社区问答 | 发帖、回答、提问者采纳，服务端校验归属 |
| F15 | 个人信息与设置 | 昵称、密码、清空错题、注销账号 |

### 3.2 时间够才补的

- 社区分页、编辑、举报
- 头像上传
- 深色模式

### 3.3 明确不做（报告里写清边界）

- 不做第三方登录（Google / Apple）
- 不做推送通知，待复习数只在 App 内显示
- 不做离线缓存与多端冲突合并
- 不做卡组市场与排行榜

---

## 4. 技术架构

```
┌──────────────────────────────┐
│  Expo App (React Native 0.81)│
│  expo-router · TypeScript    │
│  Web 用 localStorage 存 token│
└───────────────┬──────────────┘
                │ JSON / Bearer
┌───────────────▼──────────────┐
│  Express 4 (TypeScript)      │
│  JWT 中间件 · zod 校验        │
│  ├─ routes/    13 个路由文件  │
│  ├─ services/ai/  provider    │
│  └─ lib/srs.ts  SM-2 纯函数   │
└────┬───────────────┬─────────┘
     │               │
┌────▼───────┐  ┌────▼──────────────────┐
│ SQLite     │  │ AI Provider           │
│ via Prisma │  │ OpenAI 兼容（DeepSeek）│
│ 9 张表      │  │ 无 key 降级规则生成     │
└────────────┘  └───────────────────────┘
```

选型理由（报告里要写）：

- **Expo Router** 文件式路由，导航图与目录结构一一对应，写报告时不用另画
- **SQLite + Prisma** 单文件零配置，评审 clone 下来不用装数据库，schema 可直接画 ER 图
- **OpenAI 兼容协议** 换供应商只改环境变量，不锁死一家
- **降级生成器** 没有 key 也能跑通全流程，避免演示当天网络或额度出问题
- **纯函数放 `lib/`** SM-2 与复习方向打分不碰数据库，可直接单测

---

## 5. 数据模型

9 张表，均带 `userId` 或经关联表间接归属，越权访问返回 404。

| 表 | 关键字段 | 说明 |
|---|---|---|
| `users` | email, passwordHash, nickname | 邮箱唯一索引 |
| `decks` | userId, title, sourceText | 一个提纲对应一个卡组（可空） |
| `cards` | deckId, type, prompt, options, answer, explanation, easiness, intervalDays, repetitions, dueAt | type ∈ {mc, blank}；后四个是 SM-2 状态 |
| `attempts` | userId, deckId, score, total | 一次练习一条 |
| `answers` | attemptId, cardId, given, isCorrect | 逐题明细，成绩页与解析用它 |
| `wrongItems` | userId, cardId, wrongCount, resolved | 错题本，同题累计次数 |
| `documents` | userId, deckId, kind, title, subject, content | 提纲与检索结果，content 是 Markdown |
| `questions` | userId, title, body | 社区提问 |
| `questionAnswers` | questionId, userId, body, isAccepted | 社区回答，采纳唯一 |

---

## 6. API 一览

统一前缀 `/api`，除注册登录外都要 `Authorization: Bearer <token>`。错误统一 `{ error: { code, message } }`。

| 模块 | 数量 | 代表端点 |
|---|---|---|
| 认证 | 7 | `POST /auth/register`、`/login`、`/guest`、`GET /auth/me`、`PATCH /auth/profile`、`POST /auth/password`、`DELETE /auth/account` |
| 卡组 | 5 | `GET/POST /decks`、`GET/DELETE /decks/:id`、`POST /decks/:id/generate` |
| 卡片 | 2 | `PATCH/DELETE /cards/:id` |
| 交卷 | 1 | `POST /attempts` |
| 复习队列 | 1 | `GET /review/queue` |
| 错题 | 3 | `GET /wrong-items`、`POST /wrong-items/:id/resolve`、`/resolve-all` |
| 统计 | 1 | `GET /stats` |
| AI | 4 | `POST /solve`、`POST /outline`、`POST /outline/extract`（讲义抽文）、`POST /search` |
| 文档 | 7 | `GET/POST /documents`、`GET/PATCH/DELETE /documents/:id`、`GET /documents/:id/export`、`POST /documents/:id/practice` |
| 个人库 | 2 | `GET /library`、`GET /library/focus` |
| 社区 | 6 | `GET/POST /community/questions`、`GET /community/questions/:id`、`POST .../answers`、`POST .../accept`、`DELETE /community/questions/:id` |
| **合计** | **39** | 另有不鉴权的 `GET /api/health` |

---

## 7. 页面清单

底部四个 Tab：首页、我的库、错题、社区。左上角头像进个人信息，右上角只留设置。

注意 Tab 的**文件名**还是 `outline.tsx`，只有标签文字改成了「我的库」，找文件时按文件名找。

| # | 页面 | 路由 |
|---|---|---|
| 1 | 登录 | `(auth)/login` |
| 2 | 注册 | `(auth)/register` |
| 3 | 首页（今日方向） | `(tabs)/index` |
| 4 | 我的库（按科目分组） | `(tabs)/outline` |
| 5 | 错题本 | `(tabs)/wrong` |
| 6 | 社区列表 | `(tabs)/community` |
| 7 | 新建提纲 | `library/new` |
| 8 | 我的文档列表 | `documents/index` |
| 9 | 提纲详情（可出题、可导出） | `documents/[id]` |
| 10 | 新建卡组 | `deck/new` |
| 11 | 卡组详情 | `deck/[id]` |
| 12 | 答题 | `quiz/[deckId]/index` |
| 13 | 成绩 | `quiz/[deckId]/result` |
| 14 | 复习队列 | `review` |
| 15 | 拍照解题 | `solve` |
| 16 | AI 检索 | `search` |
| 17 | 练习入口 | `practice` |
| 18 | 个人信息 | `profile` |
| 19 | 设置 | `settings` |
| 20 | 发帖 | `community/new` |
| 21 | 问题详情 | `community/[id]` |

共 21 个页面文件，不含两个 `_layout.tsx`。

---

## 8. 复习方向怎么算

这是产品核心，也是报告的 Evaluation 与 Testing 两节最需要讲清的部分。

### 8.1 排序权重

每条提纲算一个优先级，逐条落到 `library.ts` 的 `planFor()`：

| 情况 | 优先级 | 给出的动作 |
|---|---|---|
| 有未解决的错题 | 120 + 错题数 × 5 | 先练，指出错在哪几道 |
| 近三次正确率 < 60% | 100 + (60 − 正确率) | 先重看再练 |
| 卡片今天到期 | 90 + min(到期数, 20) | 清到期卡 |
| 存进来但没测过（无卡组） | 85 | 先摸底 |
| 卡组建好但一次没做过 | 75 | 先做一遍摸底 |
| 7 天以上没碰 | 60 + min(天数, 30) | 按遗忘曲线回头 |
| 状态良好 | 10 | 隔几天抽查 |

### 8.2 掌握度

`掌握度 = 最近三次平均正确率 − 到期未复习折扣`，每张到期卡扣 4 分，最多扣 24 分，下限 0。折扣的作用是让“看过的”和“记着的”区分开。

### 8.3 输出什么

- 库级：`headline` 一句话方向 + 每篇的优先级理由
- 条目级：从 Markdown 的 `##`/`###` 抽小节名（最多 5 个），从错题卡取题干前 26 字
- 所以能说出「第 2 节 React Hooks 的依赖数组，有两处错题没消化」，而不是「去复习这一章」

---

## 9. SM-2 规则

每次作答映射质量分 q：首次即对 = 5，看过解析后对 = 4，答错 = 2。

| 情况 | repetitions | interval | easiness |
|---|---|---|---|
| q < 3 | 归零 | 1 天 | −0.2，下限 1.3 |
| q ≥ 3 且 repetitions = 0 | 1 | 1 天 | 不变 |
| q ≥ 3 且 repetitions = 1 | 2 | 3 天 | 不变 |
| q ≥ 3 且 repetitions ≥ 2 | +1 | round(上次 interval × easiness) | +0.1，上限 2.8 |

`dueAt = 本次作答时间 + interval 天`。纯函数在 `server/src/lib/srs.ts`，10 个 Vitest 用例覆盖四种分支与边界值。

---

## 10. 排期与实际进度

12 月 11 日按 D+n 排的表（真实截止日期当时未确认），对照每天日志（`docs/logs/`，04:00 分界）的实际完成情况如下，截至 12 月 29 日。

| 节点 | 原计划 | 实际 | 证据 |
|---|---|---|---|
| D+2（12/13） | A 接通真模型并重生成演示数据；B 出 4 张截图；C 写报告前三节 | A 当天填真 key 并重生成演示题；B 首版截图 12/11 已出（12/26 换成当前界面版）；C 前三节晚 1–6 天：Introduction 12/12 有初稿，Requirements 12/17，Design 12/18 | `worklog-2026-12-13.md`、`docs/report/01-03` |
| D+5（12/16） | B 演示视频；C 对比评估表；A 打 APK | 对比评估 12/12 有初稿；演示视频与 APK 到 12/26–12/27 才落地（12/14–12/16 无提交） | `docs/evaluation.md`、外层 `03_Submission/03_Demo_Video/demo.mp4`、`05_Android_APK/` |
| D+9（12/20） | C 报告后四节与排版 | 正文按期：Implementation 12/20、Testing 12/21、Evaluation 12/21、Abstract 12/23；PDF 排版在后面才做，12/26 首次定稿，12/28 重排 38 页 | `docs/report/`、`docs/report/pdf-build/README.md` |
| D+12（12/23） | 三人各跑一遍完整流程 | 当天做的是代码与文档自查（README 对齐、评分表逐项填证据）；三人各开新账号的可用性走查截至 12/29 仍未做，协议、模板与汇总脚本已备好 | `worklog-2026-12-23.md`、`docs/usability-kit.md`、`docs/usability.md` |
| D+14（12/25） | 提交 zip 到 Moodle | 12/25 未提交；12/26 出现首版 zip，12/28 按 `0ddc9be` 重打（59.5 MB，排除 `.env`、数据库、`node_modules` 与 OCR 语言包）；Moodle 实际上传与最终版待本人确认 | 外层 `03_Submission/02_Project_Code/` |

12/26 之后又加了拍照分流与四角裁剪、学习包 5 类衍生形态与 3 套复习方案（12/29 `51a77b3`）等原计划外功能，报告和 zip 需要随代码再同步一次。每周一次 30 分钟同步的约定不变。

---

## 11. 三人分工

按「一个人能独立完成、能自己验收」切，不按前端后端硬切。三条线互不等待，只有标注了依赖的项需要等。

### 成员 A — 揭仕涵（832404116）· 技术收尾，约 40%

技术风险都在这条线上，是三条里最重的一条。

| 编号 | 任务 | 产出 | 依赖 | 验收 |
|---|---|---|---|---|
| A1 | 接入真实 AI key 与 vision 模型，改 prompt 让提纲小节名和题目可读 | `server/.env`、`services/ai/prompts.ts`、`vision.ts` | — | 配 key 后 `POST /outline` 输出的是人能读的小节标题；删掉 key 自动回降级且不报错 |
| A2 | 用真模型重生成演示库的两篇提纲与题目，替换现在手改的降级题 | 数据库数据 | A1 | 演示账号 2 个科目共 ≥10 题，逐题答案可验 |
| A3 | 打包 APK（EAS build 或本地），产出可安装包 | `client/app.json`、`eas.json`、`dist/` | A1、A2 | 手机上装得上，冷启动进登录页 |
| A4 | 边界与越权自测：超长材料、空库、访问他人文档 | `server/tests/` | — | 3 万字材料可正常归纳出题；他人文档返回 404 而非 403 |
| A5 | 演示数据重建脚本，供最后一天回滚 | `server/scripts/seed-demo.ts` | A2 | 一条命令恢复成能演示的状态 |
| A6 | 写提交打包脚本与说明（按课程命名规则出 zip） | `03_Submission/`、`scripts/pack.sh` | 全员产出 | 跑一次得到合规文件名 |

### 成员 B — 陈奕闽（832404104）· 演示素材，约 30%

| 编号 | 任务 | 产出 | 依赖 | 验收 |
|---|---|---|---|---|
| B1 | 4 张界面截图：首页方向、我的库、答题、社区 | `docs/screenshots/` | A2 的数据 | 宽 1280 以上，无浏览器地址栏，文案是最终版 |
| B2 | 1-3 分钟演示视频（录屏 + 字幕或旁白） | `docs/demo.mp4` | B1 | 覆盖登录→方向→出题→答题→错题→方向变化，无长时间空白 |
| B3 | README 补截图与视频链接 | `README.md` | B1、B2 | GitHub 页面上图片直接显示，视频链接可点 |
| B4 | 界面文案统一：提纲 / 卡组 / 掌握度三个词不与同义词混用 | `client/app/` | — | 全 App 搜一遍，无第二套叫法 |
| B5 | 空状态与新账号体验：注册一个新号走一遍每一屏 | `client/app/` | — | 无白屏、无 undefined、空库有引导文案 |
| B6 | 演示脚本一页 A4，含每步说什么、可能被问的三问 | `docs/demo-script.md` | B1-B3 | 别人照着能讲，不用问原作者 |

### 成员 C — 杜思翰（832404103）· 评估与报告，约 30%

| 编号 | 任务 | 产出 | 依赖 | 验收 |
|---|---|---|---|---|
| C1 | 报告第 1-3 节：Introduction、Related work、Design | `docs/report/` | A 提供架构与算法素材 | 有产品对比表，Quizlet/Anki/RemNote 逐项 |
| C2 | 报告第 4-5 节：Implementation、Testing | `docs/report/` | B1 截图、A4 自测结果 | 含 ER 图、接口表、10 个单测结果、SM-2 用例表 |
| C3 | 报告第 6-7 节：Evaluation、Conclusion | `docs/report/` | C4、C5 | 有真实数字，不写「效果良好」这类空话 |
| C4 | 对比评估：与 Anki、Quizlet 按「是否给出复习方向」打分 | `docs/evaluation.md` | — | ≥6 个维度 × 3 个产品的表，评分有依据 |
| C5 | 小组 3 人内部可用性走查（每人 15 分钟，各开新账号） | `docs/usability.md` | B1、B6 | 记录任务完成率、卡住的步骤、原话引用；注明是内部走查非独立用户研究 |
| C6 | 报告排版成 PDF，20-25 页，含目录与图表编号 | `03_Submission/` | C1-C5 | 页数达标，图表有题注 |
| C7 | Moodle 提交：最终 zip 与进度报告 | `03_Submission/` | 全员 | 文件名含 team14 与学号 |

分工原则：C 的 C4、C5 不依赖 A、B 的代码，可以今天就开始，不要等。B 的 B4、B5 也不依赖新数据，同样可以并行。只有 B1 必须等 A2 的数据、C2 必须等 B1 的截图。

---

## 12. 每人需要准备什么

### 三人共同

- Node.js 20 或 22（`node -v` 确认，不要用 18）
- Expo Go（手机上装一个，扫码调试）
- Git 权限：已加入 `Jie-123sh/Polaris` 协作者
- VS Code + Prisma 插件
- 网络：本机要用代理才能连 GitHub 与 npm，代理端口 7890；npm 用 `registry.npmmirror.com`

### A 额外

- 一个 AI key（DeepSeek 或任意 OpenAI 兼容服务），写进 `server/.env`，不提交
- 会用 `npx prisma studio` 看数据
- 打包需要 Expo 账号（EAS）或 Android SDK

### B 额外

- 录屏工具（手机自带即可）或 Web 端录屏
- 手机与电脑同一 Wi-Fi，局域网地址目前是 `10.205.30.113`

### C 额外

- 三人各自留 20 分钟按 `usability-kit.md` 跑一遍五步（新账号，自己用手机 Expo Go 或浏览器 Web）
- 拼写检查：报告用英式拼写（organise、practise、behaviour）

### 需要立刻确认的三件事

| 事项 | 为什么现在要定 |
|---|---|
| 真实截止日期 | 现在的排期是按两周估的，要按实际剩余天数压缩 |
| 提交文件名规则 | 课程模板是 `CS385_final_project_teamX_MU-student-number.zip`，组号 14，三人学号要不要都写进文件名 |
| 报告用中文还是英文 | 进度报告已出中英两版，Final Report 建议英语，避免两套术语 |

---

## 13. 协作规范

- 分支：`main` 保护，功能分支 `feat/a-xxx`、`fix/b-xxx`，带成员字母
- 提交信息：`feat(scope): 说明` / `fix(scope): 说明`，一次提交只做一件事。评分明确看提交历史是否有意义
- 合并：走 PR，至少一人 review，不直接推 main
- 每天结束前推一次，不攒到周末
- 共用文件（README、schema、接口契约）改动先在群里说
- 不提交的东西：`.env`、`node_modules`、`*.db` 与数据库备份、`server/.ocr/`（30MB 语言包）

---

## 14. 风险

| 风险 | 概率 | 应对 |
|---|---|---|
| AI key 拿不到或额度不够 | 中 | 降级生成器已就位，能完整演示；报告里把降级写成设计而非缺陷 |
| 现场网络不通 | 中 | 演示前预编译 Web bundle；关键数据先落库，不在现场生成 |
| 演示时误改数据导致方向页变空 | 中 | A5 的重建脚本，一条命令恢复 |
| 报告一人写不完 | 中 | C1-C3 拆成三块，A 与 B 各提供自己那节的原始素材，不代写 |
| 可用性走查流于自测 | 中 | 只由小组 3 人跑（12-28 定），结论按内部走查写、注明熟悉度偏差，不冒充首次用户数据 |

---

## 15. 交付物与负责人

| 交付物 | 负责人 | 状态 |
|---|---|---|
| GitHub 仓库（代码 + 提交历史） | 全员 | ✅ 已推至 `main`（2026-12-26，PR #3–#5，最新 `4b5b24c`） |
| README（说明 + 启动步骤） | 全员 | ✅ 文字完成，截图、视频与交付物链接已补 |
| 4 张界面截图 | B | ✅ `docs/screenshots/`（2026-12-26，1280×900） |
| 1-3 分钟演示视频 | B | ✅ `demo.mp4`（62.8 秒，带中文字幕） |
| Final Report PDF（七节 + 第 7 节 AI 使用声明，20-25 页） | C | ✅ `03_Submission/CS385_Final_Report_Team14.pdf`（42 页；超出 20-25 页目标，内容为最新全量版） |
| 对比评估（vs Anki / Quizlet） | C | ✅ `docs/evaluation.md` 与报告 6.4（含 BKT/每日计划两行） |
| 小组 3 人可用性走查记录 | C | ⬜ 待组员各跑一遍（P1–P3，新账号），`docs/usability-kit.md` 协议、`usability-record-template.csv` 与 `usability-summary.mjs` 已备好 |
| 可安装 APK | A | ✅ `03_Submission/Polaris_Team14_android.apk`（arm64-v8a release，debug 签名） |
| 项目进度报告（已提交 Moodle） | 全员 | ✅ 已提交 Moodle（仓库未保留副本） |
| `CS385_final_project_team14_...zip` | A 打包，全员交材料 | ✅ 本地 `03_Submission/CS385_final_project_team14_MU_832404116_832404104_832404103.zip`（约 49 MB，未入 Git，上传 Moodle 用） |
