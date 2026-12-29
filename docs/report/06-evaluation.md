# 6. Evaluation

> C3 初稿 ｜ 2026-12-21 ｜ 目标长度：3 页 ｜ 英式拼写 ｜ 报告语言：英语

This section evaluates the system built by 26 December 2026, using the performance measurement run on 21 December and the tests and captures of 26 December. It reports measured response times for the sixteen non-AI endpoints and states the limits of that measurement (6.1); it records that the three-member internal usability walkthrough has not yet been held and gives the protocol that will fill the gap (6.2); it compares each requirement from Section 2 with what the delivered system does and names what is still unverified (6.3); and it sets the product against the two tools named in Section 1 using the criteria prepared in `docs/evaluation.md` (6.4). Numbers in 6.1 come from one measurement run on the date above and from the files named beside each table; nothing in 6.2 is presented as user feedback, because none has been collected.

## 6.1 Performance evaluation

### 6.1.1 Method

The API was started on a copy of the demonstration database (`prisma/dev.db` copied to `prisma/perf.db`, so write cases could not alter the demonstration data), with `AI_API_KEY` and `AI_BASE_URL` blanked so that `GET /api/health` reported `aiEnabled: false` and no external provider could be reached. It ran under the same `tsx` runtime as the development script on a single developer machine: AMD Ryzen 9 7940HX, 32 GB RAM, Windows 11 (build 26200, x64), Node 22.23.4. The client and server were on the same host over loopback (`http://127.0.0.1:4399`).

The measurement script is committed at `server/scripts/bench.ts`. It signs in as the demonstration account (`demo@mu.ie`), which at measurement time held two outlines and two decks (6 and 5 cards), then for each endpoint sends 5 warm-up requests that are discarded and 50 further requests one after another. The recorded figure is wall-clock time from just before `fetch()` to after the response body has been read, measured with `performance.now()`; p50 and p95 use the nearest-rank method. Sixteen endpoints were covered: twelve reads and four writes. Reads include public `/api/health` and `/api/auth/login`, and the screens' data sources (documents, library, direction, review queue, statistics, wrong answers, community list, deck detail). The four writes are creating an outline, renaming an outline, changing a nickname and submitting a one-answer practice round (which runs the scoring and scheduling transaction in `POST /api/attempts`).

### 6.1.2 Results

### Table 6.1 — Response time per endpoint (ms), 50 requests each, 21 December 2026

| ID | Endpoint | n | min | p50 | p95 | max | non-2xx |
|---|---|---:|---:|---:|---:|---:|---:|
| R1 | `GET /api/health` | 50 | 0.4 | 0.6 | 0.9 | 1.1 | 0 |
| R2 | `POST /api/auth/login` | 50 | 56.9 | 59.7 | 66.7 | 71.8 | 0 |
| R3 | `GET /api/auth/me` | 50 | 0.8 | 1.0 | 1.7 | 1.8 | 0 |
| R4 | `GET /api/documents` | 50 | 1.0 | 1.3 | 2.2 | 2.7 | 0 |
| R5 | `GET /api/documents/:id` | 50 | 1.0 | 1.0 | 1.7 | 2.1 | 0 |
| R6 | `GET /api/library` | 50 | 1.2 | 1.7 | 2.4 | 3.0 | 0 |
| R7 | `GET /api/library/focus` | 50 | 1.7 | 2.3 | 3.4 | 3.6 | 0 |
| R8 | `GET /api/review/queue` | 50 | 1.5 | 2.0 | 3.0 | 3.7 | 0 |
| R9 | `GET /api/stats` | 50 | 1.3 | 2.0 | 15.9 | 31.0 | 0 |
| R10 | `GET /api/wrong-items` | 50 | 1.1 | 1.3 | 2.0 | 2.7 | 0 |
| R11 | `GET /api/community/questions` | 50 | 1.0 | 1.1 | 2.5 | 3.0 | 0 |
| R12 | `GET /api/decks/:id` | 50 | 1.1 | 1.1 | 1.9 | 2.1 | 0 |
| W1 | `POST /api/documents` | 50 | 2.7 | 3.2 | 4.0 | 4.4 | 0 |
| W2 | `PATCH /api/documents/:id` | 50 | 2.4 | 3.0 | 3.8 | 4.1 | 0 |
| W3 | `PATCH /api/auth/profile` | 50 | 2.6 | 3.2 | 3.9 | 4.2 | 0 |
| W4 | `POST /api/attempts` | 50 | 4.9 | 5.9 | 7.0 | 7.7 | 0 |

All sixteen endpoints stayed below the NFR-03 limit of 300 ms at p95; the highest p95 is 66.7 ms (sign-in) and the highest single request is 71.8 ms. Across 800 measured requests there were no non-2xx responses. Three observations follow from the table.

- **Sign-in is the slowest call by an order of magnitude, on purpose.** `POST /api/auth/login` has p50 59.7 ms against 1–3 ms for the other reads. Almost all of that time is the deliberate bcrypt comparison at cost 10 (`routes/auth.ts`); the hash work happens once per session, not once per screen, so it does not sit on any hot path.
- **Reads stay in single-digit milliseconds.** `GET /api/library/focus`, which runs the seven-rule direction engine over every outline and extracts section headings, has p95 3.4 ms. `GET /api/stats` has the widest spread (p50 2.0 ms, p95 15.9 ms, max 31.0 ms); it issues six aggregate queries in parallel (`routes/stats.ts`), so its tail reflects SQLite scheduling when the queries contend, not a slow query as such. It is still well inside the budget.
- **Writes are a few milliseconds, including the practice transaction.** `POST /api/attempts` executes the round insert, per-card scheduling updates and wrong-answer upsert in one Prisma transaction; its p95 is 7.0 ms on a single-answer round. The figure covers one card; a ten-card round would write more rows and has not been timed.

### 6.1.3 Limits of this measurement

The figures are a best case and are reported as such. Requests went over loopback with no mobile network in between, one at a time, with no concurrent users; the dataset was the demonstration data (two outlines, eleven cards, a handful of rounds), so the numbers show that the endpoint logic and SQLite access are cheap on this scale, not how they behave with hundreds of outlines or many simultaneous clients. The runtime was `tsx`, not a compiled `dist/` build; a production build was not benchmarked. AI-backed calls (`POST /api/documents/:id/practice` when a model answers, `POST /api/solve`, `POST /api/search` with a model) are excluded because provider latency is outside the server's control; the server already returns a `durationMs` on generation and solve responses so that those calls can be reported separately, and no value is claimed for them here. The benchmark was run on 21 December, before the learner-model extension; the three `/api/plan` endpoints, the component-extraction call and the BKT updates inside `POST /api/attempts` are not included in Table 6.1. The `POST /api/attempts` figure covers one graded card; a ten-card round and the new BKT upserts are untimed. The endpoints added on 28–29 December (`POST /api/documents/:id/derive`, `POST /api/documents/:id/translate`, `POST /api/decks/:id/translate`, `PATCH /api/decks/:id`) and the revised `GET /api/library/focus`, which now also builds three preset plans, are not in Table 6.1 either; derivation and presets have rule-based paths but were not timed. The cold start of the Android app and on-device request times are likewise unmeasured; the APK build is reported separately in 6.3 and the device checks remain pending in `docs/team-plan.md` §10.

## 6.2 UX evaluation and user feedback

No usability session has taken place yet. `docs/usability.md` is an empty skeleton, no walkthrough has been recorded, and this subsection therefore reports no completion rate, no time-on-task and no quotes; NFR-05 remains unverified rather than satisfied. The target set in Section 2 is an internal walkthrough by the three team members: each, starting from a new account, completes the core flow within 10 minutes. The team chose an internal three-member walkthrough instead of recruiting outside volunteers; the bias that comes with it is stated below Table 6.2.

The protocol for the session is fixed now so that the result can be dropped into Table 6.2 without redesigning the test:

1. **Participants.** The three team members (codes P1–P3), so the group size matches the team; each creates a new account during the session, runs the app on the platform they did not develop on where possible, and receives no help beyond the written task.
2. **Task.** Without coaching: create an account, put in a piece of their own material (paste or import one file), generate questions, answer one round, and return to the home screen to say what it now tells them to revise. The flow corresponds to US-01, US-02 and the five steps in NFR-05.
3. **Recorded per participant.** Whether each step was completed unaided, elapsed time to the first direction, the exact place and words where they hesitated or asked for help, and one rating of clarity (1–5).
4. **Output.** One row per participant in `docs/usability.md`, summarised in Table 6.2 below and reflected in NFR-05's status in 6.3.

### Table 6.2 — Usability session (to be completed; no data yet)

| Participant | Steps completed unaided (of 5) | Time to first direction | Blocking point | Clarity (1–5) |
|---|---|---|---|---|
| P1–P3 | 待测 | 待测 | 待测 | 待测 |

What exists today is the team's own inspection, not user evidence: the 21-screen empty-state review of 12 December (`docs/empty-state-walkthrough.md`, which caught one stale tab name and led to its correction) and the two browser walkthroughs of 13 December (import chain, community posting). They show that the empty, loading and error branches exist and are reachable; they say nothing about whether a new user understands them. The planned three-member walkthrough is also run by the team that built the app, so it is internal evidence rather than an independent user study: team members know the screens in advance, and a pass would show that the five-step flow can be executed from a new account without hidden steps, not that a first-time user would find it equally easy. Results from it will be labelled as such wherever NFR-05 is cited. On-device behaviour (keyboard overlap in the community form, the document picker on Android) is likewise still pending and belongs with the manual items rather than in a claim here.

## 6.3 Requirement comparison

Tables 6.3 and 6.4 set each requirement from Section 2 against the delivered system. "Delivered" means the behaviour is present in the code named in Section 2 and backed by the stated evidence; "delivered, check pending" and "not yet verified" are used where the only missing evidence is a device, a walkthrough session or a live model call.

### Table 6.3 — Functional requirements against delivery

| ID | Status | What exists; how it is backed |
|---|---|---|
| FR-01 | Delivered | Register, 8-digit account allocation, account/e-mail sign-in, guest mode, bcrypt cost 10, 7-day JWT, 401 without a token (`routes/auth.ts`, `middleware/auth.ts`); account and guest cases AC-01–AC-05 and TC-G01–TC-G03; sign-in timed at 66.7 ms p95 (Table 6.1). |
| FR-02 | Delivered | Create/edit/delete outline, 200,000-character limit and 400 on breach (TC-B04), file import in memory for PDF/DOCX/PPTX with 422 on damaged files (TC-D01–D09), text-to-outline structuring (`routes/outline.ts`). Client form walkthrough 13 December; on-device PDF picker from Android is not yet confirmed. |
| FR-03 | Delivered | `GET /api/library` groups by subject, carries `dueCards`, `attemptCount`, `accuracy`, `mastery`; empty library returns empty groups and zeros (TC-B05). |
| FR-04 | Delivered | `POST /api/documents/:id/practice` with count 3–20, two question types, one deck per outline, rule-based generator without a key; TC-B01–B03. The AI-provider path itself is exercised only when a key is configured and is not part of the automated suite, which runs with the key blank. |
| FR-05 | Delivered | `POST /api/attempts` validates deck membership, grades case/punctuation-insensitively, writes round, card state, wrong answers and BKT updates in one transaction; timed at p95 7.0 ms for the older one-card path (Table 6.1, 6.1.3). Covered by TC-I09–TC-I14 and TC-L04–TC-L05. |
| FR-06 | Delivered | Result screen lists given answer, expected answer, explanation and next due date (`client/app/quiz/[deckId]/result.tsx`); covered by the browser walkthrough only. |
| FR-07 | Delivered | Wrong-answer upsert on a wrong answer, automatic resolve on a later correct answer, caller-only list, `resolve-all`; cross-user 404 cases TC-B08–B13 cover the ownership pattern; `routes/wrongItems.ts`. |
| FR-08 | Delivered | Four SM-2 branches, easiness bounds 1.3–2.8 and defaults verified by 10 unit cases (TC-S01–S10); `GET /api/review/queue` returns due cards in ascending order, timed at p95 3.0 ms. |
| FR-09 | Delivered | `planFor()` implements the seven rules of Table 2.1, at most four entries with section names and weak points, guidance headline on an empty library (TC-B06); `GET /api/library/focus` p95 3.4 ms. Rule-level cases are in `direction.test.ts` (TC-R01–TC-R08). |
| FR-10 | Delivered | Accuracy = mean of the latest three rounds; mastery = accuracy − min(4 × dueCards, 24), clamped and null while accuracy is null (`toEntry` in `routes/library.ts`). |
| FR-11 | Delivered, check pending | `POST /api/solve` with vision model, OCR fallback (`tesseract.js`), 422 `OCR_EMPTY` and 400 `NOT_AN_IMAGE`; `client/app/solve.tsx`. Verified by code inspection and manual checks only; the OCR path depends on language data downloaded at run time, and the vision path needs a configured model. |
| FR-12 | Delivered | `POST /api/search` limits the query to 2–200 characters, searches only the caller's outlines and cards, checks citations and falls back to `provider: "fallback"` without a key (`services/ai/search.ts`); fallback path covered by the automated suite's blank-key setup, AI path depends on the provider. |
| FR-13 | Delivered | Markdown export with sanitised file name, download on web and share sheet on native (`client/lib/doc.ts`); browser download checked in the walkthrough, native share not yet checked on a device. |
| FR-14 | Delivered | Post/list/filter/open/answer/accept/delete; asker-only acceptance returns 403 `NOT_QUESTION_OWNER`; ownership on every write (`routes/community.ts`). Covered by TC-I17–TC-I20; the keyboard and error-placement defect found here is written up in 5.3.2 and re-checked in the browser, Android pending. |
| FR-15 | Delivered | Nickname and password change, resolve-all, account deletion by cascade plus explicit removal of the user's `StudyPlan` rows, `GET /api/stats`; profile update p95 3.9 ms, statistics p95 15.9 ms (Table 6.1). Account deletion covered by TC-I05, including the plan assertion. The same `PATCH /auth/profile` route now also stores review preferences, `preferredLanguage` and `uiPrefs` (FR-21, FR-22). |
| FR-16 | Delivered | `services/learner/kc.ts` extracts components (model or fallback) and tags cards; TC-C01–TC-C02 and TC-L01 cover extraction, tagging and the fallback path. The AI-backed prompt is exercised only with a configured key. |
| FR-17 | Delivered | `services/learner/bkt.ts` and `engine.ts` update mastery and error types inside the attempt transaction; TC-K01–TC-K04, TC-L04 and TC-L05 cover monotonicity, thresholds, error classification and the API path. |
| FR-18 | Delivered | `services/learner/planner.ts`, `routes/plan.ts` and `engine.ts` produce and store a budgeted, prerequisite-aware plan; TC-P01–TC-P04, TC-L02, TC-L03, TC-L06 and TC-L07 cover the constraints and API. UI path (`app/(tabs)/index.tsx` plan card, skip and kp-scoped practice) is manual only. |
| FR-19 | Delivered | Skipped-card handling in `routes/attempts.ts`, review and plan skip, and share-to-community; TC-SK-01–TC-SK-07, SH-01 and TC-C03–TC-C04 cover the API behaviour. The share confirmation and collapsed answer are checked by eye in the browser, with no automated client test. |
| FR-20 | Delivered | `services/derive.ts` with `POST /documents/:id/derive`, and `services/reviewPresets.ts` behind `GET /library/focus`; TC-D01–TC-D09, TC-DA01–TC-DA05 and TC-RP01–TC-RP09 cover the five forms, reuse and forced update, no new knowledge components, export, ownership, preset rules, budget scaling, target matching and recommendation. Model-written prose quality and the rendering of the forms are checked by hand only. |
| FR-21 | Delivered for interface and stored content | `client/lib/i18n.ts` and the `en.part1-2.ts` dictionary, `I18nProvider`, server-side title and community localisation, and the two in-place translation routes with `alt*` caches. There is no automated case for the translation routes and no client test runner, so this is verified by a browser walkthrough in both languages. |
| FR-22 | Delivered | `uiPrefs` on `User` with the 50,000-character cap in `routes/auth.ts`, `PATCH /decks/:id` rename, `CustomizationProvider` and `PersonalizeSheet`; preference persistence is covered by TC-RP07–TC-RP08 and the icon picker and pinning by hand in the browser. |

### Table 6.4 — Non-functional requirements against delivery

| ID | Status | Basis |
|---|---|---|
| NFR-01 | Verified | Bulk of the evidence is automated: cross-user 404 cases (TC-B08–B13) and the unauthenticated 401 case (TC-B14); bcrypt cost 10 visible in `routes/auth.ts`; JWT expiry set at signing. |
| NFR-02 | Verified | 9 extraction cases, 12 learner cases, 6 photo and vision-config cases, 23 study-pack and review-preset cases and 69 boundary cases; zod schemas in all 14 route files; `middleware/error.ts` maps 400/401/403/404/413/422/500. |
| NFR-03 | Met for the measured scope | 16 of 16 non-AI endpoints have p95 ≤ 66.7 ms against the 300 ms target (Table 6.1), measured over 50 requests each on the demonstration dataset over loopback. Not claimed for AI calls, concurrent load, larger datasets or on-device network conditions (6.1.3). |
| NFR-04 | Verified | `tests/setup-env.ts` blanks `AI_API_KEY` and `AI_BASE_URL`, TC-B15 asserts `aiEnabled: false` during the suite, and all generation cases pass on the rule-based path; health endpoint and fallback generator in `services/ai/fallback.ts`. |
| NFR-05 | Not yet verified | Empty states exist on every primary screen (`docs/empty-state-walkthrough.md`), but the three-member internal walkthrough described in 6.2 has not been run yet; no completion rate exists. |
| NFR-06 | Partly verified | The same client runs as Expo Web and reaches the API through one base URL (`client/lib/api.ts`); an arm64-v8a release APK (debug-signed) was built on 26 December (`03_Submission/Polaris_Team14_android.apk`) and installed/launched checks on a physical device are still pending. |
| NFR-07 | Verified by inspection | Every query is scoped by the authenticated user id, uploads use multer `memoryStorage`, and provider calls happen only when the user triggers generation, solve or search; the cross-user cases exercise the scoping on documents, decks, cards, plans and community rows. |

**Scope boundaries kept.** Offline storage, deck sharing in the community, and native push reminders were left out of scope in Section 2 and none was added: the community holds questions and answers only, the client requires a reachable API, and reminders are the due list on the home screen and review queue. Two requirements are delivered in code but rest on evidence thinner than the rest: FR-11 (photo solve) and the client-only parts of FR-06, FR-13 and FR-14, which have no automated cases because the client has no test runner; the pending Android checks in `docs/team-plan.md` §10 are the cheapest way to close the device half of that gap. The learner-model requirements (FR-16–FR-19) are backed by deterministic tests and API integration cases, but no student has yet been observed using the profile or the plan, so their value in real revision remains a hypothesis for the walkthrough in 6.2 to test.

## 6.4 Comparison with Anki and Quizlet

The comparison below is the team's judgement against stated criteria (the full criteria are in `docs/evaluation.md`), not a user study; ratings are 1–5 where 5 means the most complete treatment of that dimension by the named products and Polaris combined. The first ten dimensions were agreed on 12 December; the two learner-model rows were added on 26 December after the BKT and plan features were implemented.

| Dimension | Anki | Quizlet | Polaris | Basis |
|---|---|---|---|---|
| Answers "which outline and section today" | 2 | 1 | 5 | Anki gives a due-card queue; Quizlet stops at the set; Polaris returns a headline with a reason naming the section (`GET /api/library/focus`). |
| Organisation of material | 3 | 3 | 4 | Anki and Quizlet use decks/sets as the only unit; Polaris keeps outlines separate from decks and groups the library by subject. |
| Cost of producing questions | 1 | 3 | 4 | Anki cards are hand-written; Quizlet imports fixed types; Polaris generates multiple-choice and fill-in-the-blank from pasted text and falls back to a rule-based generator without a key. |
| Scheduling completeness | 5 | 2 | 3 | Anki exposes FSRS/SM-2 parameters; Polaris has a simplified SM-2 (quality 2/4/5, easiness 1.3–2.8) without suspend or bury. |
| Locating mistakes | 2 | 1 | 5 | Wrong answers are aggregated per outline and fed back as section-level weak points; Anki's leech stops at the card. |
| Mastery presentation | 2 | 3 | 4 | Polaris's mastery subtracts a due-card penalty so seen-but-not-recalled material scores lower. |
| Component-level mastery model | 2 | 2 | 5 | Anki schedules cards but has no per-knowledge-component probability or error type; Quizlet reports round and set scores; Polaris runs BKT per knowledge component with concept-gap, memory-decay and careless classification. |
| Daily plan under a time budget | 1 | 2 | 5 | Anki presents a due queue and Quizlet a set-level reminder; Polaris builds a multi-day plan from mastery, prerequisites and a daily minute budget, and marks untested and skipped components for prioritised testing. |
| Community and sharing | 4 | 5 | 3 | Polaris has in-app questions and answers only; no shared decks. |
| Time to first practice | 2 | 5 | 4 | Polaris: register → paste material → generate → answer; empty states guide each screen. |
| Platforms and offline | 5 | 4 | 3 | Polaris runs on Expo Web and as an arm64-v8a Android APK (debug-signed, 26 December); no offline cache. |
| Cost | 5 | 2 | 5 | Anki is free and open source; Polaris is free and the AI provider is optional and configurable. |

The trade-off is explicit: Polaris is narrower than either product on scheduling depth and ecosystem, and stronger on locating what to revise inside the student's own material. The first is a design boundary (simplified scheduling, no deck market) rather than a defect to hide; the second is the claim the direction engine and mastery figures exist to support. The UX half of that claim, whether a new user actually follows the direction, what the session in 6.2 has to show, with the internal-walkthrough limit noted there.

---

## 写作说明（给组内看，不进报告）

- 6.1 的数据来自 2026-12-21 13:01 UTC（北京时间 21:01）一次实测：`server/scripts/bench.ts`（本次新增）对副本库 `prisma/perf.db` 上以 4399 端口、AI 置空启动的后端跑 16 个接口 × 50 次（另各 5 次预热），800 次全部 2xx，最高 p95 为登录 66.7 ms。副本库测完已删，`dev.db` 与 `.env` 未动。该次测量早于 12-25 晚的 BKT/计划扩展，6.1.3 已写明 `/api/plan` 与 `POST /api/attempts` 的新 BKT 写入不在表内。
- 表 6.1 原样取自脚本输出，只把数字统一到 1 位小数；重跑命令写在 `server/scripts/bench.ts` 文件头。样本库规模很小（2 篇提纲、2 个卡组 6+5 张卡），6.1.3 已把「回环、串行、单机、tsx、小数据集、无并发」六条限制全部写明，别让排版把这段删了。
- 6.2 没有任何用户数据：不写完成率、不写时间、不写反馈原话；表 6.2 全格为「待测」，等 `docs/usability-record.csv` 与 `docs/usability.md` 填好后替换并同步 NFR-05 状态（表 6.4）与 02-requirements 写作说明。口径已于 12-28 改为「小组 3 人内部走查（P1–P3，各开新账号，10 分钟五步）」，不再找外部试用者；6.2 已写明内部走查的熟悉度偏差，不把它写成独立用户研究。
- 6.3 的 FR/NFR 状态逐条对照 02-requirements.md；12-26 已补 FR-16–FR-19 与 BKT/计划/跳过分享相关证据，并修正 FR-05/FR-09/FR-14/FR-15 的旧「无自动化用例」表述。表 6.4 的 NFR-06 已改为「APK 已打、真机走查未做」。
- 6.4 的星级来自 `docs/evaluation.md`（12-12，C4 底稿；12-26 增补 BKT 与每日计划两行、APK 状态），已注明是小组按判据打分、不是用户研究。
- 待人工回填：6.1 的 Android 真机/冷启动与 AI 调用 `durationMs`（需 key 与真机）、6.2 的小组 3 人内部走查（组员各跑一遍五步录进 `usability-record.csv`）；APK 已于 12-26 打出但真机走查未做。最终 PDF 的页面数为 42 页（12-29 增补 Section 7 Use of AI Tools 并加入 4.3.14–4.3.16、Table 5.12 与缺陷 5.3.6 后重排），高于团队计划的 20–25 页目标；若课程严格要求页数，可裁减测试用例明细表或数据库逐字段表。
- 术语沿用前文：outline、deck、practice round（`attempts` 只作表名/字段）、direction engine、mastery、wrong answer、due、section、provider、fallback。
