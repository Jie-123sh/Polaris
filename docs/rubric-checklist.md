# 评分点核对表（100 分）

来源：作业说明 Grading Rubric（PDF 第 13-15 页）。每完成一项把状态改成 ✅ 并加一句证据（文件路径 / 截图名 / 测试结果）。

状态说明：✅ 已有代码 / 测试 / 文档证据，可自动核对；🟡 部分完成或证据待人工补；⬜ 未满足。
最后核对：2026-12-25（测试 6 文件 79 例全过，前后端 `tsc --noEmit` 均 exit 0；本地共 61 次提交，推送状态见文末）。

## Functionality — 25 分

| 项 | 分 | 状态 | 证据 |
|---|---|---|---|
| 多页面 App（≥4 屏） | 5 | ✅ | `client/app/` 23 个 tsx = 21 页 + 2 个 `_layout`；底部 4 Tab（`(tabs)/_layout.tsx`：首页 / 我的库 / 错题 / 社区）+ 17 个堆栈页 |
| 注册与登录可用 | 5 | ✅ | `client/app/(auth)/login.tsx`、`register.tsx`；`server/src/routes/auth.ts` 6 个端点；`server/tests/helpers.ts` 的 `registerUser` 走真实 `POST /auth/register`，用例沿用返回 token 调受保护接口 |
| 前端正确调用后端 | 5 | ✅ | `client/lib/api.ts` 统一前缀与 `Bearer` token；页面均经它取数；`docs/report/04-implementation.md` 4.4 组件表 |
| 数据写入并从数据库读取 | 5 | ✅ | `server/prisma/schema.prisma` 9 个 model；`server/tests/boundary.test.ts`（材料入库后回读）、`server/tests/doc.test.ts`、`GET /documents/:id`；`docs/report/03-design.md` 3.4 |
| 核心功能符合预期 | 5 | 🟡 | 79 例自动测试全过，含 API 级主链路（注册 → 提纲 → 出题 → 交卷 → 错题 → 复习方向，TC-I06–I14）与 16 个非 AI 接口各 50 次基准（`docs/report/06-evaluation.md` 表 6.1）；真机全流程走查待人工（D+12） |

## Technical Implementation — 30 分

| 项 | 分 | 状态 | 证据 |
|---|---|---|---|
| 代码整洁有组织 | 10 | ✅ | 前端按路由分目录：`client/app/`、`client/components/ui.tsx`、`client/lib/`、`client/theme.ts`；后端 `server/src/{routes,services,lib,middleware}`；`npx tsc --noEmit` 前后端均 exit 0 |
| 后端结构清晰、API 明确 | 10 | ✅ | `server/src/routes/` 13 文件 39 端点 + `GET /api/health`；`server/src/middleware/error.ts` 统一错误体；`README.md` 接口表 39 行与本日源码计数一致；`docs/report/03-design.md` 3.1 |
| 认证与输入校验恰当 | 10 | ✅ | `server/src/middleware/auth.ts` 统一 `requireAuth`；路由请求体走 zod；`server/tests/boundary.test.ts` 覆盖越权 404 与无 token 401，12-24 新增 TC-I01–I05（重复注册 409、同文案 401 防枚举、改密验旧密码、注销级联删数据）与 TC-I18（非提问者采纳 403）；`PATCH /auth/password` 验旧密码 |

## UI/UX Design — 20 分

| 项 | 分 | 状态 | 证据 |
|---|---|---|---|
| 导航与布局清晰 | 10 | 🟡 | Expo Router 文件式路由：4 Tab + 堆栈，导航树见 `docs/report/03-design.md` 3.2；界面截图待重截（`docs/logs/shots/2026-12-11/` 文案已过期） |
| 视觉统一、体验良好 | 10 | 🟡 | `client/theme.ts` 颜色 / 间距 / 字号 token 与 `client/components/ui.tsx` 共享组件；空状态与设计取舍见 `docs/report/03-design.md` 3.3；可用性测试未做（表 6.2 待填） |

## Documentation & GitHub — 10 分

| 项 | 分 | 状态 | 证据 |
|---|---|---|---|
| README 完整（说明 + 截图） | 5 | 🟡 | `README.md` 含项目说明、技术栈、目录结构、快速开始、39 端点、关键设计、测试、分工；4 张截图与演示视频仍为待补（2026-12-23 已改截图表为当前页面待重截） |
| 提交历史有意义、结构清晰 | 5 | ✅ | 共 48 次本地提交，每次一个改动单元，中文 conventional 格式（如 `8b7fb50 docs(readme): …`）；12-24 新增 4 笔（`4d96503`、`322e111`、报告与文档同步、12-24 日志）待人工 push |

## Creativity & Completeness — 15 分

| 项 | 分 | 状态 | 证据 |
|---|---|---|---|
| 想法有趣或原创 | 10 | ✅ | `docs/report/01-introduction.md` 差异化（对 Anki / Quizlet）；`docs/report/06-evaluation.md` 6.4 对比表；`README.md`「复习方向怎么算」7 条规则 |
| 打磨度与附加功能 | 5 | ✅ | 拍照解题（`client/app/solve.tsx`、`server/src/routes/solve.ts`）、AI 检索（`search.tsx`、`routes/search.ts`）、讲义导入（`routes/outline.ts` `POST /outline/extract`、`tests/doc.test.ts`）、设置页真接口（`settings.tsx`）、社区问答 |

## 硬性门槛（不满足直接扣分）

- [x] 前端 React Native + Expo — `client/package.json`：expo ~54.0.0、react-native 0.81.4、expo-router
- [x] 后端 ≥3 个 API 端点 — 39 个端点（13 个路由文件）+ `/api/health`
- [x] 数据库或云存储持久化 — SQLite + Prisma 6，9 个 model，4 个迁移（`server/prisma/migrations/`）
- [x] 除登录/注册外至少一个表单提交到后端 — `client/app/library/new.tsx` → `POST /outline` / `POST /documents`；`client/app/community/new.tsx` → `POST /community/questions`
- [ ] 代码全部推到 GitHub，提交历史连续 — 🟡 部分满足：12-24 人工已提交并推送 `014d16b`（12-14 至 12-23 日志全部入库，本地与 `origin/main` 对齐）；12-24 新增 4 笔提交待人工 push；另 12-17、12-19 两天无提交，历史不连续
- [ ] README 含项目说明、技术栈、安装运行、截图、演示视频 — 🟡 前四项已在 `README.md`；截图待重截、演示视频待录（人工）
- [x] 报告含 Abstract / Introduction / Requirements / Design / Implementation / Testing / Evaluation 七节 — `docs/report/00-abstract.md` + `01-introduction.md` 至 `06-evaluation.md`（Abstract 末句待可用性实测回填）
