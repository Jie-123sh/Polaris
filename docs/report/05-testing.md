# 5. Testing

> C2 初稿 ｜ 2026-12-20 ｜ 目标长度：3 页 ｜ 英式拼写 ｜ 报告语言：英语

This section reports what has been tested, how, and what the checks showed as of 25 December 2026. It describes the levels that make up the strategy (5.1), lists the 79 automated cases with their inputs, expected outcomes and observed results (5.2), gives the pass rate and four defects that testing exposed (5.3), and states which checks have not yet been carried out so that Section 6 does not inherit unverified claims (5.4). Every case below is read from the test files in the repository and the results are from a run on the date above; where a check depends on a device or a volunteer, that is said explicitly.

## 5.1 Testing strategy

Polaris is checked at four levels. The first three are automated or static and run from the command line; the fourth is a recorded manual walkthrough. The Expo client has no automated test suite (`client/package.json` provides a `typecheck` script and no test runner), and no usability session has been held yet.

| Level | Where | What it establishes | How it runs |
|---|---|---|---|
| Unit — scheduling | `server/src/lib/srs.test.ts` | `qualityFromAnswer()` and `scheduleReview()` in `server/src/lib/srs.ts`: the four SM-2 branches, the easiness bounds and default handling, with no database | `npx vitest run` |
| Unit — document extraction | `server/tests/doc.test.ts` | Format detection by extension and MIME, DOCX/PPTX text extraction and page order, 422 responses on damaged files; fixtures are built in memory with JSZip, no binary samples are committed | `npx vitest run` |
| Unit — direction engine | `server/tests/direction.test.ts` | The seven priority rules of `planFor()` in `server/src/routes/library.ts`, including the 60% accuracy and 7-day boundaries and the +20 due-card cap | `npx vitest run` |
| Unit — multi-format export | `server/src/services/export.test.ts` | Block parsing of Markdown, plain-text stripping, DOCX zip round-tripping through our own OOXML reader, PDF round-tripping through `pdfjs-dist` including multi-page wrapping | `npx vitest run` |
| Integration — HTTP API | `server/tests/boundary.test.ts` | Real requests through `createApp()`: long-material upload and generation, an empty library, cross-user access, unauthenticated access, test-environment isolation, registration/login/password/deletion rules, guest accounts, multi-format document export, the core outline-to-direction loop, and the asker-only acceptance rule | `npx vitest run` |
| Static types | both packages | The client and server compile under `strict` TypeScript; payload shapes in `client/lib/types.ts` are checked against the screen code | `npx tsc --noEmit` |
| Manual walkthrough | `docs/empty-state-walkthrough.md`, `docs/logs/` | Empty, loading and error branches of all 21 screens; browser walkthroughs of the import and community flows | By hand, in the browser |
| Usability session | not yet run | NFR-05 target: at least 4 of 5 first-time users complete the core flow unaided within 10 minutes | Pending (5.4) |

**Test isolation.** `server/vitest.config.ts` registers `tests/setup-env.ts` as a setup file, so it runs before any test module. It sets `DATABASE_URL=file:./test.db` and `NODE_ENV=test`, and blanks `AI_API_KEY` and `AI_BASE_URL`. Because `dotenv` (loaded in `server/src/env.ts`) does not overwrite variables that are already present, the developer's `server/.env` cannot change what the suite sees. Before the integration cases run, `ensureTestDb()` in `tests/helpers.ts` deletes `prisma/test.db` and copies `prisma/dev.db` — which carries the four committed migrations — to obtain the schema. Tests therefore never write to the demonstration database, and database files stay out of version control (`*.db` is ignored). The integration cases start the app on an ephemeral port (`listen(0)`) and send real `fetch` requests; nothing is mocked. Seven accounts are registered per run in `boundary.test.ts`: A owns the data, B is a second signed-in user, C is a new account with an empty library, one account is used for password and deletion checks, one walks the core outline-to-direction loop, two exchange a community question, and the guest block creates three throwaway accounts; `direction.test.ts` touches no database.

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

### Table 5.4 — Direction engine unit tests (`server/tests/direction.test.ts`)

`planFor()` takes one library entry plus a count of unresolved wrong answers and returns a priority, a reason, a short headline and an action. The inputs below start from a healthy entry (accuracy 80, 1 day since practice, no due cards, a deck) and override only the named fields.

| ID | Input | Expected | Observed | Result |
|---|---|---|---|---|
| TC-R01 | Rule 1: 1 unresolved wrong answer, accuracy 50, 3 due cards; then 3 wrong answers on a healthy entry | Priority 125 and 135, action `practice`, reason names the count | 125 / 135, `practice` | Pass |
| TC-R02 | Rule 2: accuracy 50, no wrong answers | Priority 110, action `read`, reason contains `50%` | 110, `read` | Pass |
| TC-R03 | Rule 2 boundary: accuracy exactly 60 | Rule does not fire; falls to the healthy branch (priority 10) | 10, `practice` | Pass |
| TC-R04 | Rule 3: no deck (`deckId: null`, accuracy `null`) | Priority 85, action `practice`, reason says not yet tested | 85, `practice` | Pass |
| TC-R05 | Rule 4: 3 due cards; then 30 due cards | Priority 93; then 90 + 20 = 110 (cap) | 93 / 110 | Pass |
| TC-R06 | Rule 5: deck exists but never practised (accuracy `null`, `daysSince: null`) | Priority 75, action `practice` | 75, `practice` | Pass |
| TC-R07 | Rule 6: `daysSince` 7, 45 and 6 | 67 (`60 + 7`), 90 capped at `60 + 30`, and 6 days falls to the healthy branch (10) | 67 / 90 / 10 | Pass |
| TC-R08 | Rule 7: healthy entry, `daysSince` 2 | Priority 10, action `practice`, reason says the state is fine | 10, `practice` | Pass |

### Table 5.5 — Accounts, core flow and community permissions (`server/tests/boundary.test.ts`, added 24 December)

| ID | Input / action | Expected | Observed | Result |
|---|---|---|---|---|
| TC-I01 | Register `acct@polaris.test`; register the same email again; register with a 7-character password | 201 with token; 409 `EMAIL_TAKEN`; 400 `VALIDATION_ERROR` | 201 / 409 / 400 | Pass |
| TC-I02 | Log in with the right email and a wrong password; log in with an unknown email | Both 401 `INVALID_CREDENTIALS` with the same message | Identical body | Pass |
| TC-I03 | `POST /auth/password` with a wrong current password; then with old equal to new | 400 `WRONG_PASSWORD`; 400 `SAME_PASSWORD` | 400 / 400 | Pass |
| TC-I04 | Change the password correctly, then log in with old and new | 204; old password 401, new password 200; `GET /auth/me` 200 | 204 / 401 / 200 | Pass |
| TC-I05 | Create a document, `DELETE /auth/account`, query documents by user id, call `/auth/me` with the old token | 204; document count 0; 401 `USER_NOT_FOUND` | 204 / 0 / 401 | Pass |
| TC-I06 | Save a four-sentence outline with subject `React Native`; `POST practice` `{ count: 3, types: ['blank'] }` | 201, `created: true`, 3 cards, deck id returned | 201, 3 cards | Pass |
| TC-I07 | Call `POST practice` on the same outline again | 200, `created: false`, same deck id, still 3 cards in the database | 200, `created: false`, 3 rows | Pass |
| TC-I08 | `GET /review/queue` on the new deck | 200, total 3, every card belongs to the deck and has an answer | 3 cards | Pass |
| TC-I09 | Submit 3 answers: exact answer, answer wrapped in spaces plus upper case plus `。`, and a wrong answer | 201, score 2 of 3, accuracy 67, items marked `[true, true, false]`, each interval 1 day | 2/3, 67, same flags | Pass |
| TC-I10 | Read `attempt`, `answer`, `card` and `wrongItem` rows back from the database | 1 attempt, 3 answers (2 correct); correct cards repetitions 1, easiness 2.5; wrong card repetitions 0, easiness 2.3, interval 1 day, due in the future; 1 unresolved wrong item with count 1 | All as expected | Pass |
| TC-I11 | `GET /review/queue` straight after the round | Total 0 (all three cards now due tomorrow) | 0 | Pass |
| TC-I12 | `GET /wrong-items` and `GET /stats` | 1 wrong item pointing at the wrong card; stats decks 1, cards 3, dueToday 0, attempts 1, accuracy 67, openWrongItems 1 | Matching | Pass |
| TC-I13 | `GET /library/focus` | Top item is the outline with priority 125, action `practice`, reason contains `1 处错题`, one weak point, headline equals the short text | Matching | Pass |
| TC-I14 | Answer only the wrong card correctly, then read `/wrong-items`, `/stats` and `/library/focus` | 201 with score 1 of 1; open wrong items 0; accuracy 75 (`3/4`); focus priority drops to 10, accuracy 83, no weak points | 1/1, 0, 75, 10, 83 | Pass |
| TC-I15 | Submit a `cardId` that is not in the deck | 400 `CARD_MISMATCH` | 400 `CARD_MISMATCH` | Pass |
| TC-I16 | `GET /wrong-items?includeResolved=false`, then `=true`, after the wrong item was resolved | `false` returns 0; `true` returns 1 item with `resolved: true` | 0 / 1 resolved | Pass |
| TC-I17 | The asker posts a question; another user answers it | 201 question id; 201 answer id | 201 / 201 | Pass |
| TC-I18 | The answerer calls `POST /community/questions/:id/accept` on the question | 403 `NOT_QUESTION_OWNER` | 403 `NOT_QUESTION_OWNER` | Pass |
| TC-I19 | The asker accepts the answer, then anyone reads the question | 204; detail `resolved: true`; exactly one accepted answer, the chosen one | 204, resolved, one accepted | Pass |
| TC-I20 | The answerer deletes the question; then the asker deletes it; then detail is read | 404; 204; 404 | 404 / 204 / 404 | Pass |

### Table 5.6 — Guest mode (`server/tests/boundary.test.ts`, added 25 December)

| ID | Input / action | Expected | Observed | Result |
|---|---|---|---|---|
| TC-G01 | `POST /auth/guest` with no body; then `GET /auth/me` with the returned token; then log in with the guest email and a guessed password | 201, `guest: true`, nickname `游客####`, email `guest-########@guest.polaris.local`; `/auth/me` 200 with `guest: true`; login 401 | 201 / 200 / 401 | Pass |
| TC-G02 | Create two guest accounts in a row; log in as a registered account | Two different user ids; the registered account has `guest: false` | Different / `false` | Pass |
| TC-G03 | `DELETE /auth/account` as a guest, then reuse the token | 204; `GET /auth/me` 401 | 204 / 401 | Pass |

### Table 5.7 — Long materials accepted without a cap (`server/tests/boundary.test.ts`, added 25 December)

| ID | Input / action | Expected | Observed | Result |
|---|---|---|---|---|
| TC-L01 | `POST /outline` with a title and roughly 33,000 characters | 200, title echoed, at least one section with points | 200, sections returned | Pass |
| TC-L02 | `POST /decks` with the same text, `count: 3`, blank cards only | 201, deck id, 3 cards | 201, 3 cards | Pass |

### Table 5.8 — Multi-format document export (`export.test.ts` and `boundary.test.ts`, added 25 December)

| ID | Input / action | Expected | Observed | Result |
|---|---|---|---|---|
| TC-E01 | `markdownToBlocks` on an outline with H1/H2/H3, quote, bullets | 7 blocks with matching kinds and clean text | Matches | Pass |
| TC-E02 | `toPlainTextFromBlocks` on the same sample | No `#` headings, `- ` bullets, `&` and `<标签>` intact | Matches | Pass |
| TC-E03 | `renderExport(..., 'docx')` then read back with `readDocText(buf, 'docx')` | `PK` zip header; Chinese title, bullets and `<标签>` decoded identically | Round-trip text matches | Pass |
| TC-E04 | `renderPdf` then `pdfjs-dist` text extraction | `%PDF-` header; Chinese heading and body extracted unchanged | Text matches | Pass |
| TC-E05 | `renderPdf` on a 120-bullet outline | `numPages > 1`; bullet 1 and bullet 120 both present | 4 pages, no missing bullets | Pass |
| TC-E06 | `POST /documents` with Chinese title, then export in `md`/`txt`/`docx`/`pdf` | 201; each format 200 with matching MIME, `Content-Disposition` filename, format magic | 201 / all 200 with correct MIME and magic | Pass |
| TC-E07 | `GET /documents/:id/export` without `format`, and with `format=csv` | Default md 200; 400 on unsupported format | 200 / 400 | Pass |
| TC-E08 | Export another user's document, and export with no token | 404 / 401 | 404 / 401 | Pass |

## 5.3 Results and bug fixes

On 25 December 2026, `npx vitest run` in `server/` reported **6 files passed, 79 tests passed, 0 failed, 0 skipped** in 3.11 s (Vitest 2.1.9 on Node 22.23.4): 10 scheduling cases, 9 extraction cases, 8 direction-engine cases, 2 outline-chunking cases, 6 export-rendering cases and 44 boundary and integration cases. `npx tsc --noEmit` exited 0 in both `server/` and `client/`. The automated pass rate is therefore 79/79 (100%), with no open failure. The 28 cases added on 24 December (TC-R01–R08 and TC-I01–I20) passed on their first run after the fix described in 5.3.4, and the five cases added on 25 December (TC-G01–G03, TC-L01–L02) passed on their first run; the older 34 cases were not modified.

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

### 5.3.4 `includeResolved=false` returned resolved wrong answers

- **Symptom.** While writing the integration case for the wrong-answer list, `GET /api/wrong-items?includeResolved=false` returned items that had already been marked resolved, exactly as if `true` had been passed. Omitting the parameter behaved correctly, which is why the client never noticed: it calls `GET /api/wrong-items` without the parameter and posts to `/wrong-items/resolve-all`.
- **Cause.** The query schema in `server/src/routes/wrongItems.ts` used `z.coerce.boolean()`. Zod coerces by JavaScript truthiness, and `Boolean('false')` is `true`; every non-empty query string therefore meant "include resolved".
- **Fix.** The field now accepts only the literals `'true'` and `'false'` (`z.enum(['true', 'false']).default('false').transform(v => v === 'true')`). TC-I16 was added alongside the fix: after a wrong item is resolved, `?includeResolved=false` returns 0 items and `?includeResolved=true` returns the resolved record. Commit `4d96503`.

## 5.4 Coverage limits and checks not yet carried out

The suite concentrates on rules where a wrong result would be silent — scheduling arithmetic, ownership checks, extraction failure modes, the priority rules of the direction engine — rather than covering every endpoint. The three gaps named in the 20 December draft now have automated coverage: the seven rules of `planFor()` (Table 5.4), the transaction in `POST /api/attempts` together with the wrong-answer list, statistics and the direction entry it feeds (TC-I09–TC-I14), and the asker-only acceptance rule plus deletion ownership in the community routes (TC-I17–TC-I20). Account security rules (duplicate registration, identical login failures, password change, cascading deletion) are covered by TC-I01–TC-I05.

What has no automated case: all client screens (the Expo package has no test runner, so UI behaviour rests on the manual walks); the AI-backed branches of outline generation, photo solve and search, because the suite always runs with AI disabled and therefore exercises only the rule-based fallback of question generation; the multipart `POST /outline/extract` route and the PDF branch of extraction, which are covered at unit level only for DOCX/PPTX and by a browser walkthrough for PDF; question types other than fill-in-the-blank in `POST /api/attempts`; the list, filter and search paths of the community and document routes; deck rename/delete, card editing and the manual wrong-item resolve endpoints. The manual record that does exist is the 21-screen empty-state review of 12 December (`docs/empty-state-walkthrough.md`, which led to one stale tab name being corrected) and the two browser walkthroughs cited above; neither is a substitute for a user test.

The following are not measured in this section and are not claimed anywhere in it:

- **Usability with volunteers (NFR-05).** No session has been held; `docs/usability.md` does not exist yet. The target of 4 of 5 first-time users completing the core flow unaided remains unverified and belongs to Section 6 once the sessions take place.
- **Android on-device behaviour (NFR-06).** The APK has not been built; keyboard handling in the community form and the document picker for PDFs have been exercised in the browser only.
- **Response times and cold start (NFR-03).** No latency figure is reported here; timing is measured and reported in Section 6 with its method.

---

## 写作说明（给组内看，不进报告）

- 核对基线（2026-12-25）：`npx vitest run` 6 文件 79 例全过、3.11 s（`srs.test.ts` 10、`doc.test.ts` 9、`direction.test.ts` 8、`outline.test.ts` 2、`export.test.ts` 6、`boundary.test.ts` 44）；`server` 与 `client` 的 `npx tsc --noEmit` 均退出 0。Vitest 2.1.9、Node 22.23.4。
- 12-25 改动：新增游客模式 `POST /auth/guest`（`server/src/routes/auth.ts`）、登录页「先逛逛，跳过登录」与设置页游客态（`client/lib/auth.tsx`、`client/app/(auth)/login.tsx`、`client/app/settings.tsx`、`client/lib/types.ts`）；`boundary.test.ts` 追加 TC-G01–G03 3 例，35 → 38，总数 62 → 65。同日去掉提纲与卡组接口的 20000 字上限（`outline.ts`、`decks.ts` 去掉 `.max(20000)`；`prompts.ts` 的卡组提示词改为向模型最多送 20000 字），新建提纲页去掉原文框与字数上限、导入后自动生成简介；`boundary.test.ts` 追加 TC-L01–L02 2 例，38 → 40，总数 65 → 67。下午加多格式导出（`src/services/export.ts` 纯代码生成 docx/pdf/txt/md，`documents.ts` 新增 `GET /:id/export`，端点 38 → 39），`src/services/export.test.ts` 新增 5 例、`boundary.test.ts` 追加导出接口 4 例（boundary 40 → 44），总数 67 → 76。端点 37 → 38（README 表、03-design 架构框、rubric、team-plan 同步）。
- 12-24 代码改动：commit `4d96503`（`wrongItems.ts` 的 `includeResolved` 改字面解析）、`322e111`（`library.ts` 导出 `planFor` 供单测；新增 `server/tests/direction.test.ts` 8 例；`boundary.test.ts` 追加 20 例：鉴权 5、主链路 11、社区 4）。改前 3 文件 34 例，改后 4 文件 62 例，全过。
- 已同步数字（12-24）：`00-abstract.md` 的 Thirty-four → Sixty-two 与数字来源；`01-introduction.md` 的 34 → 62；`04-implementation.md` 4.1 基线；`README.md` 技术栈表与测试小节；`docs/rubric-checklist.md` 核对日期与用例数。`02-requirements.md` 的写作说明是 12-17 当天基线记录（33 例），未动。
- 当天代码改动（commit `5fa5e67`）：`server/tests/setup-env.ts` 置空 `AI_API_KEY`/`AI_BASE_URL`；`server/tests/boundary.test.ts` 新增 TC-B15（`/api/health` 报 `aiEnabled: false`）。改前跑一次是 33 例、6.59 s（出题那例 1,381 ms，读到了 `.env` 真 key）；改后 34 例、1.41 s，不再依赖 `.env`。
- 3 个 bug 的提交：5.3.1 → `123fe8d`（12-13，`errorHandler` + `readDocText`，单测 31→33）；5.3.2 → `7e7768f`（12-13，`ui.tsx` / `community/new.tsx` / `community/[id].tsx`）；5.3.3 → `5fa5e67`（12-20）；5.3.4 → `4d96503`（12-24）。
- 未写任何未测数字：NFR-03 P95、NFR-05 可用性、NFR-06 真机均留 5.4 与第 6 节；真机上的键盘与选 PDF 仍待人工验。
- 仍未覆盖、别再写成「有测试」的：client 全部页面、AI 真实分支（outline/solve/search）、multipart 上传与 PDF 抽取、选择题作答、社区列表筛选、手动消解错题接口（见 5.4 第二段）。
- 术语沿用前文：outline、deck、practice round（`attempts` 只作表名/字段）、direction engine、mastery、wrong answer、due、section。
