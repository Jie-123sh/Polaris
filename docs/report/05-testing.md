# 5. Testing

> C2 初稿 ｜ 2026-12-20 ｜ 目标长度：3 页 ｜ 英式拼写 ｜ 报告语言：英语

This section reports what has been tested, how, and what the checks showed as of 29 December 2026. It describes the levels that make up the strategy (5.1), lists the 150 automated cases with their inputs, expected outcomes and observed results (5.2), gives the pass rate and six defects that testing exposed (5.3), and states which checks have not yet been carried out so that Section 6 does not inherit unverified claims (5.4). Every case below is read from the test files in the repository and the results are from a run on the date above; where a check depends on a device or a manual walkthrough, that is said explicitly.

## 5.1 Testing strategy

Polaris is checked at four levels. The first three are automated or static and run from the command line; the fourth is a recorded manual walkthrough. The Expo client has no automated test suite (`client/package.json` provides a `typecheck` script and no test runner), and the three-member internal walkthrough has not been run yet.

| Level | Where | What it establishes | How it runs |
|---|---|---|---|
| Unit — scheduling | `server/src/lib/srs.test.ts` | `qualityFromAnswer()` and `scheduleReview()` in `server/src/lib/srs.ts`: the four SM-2 branches, the easiness bounds and default handling, with no database | `npx vitest run` |
| Unit — document extraction | `server/tests/doc.test.ts` | Format detection by extension and MIME, DOCX/PPTX text extraction and page order, 422 responses on damaged files; fixtures are built in memory with JSZip, no binary samples are committed | `npx vitest run` |
| Unit — direction engine | `server/tests/direction.test.ts` | The seven priority rules of `planFor()` in `server/src/routes/library.ts`, including the 60% accuracy and 7-day boundaries and the +20 due-card cap | `npx vitest run` |
| Unit — BKT and planner | `server/tests/learner.test.ts` | BKT monotonicity and mastery threshold, multiple-choice guess information, error-type classification, daily budget and prerequisite spacing, skip priority, empty/all-mastered plans and fallback component extraction/tagging (12 cases) | `npx vitest run` |
| Unit — multi-format export | `server/src/services/export.test.ts` | Block parsing of Markdown, plain-text stripping, DOCX zip round-tripping through our own OOXML reader, PDF round-tripping through `pdfjs-dist` including multi-page wrapping, and the five-colour tag export | `npx vitest run` |
| Unit — photo normalisation, vision config and OCR cache | `server/src/services/ai/vision.test.ts` | `normalizeSolve()`, `resolveVisionConfig()` and `prepareLanguageCache()` in `server/src/services/ai/vision.ts`: note pages keep a short title with empty `steps`/`answer`, legacy steps become titled objects, short multi-question lists fall back to one question, the prompt asks for hints and short cards, missing `AI_VISION_MODEL` returns null instead of calling the text model with an image, separate vision base URL/key take precedence, and bundled `.gz` language packs unpack to cache without overwriting existing files (6 cases) | `npx vitest run` |
| Integration — HTTP API | `server/tests/boundary.test.ts` | Real requests through `createApp()`: long-material upload and generation, an empty library, cross-user access, unauthenticated access, test-environment isolation, registration/login/password/deletion rules, guest accounts, numeric accounts, multi-format document export, the core outline-to-direction loop, BKT/plan integration, skip/share, the asker-only acceptance rule, saving pre-built cards to a new or existing deck and the `/solve/text` guards | `npx vitest run` |
| Unit — study-pack derivation | `server/src/services/derive.test.ts` | `generateDerived()` normalisers and no-key fallbacks in `server/src/services/derive.ts`: idempotent title suffix, mind-map cleaning and branch fallback, four-column comparison table, cheat-sheet title and term table, two-speaker podcast script, explainer slides by H2 (9 cases) | `npx vitest run` |
| Unit and integration — review presets and preferences | `server/tests/review-presets.test.ts` | `buildReviewPresets()` in `server/src/services/reviewPresets.ts` (empty library, one source outline, recommendation by wrong answers and accuracy, derived-document matching, budget scaling) and the API path through `PATCH /auth/profile` and `GET /library/focus` (9 cases) | `npx vitest run` |
| Integration — study-pack API | `server/tests/derive-api.test.ts` | `POST /api/documents/:id/derive`: five types in the source subject folder, reuse and `force` update, no new knowledge components, export of derived documents, ownership and validation (5 cases) | `npx vitest run` |
| Static types | both packages | The client and server compile under `strict` TypeScript; payload shapes in `client/lib/types.ts` are checked against the screen code | `npx tsc --noEmit` |
| Manual walkthrough | `docs/empty-state-walkthrough.md`, `docs/logs/` | Empty, loading and error branches of the 21 screens that existed on 12 December (the subject-folder screen added later reuses the same `Empty` component); browser walkthroughs of the import and community flows; four screenshots of the current build (home, library, practice round, community; Figure 3.5) and the one-minute demo video on 26 December | By hand, in the browser |
| Usability walkthrough | not yet run | NFR-05 target: all three team members, each on a new account, complete the core flow within 10 minutes (internal walkthrough, not an independent user study) | Pending (5.4) |

**Test isolation.** `server/vitest.config.ts` registers `tests/setup-env.ts` as a setup file, so it runs before any test module. It sets `DATABASE_URL=file:./test.db` and `NODE_ENV=test`, and blanks `AI_API_KEY` and `AI_BASE_URL`. Because `dotenv` (loaded in `server/src/env.ts`) does not overwrite variables that are already present, the developer's `server/.env` cannot change what the suite sees. Before the integration cases run, `ensureTestDb()` in `tests/helpers.ts` deletes `prisma/test.db` and copies `prisma/dev.db` — which carries the twelve committed migrations — to obtain the schema. Tests therefore never write to the demonstration database, and database files stay out of version control (`*.db` is ignored). The integration cases start the app on an ephemeral port (`listen(0)`) and send real `fetch` requests; nothing is mocked. Several accounts are registered per run in `boundary.test.ts`: A owns the data, B is a second signed-in user, C is a new account with an empty library, and dedicated accounts cover password/deletion, the core outline-to-direction loop, numeric accounts, the learner plan, skip/share and the community question. The guest block creates three throwaway accounts. `direction.test.ts` and `learner.test.ts` touch no database. Because one `test.db` is shared, `fileParallelism: false` in `server/vitest.config.ts` makes Vitest run files one at a time: with parallel workers one file's rebuild deleted the database while another was registering an account, which produced intermittent 500 responses and whole-file skips (defect 5.3.6).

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
| TC-E09 | Export an outline containing `<b>`, `<e>`, `<r>`, `<o>` and `<nb>` tags to Word and PDF | Tags are coloured; no tag text remains in the extracted text | Colours and text match | Pass |
| TC-E10 | Parse and re-serialise the diagrammatic outline (lead, head, paragraph, table, cards, red box, inline tags) | Every block and tag survives the round trip | All restored | Pass |
| TC-E11 | Export a diagrammatic outline to `.docx` | Real `w:tbl` table, header/red/grey shading and coloured runs; extracted text has no markup | Table and colours present | Pass |
| TC-E12 | Export a diagrammatic outline to `.pdf` | Shaded rectangles, coloured text operators and table/card text extractable by `pdfjs-dist` | Rendered and extractable | Pass |

### Table 5.9 — BKT, planner and component-extraction unit tests (`server/tests/learner.test.ts`)

The twelve cases are grouped by the pure function they exercise; each runs without a database or network call.

| IDs | What is asserted | Result |
|---|---|---|
| TC-K01–K02 | A correct answer raises and a wrong answer lowers mastery inside (0,1); a multiple-choice guess carries less information than a fill-in-the-blank answer | 2/2 pass |
| TC-K03–K04 | Mastery requires at least three attempts even when the probability passes 0.95; error classification returns `memory_decay`, `careless` or `concept_gap` on the intended contexts | 2/2 pass |
| TC-P01–P02 | Each day's task minutes never exceed the user's budget and the plan is deterministic; a dependent component is not scheduled before its prerequisite | 2/2 pass |
| TC-P03–P04 | Untested components receive a diagnosis once per plan and mastered, not-due components consume no budget; empty or all-mastered inputs return no tasks without throwing | 2/2 pass |
| TC-C01–C02 | Fallback extraction uses Markdown section headings and skips reference/summary headings; keyword matching tags a card to the right component and falls back to a single component when nothing matches | 2/2 pass |
| TC-C03–C04 | A skipped component is ranked first for a priority retest and only once per plan; a component at or above 0.95 is not forced into a retest even when skipped | 2/2 pass |

### Table 5.10 — Learner plan, numeric account, skip/share integration (`server/tests/boundary.test.ts`, added 25 December)

| Group | IDs | What is asserted | Result |
|---|---|---|---|
| Component extraction and plan | TC-L01–TC-L03 | A generated deck's cards receive `kpIds`; a cold-start user gets a plan whose daily minutes stay within budget; `POST /plan/generate` validates `dailyMinutes`/`days`, rebuilds, and a bad value returns 400 | 3/3 pass |
| BKT through the API | TC-L04–TC-L06 | A wrong answer lowers the component's `pMastery` in the submission transaction, records its error type and appears in the profile; consecutive correct answers raise the probability; an already-practised component is not scheduled as `diagnose` | 3/3 pass |
| Scoped practice and ownership | TC-L07 | `GET /decks/:id?kpId=` returns only that component's cards; another user cannot read the plan | Pass |
| Numeric account | AC-01–AC-05 | Registration allocates a unique 8-digit account; login by account works; e-mail and legacy shapes still work; old users receive an account lazily on `/auth/me`; guest accounts also receive one | 5/5 pass |
| Review skip and undelete | SK-01, SK-02, SK-04 | A due card moves to tomorrow 00:01 without changing its memory state; another user's card returns 404; `restoreDueAt` restores the original due time and the card returns to the queue | 3/3 pass |
| Plan skip | SK-03, SK-07 | A plan item is moved to the next day and another user cannot move it; a task skipped on the final day remains visible on an extra trailing day | 2/2 pass |
| Practice skip | SK-05, SK-06 | A skipped card is excluded from the score and wrong-answer list but marks its component for a priority retest; an all-skipped round creates no empty attempt | 2/2 pass |
| Sharing | SH-01 | A shared review question appears as a community question with the discussion prefix and its answer is not exposed in the list preview | Pass |
| Account deletion cleanup | TC-I05 | After `/plan` has generated a plan, deleting the account removes the plans as well as the documents and invalidates the token | Pass |

### Table 5.11 — Photo-result normalisation, vision/OCR config and photo API guards (`vision.test.ts` and `boundary.test.ts`, extended 28 December)

| Group | IDs | What is asserted | Result |
|---|---|---|---|
| Note pages | TC-V01 | A note page no longer puts its long text into the question: the title stays short, `steps` and `answer` stay empty, the raw text is kept in `rawText`, and suggested cards that cannot be auto-graded are cleaned out | Pass |
| Legacy reply shapes | TC-V02 | String `steps` become titled step objects; a `multi_question` reply with fewer than two candidates falls back to a single question | Pass |
| Prompt contract | TC-V03 | The solve prompt no longer carries the old rule that left notes without an answer; it asks for hints and short-answer self-test cards | Pass |
| Vision model gating | TC-V04 | Without an explicit `AI_VISION_MODEL` (or with AI disabled), `resolveVisionConfig()` returns null so the solver goes straight to local OCR instead of sending an image to `deepseek-chat` | Pass |
| Vision provider override | TC-V05 | An explicit `AI_VISION_MODEL` reuses global base URL/key by default and prefers dedicated `AI_VISION_BASE_URL` / `AI_VISION_API_KEY` when supplied | Pass |
| OCR language cache | TC-V06 | `prepareLanguageCache()` creates missing cache directories, unpacks bundled `.gz` language files in place and never overwrites an existing `.traineddata` cache | Pass |
| Direct cards | TC-S01 | `POST /decks` given `cards` stores a deck without calling the model; `POST /decks/:id/cards` adds selected cards only to the caller's deck, and another user gets 404 | Pass |
| Text re-explain | TC-S02 | `POST /solve/text` rejects an anonymous caller with 401 and, with AI disabled in the test environment, returns 503 instead of a fabricated explanation | Pass |


### Table 5.12 — Study-pack derivation, review presets and preference persistence (`derive.test.ts`, `derive-api.test.ts`, `review-presets.test.ts`, added 29 December 2026)

| Group | IDs | What is asserted | Result |
|---|---|---|---|
| Title suffix | TC-D01 | Re-deriving from an already derived title does not stack the suffix a second time | Pass |
| Mind-map normaliser | TC-D02 | Code fences and small talk are stripped, long lines truncated, two-space indentation kept | Pass |
| Mind-map fallback | TC-D03 | Without a model, first-level branches come from the outline headings and bullets | Pass |
| Comparison table | TC-D04 | Source header and separator rows are skipped, output is four columns, pitfall list kept | Pass |
| Comparison fallback | TC-D05 | Without AI the result is still a legal four-column Markdown table | Pass |
| Cheat sheet | TC-D06 | A duplicate top heading is removed, the standard title is added, the term table survives | Pass |
| Podcast script | TC-D07 | Host and lecturer turns carry clear speaker markers | Pass |
| Explainer slides | TC-D08 | Each numbered H2 becomes one slide with bullets and narration | Pass |
| Explainer fallback | TC-D09 | Without AI the outline is split by H2 into slides | Pass |
| Derive API — five types | TC-DA01 | All five types generate and are stored in the source outline's subject folder | Pass |
| Derive API — reuse | TC-DA02 | A second call returns the existing document (`reused: true`); `force: true` updates it in place | Pass |
| Derive API — profile isolation | TC-DA03 | Derived documents add no knowledge components and do not change the learner profile unit | Pass |
| Derive API — export | TC-DA04 | Derived documents export as Markdown, Word and PDF | Pass |
| Derive API — guards | TC-DA05 | Another user's outline returns 404, an anonymous caller 401, an unknown type 400 | Pass |
| Presets — empty library | TC-RP01 | No source outlines yields an empty preset list rather than an error | Pass |
| Presets — one outline | TC-RP02 | A single source outline still produces three plans with non-empty steps and consistent budget fields | Pass |
| Presets — recommendation | TC-RP03 | Many wrong answers or low accuracy recommends the intensive plan, solid progress recommends the light plan, otherwise the balanced plan | Pass |
| Presets — target matching | TC-RP04 | Derived documents are matched to steps by title suffix and the suffix is stripped before comparison | Pass |
| Presets — budget scaling | TC-RP05 | A larger `dailyMinutes` raises the quiz count and the total estimated minutes | Pass |
| Preference defaults | TC-RP06 | A new user gets balanced, 40 minutes and the documented default switches | Pass |
| Preference update | TC-RP07 | `PATCH /auth/profile` updates a subset of review preferences, persists it on `User` and leaves the nickname alone when omitted | Pass |
| Preference validation | TC-RP08 | An unknown preset or a daily budget outside 15–180 returns 400 and writes nothing | Pass |
| Focus endpoint | TC-RP09 | `GET /library/focus` excludes derived documents from sources and returns three presets with a matched `targetDocId` | Pass |

## 5.3 Results and bug fixes

On 29 December 2026, `npx vitest run` in `server/` reported **11 files passed, 150 tests passed, 0 failed, 0 skipped** in about 8.5 s: 10 scheduling cases, 9 extraction cases, 8 direction-engine cases, 4 outline-chunking cases, 9 export-rendering cases, 12 learner-model cases, 6 photo-result, vision-config and OCR-cache cases, 9 study-pack derivation cases, 5 derivation-API cases, 9 review-preset and preference cases and 69 boundary and integration cases. `npx tsc --noEmit` exited 0 in both `server/` and `client/`. The automated pass rate is therefore 150/150 (100%), with no open failure. Files run one at a time, so the suite takes about 8.5 s instead of 3.9 s; the trade is deliberate (5.3.6). All cases added between 24 and 29 December pass; the two regressions testing exposed since the learner model are the orphan-plan defect in 5.3.5 and the shared-database collision in 5.3.6.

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

### 5.3.5 Rebuilding the demonstration account left an old empty study plan

- **Symptom.** After running `server/scripts/seed-demo.ts` to restore the demonstration account, the first `GET /api/plan` returned seven days with zero tasks, so the home screen's "today's plan" card was missing. A second request with `?refresh=true` generated a normal plan, which made the failure intermittent and easy to miss.
- **Cause.** `StudyPlan` stores `userId` without a foreign key to `User`, so deleting the account did not remove its plans. The seed script recreated the account with the same id, and `getOrCreatePlanForUser()` found the old plan whose items had been removed by the cascade through `KnowledgePoint`. Account deletion had the same orphan.
- **Fix.** `DELETE /api/auth/account` now deletes that user's `StudyPlan` rows before deleting the account, and `seed-demo.ts` does the same before recreating the demonstration account. The account-deletion integration case now calls `GET /plan` first and asserts that `studyPlan` count is zero after deletion (TC-I05).
- **Verification.** A restored demo database returns a seven-day plan on the first request (4/4/3/3/3/4/4 tasks), and the full suite remains at 124/124.

### 5.3.6 Parallel test files deleted each other's database

- **Symptom.** After the suite grew to 11 files, `npx vitest run` turned red at random: one run failed `boundary.test.ts` and `derive-api.test.ts` with HTTP 500 on registration (`PrismaClientKnownRequestError`), the next skipped all 9 cases of `review-presets.test.ts`; every failing file passed when run alone.
- **Cause.** Each file calls `ensureTestDb()`, which deletes `prisma/test.db` (plus `-wal` and `-shm`) and copies `dev.db`. Vitest runs files in parallel workers by default, so one worker rebuilt the database while another was registering an account or reading tables.
- **Fix.** `server/vitest.config.ts` sets `fileParallelism: false` (`635f559`), so files run one after another, each against a freshly rebuilt database.
- **Verification.** Three consecutive full runs after the change reported 11 files and 150 tests passed in 7.74–8.13 s.

## 5.4 Coverage limits and checks not yet carried out

The suite concentrates on rules where a wrong result would be silent — scheduling arithmetic, ownership checks, extraction failure modes, the priority rules of the direction engine, BKT probability arithmetic and plan constraints — rather than covering every endpoint. The three gaps named in the 20 December draft now have automated coverage: the seven rules of `planFor()` (Table 5.4), the transaction in `POST /api/attempts` together with the wrong-answer list, statistics and the direction entry it feeds (TC-I09–TC-I14), and the asker-only acceptance rule plus deletion ownership in the community routes (TC-I17–TC-I20). Account security rules (duplicate registration, identical login failures, password change, cascading deletion) are covered by TC-I01–TC-I05. The late-25 December learner model is covered by the 12 pure-function cases in Table 5.9 and by TC-L01–TC-L07, AC-01–AC-05, SK-01–SK-07 and SH-01 through the real API (Table 5.10). The photo-solve work of 27 December is covered where it is deterministic — the normaliser cases TC-V01–TC-V03 and the vision/OCR cache cases TC-V04–TC-V06 (Table 5.11) and the two API guards TC-S01–TC-S02 — while the vision and text model calls themselves stay outside the suite because AI is disabled under test. The study-pack and preset work of 29 December is covered by the 23 cases in Table 5.12 (normalisers and fallbacks, the derivation API, the preset rules and preference persistence); the two translation routes depend on a model and are not in the suite.

What has no automated case: all client screens (the Expo package has no test runner, so UI behaviour rests on the manual walks and the 26 December capture); the AI-backed branches of outline generation, photo solve and search, because the suite always runs with AI disabled and therefore exercises only the rule-based fallback of question generation; the multipart `POST /outline/extract` route and the PDF branch of extraction, which are covered at unit level only for DOCX/PPTX and by a browser walkthrough for PDF; some question-type branches of `POST /api/attempts`; the list, filter and search paths of the community and document routes; deck rename/delete, card editing and the manual wrong-item resolve endpoints; the two in-place translation routes and the personalisation sheet (icon picker, pinned documents) are verified by hand in the browser only. The manual record that does exist is the 21-screen empty-state review of 12 December (`docs/empty-state-walkthrough.md`, which led to one stale tab name being corrected), the two browser walkthroughs cited above, and the current 22-screen capture plus demo video of 26 December; none is a substitute for a user test.

The following are not measured in this section and are not claimed anywhere in it:

- **Usability walkthrough (NFR-05).** The three-member internal walkthrough has not been run; `docs/usability.md` is an empty skeleton and `docs/usability-record.csv` has no rows. The target of all three team members completing the core flow from a new account within 10 minutes remains unverified and belongs to Section 6 once the records exist.
- **Android on-device behaviour (NFR-06).** A release APK for arm64-v8a (debug-signed, built on 26 December) exists at `03_Submission/Polaris_Team14_android.apk`; keyboard handling in the community form and the document picker for PDFs have still been exercised in the browser only, so the on-device check remains pending.
- **Response times and cold start (NFR-03).** No latency figure is reported here; timing is measured and reported in Section 6 with its method.

---

## 写作说明（给组内看，不进报告）

- 核对基线（2026-12-29）：`npx vitest run` 11 文件 150 例全过、约 8.5 s（`srs.test.ts` 10、`doc.test.ts` 9、`direction.test.ts` 8、`outline.test.ts` 4、`export.test.ts` 9、`learner.test.ts` 12、`vision.test.ts` 6、`derive.test.ts` 9、`derive-api.test.ts` 5、`review-presets.test.ts` 9、`boundary.test.ts` 69），文件串行（`fileParallelism: false`）；`server` 与 `client` 的 `npx tsc --noEmit` 均退出 0。
- 12-28 同步：报告 5.1/5.2 增至 124 例，补 Table 5.11（拍照结果归一化 3 例 + 新端点守卫 2 例）；5.3 基线改为 28 December；端点 43 → 45（`POST /decks/:id/cards`、`POST /solve/text`），同步 `README.md`、`02-requirements.md` FR-11、`03-design.md`、`04-implementation.md`、`06-evaluation.md`、`docs/rubric-checklist.md`、`docs/team-plan.md`。
- 12-28 晚同步：`vision.test.ts` 补 `resolveVisionConfig` / `prepareLanguageCache` 3 例（3 → 6），全库测试 124 → 127（Table 5.11 补 TC-V04–TC-V06）；4.3.6 补充未配视觉模型直接走本地 OCR 与独立视觉供应商配置说明。
- 12-29 同步：加 `derive.test.ts` 9、`derive-api.test.ts` 5、`review-presets.test.ts` 9 后 127 → 150（11 文件）；新增 Table 5.12 与缺陷 5.3.6（共享 test.db 并行互删，改串行）；端点 45 → 49（`POST /documents/:id/derive`、`POST /documents/:id/translate`、`POST /decks/:id/translate`、`PATCH /decks/:id`），同步 00/01/02/03/04/06、`README.md`、`docs/rubric-checklist.md`、`docs/team-plan.md`。
- 12-26 同步：报告 5.1/5.2 增至 119 例，补 Table 5.9（BKT/计划/抽知识点 12 例分组）与 Table 5.10（学习者计划、数字账号、跳过/分享、注销清理 20 例）；5.3 补 5.3.5 孤儿计划缺陷（`auth.ts` / `seed-demo.ts` 清理 `StudyPlan`，`boundary.test.ts` 断言）；`boundary.test.ts` 的注销用例由「只断言文档」扩为「先生成计划再注销并断言计划为 0」。
- 12-25 改动：新增游客模式 `POST /auth/guest`（`server/src/routes/auth.ts`）、登录页「先逛逛，跳过登录」与设置页游客态（`client/lib/auth.tsx`、`client/app/(auth)/login.tsx`、`client/app/settings.tsx`、`client/lib/types.ts`）；`boundary.test.ts` 追加 TC-G01–G03 3 例，35 → 38，总数 62 → 65。同日去掉提纲与卡组接口的 20000 字上限（`outline.ts`、`decks.ts` 去掉 `.max(20000)`；`prompts.ts` 的卡组提示词改为向模型最多送 20000 字），新建提纲页去掉原文框与字数上限、导入后自动生成简介；`boundary.test.ts` 追加 TC-L01–L02 2 例，38 → 40，总数 65 → 67。下午加多格式导出（`src/services/export.ts` 纯代码生成 docx/pdf/txt/md，`documents.ts` 新增 `GET /:id/export`，端点 38 → 39），`src/services/export.test.ts` 新增 5 例、`boundary.test.ts` 追加导出接口 4 例（boundary 40 → 44），总数 67 → 76。端点 37 → 38（README 表、03-design 架构框、rubric、team-plan 同步）。
- 12-24 代码改动：commit `4d96503`（`wrongItems.ts` 的 `includeResolved` 改字面解析）、`322e111`（`library.ts` 导出 `planFor` 供单测；新增 `server/tests/direction.test.ts` 8 例；`boundary.test.ts` 追加 20 例：鉴权 5、主链路 11、社区 4）。改前 3 文件 34 例，改后 4 文件 62 例，全过。
- 已同步数字（12-24）：`00-abstract.md` 的 Thirty-four → Sixty-two 与数字来源；`01-introduction.md` 的 34 → 62；`04-implementation.md` 4.1 基线；`README.md` 技术栈表与测试小节；`docs/rubric-checklist.md` 核对日期与用例数。`02-requirements.md` 的写作说明是 12-17 当天基线记录（33 例），未动。
- 当天代码改动（commit `5fa5e67`）：`server/tests/setup-env.ts` 置空 `AI_API_KEY`/`AI_BASE_URL`；`server/tests/boundary.test.ts` 新增 TC-B15（`/api/health` 报 `aiEnabled: false`）。改前跑一次是 33 例、6.59 s（出题那例 1,381 ms，读到了 `.env` 真 key）；改后 34 例、1.41 s，不再依赖 `.env`。
- 3 个 bug 的提交：5.3.1 → `123fe8d`（12-13，`errorHandler` + `readDocText`，单测 31→33）；5.3.2 → `7e7768f`（12-13，`ui.tsx` / `community/new.tsx` / `community/[id].tsx`）；5.3.3 → `5fa5e67`（12-20）；5.3.4 → `4d96503`（12-24）。
- 未写任何未测数字：NFR-03 P95、NFR-05 可用性、NFR-06 真机均留 5.4 与第 6 节；真机上的键盘与选 PDF 仍待人工验。
- 仍未覆盖、别再写成「有测试」的：client 全部页面、AI 真实分支（outline/solve/search）、multipart 上传与 PDF 抽取、选择题作答、社区列表筛选、手动消解错题接口（见 5.4 第二段）。
- 术语沿用前文：outline、deck、practice round（`attempts` 只作表名/字段）、direction engine、mastery、wrong answer、due、section。
