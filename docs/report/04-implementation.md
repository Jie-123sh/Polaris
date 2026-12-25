# 4. Implementation

> C1 初稿 ｜ 2026-12-20 ｜ 目标长度：4–5 页 ｜ 英式拼写 ｜ 报告语言：英语

This section describes how Polaris is built: the toolchain pinned in the two `package.json` files and the checks that run on it (4.1), why each major library was chosen and what it would have cost to replace (4.2), the flow of the six core features with the branching logic that decides each outcome (4.3), and the files that carry those responsibilities with their sizes so a reader can locate any rule in the repository (4.4). All paths are relative to `05_Final_Project/02_Workspace/`. Every statement was checked against the source tree on the date above; no code is pasted verbatim, only pseudocode rewritten from the corresponding file.

## 4.1 Development environment and tools

| Component | Version (declared / observed) | Where declared | Role |
|---|---|---|---|
| Node.js | 22.23.4 (observed on the development machine, 2026-12-20) | — | Runtime for the API, Prisma CLI, tests and the Expo CLI |
| npm | 10.9.9 (observed) | — | Dependency install and script runner for both packages |
| TypeScript | `^5.7.3` (server) / `~5.9.2` (client) | `server/package.json`, `client/package.json` | Both packages are strict TypeScript; `tsc --noEmit` is the type gate |
| tsx | `^4.19.2` | `server/package.json` | Runs `src/index.ts` directly and watches for edits in development |
| Vitest | `^2.1.8` (resolved 2.1.9 at run time) | `server/package.json` (`npm test` → `vitest run`) | Unit tests for SM-2 and integration tests through `createApp()` |
| Express | `^4.21.2` | `server/package.json` | HTTP routing and middleware |
| Prisma Client / CLI | `^6.2.0` | `server/package.json` | Typed queries, migrations and the SQLite schema |
| zod | `^3.24.1` | `server/package.json` | Request validation and validation of model JSON |
| bcryptjs, jsonwebtoken | `^2.4.3`, `^9.0.2` | `server/package.json` | Password hashing and JWT issue/verification |
| multer | `^2.5.0` | `server/package.json` | In-memory multipart upload for images and documents |
| pdfjs-dist, jszip, tesseract.js | `^4.10.38`, `^3.10.2`, `^7.0.0` | `server/package.json` | Local text extraction from PDF and OOXML files; local OCR fallback |
| Expo SDK | `~54.0.0` | `client/package.json` | Managed React Native toolchain, `expo-router` entry |
| React Native / React | `0.81.4` / `19.1.0` | `client/package.json` | Client runtime |
| expo-router | `~6.0.0` | `client/package.json` | File-based navigation under `client/app/` |
| expo-secure-store, expo-document-picker, expo-image-picker | `~15.0.0`, `~14.0.8`, `~17.0.11` | `client/package.json` | Token storage on native, file and camera/gallery pickers |

Repository layout: `server/` holds the API (`src/`, `prisma/`, `tests/`), `client/` holds the Expo app (`app/`, `components/`, `lib/`, `theme.ts`), and `docs/` holds the planning and report files. No editor configuration is committed; every check is driven from npm scripts or `npx`. The scripts used before each commit are `npx tsc --noEmit` in both `server/` and `client/`, and `npx vitest run` in `server/`. On 25 December that baseline was green: both type checks exited 0 and Vitest reported 6 files and 79 passing tests (10 for scheduling, 9 for document extraction, 8 for the direction engine, 2 for outline input chunking, 6 for multi-format export rendering, 44 boundary, flow, guest and permission cases, including one that asserts the tests run with AI disabled).

## 4.2 Key technologies and why

- **TypeScript end to end.** The same zod schema library validates bodies on the server and model output inside the AI services; the client imports a hand-written `client/lib/types.ts` that mirrors the JSON responses. Types stop at the network boundary in both directions, so an API change surfaces as a compile error in either package.
- **Express 4 with a single central error handler.** Express is small enough to read in one sitting and has no opinion about folder structure, which suits a course project with thirteen route files. The cost is that async rejections are not forwarded automatically, so every handler is wrapped by `wrap()` in `server/src/middleware/error.ts`, and every failure shape is produced by one function (`errorHandler`) in the form `{ error: { code, message, details? } }`.
- **Prisma 6 with SQLite.** A single file database keeps setup and demos trivial and lets integration tests run against a real database without a server process. Prisma supplies typed relations, cascading deletes and generated migrations (four already committed). SQLite lacks native enums, so three columns that would be enums elsewhere (`Card.type`, `Document.kind`, and the string form of card options) are strings checked by zod at write time; the trade-off is documented in Section 3.4.
- **Stateless JWT instead of server sessions.** The API runs on one process but is called from Expo Web and native builds; a signed token (`sub` = user id, HS256, 7-day expiry) works identically in both, and every handler derives the user from `currentUserId(req)` rather than from request data. Passwords are hashed with bcryptjs at cost 10.
- **A plain `fetch` AI provider, not a vendor SDK.** `server/src/services/ai/provider.ts` posts to `${AI_BASE_URL}/chat/completions` with `response_format: { type: 'json_object' }` and a 30-second `AbortController`. DeepSeek is the configured default (`AI_MODEL=deepseek-chat`); a separate `AI_VISION_MODEL` is used for images. Swapping provider means changing two environment variables, and a missing key does not break any flow because each AI service has a deterministic fallback.
- **Local document parsing before any model call.** PDF, DOCX and PPTX files are parsed on the server (`pdfjs-dist`, `jszip`), which costs no tokens and does not depend on a vision model; only images go through the vision model or local Tesseract OCR. Uploads are held in memory (`multer.memoryStorage()`), never written to disk, and only derived text is persisted.
- **Expo Router with React Context for session.** Screens are files; the two `_layout.tsx` files and a small `AuthProvider` (`client/lib/auth.tsx`) decide whether the user sees the auth stack or the tab shell. The token is stored in `expo-secure-store` on native and `localStorage` on web behind one wrapper (`client/lib/api.ts`), so screens never touch storage directly.

## 4.3 Core functionalities

### 4.3.1 Importing material and turning it into an outline

Two endpoints share the work: `POST /api/outline/extract` turns an uploaded image or document into plain text, and `POST /api/outline` turns text (or an existing deck's stored text) into a structured outline of up to six sections. The client (`client/app/library/new.tsx`) chains them, converts the result to Markdown, and saves it through `POST /api/documents`.

```
extract(file):
  if not image and detectDocKind(name, mime) is null -> 400 UNSUPPORTED_FILE
  kind = detectDocKind(name, mime)            # pdf | docx | pptx | doc | ppt | null
  if kind in {doc, ppt} -> 400 LEGACY_OFFICE  # binary formats, ask user to resave
  if kind is a document:
      text = readDocText(buffer, kind)        # pdfjs / JSZip, no network
      if len(text) < 10 -> 422 DOC_EMPTY
      return { text, provider: "document", kind }
  return extractDocumentText(buffer, mime):
      if AI enabled: try vision model -> { text, provider: "vision" } (60 s timeout)
      on failure or no key: local Tesseract OCR (chi_sim + eng, worker reused)
      if still empty -> 422 OCR_EMPTY
      return { text, provider: "ocr" }

outline({ text, title?, deckId? }):           # exactly one of text | deckId
  if deckId: load deck where id = deckId AND userId = caller -> 404 if absent
  title = title or deck title or first non-empty line trimmed to 30 chars
  if AI enabled: try model (45 s timeout, source truncated to 6000 chars in prompt)
      keep at most 6 sections, each with a heading and at least one point
      on failure or no key -> fallbackOutline():
          split text into sentences (length 8..), group by 4, heading = first clause
  return { title, sections, provider }
```

The extraction step rejects legacy `.doc` and `.ppt` with an explanatory message instead of a generic failure, and an unreadable file (corrupt archive, password-protected or mislabelled PDF) becomes 422 `DOC_UNREADABLE` / `PDF_LOCKED` rather than a 500. The upload limit is 20 MB and one file (`server/src/routes/outline.ts`).

### 4.3.2 Generating practice questions with a validated model response

`generateCards()` in `server/src/services/ai/provider.ts` is used by both pasted-text decks (`POST /api/decks`) and outline-driven practice (`POST /api/documents/:id/practice`). The model is asked for JSON only; the response is still treated as untrusted and passed through zod (`draftCardSchema`, `aiResponseSchema`) and `sanitizeCard()`.

```
generateCards(input { sourceText, count, types }):
  if AI disabled -> return fallbackGenerate(input), provider "fallback"
  repeat up to 2 attempts:
      call model: /chat/completions, temperature 0.4, JSON object mode, 30 s timeout
      content = extractJson(choice.message.content)      # first { to last }
      parsed = aiResponseSchema.parse(JSON.parse(content))
      cards = parsed.cards.map(sanitizeCard).filter(non-null).slice(0, count)
      if cards not empty -> return cards, provider "ai"
  log failure -> return fallbackGenerate(input), provider "fallback"

sanitizeCard(card):
  answer = card.answer.trim(); if empty -> drop
  if type = "mc":
      options = unique([answer, ...non-empty options])
      if fewer than 2 options -> drop          # a one-option MCQ is unanswerable
  return normalised card
```

The fallback generator (`server/src/services/ai/fallback.ts`) splits the source into sentences of 12–300 characters, picks a keyword per sentence (English words of four or more non-stopword letters, preferring words not at the start of the sentence; otherwise a 2–4 character Chinese term that is not a function-word pattern), masks it with `____`, and builds a multiple-choice card when at least two distractors are available, otherwise a fill-in-the-blank card. Its explanation quotes the source sentence. This is deliberately lower quality than the model, and the response carries `meta.provider` so the interface can tell the user which path produced the questions.

For outlines, `POST /api/documents/:id/practice` enforces a one-to-one link between an outline and its deck: if the document already points at a deck with cards, the endpoint returns that deck (`created: false`) instead of generating again. Otherwise it converts the outline Markdown to plain text, rejects text under 50 characters with 422 `TEXT_TOO_SHORT`, generates cards, and in one `prisma.$transaction` creates or updates the deck, inserts the cards and links `Document.deckId`. New cards start with `dueAt = now`, so they enter the first practice round immediately.

### 4.3.3 Marking a practice round and scheduling the next review

The whole round is submitted once, in `POST /api/attempts` (`server/src/routes/attempts.ts`). The client (`client/app/quiz/[deckId]/index.tsx`) collects one answer per card and posts them together; the result is handed to the result screen through a module variable (`client/lib/lastResult.ts`) rather than a second fetch.

```
POST /api/attempts { deckId, answers: [{ cardId, given, usedExplanation }] }:
  deck = findFirst(id = deckId, userId = caller) or 404 DECK_NOT_FOUND
  cards = findMany(id in cardIds, deckId = deck.id)
  if cards.count != unique(cardIds).count -> 400 CARD_MISMATCH
  now = current time
  for each answer:
      isCorrect = compareAnswer(given, card.answer)
      quality = isCorrect ? (usedExplanation ? 4 : 5) : 2
      next = scheduleReview(card, quality, now)
  transaction:
      update each card: easiness, intervalDays, repetitions, dueAt, lastReviewedAt
      create Attempt(userId, deckId, score, total, finishedAt)
      createMany Answer(attemptId, cardId, given, isCorrect)
      for each item:
          if correct: mark open WrongItem for (user, card) resolved
          else: upsert WrongItem(user, card), wrongCount + 1, lastWrongAt = now, resolved = false
  return 201 { attempt summary, items[] with correct, answer, explanation, nextDueAt, intervalDays }

scheduleReview(state, quality, now):              # server/src/lib/srs.ts, pure
  q = clamp(round(quality), 0, 5)
  if q < 3: easiness -= 0.2; interval = 1; repetitions = 0
  else if repetitions = 0: interval = 1; repetitions = 1
  else if repetitions = 1: interval = 3; repetitions = 2
  else: interval = max(1, round(interval * easiness)); easiness += 0.1; repetitions += 1
  easiness clamped to [1.3, 2.8], rounded to 2 decimals; dueAt = now + interval days
```

Answer comparison is deliberately forgiving: `compareAnswer()` lower-cases the text, removes whitespace and strips a fixed set of Chinese and English punctuation before comparing, so `"Photosynthesis"`, `"photosynthesis."` and `"PHOTO SYNTHESIS"` all count as the same answer. The all-or-nothing transaction is what makes the next home screen agree with the result screen: a half-written round cannot happen. One current limitation is recorded here for honesty: the quiz screen does not yet send `usedExplanation`, so the quality-4 branch exists in the scheduling function and its unit tests but is not triggered by the app today; a correct answer is scored as quality 5.

### 4.3.4 Computing today's revision direction

The direction engine is `planFor()` and its data assembly in `server/src/routes/library.ts`, returned by `GET /api/library/focus` and rendered at the top of the home screen (`client/app/(tabs)/index.tsx`). It reads only rows owned by the caller and makes no model call.

```
GET /api/library/focus:
  entries = documents of caller (max 200, newest first), each with:
      deck.cards[].dueAt and latest 3 attempts (score, total, startedAt)
  for each entry:
      dueCards = count(card.dueAt <= now)
      accuracy = null if no attempts, else round(mean(score/total) * 100)
      daysSince = floor((now - latest attempt.startedAt) / 1 day) or null
      mastery = null if accuracy is null,
                else clamp(accuracy - min(dueCards * 4, 24), 0, 100)
  weakPoints by deck = up to 3 unresolved WrongItem cards, highest wrongCount first
  for each entry: plan = planFor(entry, weakPoints.length)
  sort by priority descending, keep top 4 (FOCUS_LIMIT)
  headline = first item's short text, or empty-library / "nothing due" message
```

`planFor()` evaluates seven branches in a fixed order, returning a priority, a full reason sentence and a short action label:

| Order | Condition | Priority | Action |
|---|---|---|---|
| 1 | At least one unresolved wrong answer on the deck | `120 + 5 * weakCount` | practice |
| 2 | Accuracy below 60% (latest three rounds averaged) | `100 + (60 − accuracy)` | read |
| 3 | Outline has no deck yet | 85 | practice |
| 4 | At least one card is due | `90 + min(dueCards, 20)` | practice |
| 5 | Deck exists but has never been practised | 75 | practice |
| 6 | Last practised 7 or more days ago | `60 + min(daysSince, 30)` | practice |
| 7 | Otherwise | 10 | practice |

Two presentation details live on the server because they need the data: for fill-in-the-blank cards the `____` marker is replaced with the correct answer in Chinese quotation marks before the wrong point is shown, and truncation avoids cutting inside `「」`; section suggestions are taken from `##`/`###` headings in the outline Markdown, skipping headings such as "回答", "出处", "参考" and "小结". `loadWeakPoints` collects at most three weak points per deck and `extractSections` at most five headings, which bounds the response size.

### 4.3.5 Searching the user's own material

`POST /api/search` (`server/src/routes/search.ts`, `server/src/services/ai/search.ts`) first retrieves candidate passages deterministically and only then asks the model to compose an answer from them.

- **Tokenise.** `tokenize(query)` keeps lower-cased English words of two or more characters minus a stop list, and turns each Chinese run into overlapping two-character grams (a single character is kept as is). At most 24 terms are kept.
- **Score.** `scoreText` counts occurrences of each term in a passage (capped at 6 per term to limit repetition effects) and weights each hit by `min(term.length, 4)`. Each deck is loaded with its `sourceText` and up to 200 cards; a material passage and each card (`prompt + answer`) are scored separately, and a card hit gets a +1 bonus because it is more focused.
- **Select.** Only the caller's decks are queried (`where: { userId }`). Material hits are capped at two per deck and four in total; card hits are sorted and capped at four; the merged list is sorted by score and numbered from 1. A snippet is a window of 80 characters around the earliest matching term with ellipses.
- **Answer.** With no hits the endpoint returns a fixed "not found in your material" message and provider `fallback`. With hits and no AI key, or if the model call fails (40 s timeout, temperature 0.2), it returns the hits with `answer: null` so the interface can show the source fragments. Otherwise the model returns `{ answer, used[] }`, and citations are filtered to indices that actually exist in the hit list — the model cannot cite a passage that was not supplied.

### 4.3.6 Photographing a problem for explanation

`POST /api/solve` accepts one image up to 8 MB (`server/src/routes/solve.ts`) and calls `analyzeImage()` in `server/src/services/ai/vision.ts`. When AI is enabled it asks the vision model (`AI_VISION_MODEL`) for `{ question, steps[], answer, knowledge[] }` with a 60-second timeout; on any error it falls back to local Tesseract OCR, whose single worker is created once per process and reused (initialisation of the Chinese model takes several seconds). OCR text is cleaned by joining spaces Tesseract inserts between Chinese characters. If neither path yields text the endpoint returns 422 `OCR_EMPTY`. The response carries `provider: "vision" | "ocr"` and `degraded`, and an OCR-only result has empty `steps` rather than invented ones. The same module provides `extractDocumentText()` for image-based material import, which uses a transcription prompt instead of the solving prompt so notes are not rewritten into questions.

### 4.3.7 Community questions and accepted answers

`server/src/routes/community.ts` implements a small question-and-answer board scoped to the app's users. Listing returns questions with author nickname and answer counts; detail returns the question with answers ordered oldest first. Creating a question and answering require only a non-empty body within length limits. Accepting an answer is restricted to the asker (`403 NOT_QUESTION_OWNER` otherwise) and runs in one transaction: all answers on that question are set `accepted = false`, the chosen one is set `accepted = true`, and the question is marked `resolved = true`, so at most one answer is ever accepted. Deletion is limited to the question's author via `deleteMany({ id, userId })`, returning 404 when nothing matched.

## 4.4 Important code components

Table 4.1 lists the files that carry rules or shared behaviour, with line counts taken from the tree on 2026-12-20; helper files under 50 lines are grouped with the component they serve. Screens are covered in Section 3.2 and are not repeated here.

### Table 4.1 — Key server components

| File | Lines | Responsibility |
|---|---|---|
| `server/src/index.ts` | 53 | `createApp()`: middleware order, health check, mounts 13 routers, `notFound` and `errorHandler` |
| `server/src/env.ts` | 27 | Reads `PORT`, `JWT_SECRET`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_VISION_MODEL`; computes `ai.enabled` |
| `server/src/db.ts` | 10 | Single `PrismaClient` instance, kept on `globalThis` in development |
| `server/src/middleware/auth.ts` | 35 | `signToken()` (7-day JWT), `requireAuth()`, `currentUserId()` |
| `server/src/middleware/error.ts` | 64 | `ApiError`, `wrap()`, mapping of `ApiError`, `MulterError`, `ZodError` and unknown errors to one JSON shape |
| `server/src/lib/srs.ts` | 74 | Pure scheduling: `qualityFromAnswer()`, `scheduleReview()`, `isDue()`, easiness bounds |
| `server/src/routes/auth.ts` | 123 | Register, login, `/me`, nickname change, password change, account deletion |
| `server/src/routes/decks.ts` | 209 | Deck list/create/detail/delete, add questions, response mappers `deckToJson()`/`cardToJson()` |
| `server/src/routes/outline.ts` | 102 | Upload filter and 20 MB limit, `POST /extract`, `POST /` outline generation |
| `server/src/routes/documents.ts` | 236 | Outline CRUD, Markdown-to-text conversion, `POST /:id/practice` one-deck-per-outline rule |
| `server/src/routes/cards.ts` | 56 | Manual correction and deletion of an individual card |
| `server/src/routes/attempts.ts` | 132 | Round grading, `compareAnswer()`, transactional attempt/answer/wrong-item update |
| `server/src/routes/library.ts` | 335 | Grouped library, `toEntry()` accuracy and mastery, `planFor()`, weak-point and section extraction |
| `server/src/routes/review.ts` | 47 | Cross-deck due queue ordered by `dueAt`, optional deck filter |
| `server/src/routes/wrongItems.ts` | 82 | Wrong-answer list, resolve one, resolve all |
| `server/src/routes/community.ts` | 213 | Questions, answers, accept transaction, owner-only delete |
| `server/src/routes/search.ts` | 22 | Query validation (2–200 characters) and call to `searchMaterials()` |
| `server/src/routes/solve.ts` | 32 | Image-only 8 MB upload and call to `analyzeImage()` |
| `server/src/routes/stats.ts` | 74 | Totals, 7-day daily series built in local time |
| `server/src/services/ai/provider.ts` | 91 | Card generation: retry loop, timeout, JSON extraction, fallback switch |
| `server/src/services/ai/types.ts` | 45 | `draftCardSchema`, `aiResponseSchema`, `sanitizeCard()` |
| `server/src/services/ai/fallback.ts` | 117 | Deterministic card generator used without a key or after model failure |
| `server/src/services/ai/prompts.ts` | 95 | System and user prompts for cards, solve, outline and search |
| `server/src/services/ai/outline.ts` | 110 | Outline generation and sentence-grouping fallback |
| `server/src/services/ai/search.ts` | 244 | Retrieval, scoring, snippets, answer grounding and citation filter |
| `server/src/services/ai/vision.ts` | 208 | Vision model call, Tesseract OCR worker, CJK spacing cleanup, 422 codes |
| `server/src/services/doc/read.ts` | 141 | `detectDocKind()`, PDF via pdfjs, DOCX/PPTX via JSZip, readable 422 errors |

### Table 4.2 — Key client components

| File | Lines | Responsibility |
|---|---|---|
| `client/lib/api.ts` | 142 | Base URL, token storage (SecureStore / `localStorage`), `request()` with unified error messages, `uploadRequest()` and `api.get/post/patch/del/upload` |
| `client/lib/auth.tsx` | 81 | `AuthProvider`: restore token on start via `/auth/me`, `signIn`, `signUp`, `signOut`, `refreshUser` |
| `client/lib/doc.ts` | 83 | `outlineToMarkdown()`, `searchToMarkdown()`, `exportMarkdown()` (web download, native `Share`) |
| `client/lib/lastResult.ts` | 13 | Hands the round result from the quiz screen to the result screen without a second request |
| `client/lib/types.ts` | 222 | TypeScript shapes of API payloads used across screens |
| `client/components/ui.tsx` | 238 | `Screen`, `PageHeader`, `Button`, `Field`, `CardBox`, `Empty`, `Loading`, `ErrorText`, `Avatar`, `TopActions` |
| `client/theme.ts` | 42 | Colour, spacing, radius and font-size tokens; no screen hard-codes values |

Two implementation patterns repeat across the client and are worth naming. Every screen that fetches data keeps three explicit states — loading, error text, and content (often with an `Empty` branch) — using the shared components, so a failed request never leaves a blank page. The home screen and tabs use `useFocusEffect` rather than `useEffect` so returning from a practice round or an outline refreshes due counts and direction without a manual reload.

---

## 写作说明（给组内看，不进报告）

- 核对基线（2026-12-20）：`server/package.json`、`client/package.json`、`client/app.json`；`server/src/index.ts`、`env.ts`、`db.ts`、`middleware/auth.ts`、`middleware/error.ts`、`lib/srs.ts`、全部 13 个路由文件、`services/ai/`（provider、types、fallback、prompts、outline、search、vision）、`services/doc/read.ts`；`client/lib/api.ts`、`auth.tsx`、`doc.ts`、`lastResult.ts`、`components/ui.tsx`、`theme.ts`、`app/(tabs)/index.tsx`、`app/quiz/[deckId]/index.tsx`、`result.tsx`、`app/library/new.tsx`。运行环境版本为当机实测（Node 22.23.4 / npm 10.9.9）；Vitest 解析版本 2.1.9。
- 表 4.1/4.2 的行数均来自 2026-12-20 的 `wc -l`（只统计源码行，不含测试）；若后续改动代码，定稿前重新统计一次。
- 4.3.3 已如实写明客户端暂未传 `usedExplanation`（quality=4 分支目前只被单测覆盖）；若提交前补上该参数，需同步改这一句和第 5 节测试说明。
- 4.3.1 的伪代码块和 4.3.4 的分支表可直接排版；若需要流程图，建议用 draw.io 画一张「材料 → 提纲 → 卡组 → 练习 → 方向」总图替换 4.3.1 的代码块，编号 4.1。
- 未写任何未实测内容：性能（P95、冷启动）、可用性测试、APK 与真机表现仍留第 6 节；如后续测了，只回填第 6 节，不动本节。
- 术语沿用 01–03：outline、deck、practice round（不写 attempt，除非指表名/字段）、direction engine、mastery、wrong answer、due、section；`documents` 只作表名，产品对象一律写 outline（或 document，仅指存储记录时）。
- 本节自检：`server` 下 `npx tsc --noEmit` 退出 0、`npx vitest run` 6 文件 79 例全过（测试 setup 强制关闭 AI，不联网）；`client` 下 `npx tsc --noEmit` 退出 0。用例数演进：34/3 文件（12-24 前）→ 62/4（12-24 补主链路/方向/社区）→ 65（12-25 早加游客 3 例）→ 67（12-25 午加超长材料 2 例）→ 76/5（12-25 下午加多格式导出：新增 `src/services/export.test.ts` 5 例，`boundary.test.ts` 加 4 例至 44；端点 38 → 39）。
