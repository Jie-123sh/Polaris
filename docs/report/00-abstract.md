# Abstract

> C1 初稿 ｜ 2026-12-22 ｜ 目标长度：一段，约 200 词 ｜ 英式拼写 ｜ 报告语言：英语

Polaris is a personal outline library for university revision. A student pastes or imports their own lecture material; the app keeps it as an outline with sections, extracts knowledge components from it, generates practice questions, and after every round updates a Bayesian Knowledge Tracing (BKT) mastery estimate and error type for each component. Scores, wrong answers, due cards and study history feed both seven deterministic direction rules and a planner that turns the student's mastery profile and daily time budget into a personalised revision plan, so the home screen says which outline, which component and why to revise today rather than returning a flat queue of due cards. The delivered system pairs a React Native (Expo) client of 22 screens with an Express and TypeScript API of 45 endpoints over 13 SQLite tables accessed through Prisma. Authentication is JWT-based, uses a unique 8-digit numeric account, offers a one-tap guest mode and stores the token in the system secure store. Outline summarisation, question generation, knowledge-component extraction, photo solve and search call a DeepSeek-compatible chat API, each falling back to rule-based behaviour when no key is configured. Eight test files with 124 automated cases cover spaced repetition, document extraction, BKT mastery and plan scheduling, the direction engine, outline chunking, export rendering and the HTTP boundary; all pass, and both packages compile under strict TypeScript. Across 50 requests per endpoint, the 16 non-AI endpoints measured all answered within the 300 ms budget, the highest p95 being 66.7 ms for sign-in. A three-member internal usability walkthrough and the on-device Android checks were still pending at the time of writing, so no claim is made here for user completion rates or on-device performance.

---

## 写作说明（给组内看，不进报告）

- **数字来源（2026-12-28 逐项核对源码与文件）**：45 个路由端点 = `server/src/routes/` 14 个文件里的 `Router.(get|post|put|patch|delete)` 计数（`attempts` 1、`auth` 7、`cards` 2、`community` 6、`decks` 6、`documents` 7、`library` 2、`outline` 2、`plan` 3、`review` 2、`search` 1、`solve` 2、`stats` 1、`wrongItems` 3），另加 `server/src/index.ts` 的 `GET /api/health`（Abstract 里的 45 不含 health）；13 张表 = `server/prisma/schema.prisma` 的 13 个 `model`；22 个页面 = `client/app/` 下 24 个 `.tsx` 去掉 2 个 `_layout.tsx`；124 例 = `srs.test.ts` 10 + `tests/doc.test.ts` 9 + `direction.test.ts` 8 + `outline.test.ts` 4 + `export.test.ts` 9 + `tests/learner.test.ts` 12 + `vision.test.ts` 3 + `tests/boundary.test.ts` 69；最高 p95 66.7 ms 取自 `docs/report/06-evaluation.md` 表 6.1 R2（登录），16 个接口 × 50 次共 800 请求无非 2xx。
- **只写有证据的话**：最后一句是故意留的边界——表 6.2 尚未回填、真机 Android 走查未做，所以不写「用户反馈良好」「在手机上流畅」一类无法核对的措辞。等 `docs/usability.md` 出来后按小组 3 人内部走查的口径回填并改这句（不写成独立用户研究）。
- **定稿前要改的三处**：
  1. 最后一句换成实测完成率（口径 12-28 已改为小组 3 人内部走查：P1–P3 各开新账号，目标 3 人均在 10 分钟内走完核心流程）与 Android 真机结果；若走查做不成，就保留「pending」并说明原因，不编数字。
  2. 若 6.1 复测（`server/scripts/bench.ts` 重跑）数值有变，改「66.7 ms」与「16 个」两处。
  3. 用例数最新为 124 例（8 个测试文件，2026-12-28 实跑）；若提交前再补测试，01/03/05/06 与本节一起改；BKT 与专属计划是 12-25 晚新增的代码，报告正文在 03/04/05/06 用扩展小节补齐。
- **术语**：`outline`、`section`、`deck`、`direction` 与 01/03/06 一致；不出现 `flashcard`、`card set` 这类会在 Anki/Quizlet 对比段造成口径漂移的词。
- **排版**：单独一页，放在标题页之后、目录之前，不加章号；本段 214 词，排版后不足一页。
