# QuizForge — 笔记变成自测题

CS385FZ Mobile Application Development · Final Project · Maynooth International Engineering College · 2026-27 S1

把课件、笔记、讲义粘进去，自动生成选择题和填空题；答错的题进错题本，按遗忘曲线（SM-2）重新出现，直到记住为止。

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
- [团队分工](#团队分工)

## 功能

| 功能 | 说明 |
|---|---|
| 注册 / 登录 | 邮箱 + 密码，bcrypt 存储，JWT 有效期 7 天 |
| 粘贴建卡组 | 50–20000 字符文本，一次生成 3–20 道题 |
| AI 出题 | 选择题与填空题，返回结构化 JSON，字段经 zod 校验 |
| 无 key 降级 | 未配置 API key 时用规则切句生成，保证流程可跑通 |
| 答题 | 逐题作答，交卷后即时判分并给出解析 |
| 成绩页 | 正确率、逐题对错、下次复习时间 |
| 错题本 | 答错自动收录，累计错误次数，答对或手动标记后移除 |
| 间隔重复 | SM-2 简化版，按对错调整下次出现的间隔 |
| 学习统计 | 卡组数、题目数、正确率、最近 7 天答题量 |
| 拍照解题 | 拍一张题或从相册选，识别题干后给分步讲解，可一键存成复习卡 |
| 复习提纲 | 选一个卡组，把原文整理成「章节 → 要点」的提纲，可存成文档或导出 |
| AI 检索 | 在自己的卡组原文与题目里检索，配了模型就给出带出处编号的答案 |
| 文档库 | 提纲与检索结果落库保存，随时回看，一键导出 Markdown |
| 社区问答 | 发帖提问、回答、提问者采纳，支持按待解决/我的提问筛选与关键词搜索 |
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
| OCR | tesseract.js（chi_sim + eng） | 没配视觉模型时兜底，只取文字不给讲解 |
| 图片上传 | multer（内存存储） | 图片不落盘不入库，用完即回收 |
| 测试 | Vitest | 覆盖 SM-2 算法 |

## 目录结构

```
CS385-final-project/
├── client/                    # Expo App
│   ├── app/
│   │   ├── _layout.tsx        # 根布局 + 登录守卫
│   │   ├── (auth)/            # 登录、注册
│   │   ├── (tabs)/            # 首页、提纲、错题、社区
│   │   ├── deck/              # 新建卡组、卡组详情
│   │   ├── quiz/[deckId]/     # 答题、成绩
│   │   ├── community/         # 提问、问题详情
│   │   ├── documents/         # 我的文档：列表与详情
│   │   ├── search.tsx         # AI 检索（首页搜索框入口）
│   │   ├── solve.tsx          # 拍照解题
│   │   ├── practice.tsx       # 练习（首页快捷卡入口）
│   │   ├── profile.tsx        # 个人信息（左上角头像入口）
│   │   ├── settings.tsx       # 设置（右上角入口）
│   │   └── review.tsx         # 今日复习
│   ├── components/ui.tsx      # Button / Field / Card 等基础组件
│   ├── lib/                   # api 客户端、认证上下文、类型、成绩暂存
│   └── theme.ts               # 颜色、间距、字号 token
├── server/                    # Express API
│   ├── prisma/schema.prisma   # 9 张表，可直接生成 ER 图
│   └── src/
│       ├── routes/            # auth / decks / cards / attempts / review / wrongItems / stats / solve / outline / search / documents / community
│       ├── services/ai/       # provider / prompts / fallback / vision / outline / search / types
│       ├── lib/srs.ts         # SM-2 纯函数
│       └── middleware/        # 认证、统一错误处理
└── docs/                      # 报告大纲、评分点核对表、方案与分工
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
npx prisma migrate dev --name init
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

1. 注册一个账号
2. 新建卡组，粘贴一段 200 字以上的笔记
3. 生成 5 道题 → 开始练习 → 交卷
4. 回到首页看「待复习」数字变化，错题本里检查错题

## 接口一览

统一前缀 `/api`，除注册登录外都需要 `Authorization: Bearer <token>`。

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/auth/register` | 注册并返回 token |
| POST | `/auth/login` | 登录 |
| GET | `/auth/me` | 当前用户 |
| PATCH | `/auth/profile` | 修改昵称 |
| POST | `/auth/password` | 修改密码，必须先验旧密码（错误返回 400） |
| DELETE | `/auth/account` | 注销账号，关联数据级联删除 |
| GET | `/decks` | 卡组列表（含卡片数、到期数） |
| POST | `/decks` | 创建卡组并触发出题 |
| GET | `/decks/:id` | 卡组详情（含全部题目） |
| DELETE | `/decks/:id` | 删除卡组 |
| POST | `/decks/:id/generate` | 追加题目 |
| PATCH | `/cards/:id` | 修改题干 / 选项 / 答案 / 解析 |
| DELETE | `/cards/:id` | 删除单题 |
| POST | `/attempts` | 交卷：判分 + 更新间隔 + 记错题 |
| GET | `/review/queue` | 到期题目队列 |
| GET | `/wrong-items` | 错题本 |
| POST | `/wrong-items/:id/resolve` | 标记已掌握 |
| POST | `/wrong-items/resolve-all` | 一键清空未掌握的错题 |
| GET | `/stats` | 学习统计 |
| POST | `/solve` | 上传题目图片（multipart），返回题干 / 分步讲解 / 答案 / 知识点 |
| POST | `/outline` | 按卡组原文生成复习提纲 |
| POST | `/search` | 在自己的卡组材料里检索，配了模型返回带出处的答案 |
| GET | `/documents` | 我的文档列表（带预览与字数） |
| POST | `/documents` | 保存提纲 / 检索结果为文档 |
| GET | `/documents/:id` | 文档详情（含 Markdown 正文） |
| PATCH | `/documents/:id` | 改文档标题 |
| DELETE | `/documents/:id` | 删除文档（非本人返回 404） |
| GET | `/community/questions` | 问题列表，支持 `filter=all\|unsolved\|mine` 与 `q` 关键词 |
| POST | `/community/questions` | 提问 |
| GET | `/community/questions/:id` | 问题详情与回答列表 |
| POST | `/community/questions/:id/answers` | 回答问题 |
| POST | `/community/questions/:id/accept` | 提问者采纳某条回答（越权返回 403） |
| DELETE | `/community/questions/:id` | 删除自己的问题 |

错误统一返回 `{ "error": { "code": "...", "message": "..." } }`，HTTP 状态码区分 400 / 401 / 404 / 409 / 422 / 500。

## 关键设计

### 间隔重复

`server/src/lib/srs.ts` 是纯函数，输入上一次的状态和本次质量分，输出下次间隔：

| 情况 | 间隔 | 难度因子 |
|---|---|---|
| 答错 | 重置为 1 天 | −0.2，下限 1.3 |
| 第 1 次答对 | 1 天 | 不变 |
| 第 2 次答对 | 3 天 | 不变 |
| 第 3 次起 | 上次间隔 × 难度因子 | +0.1，上限 2.8 |

质量分由 `qualityFromAnswer` 折算：独立答对 5 分，看过解析答对 4 分，答错 2 分。

### AI 只负责出题

判分、排期、统计全部是确定性代码。AI 返回的 JSON 必须通过 zod 校验，失败重试 1 次，仍失败则降级。这样即使模型输出跑偏，App 也不会崩。

### 降级生成器

按标点切句 → 挑词 → 挖空造填空题 / 从词池取干扰项造选择题。质量远低于大模型，但保证没有 key 时全流程可用，演示和自动测试都依赖它。

### 拍照解题两条路

| 条件 | 走法 | 返回 |
|---|---|---|
| 配了 `AI_VISION_MODEL` | 图片转 base64 交给多模态模型 | 题干 + 分步讲解 + 答案 + 知识点 |
| 没配或调用失败 | tesseract.js 本地 OCR（语言包 30MB，首次自动下载到 `server/.ocr/`） | 只有题干，`degraded: true` |

图片走内存，不写盘也不入库：只保留识别出的文字，省存储也避开隐私问题。DeepSeek 的 chat 模型不支持读图，要讲解得换成 glm-4v / qwen-vl 这类多模态模型。

### 检索怎么做的

检索是确定性的，模型只在最后一步负责组织语言，所以能测也能复现：

1. 把问题切成检索词：英文按单词，中文按二元组（`动态路由` → `动态` `态路` `路由`），去掉「什么」「怎么」这类疑问词
2. 在**当前用户自己的**卡组原文与题目里计分：命中的词越多、词越长，分数越高，同一词最多算 6 次
3. 取原文每个卡组最多 2 条、题目最多 4 条，按分数排出片段，编号 `[1] [2] …`
4. 配了模型就把片段交给它归纳成一段话，并要求在句末标出处编号；没配就直接返回片段列表
5. 片段不够时说「资料里没有找到相关内容」，不让模型凭常识编

文档里的 HTML 只有 `#`/`##`/`###`/`>`/`-` 五种标记，前端有个 30 行的渲染器对应，不引第三方 Markdown 库。

### 导出

提纲与检索结果都先转成 Markdown 再落库，`documents.content` 存的就是最终正文，所以导出不需要二次转换：

| 平台 | 导出行为 |
|---|---|
| Web | Blob + a[download]，直接下 `.md` |
| iOS / Android | 调系统分享面板（`Share.share`），可发微信、邮件或存文件 |

### 页面结构

底部四个 Tab：首页、提纲、错题、社区。左上角圆形头像进个人信息（累计统计 + 近 7 天答题曲线），右上角只有设置。首页顶部是搜索框（进 AI 检索），下面三张快捷卡：拍照解题、开始练习、我的文档。

设置页都是真接口：改昵称、改密码（验旧密码）、清空错题本、注销账号（级联删数据），危险操作要点两次才执行。

社区问答的权限收在服务端：只有提问者能采纳自己的问题、只有作者能删自己的帖子，前端按钮只是提示，越权请求会被 403 挡掉。

## 测试

```bash
cd server
npm test
```

`src/lib/srs.test.ts` 覆盖 SM-2 的四个分支、难度因子上下限、状态缺字段时的默认值。

## 截图与演示

> 待补：4 张界面截图（登录 / 卡组列表 / 答题 / 成绩）与 1–3 分钟演示视频链接。

| 页面 | 截图 |
|---|---|
| 登录 | `assets/screenshots/login.png` |
| 卡组列表 | `assets/screenshots/decks.png` |
| 答题 | `assets/screenshots/quiz.png` |
| 成绩 | `assets/screenshots/result.png` |

## 团队分工

| 成员 | 负责 |
|---|---|
| SHIHAN JIE | 前端与交互：脚手架、UI 组件、全部页面、API 客户端 |
| 【待补】 | 后端与算法：数据模型、认证、接口、SM-2、单测 |
| 【待补】 | AI 与交付：AI Provider、prompt、集成测试、README、报告 |

完整分工、里程碑与接口契约见 [`docs/team-plan.md`](docs/team-plan.md)。

## 许可

课程作业项目，仅用于 CS385FZ 评分与学习交流。
