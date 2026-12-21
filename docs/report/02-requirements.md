# 2. Requirements Analysis

> C2 初稿 ｜ 2026-12-17 ｜ 目标长度：3 页 ｜ 英式拼写 ｜ 报告语言：英语

This section turns the goal in Section 1 into fifteen functional requirements (FR-01–FR-15, same order as the feature list in `docs/team-plan.md` §3.1), seven non-functional requirements and six user stories. Each acceptance criterion names behaviour that can be checked against an endpoint, an automated test or a screen. Where a figure needs a measurement that has not taken place yet (response times, usability), the requirement states the target and the status reads *to be measured*; the value is filled in from Section 6 rather than assumed here.

## 2.1 Functional requirements

| ID | Requirement | Acceptance criteria | Evidence (code / test) |
|---|---|---|---|
| FR-01 | Account registration and sign-in | Register with e-mail, password (8–64 characters) and optional nickname (≤ 24 characters); a duplicate e-mail is rejected; passwords are stored only as bcrypt hashes (cost 10); sign-in returns a JWT valid for 7 days; protected routes answer 401 when the token is missing or invalid. | `routes/auth.ts`, `middleware/auth.ts`, `tests/boundary.test.ts` |
| FR-02 | Create an outline, typed or imported | An outline is saved with title (1–80 characters), body (1–200,000 characters) and optional subject (≤ 40 characters); a body over 200,000 characters returns 400 `VALIDATION_ERROR`, not 500. Material can also be imported from one file of at most 20 MB: PDF, DOCX and PPTX are parsed locally, images go through the vision model with an OCR fallback; legacy `.doc`/`.ppt` return 400 `LEGACY_OFFICE`, a corrupt file returns 422. Pasted text can be turned into a structured Markdown outline before saving. | `routes/documents.ts`, `routes/outline.ts`, `services/doc/read.ts`, `tests/doc.test.ts`, `tests/boundary.test.ts`, `client/app/library/new.tsx` |
| FR-03 | Personal library grouped by subject | `GET /api/library` returns only the caller's outlines, grouped by `subject` (missing subject falls under 未分类) and ordered by group size; each entry carries `dueCards`, `attemptCount`, `accuracy` and `mastery`; an empty library returns empty groups and a zero summary with status 200. | `routes/library.ts`, `client/app/(tabs)/outline.tsx`, `tests/boundary.test.ts` |
| FR-04 | Generate questions from an outline | `POST /api/documents/:id/practice` accepts `count` 3–20 (default 10) and `types` from `mc` (multiple choice) and `blank` (fill in the blank). If the outline already owns a deck with cards, that deck is returned with `created: false` and no provider call; otherwise one deck is bound to the outline and filled with generated cards. Plain text under 50 characters returns 422 `TEXT_TOO_SHORT`; an empty generation returns 422 `GENERATION_FAILED`. With no API key the rule-based generator still returns questions; the response carries `provider` and `durationMs`. | `routes/documents.ts`, `routes/decks.ts`, `services/ai/`, `tests/boundary.test.ts` |
| FR-05 | Answer questions and scoring | `POST /api/attempts` takes a deck id and at least one answer (`cardId`, `given`, `usedExplanation`); every card must belong to that deck (400 `CARD_MISMATCH` otherwise). Comparison ignores case, spaces and Chinese/English punctuation. In one transaction the endpoint stores the practice round and its answers, updates each card's scheduling state and updates the wrong-answer list. The response returns `score`, `total`, `accuracy` and, per question, correctness, the expected answer, the explanation and `nextDueAt`. | `routes/attempts.ts`, `routes/cards.ts`, `client/app/quiz/[deckId]/index.tsx` |
| FR-06 | Result screen | After submission the result screen lists every question with the given answer, the correct answer, the explanation and the next review date, together with the round accuracy. | `client/app/quiz/[deckId]/result.tsx`, `client/lib/lastResult.ts` |
| FR-07 | Wrong-answer list | A wrong answer creates or increments an unresolved record for that card (`wrongCount`, `lastWrongAt`); a later correct answer on the same card resolves it automatically. `GET /api/wrong-items` returns only the caller's unresolved records (optionally filtered by `deckId`); resolving another user's record returns 404; `POST /api/wrong-items/resolve-all` resolves all unresolved records of the caller. The unresolved count is the first input to the direction engine. | `routes/attempts.ts`, `routes/wrongItems.ts`, `client/app/(tabs)/wrong.tsx` |
| FR-08 | Spaced repetition | A correct answer is graded quality 5, a correct answer after seeing the explanation quality 4, a wrong answer quality 2. Quality below 3 resets `repetitions` to 0, sets the interval to 1 day and lowers `easiness` by 0.2 (floor 1.3). Consecutive correct answers give intervals of 1 day, 3 days, then `round(interval × easiness)`, raising `easiness` by 0.1 from the third correct answer (ceiling 2.8). `dueAt` becomes now plus the new interval. `GET /api/review/queue` returns the caller's cards with `dueAt ≤ now` in ascending order, `limit` 1–50 (default 20). | `lib/srs.ts`, `lib/srs.test.ts` (10 cases), `routes/review.ts`, `client/app/review.tsx` |
| FR-09 | Direction engine on the home screen | `GET /api/library/focus` ranks the caller's outlines by the rules in Table 2.1 and returns at most four entries. Each entry carries `reason`, `short`, `action` (`read` or `practice`), `priority`, `mastery`, `accuracy`, `dueCards`, `sections` (up to five headings taken from `##`/`###` lines, boilerplate such as 回答/出处 skipped) and `weakPoints` (up to three unresolved wrong-answer cards, blanks filled with the answer). An empty library returns a guidance headline and an empty list, not an error. | `routes/library.ts` (`planFor`), `client/app/(tabs)/index.tsx`, `tests/boundary.test.ts` |
| FR-10 | Mastery | Accuracy is the mean of per-round percentages over the latest three rounds (null before the first round). Mastery = accuracy − min(4 × dueCards, 24), clamped to 0–100; null while accuracy is null. | `routes/library.ts` (`toEntry`) |
| FR-11 | Photo solve | `POST /api/solve` accepts one image (`image/*`, ≤ 8 MB) and keeps it in memory only. With a vision model configured it returns `question`, `steps`, `answer`, `knowledge` and `provider: "vision"`; when the vision call fails it falls back to local OCR (tesseract.js, chi_sim + eng) with `provider: "ocr"` and `degraded: true`, steps empty; an unreadable image returns 422 `OCR_EMPTY`, a non-image 400 `NOT_AN_IMAGE`. The client can save the result as a new deck. | `routes/solve.ts`, `services/ai/vision.ts`, `client/app/solve.tsx` |
| FR-12 | Search within own material | `POST /api/search` takes a query of 2–200 characters and searches only the caller's outlines and cards. With a configured model the response adds a synthesised answer and citation numbers, checked against the hits; without a key or when the model fails it returns the hits with `answer: null` and `provider: "fallback"`. | `routes/search.ts`, `services/ai/search.ts`, `client/app/search.tsx` |
| FR-13 | Export to Markdown | An outline or a search result can be exported as a `.md` file containing title, subject, date and content; file names are sanitised; on web the file downloads, on native it goes to the share sheet. | `client/lib/doc.ts`, `client/app/documents/[id].tsx`, `client/app/search.tsx` |
| FR-14 | Community questions and answers | Signed-in users can post a question (title 4–80 characters, body ≤ 4,000), list questions with filter `all`, `unsolved` or `mine` and an optional keyword (≤ 80), open a question with its answers, answer (body ≤ 4,000) and delete their own question (404 for anyone else). Only the asker can accept an answer (403 `NOT_QUESTION_OWNER` otherwise); accepting marks exactly one answer accepted and sets the question to resolved. Ownership is checked on the server for every write. | `routes/community.ts`, `client/app/(tabs)/community.tsx`, `client/app/community/new.tsx`, `client/app/community/[id].tsx` |
| FR-15 | Profile, settings and statistics | `PATCH /api/auth/profile` updates the nickname (1–24 characters); `POST /api/auth/password` requires the current password (400 `WRONG_PASSWORD`), rejects a new password shorter than 8 characters or equal to the current one, and re-hashes it; `POST /api/wrong-items/resolve-all` resolves all open wrong answers; `DELETE /api/auth/account` deletes the account and its data by cascade. `GET /api/stats` returns deck and card counts, cards due today, number of rounds, overall accuracy, open wrong answers and a seven-day series of answers and correct answers for the profile screen. | `routes/auth.ts`, `routes/stats.ts`, `routes/wrongItems.ts`, `client/app/profile.tsx`, `client/app/settings.tsx` |

### Table 2.1 — Direction priority rules

Rules are evaluated top to bottom; the first match sets the priority and the action. `accuracy` is the mean score of the latest three rounds, `dueCards` counts cards with `dueAt ≤ now`, `daysSince` is the number of days since the latest round.

| # | Condition | Priority | Action | Reason shown |
|---|---|---|---|---|
| 1 | unresolved wrong answers n > 0 | 120 + 5 × n | practice | states how many wrong answers are still open |
| 2 | accuracy < 60% | 100 + (60 − accuracy) | read | shows the accuracy and asks the student to reread first |
| 3 | no deck yet (never tested) | 85 | practice | invites a first test of ten questions |
| 4 | due cards d > 0 | 90 + min(d, 20) | practice | states how many cards are due today |
| 5 | deck exists, no round recorded | 75 | practice | says the deck has never been practised |
| 6 | daysSince ≥ 7 | 60 + min(days, 30) | practice | names the days since the last round |
| 7 | otherwise | 10 | practice | healthy state, a spot check is enough |

## 2.2 Non-functional requirements

| ID | Category | Requirement and target | How verified | Status |
|---|---|---|---|---|
| NFR-01 | Security: authentication and isolation | Passwords stored only as bcrypt hashes (cost 10) and never returned; JWT with 7-day expiry; every route except register and login requires a Bearer token and answers 401 without one; reading or writing another user's outline, deck or wrong answer returns 404, so resource existence is not disclosed. | `middleware/auth.ts`; ownership cases and the 401 case in `tests/boundary.test.ts` | Verified by automated tests |
| NFR-02 | Input validation and error contract | Every request body and query is parsed by a zod schema; errors use `{ error: { code, message } }`; payloads above a limit return 413, malformed documents 422, invalid fields 400; an unexpected error returns 500 with a generic message and no stack trace. | zod schemas in all 13 route files; `tests/boundary.test.ts`; `tests/doc.test.ts` (9 cases); `middleware/error.ts` | Verified by automated tests |
| NFR-03 | Performance | P95 ≤ 300 ms for non-AI API calls (read and write) on a local instance with the demonstration dataset; AI generation and solve calls are reported separately, using the `durationMs` the server already returns, because provider latency is outside our control. | Section 6 measurement over repeated requests per endpoint (Table 6.1: 16 non-AI endpoints × 50 requests) | Met for the measured scope — all 16 endpoints p95 ≤ 66.7 ms, highest p95 sign-in; limits in 6.1.3 (`server/scripts/bench.ts`) |
| NFR-04 | Graceful degradation without an AI provider | With `AI_API_KEY` empty the whole loop (outline → questions → round → direction) still works through the rule-based generator and fallback search; `GET /api/health` reports `aiEnabled`. | `services/ai/fallback.ts`, `env.ts`; the automated suites run without a live key and pass | Verified by automated tests |
| NFR-05 | Usability | A first-time user reaches the first direction from registration in at most five steps (register → paste or import material → generate → answer → home); every primary screen has an empty state; target: at least 4 of 5 testers complete the core flow unaided within 10 minutes. | Empty-state copy in each screen (`docs/empty-state-walkthrough.md`); usability session with 3–5 volunteers | To be measured — session not yet run (`docs/usability.md` absent) |
| NFR-06 | Portability and connectivity | The same code base runs as Expo Web during development and as an Android build; the client reaches the API through one base URL (`EXPO_PUBLIC_API_URL`); offline use is out of scope. | `client/lib/api.ts`; README run instructions | Web used in development; on-device Android check pending (APK not built yet) |
| NFR-07 | Privacy and data minimisation | Every query is scoped by the authenticated user id; uploaded files are processed in memory and not persisted; user text is sent to the configured AI provider only when the user triggers generation, solve or search. | `middleware/auth.ts` and `currentUserId` in every route; multer `memoryStorage`; `env.ts` | Verified by code inspection and the 7 cross-user cases in `tests/boundary.test.ts` |

## 2.3 User stories and use cases

| ID | User story | Acceptance link |
|---|---|---|
| US-01 | As a student with lecture notes on my laptop, I want to paste or import the notes and get questions on them, so that I can find out which parts I do not understand. | FR-02, FR-04, FR-05 |
| US-02 | As a student revising several modules, I want the home screen to tell me which outline and section to open first, and why, so that I do not spend the first ten minutes deciding. | FR-09, FR-10 |
| US-03 | As a student who keeps making the same mistake, I want wrong answers collected in one list and cleared only when I get the card right again, so that the list reflects what I still cannot recall. | FR-07, FR-05 |
| US-04 | As a student close to an exam, I want to see the cards due today across all outlines, so that spaced repetition runs without me planning it. | FR-08 |
| US-05 | As a student stuck on a photo of an exercise, I want the question read and explained step by step and saved as a deck, so that I can practise it later. | FR-11 |
| US-06 | As a student who wants to ask classmates, I want to post a question, get answers and mark the useful one, so that the answer stays findable in the community tab. | FR-14 |

**UC-01 — first session to first direction (covers US-01 and US-02).**

1. A visitor registers with e-mail and password (FR-01); the token is stored in the device secure store.
2. The student pastes material or imports a PDF into the new-outline form and saves it (FR-02).
3. The student generates questions for the outline; a deck is created or the existing deck is reused (FR-04).
4. The student answers the questions and submits the round (FR-05); the result screen shows correctness and explanations (FR-06), the cards receive new due dates (FR-08), and wrong answers enter the wrong-answer list (FR-07).
5. Back on the home screen, the outline appears at the top of the direction list with a reason, the relevant section names and the wrong points behind them (FR-09, FR-10).

Alternative paths: an empty library yields a guidance headline instead of an error (FR-03, FR-09); with no API key configured the generator falls back and the flow still completes (NFR-04); an oversized or corrupt upload is rejected on the form with a readable message (FR-02, NFR-02).

## 2.4 Scope and exclusions

Delivered in scope: FR-01 to FR-15. The following are deliberately excluded; each exclusion is stated here so that Section 6 can mark it as a boundary rather than an omission.

| Excluded | Reason |
|---|---|
| Third-party sign-in (Google, Apple) | E-mail and password cover the single-institution use case; one authentication path keeps the token model and tests simple. |
| Push notifications | Due counts are shown inside the app only; device push tokens are infrastructure the course project does not need. |
| Offline cache and multi-device merge | Conflict resolution would exceed the project scope; the app requires a reachable API. |
| Deck sharing, marketplace, leaderboards | The product is a personal library; the only social feature is the question-and-answer tab (FR-14). |
| Server-side file storage | Uploads are parsed in memory and only the extracted text is stored, which keeps storage and privacy simple (NFR-07). |
| Dark mode, avatars, moderation tools | Deferred in the plan; no requirement depends on them. |

## 2.5 Constraints and assumptions

- **Team and duration:** three students, one semester; requirements are sized to what the team can demonstrate and test.
- **Deployment:** a single Node.js/Express process with SQLite through Prisma; no separate cache, queue or object storage.
- **AI dependency:** generation, photo solve and AI-assisted search use an OpenAI-compatible endpoint (DeepSeek by default). Provider availability and latency are not under the team's control, which is why NFR-04 makes the fallback a requirement rather than an extra.
- **Client platform:** Expo SDK 54 / React Native 0.81 with Expo Router; TypeScript `strict` is enabled on both client and server.

---

## 写作说明（给组内看，不进报告）

- 核对基线（2026-12-17 01:xx）：`server` 与 `client` 的 `tsc --noEmit` 均通过；`npx vitest run` 3 个文件 33 例全过（`srs` 10、`boundary` 14、`doc` 9），已把 `01-introduction.md` 的「24 automated cases」改成 33。
- 事实来源：表 2.1 直接抄 `routes/library.ts` 的 `planFor()` 分支（实际 7 条，原「6 条规则」漏了「有卡组但没做过」(75)）；mastery 与 accuracy 的取数来自 `toEntry()`（近 3 轮、每轮百分比取均值，扣 `min(4×due,24)`）；端点/校验上下限逐条对照 `routes/*.ts` 的 zod schema；接口共 37 个路由端点（13 个路由文件）另加 `GET /api/health`。
- NFR-03 的 P95 已于 12-21 实测并写入第 6 节 6.1（16 个非 AI 接口最高 p95 66.7 ms，脚本 `server/scripts/bench.ts`）；仍待人工/待测：NFR-05 的 5 人可用性测试（`docs/usability.md` 未产）、NFR-06 的 Android 真机结果（APK 未打）、第 6 节 6.1.3 列出的真机冷启动与 AI 调用耗时。报告定稿时把后三处「待测」换成实测值并附方法。
- 术语沿用 01：outline、deck、practice round、direction engine、mastery、wrong answer、due、section；勿把 practice round 写成 attempt（attempt 只指数据库表名/接口字段）。
