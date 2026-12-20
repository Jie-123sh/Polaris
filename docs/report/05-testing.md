# 5. Testing

> C2 初稿 ｜ 2026-12-20 ｜ 目标长度：3 页 ｜ 英式拼写 ｜ 报告语言：英语

This section reports what has been tested, how, and what the checks showed as of 20 December 2026. It describes the levels that make up the strategy (5.1), lists the 34 automated cases with their inputs, expected outcomes and observed results (5.2), gives the pass rate and three defects that testing exposed (5.3), and states which checks have not yet been carried out so that Section 6 does not inherit unverified claims (5.4). Every case below is read from the test files in the repository and the results are from a run on the date above; where a check depends on a device or a volunteer, that is said explicitly.

## 5.1 Testing strategy

Polaris is checked at four levels. The first three are automated or static and run from the command line; the fourth is a recorded manual walkthrough. The Expo client has no automated test suite (`client/package.json` provides a `typecheck` script and no test runner), and no usability session has been held yet.

| Level | Where | What it establishes | How it runs |
|---|---|---|---|
| Unit — scheduling | `server/src/lib/srs.test.ts` | `qualityFromAnswer()` and `scheduleReview()` in `server/src/lib/srs.ts`: the four SM-2 branches, the easiness bounds and default handling, with no database | `npx vitest run` |
| Unit — document extraction | `server/tests/doc.test.ts` | Format detection by extension and MIME, DOCX/PPTX text extraction and page order, 422 responses on damaged files; fixtures are built in memory with JSZip, no binary samples are committed | `npx vitest run` |
| Integration — HTTP API | `server/tests/boundary.test.ts` | Real requests through `createApp()`: long-material upload and generation, an empty library, cross-user access, unauthenticated access and test-environment isolation | `npx vitest run` |
| Static types | both packages | The client and server compile under `strict` TypeScript; payload shapes in `client/lib/types.ts` are checked against the screen code | `npx tsc --noEmit` |
| Manual walkthrough | `docs/empty-state-walkthrough.md`, `docs/logs/` | Empty, loading and error branches of all 21 screens; browser walkthroughs of the import and community flows | By hand, in the browser |
| Usability session | not yet run | NFR-05 target: at least 4 of 5 first-time users complete the core flow unaided within 10 minutes | Pending (5.4) |

**Test isolation.** `server/vitest.config.ts` registers `tests/setup-env.ts` as a setup file, so it runs before any test module. It sets `DATABASE_URL=file:./test.db` and `NODE_ENV=test`, and blanks `AI_API_KEY` and `AI_BASE_URL`. Because `dotenv` (loaded in `server/src/env.ts`) does not overwrite variables that are already present, the developer's `server/.env` cannot change what the suite sees. Before the integration cases run, `ensureTestDb()` in `tests/helpers.ts` deletes `prisma/test.db` and copies `prisma/dev.db` — which carries the four committed migrations — to obtain the schema. Tests therefore never write to the demonstration database, and database files stay out of version control (`*.db` is ignored). The integration cases start the app on an ephemeral port (`listen(0)`) and send real `fetch` requests; nothing is mocked. Three accounts are registered per run: A owns the data, B is a second signed-in user, and C is a new account with an empty library.

## 5.2 Test cases

### Table 5.1 — Scheduling unit tests (`server/src/lib/srs.test.ts`)

| ID | Input | Expected | Observed | Result |
|---|---|---|---|---|
| TC-S01 | `qualityFromAnswer(false, false)` | 2 | 2 | Pass |
| TC-S02 | `qualityFromAnswer(true, true)` | 4 | 4 | Pass |
| TC-S03 | `qualityFromAnswer(true, false)` | 5 | 5 | Pass |
| TC-S04 | `scheduleReview({2.5, 0, 0}, 5, now)` | repetitions 1, interval 1 day, easiness 2.5, due +1 day | 1 / 1 / 2.5 / +1 day | Pass |
| TC-S05 | `scheduleReview({2.5, 1, 1}, 5, now)` | repetitions 2, interval 3 days, due +3 days | 2 / 3 / +3 days | Pass |
| TC-S06 | `scheduleReview({2.5, 3, 2}, 5, now)` | interval `round(3 × 2.5)` = 8 days, repetitions 3, easiness 2.6, due +8 days | 8 / 3 / 2.6 / +8 days | Pass |
| TC-S07 | `scheduleReview({2.5, 12, 4}, 2, now)` | repetitions 0, interval 1 day, easiness 2.3, due +1 day | 0 / 1 / 2.3 / +1 day | Pass |
| TC-S08 | State at easiness 1.3, quality 1 applied five times | Easiness never falls below 1.3 | 1.3 | Pass |
| TC-S09 | State at easiness 2.8, quality 5 applied five times | Easiness never rises above 2.8 | 2.8 | Pass |
| TC-S10 | `scheduleReview({}, 5, now)` | Defaults applied: repetitions 1, interval 1 day, easiness 2.5 | 1 / 1 / 2.5 | Pass |

### Table 5.2 — Document extraction tests (`server/tests/doc.test.ts`)

| ID | Input | Expected | Observed | Result |
|---|---|---|---|---|
| TC-D01 | `detectDocKind` on `讲义.pdf`, `笔记.DOCX`, `slides.pptx` | `pdf`, `docx`, `pptx` | Same three values | Pass |
| TC-D02 | `detectDocKind('blob', 'application/pdf')` | `pdf` via MIME fallback when the name has no usable extension | `pdf` | Pass |
| TC-D03 | `detectDocKind` on `老笔记.doc`, `老课件.ppt` | `doc`, `ppt` (legacy kinds returned separately for the 400 message) | `doc`, `ppt` | Pass |
| TC-D04 | `detectDocKind('page.jpg', 'image/jpeg')` | `null` (images are not documents) | `null` | Pass |
| TC-D05 | `readDocText` on an in-memory DOCX with two paragraphs | Paragraphs joined by a newline, no XML tags left | `React 状态管理\nuseState 返回一个值和一个更新函数。` | Pass |
| TC-D06 | `readDocText` on an in-memory PPTX with slides 2 and 1 stored out of order | Slide 1 text appears before slide 2 text | Slide 1 before slide 2 | Pass |
| TC-D07 | DOCX paragraphs `标题`, three empty paragraphs, `正文` | At most one blank line between paragraphs | `标题\n\n正文` | Pass |
| TC-D08 | `readDocText` on bytes that are not a ZIP, treated as `docx` | Rejects with status 422, code `DOC_UNREADABLE` | Same | Pass |
| TC-D09 | `readDocText` on `not a pdf` bytes named as a PDF | Rejects with status 422, code `DOC_UNREADABLE` (not a 500) | Same | Pass |

### Table 5.3 — Boundary and integration tests (`server/tests/boundary.test.ts`)

| ID | Input / action | Expected | Observed | Result |
|---|---|---|---|---|
| TC-B01 | A posts `/documents` with 700 paragraphs (above the 20,000-character generation cap, below the 200,000 field limit) | 201 with document id | 201, id stored | Pass |
| TC-B02 | A posts `/documents/:id/practice` with `{ count: 3 }` on it | 201, `created: true`, at least one card, deck id returned | 201, `created: true`, deck created | Pass |
| TC-B03 | Read both rows back from the database | Outline content kept in full; deck `sourceText` ≤ 20,000 characters | Full length kept; source text within cap | Pass |
| TC-B04 | A posts `/documents` with 200,001 characters of content | 400 `VALIDATION_ERROR` | 400 `VALIDATION_ERROR` | Pass |
| TC-B05 | C gets `/library` | 200, `subjects: []`, summary counts 0 | 200, empty groups, zeros | Pass |
| TC-B06 | C gets `/library/focus` | 200, non-empty `headline`, `items: []` | 200, headline returned, empty list | Pass |
| TC-B07 | C gets `/documents`, `/review/queue`, `/stats` | 200 with empty lists and zero totals (`accuracy: 0`) | 200, all empty or zero | Pass |
| TC-B08 | B gets A's `/documents/:id` | 404 `DOCUMENT_NOT_FOUND` | 404 `DOCUMENT_NOT_FOUND` | Pass |
| TC-B09 | B patches A's document title | 404 | 404 | Pass |
| TC-B10 | B deletes A's document | 404, and the document still exists | 404, row still present | Pass |
| TC-B11 | B gets A's `/decks/:id` | 404 `DECK_NOT_FOUND` | 404 `DECK_NOT_FOUND` | Pass |
| TC-B12 | B posts `/documents` with A's `deckId` | 404 `DECK_NOT_FOUND` | 404 `DECK_NOT_FOUND` | Pass |
| TC-B13 | B posts A's `/documents/:id/practice` | 404 | 404 | Pass |
| TC-B14 | Request `/documents/:id` with no token | 401 | 401 | Pass |
| TC-B15 | `GET /api/health` during the suite | 200, `ok: true`, `aiEnabled: false` (the suite never calls a model) | 200, `ok: true`, `aiEnabled: false` | Pass |

## 5.3 Results and bug fixes

On 20 December 2026, `npx vitest run` in `server/` reported **3 files passed, 34 tests passed, 0 failed, 0 skipped** in 1.41 s wall time (Vitest 2.1.9 on Node 22.23.4): 10 scheduling cases, 9 extraction cases and 15 boundary cases. `npx tsc --noEmit` exited 0 in both `server/` and `client/`. The automated pass rate is therefore 34/34 (100%), with no open failure.

### 5.3.1 Oversized uploads and damaged files returned 500

- **Symptom.** In the end-to-end walkthrough of the import chain on 13 December (sign in → upload a three-page PDF → generate an outline → save → delete; 19 assertions, recorded in `docs/logs/worklog-2026-12-13.md`), two assertions failed with HTTP 500 `INTERNAL_ERROR`: a 21 MB upload and a damaged or mislabelled PDF. A phone photo over the 20 MB limit is an ordinary user action, and "服务器内部错误" told the student nothing.
- **Cause.** Multer reports a size violation with its own `MulterError`, and pdfjs/JSZip throw plain parser errors. `errorHandler` in `server/src/middleware/error.ts` mapped only `ApiError` and `ZodError`; everything else fell through to the generic 500 branch.
- **Fix.** `errorHandler` now maps `MulterError`: `LIMIT_FILE_SIZE` returns 413 `FILE_TOO_LARGE` with a message naming the 20 MB limit, and other upload errors return 400 `UPLOAD_REJECTED`. `readDocText` wraps extraction so damaged DOCX/PPTX and PDF parse failures return 422 `DOC_UNREADABLE` instead of escaping to the 500 branch; a password-protected PDF returns 422 `PDF_LOCKED`, a PDF rejected at open time returns 422 `PDF_UNREADABLE`, and a structurally valid PDF that yields fewer than 10 characters of text returns 422 `DOC_EMPTY` from the route with advice to import it as a photo instead.
- **Regression check.** Two cases were added to `server/tests/doc.test.ts` (TC-D08 and TC-D09), taking the suite from 31 to 33 cases at that point; both assert status 422 and the error code rather than just a non-200 status.

### 5.3.2 Community posting appeared to do nothing on a phone

- **Symptom.** A user reported that posting in the community tab did not work. `POST /api/community/questions` returned 201 for the demo account in a direct request, the route was registered, and posting worked in the browser. The failure was in the form on a small screen: the 180-unit body input pushed the publish button under the on-screen keyboard, and when validation failed (title under 4 characters or an empty body) the error message was rendered at the top of the page, already scrolled out of view. Pressing the button appeared to have no effect.
- **Cause.** The shared `Screen` scroll container in `client/components/ui.tsx` did not adjust for the keyboard, and `ErrorText` was placed at the top of the form rather than beside the action.
- **Fix.** `Screen` now sets `automaticallyAdjustKeyboardInsets` and `keyboardDismissMode="on-drag"` app-wide, the body input was reduced to 140 units, and `ErrorText` moved directly above the publish button in `client/app/community/new.tsx` and above the answer button in `client/app/community/[id].tsx`.
- **Verification.** Re-walked in the browser (validation message now visible next to the button; posting succeeds). On-device keyboard behaviour is still to be confirmed on Android, because the keyboard overlay differs from the browser; that check is listed as a pending manual item. No automated case covers this defect, since the client has no test runner.

### 5.3.3 The test suite depended on the live AI key

- **Symptom.** The baseline run on 20 December passed 33/33 tests but took 6.59 s, with the single generation case (`POST /documents/:id/practice` in TC-B02) taking 1,381 ms. Running the same suite with `AI_API_KEY` and `AI_BASE_URL` cleared took 1.40 s, with the whole boundary file finishing in 425 ms. The only difference between the two runs was whether `env.ai.enabled` was true.
- **Cause.** `tests/setup-env.ts` isolated the database but not the AI settings. `server/src/env.ts` loads `server/.env` through `dotenv`, and once a real key was placed in `.env` on 13 December, the test run picked it up too. A suite that claims to verify the no-key path (NFR-04) was in fact exercising the network path, could spend quota, and would behave differently offline.
- **Fix.** `tests/setup-env.ts` now blanks `AI_API_KEY` and `AI_BASE_URL` before any module loads; `dotenv` does not overwrite existing variables, so the suite always runs with the rule-based fallback. TC-B15 was added to assert that `GET /api/health` reports `aiEnabled: false` during tests. Re-running gave 34/34 in 1.41 s, and the no-key claim now holds by construction rather than by the state of a developer's `.env`.

## 5.4 Coverage limits and checks not yet carried out

The suite deliberately concentrates on rules where a wrong result would be silent — scheduling arithmetic, ownership checks, extraction failure modes — rather than covering every endpoint. Several areas are verified only by reading the code or by a browser walkthrough and have no automated case yet: the seven rules of the direction engine (`planFor()` in `server/src/routes/library.ts`), the transaction in `POST /api/attempts` that writes the round, card state and wrong answers together, the asker-only acceptance rule in the community routes, and all client screens. The manual record that does exist is the 21-screen empty-state review of 12 December (`docs/empty-state-walkthrough.md`, which led to one stale tab name being corrected) and the two browser walkthroughs cited above; neither is a substitute for a user test.

The following are not measured in this section and are not claimed anywhere in it:

- **Usability with volunteers (NFR-05).** No session has been held; `docs/usability.md` does not exist yet. The target of 4 of 5 first-time users completing the core flow unaided remains unverified and belongs to Section 6 once the sessions take place.
- **Android on-device behaviour (NFR-06).** The APK has not been built; keyboard handling in the community form and the document picker for PDFs have been exercised in the browser only.
- **Response times and cold start (NFR-03).** No latency figure is reported here; timing is measured and reported in Section 6 with its method.

---

## 写作说明（给组内看，不进报告）

- 核对基线（2026-12-20 晚）：`npx vitest run` 3 文件 34 例全过、1.41 s（`srs.test.ts` 10、`doc.test.ts` 9、`boundary.test.ts` 15）；`server` 与 `client` 的 `npx tsc --noEmit` 均退出 0。Vitest 2.1.9、Node 22.23.4。
- 当天代码改动（commit `5fa5e67`）：`server/tests/setup-env.ts` 置空 `AI_API_KEY`/`AI_BASE_URL`；`server/tests/boundary.test.ts` 新增 TC-B15（`/api/health` 报 `aiEnabled: false`）。改前跑一次是 33 例、6.59 s（出题那例 1,381 ms，读到了 `.env` 真 key）；改后 34 例、1.41 s，不再依赖 `.env`。
- 3 个 bug 的提交：5.3.1 → `123fe8d`（12-13，`errorHandler` + `readDocText`，单测 31→33）；5.3.2 → `7e7768f`（12-13，`ui.tsx` / `community/new.tsx` / `community/[id].tsx`）；5.3.3 → `5fa5e67`（12-20）。
- 已同步数字：`01-introduction.md` 的「33 automated cases」改 34；`04-implementation.md` 4.1 的 33/14 改 34/15，写作说明同步。02-requirements 的写作说明是 12-17 当天基线记录，未动。
- 未写任何未测数字：NFR-03 P95、NFR-05 可用性、NFR-06 真机均留 5.4 与第 6 节；真机上的键盘与选 PDF 仍待人工验。
- 若后续补 `planFor()` 七分支单测、交卷事务集成测试或给 client 加测试运行器，回填 5.2 表格并把 5.4 相应句删掉；每次加用例需同步 01/04 的用例数。
- 术语沿用前文：outline、deck、practice round（`attempts` 只作表名/字段）、direction engine、mastery、wrong answer、due、section。
