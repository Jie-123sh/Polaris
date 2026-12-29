# 评分点核对表（100 分）

来源：作业说明 Grading Rubric（PDF 第 13-15 页）。每完成一项把状态改成 ✅ 并加一句证据（文件路径 / 截图名 / 测试结果）。

状态说明：✅ 已有代码 / 测试 / 文档证据，可自动核对；🟡 部分完成或证据待人工补；⬜ 未满足。
最后核对：2026-12-29（测试 11 文件 150 例全过、文件串行，前后端 `tsc --noEmit` 均 exit 0；49 端点；报告 42 页含第 7 节；页面数按 `client/app/` 24 个 tsx 重数为 22 页；报告表 4.1/4.2 行数按当前源码重算）。

## Functionality — 25 分

| 项 | 分 | 状态 | 证据 |
|---|---|---|---|
| 多页面 App（≥4 屏） | 5 | ✅ | `client/app/` 24 个 tsx = 22 页 + 2 个 `_layout`；底部 4 Tab（`(tabs)/_layout.tsx`：首页 / 我的库 / 错题 / 社区）+ 18 个非 Tab 页面（2 个认证页 + 16 个堆栈页，页面清单见 `docs/report/03-design.md` 表 3.2） |
| 注册与登录可用 | 5 | ✅ | `client/app/(auth)/login.tsx`、`register.tsx`；`server/src/routes/auth.ts` 7 个端点；`server/tests/helpers.ts` 的 `registerUser` 走真实 `POST /auth/register`，用例沿用返回 token 调受保护接口 |
| 前端正确调用后端 | 5 | ✅ | `client/lib/api.ts` 统一前缀与 `Bearer` token；页面均经它取数；`docs/report/04-implementation.md` 4.4 组件表 |
| 数据写入并从数据库读取 | 5 | ✅ | `server/prisma/schema.prisma` 13 个 model；`server/tests/boundary.test.ts`（材料入库后回读）、`server/tests/doc.test.ts`、`GET /documents/:id`；`docs/report/03-design.md` 3.4 |
| 核心功能符合预期 | 5 | 🟡 | 150 例自动测试全过，含 API 级主链路（注册 → 提纲 → 出题 → 交卷 → 错题 → 复习方向，TC-I06–I14）、BKT/计划/数字账号/跳过分享用例与 16 个非 AI 接口各 50 次基准（`docs/report/06-evaluation.md` 表 6.1）；真实界面走查与演示视频已补（`docs/screenshots/`、`demo.mp4`），Android APK 已产出（`03_Submission/Polaris_Team14_android.apk`），真机全流程走查待人工 |

## Technical Implementation — 30 分

| 项 | 分 | 状态 | 证据 |
|---|---|---|---|
| 代码整洁有组织 | 10 | ✅ | 前端按路由分目录：`client/app/`、`client/components/ui.tsx`、`client/lib/`、`client/theme.ts`；后端 `server/src/{routes,services,lib,middleware}`；`npx tsc --noEmit` 前后端均 exit 0 |
| 后端结构清晰、API 明确 | 10 | ✅ | `server/src/routes/` 14 文件 49 端点 + `GET /api/health`；`server/src/middleware/error.ts` 统一错误体；`README.md` 接口表 49 行与本日源码计数一致；`docs/report/03-design.md` 3.1 |
| 认证与输入校验恰当 | 10 | ✅ | `server/src/middleware/auth.ts` 统一 `requireAuth`；路由请求体走 zod；`server/tests/boundary.test.ts` 覆盖越权 404 与无 token 401，含 TC-I01–I05（重复注册 409、同文案 401 防枚举、改密验旧密码、注销级联删数据）与 TC-I18（非提问者采纳 403）；`PATCH /auth/password` 验旧密码；注销账号同时清理无外键的 StudyPlan，避免遗留孤儿计划 |

## UI/UX Design — 20 分

| 项 | 分 | 状态 | 证据 |
|---|---|---|---|
| 导航与布局清晰 | 10 | ✅ | Expo Router 文件式路由：4 Tab + 堆栈，导航树见 `docs/report/03-design.md` 3.2；4 张当前界面截图见 `docs/screenshots/` 与 `docs/logs/shots/2026-12-26/` |
| 视觉统一、体验良好 | 10 | 🟡 | `client/theme.ts` 颜色 / 间距 / 字号 token 与 `client/components/ui.tsx` 共享组件；空状态与设计取舍见 `docs/report/03-design.md` 3.3；演示视频 `demo.mp4` 已录；可用性走查未做（小组 3 人内部，表 6.2 待填） |

## Documentation & GitHub — 10 分

| 项 | 分 | 状态 | 证据 |
|---|---|---|---|
| README 完整（说明 + 截图） | 5 | ✅ | `README.md` 含项目说明、技术栈、目录结构、快速开始、49 端点、关键设计、测试、分工；「截图与演示」已补 4 张当前界面截图（`docs/screenshots/`）与 `demo.mp4` 链接 |
| 提交历史有意义、结构清晰 | 5 | ✅ | GitHub `main` 已含 12-25 前各改动单元，中文 conventional 格式（如 `8b7fb50 docs(readme): …`）；本轮截图、视频、报告 PDF、APK、README 与计划清理修复已通过 PR #3 合入 main（`e01dbba`、`19de1de`、`719a8a7`，merge `1e72407`） |

## Creativity & Completeness — 15 分

| 项 | 分 | 状态 | 证据 |
|---|---|---|---|
| 想法有趣或原创 | 10 | ✅ | `docs/report/01-introduction.md` 差异化（对 Anki / Quizlet）；`docs/report/06-evaluation.md` 6.4 对比表；`README.md`「复习方向怎么算」7 条规则 |
| 打磨度与附加功能 | 5 | ✅ | 拍照解题（`client/app/solve.tsx`、`server/src/routes/solve.ts`）、AI 检索（`search.tsx`、`routes/search.ts`）、讲义导入（`routes/outline.ts` `POST /outline/extract`、`tests/doc.test.ts`）、设置页真接口（`settings.tsx`）、社区问答 |

## 硬性门槛（不满足直接扣分）

- [x] 前端 React Native + Expo — `client/package.json`：expo ~54.0.0、react-native 0.81.4、expo-router
- [x] 后端 ≥3 个 API 端点 — 49 个端点（14 个路由文件）+ `/api/health`
- [x] 数据库或云存储持久化 — SQLite + Prisma 6，13 个 model，12 个迁移（`server/prisma/migrations/`）
- [x] 除登录/注册外至少一个表单提交到后端 — `client/app/library/new.tsx` → `POST /outline` / `POST /documents`；`client/app/community/new.tsx` → `POST /community/questions`
- [x] 代码全部推到 GitHub — PR #3 已合入 main（2026-12-26），代码与文档全部入库；`main` 受保护只能走 PR，说明见 `docs/logs/worklog-2026-12-26.md` 第 6 节。历史在 12-17、12-19 两天有空缺，属当时未提交的事实，未改写历史
- [x] README 含项目说明、技术栈、安装运行、截图、演示视频 — `README.md` 已含 4 张当前截图与 `demo.mp4` 视频链接
- [x] 报告含 Abstract / Introduction / Requirements / Design / Implementation / Testing / Evaluation 七节，另增第 7 节 Use of AI Tools — `docs/report/00-abstract.md` + `01-introduction.md` 至 `07-ai-tools.md`，已排版为 `03_Submission/CS385_Final_Report_Team14.pdf`（42 页，含目录/页码/截图/ER 图；Abstract 末句待小组 3 人内部走查回填）
