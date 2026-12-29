# Polaris — 你的笔记，告诉你今天该复习什么

CS385FZ Mobile Application Development · Final Project · Maynooth International Engineering College · 2026-27 S1

GitHub 仓库：https://github.com/Jie-123sh/Polaris ｜ Group 14

Polaris 是北极星，也不是题库。每个人把自己课件、笔记、讲义整理成提纲，存进属于自己的提纲库；系统根据材料自动出题考用户，交卷后用 BKT（贝叶斯知识追踪）在知识点粒度上自动评估打分、描绘学习状态画像，再按每天的时间预算排出专属复习计划，点一下就能针对薄弱知识点开练。题只是用来量掌握程度的手段，不是产品本身。

> 学什么由你决定，先复习什么交给 Polaris。

![React Native](https://img.shields.io/badge/React%20Native-Expo-2F5BEA)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)
![Express](https://img.shields.io/badge/Express-4.x-000000)
![Prisma](https://img.shields.io/badge/Prisma-SQLite-2D3748)

## 目录

- [功能](#功能)
- [技术栈](#技术栈)
- [目录结构](#目录结构)
- [快速开始](#快速开始)
- [接口一览](#接口一览)
- [关键设计](#关键设计)
- [测试](#测试)
- [截图与演示](#截图与演示)
- [交付物](#交付物)
- [团队分工](#团队分工)

## 功能

| 功能 | 说明 |
|---|---|
| 注册 / 登录 | 注册只填邮箱 + 密码（昵称默认取邮箱前缀，可稍后在设置里改），系统分配唯一 8 位数字账号并停在「注册成功」页展示；用户确认后点「去登录」输「数字账号 + 密码」登录（不自动登录直接跳过展示）。兼容旧邮箱登录，老账号登录或拉取 `/auth/me` 时自动补发数字账号；个人信息页常显登录账号 |
| **个人提纲库** | 贴材料生成提纲，按科目归档，每篇带自己的练习记录与掌握度；库里只有本人的内容 |
| **学习状态画像与专属复习计划** | 知识点抽取打标 + BKT 贝叶斯知识追踪算每个知识点掌握概率与错因，按每日时间预算排「先补薄弱、先修隔天解锁」的专属计划，首页一键按知识点开练 |
| **今日复习方向** | 首页第一屏：按本人的错题、正确率、到期卡、上次练习时间排出「今天先看哪篇、哪一节、为什么」 |
| **学习包衍生材料** | 一篇提纲生成 5 类衍生产物：思维导图、对比表、速记单、播客文字稿、讲解视频分镜，归到源提纲同一科目下，不新增知识点；详情页直接预览（导图可收起回忆、对比表可遮盖自测、速记单隐藏加粗、播客提问后暂停） |
| **预设复习方案** | 按错题与正确率在均衡提分包 / 碎片轻松包 / 薄弱攻坚包三套方案里推荐一套，把答题、看导图、对比自测、听播客、费曼复述串成流程；预设、复习方式、每日分钟数与四个辅助开关存在 `User` 表，跨设备同步 |
| 从提纲出题 | 一篇提纲养一个卡组，已有卡就复用，练习记录不散落 |
| AI 出题 | 选择题与填空题，返回结构化 JSON，字段经 zod 校验 |
| 无 key 降级 | 未配置 API key 时用规则切句生成，保证流程可跑通 |
| 答题 | 逐题作答，交卷后即时判分并给出解析；支持「跳过本题」（可取消跳过补答；跳过的不占分母判错、不进错题本，但对应知识点会优先排进复习计划「优先补测」，防只答简单题把掌握度刷虚高） |
| 题目分享与跳过 | 答题页和今日复习页一键「分享到社区」：标题加 `【题目讨论】` 前缀，题干选项公开、参考答案在帖子详情页默认折叠「点击展开」（列表预览也不泄露答案）；今日复习「跳过（顺延到明天）」支持「撤销上次跳过」恢复原到期时间；首页计划任务跳过顺延到明天，最后一天跳过也自动追加顺延日显示、不静默丢失 |
| 成绩页 | 正确率、逐题对错、下次复习时间 |
| 错题本 | 答错自动收录，累计错误次数；这些错题反过来喂给「复习方向」 |
| 间隔重复 | SM-2 简化版，按对错调整下次出现的间隔 |
| 学习统计 | 提纲数、题目数、正确率、最近 7 天答题量 |
| 拍照解题 | 拍照或从相册选（可四角拖拽裁剪，Web 也可粘贴截图），按题目 / 笔记自动分流：题目给「提示 → 分步 → 答案」分层讲解，多题先选题再讲，笔记拆成要点与自测卡；勾选的卡可存成新卡组或直接写进已有卡组 |
| AI 检索 | 在自己的提纲与题目里检索，配了模型就给出带出处编号的答案 |
| 文档导出 | 提纲与检索结果导出 Markdown / Word（.docx）/ PDF / 纯文本（.txt） |
| 社区问答 | 发帖提问、回答、提问者采纳，支持按待解决/我的提问筛选与关键词搜索 |
| 中英双语 | 登录页与设置页可切换中文 / English；界面文案、服务端返回的标题与社区内容按语言给出；已有提纲、卡组可原地转换语言并缓存另一版本，随时转回，不产生重复文档 |
| 外观个性化 | 长按卡组或文件夹换图标，头像可选，文档可星标置顶；偏好存 `User.uiPrefs`，换设备登录后恢复 |
| 个人信息 | 左上角头像进入，展示昵称、邮箱、加入时间、累计统计与近 7 天答题曲线 |
| 设置 | 改昵称、改密码、清空错题本、注销账号、关于与退出登录 |

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 前端 | React Native 0.81 + Expo SDK 54 | Expo Router 文件式路由，TypeScript |
| 状态 | React Context + 局部 state | 只做认证上下文，其余页面各自持有数据 |
| 存储 | expo-secure-store | JWT 存在系统安全区，不进 AsyncStorage |
| 后端 | Node.js + Express 4 + TypeScript | 分层：routes / services / lib |
| 数据库 | SQLite + Prisma 6 | 零配置，评审 clone 下来不用装数据库 |
| 校验 | zod | 请求体与 AI 返回都过 schema |
| 认证 | jsonwebtoken + bcryptjs | Bearer token，密码 10 轮加盐 |
| AI | OpenAI 兼容协议（默认 DeepSeek） | 只依赖 fetch，换供应商改环境变量 |
| OCR | tesseract.js（chi_sim + eng） | 未配 `AI_VISION_MODEL` 时直接走本地 OCR，文本模型可用时再补讲解/拆卡 |
| 图片上传 | multer（内存存储） | 图片不落盘不入库，用完即回收 |
| 测试 | Vitest | 11 个测试文件 150 例：SM-2、BKT 与计划排程纯函数、文档解析、复习方向七条规则、导出渲染、提纲分段与清洗、拍照结果归一化、学习包衍生材料与复习方案、接口边界 / 主链路 / 权限 / 画像计划 / 数字账号登录 / 跳过撤销、优先补测与分享 |

## 目录结构

```
Polaris/
├── 03_Submission/             # Final Report PDF 与 Android APK
├── client/                    # Expo App
│   ├── assets/icon.png        # 应用图标（app.json 引用）
│   ├── app/
│   │   ├── _layout.tsx        # 根布局 + 登录守卫
│   │   ├── (auth)/            # 登录、注册
│   │   ├── (tabs)/            # 首页、我的库、错题、社区
│   │   ├── library/new.tsx    # 新建提纲（贴材料 → 归纳 → 入库）
│   │   ├── library/folder.tsx # 科目文件夹：查看该科目的提纲与导入材料
│   │   ├── deck/              # 新建卡组、卡组详情（从提纲出题后进入）
│   │   ├── quiz/[deckId]/     # 答题、成绩
│   │   ├── community/         # 提问、问题详情
│   │   ├── documents/         # 提纲列表与详情：出题、改科目、导出
│   │   ├── search.tsx         # AI 检索（首页搜索框入口）
│   │   ├── solve.tsx          # 拍照解题
│   │   ├── practice.tsx       # 练习（首页快捷卡入口）
│   │   ├── profile.tsx        # 个人信息（左上角头像入口）
│   │   ├── settings.tsx       # 设置（右上角入口）
│   │   └── review.tsx         # 跨卡组清到期卡
│   ├── components/ui.tsx      # Button / Field / Card 等基础组件
│   ├── lib/                   # api 客户端、认证上下文、类型、成绩暂存
│   └── theme.ts               # 颜色、间距、字号 token
├── server/                    # Express API
│   ├── prisma/schema.prisma   # 13 张表，可直接生成 ER 图
│   └── src/
│       ├── routes/            # auth / decks / cards / attempts / review / wrongItems / stats / solve / outline / search / documents / library / community / plan（14 文件 49 端点）
│       ├── services/ai/       # provider / prompts / fallback / vision / outline / search / types
│       ├── services/learner/  # 知识点抽取与打标 kc.ts、BKT 掌握度 bkt.ts、计划排程 planner.ts、编排 engine.ts
│       ├── lib/srs.ts         # SM-2 纯函数
│       └── middleware/        # 认证、统一错误处理
├── demo.mp4                   # 约 1 分钟功能演示视频（录屏 + 中文字幕）
└── docs/                      # 报告、评分点核对表、方案与分工、界面截图（screenshots/）
```

## 快速开始

### 环境要求

- Node.js 20 或 22
- 手机装 Expo Go（iOS / Android 均可），或使用 Android 模拟器
- 不需要 Android Studio / Xcode 也能开发调试

### 1. 启动后端

```bash
cd server
cp .env.example .env          # Windows: copy .env.example .env
npm install
npx prisma migrate deploy     # 应用仓库内全部 12 个迁移（含学习者画像 4 张新表、数字账号列、跳过补测计数、复习偏好与语言/外观偏好）
npx prisma generate
npm run dev                   # http://localhost:4000/api/health
```

`.env` 里至少要改 `JWT_SECRET`。`AI_API_KEY` 留空也能跑，出题会走降级生成器。

### 2. 启动前端

```bash
cd client
npm install
npx expo start
```

扫码在 Expo Go 中打开。**真机调试必须指定后端地址**，否则 App 里的 `localhost` 指手机自己：

```bash
# 用电脑的局域网 IP，Windows 下 ipconfig 查
EXPO_PUBLIC_API_URL=http://192.168.1.10:4000/api npx expo start
```

Android 模拟器用 `http://10.0.2.2:4000/api`。

### 3. 验证跑通

1. 注册一个账号（只填邮箱 + 密码 → 成功页记下分配的 8 位数字账号 → 点「记住了，去用账号登录」→ 输账号和密码登录），或登录页点「跳过登录」进游客模式
2. 首页点「新建提纲」，粘贴一段 50 字以上的笔记（或上传讲义），归纳成章节后入库
3. 在这篇提纲里点出题，默认生成 10 道题（可调 3–20）→ 开始练习 → 交卷；交卷时后端自动给题目打知识点标签并更新 BKT 掌握度与错因
4. 回到首页看「学习状态画像」（整体掌握度、四档知识点分布、优先补强考点）和「今日专属计划」；点计划里的一项会只练该知识点的题，答对 3 次以上且掌握概率 ≥0.95 后重新生成计划，该知识点不再排重学

## 接口一览

统一前缀 `/api`，除注册、登录、游客外都需要 `Authorization: Bearer <token>`。下表 49 个端点，另有健康检查 `GET /api/health`。

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/auth/register` | 注册（填邮箱）并分配唯一 8 位数字账号，返回 `{ token, user }`（含 `user.account`） |
| POST | `/auth/login` | 登录：传 `{ account, password }` 用数字账号登录；兼容 `{ email, password }` 或账号位填邮箱（自动补发数字账号） |
| POST | `/auth/guest` | 游客模式：现建一次性账号并返回 token，无需注册 |
| GET | `/auth/me` | 当前用户 |
| PATCH | `/auth/profile` | 修改昵称、复习偏好（预设 / 复习方式 / 每日分钟数 / 四个开关）、界面语言与外观偏好，按字段部分更新 |
| POST | `/auth/password` | 修改密码，必须先验旧密码（错误返回 400） |
| DELETE | `/auth/account` | 注销账号，关联数据级联删除 |
| GET | `/decks` | 卡组列表（含卡片数、到期数） |
| POST | `/decks` | 创建卡组并触发出题 |
| GET | `/decks/:id` | 卡组详情（含全部题目；支持 `?kpId=` 只取某个知识点的题） |
| DELETE | `/decks/:id` | 删除卡组 |
| POST | `/decks/:id/generate` | 追加题目 |
| POST | `/decks/:id/cards` | 把拍照页勾选的自测卡直接写进已有卡组（1–20 张，校验卡组归属） |
| PATCH | `/decks/:id` | 重命名卡组 |
| POST | `/decks/:id/translate` | 卡组原地语言转换：标题与全部题目翻成 `zh` / `en`，另一语言版本缓存，可随时转回 |
| PATCH | `/cards/:id` | 修改题干 / 选项 / 答案 / 解析 |
| DELETE | `/cards/:id` | 删除单题 |
| POST | `/attempts` | 交卷：判分 + 更新间隔 + 记错题 + 更新 BKT 知识点掌握度与错因（返回 `kpUpdates`）；支持 `skippedCardIds` 登记跳过题（不占分母不判错，累加对应知识点 `skippedCount` 待补测，全跳过时 `attempt: null`） |
| GET | `/review/queue` | 到期题目队列 |
| POST | `/review/skip` | 复习题顺延到明天 00:01 到期（不判分、不记错、不改记忆参数）；传 `restoreDueAt` 可撤销恢复原到期时间 |
| GET | `/wrong-items` | 错题本 |
| POST | `/wrong-items/:id/resolve` | 标记已掌握 |
| POST | `/wrong-items/resolve-all` | 一键清空未掌握的错题 |
| GET | `/stats` | 学习统计 |
| POST | `/solve` | 上传图片（multipart，可带 `mode`: `auto` / `question` / `notes`），按题目 / 多题 / 笔记分流返回分层讲解、笔记要点或自测卡 |
| POST | `/solve/text` | 传 `{ text, mode }` 对改过的题干、OCR 文字或选中的子题直接讲解，不用重传图片 |
| POST | `/outline` | 传 `text` 或 `deckId`，把材料归纳成「章节 → 要点」 |
| POST | `/outline/extract` | 上传讲义抽文字（PDF / DOCX / PPTX 本地解析，图片走视觉模型）；旧版 `.doc` / `.ppt` 返回 400 提示另存 |
| GET | `/library` | 个人提纲库：按科目分组，每篇带题目数、正确率、到期数、掌握度 |
| GET | `/library/focus` | 本人复习方向：排序后的「今天该看哪篇、错在哪、哪几节」，并附 `profile` 学习状态画像 |
| GET | `/plan` | 专属复习计划（无旧计划自动生成，支持 `days` / `dailyMinutes` / `refresh`；若有未消费的跳过待补测记录会自动重排「优先补测」任务并清零计数） |
| POST | `/plan/generate` | 按 `dailyMinutes` / `days` / `targetDate` 重新生成专属复习计划 |
| POST | `/plan/items/:itemId/skip` | 跳过某条计划任务：顺延到明天（最后一天也顺延并在额外顺延日展示，不丢失），直接返回当前计划不重建 |
| POST | `/search` | 在自己的提纲材料里检索，配了模型返回带出处的答案 |
| GET | `/documents` | 文档列表（带预览与字数） |
| POST | `/documents` | 保存提纲 / 检索结果，可带 `subject` 归属科目 |
| GET | `/documents/:id` | 文档详情（含 Markdown 正文） |
| GET | `/documents/:id/export?format=md\|txt\|docx\|pdf` | 导出为下载文件（默认 md） |
| PATCH | `/documents/:id` | 改标题或科目（`subject` 传 null 表示清空） |
| POST | `/documents/:id/practice` | 从这篇提纲出题：已有卡组就复用，没有就按正文生成（支持传 `kpId` 聚焦某知识点） |
| POST | `/documents/:id/derive` | 生成或更新学习包衍生材料：`type` 为 `mindmap` / `compare` / `cheatsheet` / `podcast` / `video`（思维导图 / 对比表 / 速记单 / 播客 / 讲解视频；同 type 默认复用，`force: true` 原地更新） |
| POST | `/documents/:id/translate` | 文档原地语言转换：正文与标题翻成目标语言并缓存另一语言版本，可转回，不新建文档 |
| DELETE | `/documents/:id` | 删除文档（非本人返回 404） |
| GET | `/community/questions` | 问题列表，支持 `filter=all\|unsolved\|mine` 与 `q` 关键词 |
| POST | `/community/questions` | 提问 |
| GET | `/community/questions/:id` | 问题详情与回答列表 |
| POST | `/community/questions/:id/answers` | 回答问题 |
| POST | `/community/questions/:id/accept` | 提问者采纳某条回答（越权返回 403） |
| DELETE | `/community/questions/:id` | 删除自己的问题 |

错误统一返回 `{ "error": { "code": "...", "message": "..." } }`，HTTP 状态码区分 400 / 401 / 404 / 409 / 422 / 500。

## 关键设计

### 复习方向怎么算

这是产品在解决的问题，所以放在最前面。输入只有本人数据，输出是一张排序好的建议表，规则确定、可解释、可复现（`server/src/routes/library.ts`）：

| 依据 | 权重 | 说给用户的话 | 建议动作 |
|---|---|---|---|
| 这篇还有未消化的错题 | 120 + 错题数 × 5 | 还有 N 处错题没消化 | 重做错题 |
| 最近三次平均正确率 < 60% | 100 + 缺口 | 正确率 X%，先重看再练 | 回看原文 |
| 有卡片今天到期（SM-2） | 90 + 到期数 | 有 N 张卡到期 | 今日复习 |
| 库里存了但从未出题 | 85 | 还没测过，先摸底 | 出十道题 |
| 卡组建了但一次没做 | 75 | 还没做过，先摸底 | 做一遍 |
| 7 天以上没碰 | 60 + 天数（上限 30） | N 天没碰，按遗忘曲线该回头 | 重做 |
| 状态良好 | 10 | 隔几天抽查一次 | 抽查 |

掌握度 = 最近正确率 − 到期未复习的折扣（每张到期卡扣 4 分，最多扣 24）。这样「看着对但一直没复习」的篇目不会被误判成掌握。

方向要具体到条目：从 Markdown 抽 `##`「`###` 小节标题给出「该看哪几节」，从错题卡取题干前 26 字给出「错在哪」。首页第一屏直接展示前三条，不再由用户自己决定今天学什么。

### 个人库的边界

`documents` 每行都有 `userId`，所有读写都带 `userId` 进查询条件，越权访问返回 404 而不是 403——不暴露「这篇存在但不属于你」。从提纲出题时也先验卡组归属，再决定复用还是新建。

### 间隔重复

`server/src/lib/srs.ts` 是纯函数，输入上一次的状态和本次质量分，输出下次间隔：

| 情况 | 间隔 | 难度因子 |
|---|---|---|
| 答错 | 重置为 1 天 | −0.2，下限 1.3 |
| 第 1 次答对 | 1 天 | 不变 |
| 第 2 次答对 | 3 天 | 不变 |
| 第 3 次起 | 上次间隔 × 难度因子 | +0.1，上限 2.8 |

质量分由 `qualityFromAnswer` 折算：独立答对 5 分，看过解析答对 4 分，答错 2 分。

### 学习状态画像与专属计划（BKT）

不让大模型直接算掌握度——语义层与概率模型分开：

1. **知识点抽取与打标**（`services/learner/kc.ts`）：从本人提纲抽知识点（考点名 + 先修关系 + 摘要），并给每道题标 `kpIds`；有 key 走 AI，无 key / 超时降级为标题切分 + 关键词匹配，绝不阻塞出题与交卷。
2. **BKT 掌握度更新**（`services/learner/bkt.ts`）：每次交卷在事务里按知识点更新掌握概率 `P(mastery)`（先验 0.25、学习率 0.22、失误率 0.10、猜测率按选项数 `1/n` 夹在 0.10–0.30）。只有答对才加学习增益，答错只做贝叶斯下调，避免四选一「越错越会」。连错 ≥2 次判 `concept_gap`，错后又对再错判 `memory_decay`，曾答对且高掌握判 `careless`。答对 ≥3 次且 `P ≥ 0.95` 记为已掌握；`P < 0.5` 记为薄弱。
3. **确定性计划排程**（`services/learner/planner.ts`）：输入每个知识点的掌握等级 + 距上次复习天数（复用 SM-2 到期状态）+ 每日分钟预算，把未摸底知识点排成「摸底」，薄弱/退步排「重学/复习」，已掌握不硬塞任务；先修知识点与被依赖知识点隔天排开，单日总分钟数不超预算。计划任务点一下即可按 `?kpId=` 只练该知识点的题。

七条规则的 `planFor()` 保留不动，作为冷启动与规则兜底；BKT 画像叠加在 `/library/focus` 与 `/api/plan` 上。

### AI 与确定性代码的分工

AI 管语义层：出题、提纲归纳、知识点抽取（`kc.ts` 里调一次模型给整篇提纲抽考点与先修关系，之后复用）、拍照讲解和检索组织语言。掌握度评估（BKT）、判分、间隔重复、复习计划排程全部是确定性纯函数/事务代码，不让大模型直接估掌握度或排计划。

AI 返回的 JSON 必须通过 zod 校验，失败重试或降级（抽知识点超时/失败时自动退回 Markdown 标题切分 + 关键词匹配，保证无 key 也能完整跑通主线）。这样即使模型输出跑偏，App 也不会崩。

### 降级生成器

按标点切句 → 挑词 → 挖空造填空题 / 从词池取干扰项造选择题。质量远低于大模型，但保证没有 key 时全流程可用，演示和自动测试都依赖它。

### 拍照解题两条路

| 条件 | 走法 | 返回 |
|---|---|---|
| 显式配了 `AI_VISION_MODEL` 且视觉供应商参数齐全 | 图片转 base64 交给多模态模型（支持单独配 `AI_VISION_BASE_URL` / `AI_VISION_API_KEY`，例如文本用 DeepSeek、读图用智谱 `glm-4v-flash`） | 单题分层提示/步骤/答案、多题候选、笔记要点与自测卡（`provider: 'vision'`） |
| 没配 `AI_VISION_MODEL` 或调用失败 | **直接走** tesseract.js 本地 OCR（不再拿 `deepseek-chat` 白跑一次读图报错）；提取文字后用文本模型补讲解/拆卡 | 带讲解的完整结果（`ocrFallback: true`）；无文本模型时只有文字，`degraded: true` |

OCR 语言包缓存统一放在 `server/.ocr/`：若目录里预置了 `.traineddata.gz` 会自动原地解压成缓存（零下载）；全新机器没有缓存时，首次 OCR 自动从 tesseract.js 默认 CDN 下载并写入 `.ocr/`，之后离线也能用。演示或评审前建议先在本机跑通一次拍照，确保语言包已缓存。

### 检索怎么做的

检索是确定性的，模型只在最后一步负责组织语言，所以能测也能复现：

1. 把问题切成检索词：英文按单词，中文按二元组（`动态路由` → `动态` `态路` `路由`），去掉「什么」「怎么」这类疑问词
2. 在**当前用户自己的**卡组原文与题目里计分：命中的词越多、词越长，分数越高，同一词最多算 6 次
3. 取原文每个卡组最多 2 条、题目最多 4 条，按分数排出片段，编号 `[1] [2] …`
4. 配了模型就把片段交给它归纳成一段话，并要求在句末标出处编号；没配就直接返回片段列表
5. 片段不够时说「资料里没有找到相关内容」，不让模型凭常识编

文档里的 HTML 只有 `#`/`##`/`###`/`>`/`-` 五种标记，前端有个 30 行的渲染器对应，不引第三方 Markdown 库。

### 导出

提纲与检索结果在库里存的是 Markdown 正文，详情页提供四个导出按钮（`.md`、`Word`、`.pdf`、纯文本），由 `GET /api/documents/:id/export?format=...` 统一生成文件：`.docx` 用 JSZip 打标准 OOXML（带标题样式），`.pdf` 用内置 `STSong-Light`（UniGB-UCS2-H）+ ToUnicode 直接排版中文，`.txt` 退掉标记并带 UTF-8 BOM。

| 平台 | 导出行为 |
|---|---|
| Web | 带 token 请求接口拿 Blob + `a[download]`，按所选格式保存文件 |
| iOS / Android | 用 `expo-file-system` 带 token 下载对应格式的真实文件（`.md` / `.txt` / `.docx` / `.pdf`）到缓存目录，再调 `expo-sharing` 系统文件分享面板导出/保存，不再退为纯文本消息 |

### 页面结构

底部五个 Tab：首页、我的库、练习、错题、社区。首页第一块是「今日复习方向」——深色卡片里列三条，每条带原因和「错在哪」，下面是跨卡组清到期卡的入口；紧接着是「今日专属计划」（默认显示今天的前 4 项任务，含类型标签、安排原因和预计分钟数，点击直接按 `kpId` 练对应知识点，没建卡组的提纲会先自动出题）和「学习状态画像」（整体掌握度 + 已掌握 / 巩固中 / 薄弱 / 未摸底四档数量 + 薄弱考点提示）；再往下是搜索框、三张快捷卡（新建提纲 / 开始练习 / 拍照解题）和卡组列表。

「我的库」按科目分组，每篇显示字数、题目数、正确率、到期数和掌握度条；点开一篇能直接出题、改科目、导出四种格式文件。

左上角圆形头像进个人信息（累计统计 + 近 7 天答题曲线），右上角只有设置。设置页都是真接口：改昵称、改密码（验旧密码）、清空错题本、注销账号（级联删数据），危险操作要点两次才执行；设置页还管中英文切换、复习偏好（预设 / 复习方式 / 每日分钟数 / 四个辅助开关）与外观个性化（头像、卡组与文件夹图标、文档星标置顶）。全界面用暖米白底 + 鼠尾草绿主色（`client/theme.ts`）。

社区问答的权限收在服务端：只有提问者能采纳自己的问题、只有作者能删自己的帖子，前端按钮只是提示，越权请求会被 403 挡掉。

## 测试

```bash
cd server
npm test
```

共 11 个测试文件 150 例：`src/lib/srs.test.ts`（10 例）覆盖 SM-2 的四个分支、难度因子上下限、状态缺字段时的默认值；`tests/learner.test.ts`（12 例）覆盖 BKT 增减单调性、蒙对信息增量、掌握门槛、错因分类、计划日预算不超与先修隔天排程、跳过优先补测且已掌握不排、降级抽知识点与题目打标；`tests/doc.test.ts`（9 例）覆盖 docx / pptx 解析与坏文件 422；`tests/export.test.ts`（9 例）覆盖导出渲染与图解块往返；`src/services/ai/outline.test.ts`（4 例）覆盖提纲分段与清洗；`src/services/ai/vision.test.ts`（6 例）覆盖拍照结果归一化（3 例：笔记清洗、旧格式 steps 转换、提示词契约）与视觉配置/OCR 缓存（3 例：未配视觉模型直接走 OCR、独立视觉供应商参数、语言包 gz 原地解压缓存）；`src/services/derive.test.ts`（9 例）覆盖 5 类学习包产物的清洗规整与无模型兜底；`tests/derive-api.test.ts`（5 例）覆盖衍生接口的生成、复用更新、不新增知识点、导出与越权；`tests/review-presets.test.ts`（9 例）覆盖 3 套预设方案的推荐规则、预算伸缩、偏好持久化与 `/library/focus` 返回；`tests/direction.test.ts`（8 例）覆盖复习方向引擎 `planFor()` 的七条规则与两个边界值；`tests/boundary.test.ts`（69 例）覆盖空库、跨用户越权与无 token、注册登录改密注销、游客模式、长材料、从提纲出题到交卷看方向的完整主链路、社区采纳与删帖权限，以及 TC-L01～L07 学习者画像与计划全链路、AC-01～05 数字账号分配与登录，以及 SK-01～07 / SH-01 复习顺延与撤销、计划任务顺延不丢失与越权拦截、练习跳过不占分母但自动排优先补测、一键分享发帖可见，以及拍照卡直接写进卡组与 `/solve/text` 的越权 / 降级守卫。涉及数据库的测试在独立的 `prisma/test.db` 上跑，环境强制关闭 AI；所有测试文件共用这一个库文件，`vitest.config.ts` 设 `fileParallelism: false` 串行执行，避免并行时互相删库重建。

## 截图与演示

约 1 分钟功能演示视频（2026-12-26 录制，Expo Web 实跑，带中文字幕）：[**▶ 播放演示视频 demo.mp4**](demo.mp4)

视频覆盖流程：登录 → 首页「今日复习方向 / 今日专属计划」→ 我的库与科目文件夹 → 提纲详情 → 按知识点练习 → 交卷与成绩 → 错题本 → 社区问答。

| 页面 | 截图 |
|---|---|
| 首页（今日复习方向 + 专属计划） | ![首页-今日复习方向](docs/screenshots/01-home.png) |
| 我的库 | ![我的库](docs/screenshots/02-library.png) |
| 答题 | ![答题页](docs/screenshots/03-quiz.png) |
| 社区 | ![社区问答](docs/screenshots/04-community.png) |

截图与视频使用演示账号 `demo@mu.ie` / `demo1234` 的数据；把演示库改乱后，在 `server/` 下执行 `npx tsx scripts/seed-demo.ts` 即可恢复。截图另存于 `docs/logs/shots/2026-12-26/`。

## 交付物

| 交付物 | 文件 | 说明 |
|---|---|---|
| Final Report（PDF） | [03_Submission/CS385_Final_Report_Team14.pdf](03_Submission/CS385_Final_Report_Team14.pdf) | 26 December 2026 定稿，29 December 2026 增补第 7 节 Use of AI Tools 并按最新代码同步双语、学习包、复习方案及接口 / 测试数后重排（42 页）；正文对应 13 张表 / 49 端点 / 150 例，含 4 张界面截图、ER 图、目录与页码；报告 Markdown 源在 `docs/report/`，重排脚本见 [`docs/report/pdf-build/README.md`](docs/report/pdf-build/README.md) |
| Android APK | [03_Submission/Polaris_Team14_android.apk](03_Submission/Polaris_Team14_android.apk) | arm64-v8a release 构建（debug 签名）；内置后端地址 `http://192.168.1.101:4000/api`，换网络时用 `EXPO_PUBLIC_API_URL` 重新打包 |
| 演示视频 | [demo.mp4](demo.mp4) | 约 1 分钟，Expo Web 实跑录屏 + 中文字幕 |
| 界面截图 | [docs/screenshots/](docs/screenshots/) | 首页 / 我的库 / 答题 / 社区，1280×900 |

报告用到的 150 例测试与 49 个端点已于 2026-12-29 实跑通过；仍待人工完成的事项是小组 3 人内部可用性走查与 Android 真机走查。最终提交 zip 打包在外层提交目录 `02_Project_Code/`（含代码、docs、`.git` 历史、`README.md` 与 `demo.mp4`，不含 APK、`.env` 密钥与本地数据库，可用 `python scripts/pack-submission.py` 一键按最新代码重打）。仓库内 `03_Submission/` 单独存放报告 PDF 与演示 APK（APK 内置构建时的局域网 IP，换网络真机演示请用 Expo Go + `EXPO_PUBLIC_API_URL`）。

## 团队分工

| 成员 | 学号 | 负责 |
|---|---|---|
| 揭仕涵 | 832404116 | 后端与算法：数据模型、认证、接口、BKT 掌握度评估与专属计划排程、SM-2 与复习方向规则、自动测试与打包交付 |
| 陈奕闽 | 832404104 | 评估与报告：AI 与导出集成、学习效果前后测与可用性评估、Final Report 撰写与排版 |
| 杜思翰 | 832404103 | 前端与交互：页面与 UI 组件、画像与计划卡片展示、API 客户端、界面走查、截图与演示视频 |

完整分工、里程碑与接口契约见 [`docs/team-plan.md`](docs/team-plan.md)。

## 许可

课程作业项目，仅用于 CS385FZ 评分与学习交流。
