# Abstract

> C1 初稿 ｜ 2026-12-22 ｜ 目标长度：一段，约 200 词 ｜ 英式拼写 ｜ 报告语言：英语

Polaris is a personal outline library for university revision. A student pastes or imports their own lecture material, the app keeps it as an outline with sections, generates practice questions for it and scores each practice round; the scores and the wrong answers then feed seven priority rules that tell the student which outline, which section and why to revise today, rather than returning a flat queue of due cards. The delivered system pairs a React Native (Expo) client of 21 screens with an Express and TypeScript API of 39 endpoints over nine SQLite tables accessed through Prisma. Authentication is JWT-based (with a one-tap guest option that skips registration), and outline summarisation, question generation, photo solve and search call a DeepSeek-compatible chat API, each falling back to rule-based behaviour when no key is configured. Seventy-nine automated tests over scheduling, document extraction, the direction engine, outline chunking, export rendering and the HTTP boundary all pass, and both packages compile under strict TypeScript. Across 50 requests per endpoint, the 16 non-AI endpoints all answered within the 300 ms budget, the highest p95 being 66.7 ms for sign-in. The usability session with outside volunteers and the Android build were still pending at the time of writing, so no claim is made here for user completion rates or on-device performance.

---

## 写作说明（给组内看，不进报告）

- **数字来源（2026-12-25 逐项核对源码与文件）**：39 个路由端点 = `server/src/routes/` 13 个文件里的 `Router.(get|post|put|patch|delete)` 计数，另加 `server/src/index.ts` 的 `GET /api/health`（Abstract 里的 39 不含 health）；9 张表 = `server/prisma/schema.prisma` 的 9 个 `model`；21 个页面 = `client/app/` 下 23 个 `.tsx` 去掉 `_layout.tsx`；79 例 = `srs.test.ts` 10 + `tests/doc.test.ts` 9 + `direction.test.ts` 8 + `outline.test.ts` 2 + `export.test.ts` 6 + `tests/boundary.test.ts` 44；最高 p95 66.7 ms 取自 `docs/report/06-evaluation.md` 表 6.1 R2（登录），16 个接口 × 50 次共 800 请求无非 2xx。
- **只写有证据的话**：最后一句是故意留的边界——表 6.2 尚未回填、APK 未打，所以不写「用户反馈良好」「在手机上流畅」一类无法核对的措辞。等 `docs/usability.md` 出来后再改这句。
- **定稿前要改的三处**：
  1. 最后一句换成实测完成率（目标口径：5 人中至少 4 人 10 分钟内独立走完核心流程）与 Android 是否已验；若测试做不成，就保留「pending」并说明原因，不编数字。
  2. 若 6.1 复测（`server/scripts/bench.ts` 重跑）数值有变，改「66.7 ms」与「16 个」两处。
  3. 用例数最新为 Seventy-nine / 79 例（2026-12-25 下午加图解提纲分段与标签导出后由 76 改为 79，01/04/05 同步）；若提交前再补测试，四处一起改。
- **术语**：`outline`、`section`、`deck`、`direction` 与 01/03/06 一致；不出现 `flashcard`、`card set` 这类会在 Anki/Quizlet 对比段造成口径漂移的词。
- **排版**：单独一页，放在标题页之后、目录之前，不加章号；本段 214 词，排版后不足一页。
