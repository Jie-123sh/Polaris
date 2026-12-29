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

Repository layout: `server/` holds the API (`src/`, `prisma/`, `tests/`), `client/` holds the Expo app (`app/`, `components/`, `lib/`, `theme.ts`), and `docs/` holds the planning and report files. No editor configuration is committed; every check is driven from npm scripts or `npx`. The scripts used before each commit are `npx tsc --noEmit` in both `server/` and `client/`, and `npx vitest run` in `server/`. On 29 December that baseline was green: both type checks exited 0 and Vitest reported 11 files and 150 passing tests (10 for scheduling, 9 for document extraction, 8 for the direction engine, 4 for outline input chunking, 9 for multi-format export rendering, 12 for the BKT learner model and planner, 6 for photo-result normalisation, vision configuration and OCR caching, 9 for study-pack derivation, 5 for the derivation API, 9 for review presets and preference persistence, and 69 boundary, flow, guest, account, learner-plan, skip/share and permission cases, including one that asserts the tests run with AI disabled). Test files run one after another (`fileParallelism: false` in `vitest.config.ts`) because they share a single `prisma/test.db` that every file deletes and rebuilds.

## 4.2 Key technologies and why

- **TypeScript end to end.** The same zod schema library validates bodies on the server and model output inside the AI services; the client imports a hand-written `client/lib/types.ts` that mirrors the JSON responses. Types stop at the network boundary in both directions, so an API change surfaces as a compile error in either package.
- **Express 4 with a single central error handler.** Express is small enough to read in one sitting and has no opinion about folder structure, which suits a course project with fourteen route files. The cost is that async rejections are not forwarded automatically, so every handler is wrapped by `wrap()` in `server/src/middleware/error.ts`, and every failure shape is produced by one function (`errorHandler`) in the form `{ error: { code, message, details? } }`.
- **Prisma 6 with SQLite.** A single file database keeps setup and demos trivial and lets integration tests run against a real database without a server process. Prisma supplies typed relations, cascading deletes and generated migrations (twelve already committed). SQLite lacks native enums, so columns that would be enums elsewhere (`Card.type`, `Document.kind`, `KpMastery.lastErrorType`, `PlanItem.type`) are strings checked by zod at write time; the trade-off is documented in Section 3.4.
- **Stateless JWT instead of server sessions.** The API runs on one process but is called from Expo Web and native builds; a signed token (`sub` = user id, HS256, 7-day expiry) works identically in both, and every handler derives the user from `currentUserId(req)` rather than from request data. Passwords are hashed with bcryptjs at cost 10.
- **A plain `fetch` AI provider, not a vendor SDK.** `server/src/services/ai/provider.ts` posts to `${AI_BASE_URL}/chat/completions` with `response_format: { type: 'json_object' }` and a 30-second `AbortController`. DeepSeek is the configured default (`AI_MODEL=deepseek-chat`); a separate `AI_VISION_MODEL` is used for images. Swapping provider means changing two environment variables, and a missing key does not break any flow because each AI service has a deterministic fallback.
- **Local document parsing before any model call.** PDF, DOCX and PPTX files are parsed on the server (`pdfjs-dist`, `jszip`), which costs no tokens and does not depend on a vision model; only images go through the vision model or local Tesseract OCR. Uploads are held in memory (`multer.memoryStorage()`), never written to disk, and only derived text is persisted.
- **Expo Router with React Context for session.** Screens are files; the two `_layout.tsx` files and a small `AuthProvider` (`client/lib/auth.tsx`) decide whether the user sees the auth stack or the tab shell. The token is stored in `expo-secure-store` on native and `localStorage` on web behind one wrapper (`client/lib/api.ts`), so screens never touch storage directly.

## 4.3 Core functionalities

### 4.3.1 Importing material and turning it into an outline

Two endpoints share the work: `POST /api/outline/extract` turns an uploaded image or document into plain text, and `POST /api/outline` turns text (or an existing deck's stored text) into a structured outline of knowledge-point blocks together with an automatically recognised title and subject. The client (`client/app/library/new.tsx`) chains them, converts the result to Markdown, and saves it through `POST /api/documents`. The outline format is diagrammatic: each block has a `lead` and typed blocks (`head`, `p`, `table`, `cards`, `red`, `bullets`), and inline text can carry five colour tags (`<b>`, `<e>`, `<r>`, `<o>`, `<nb>`) that the client, the Word export and the PDF export all render natively.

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

outline({ text, title?, deckId?, fileName? }):   # exactly one of text | deckId
  if deckId: load deck where id = deckId AND userId = caller -> 404 if absent
  chunks = splitSourceForOutline(text)           # at most 4 chunks, 45,000 chars each
  if AI enabled:
      for each chunk: call model (90 s timeout, temperature 0.3, max_tokens 8000)
          parse with outlineSchema (title + optional subject + sections)
          normalise blocks, keep at most 40 sections in total
      merge chunks in order, dedupe headings
      title = cleanOutlineTitle(model title or deck title or file name)
      subject = recognised course code and name, or empty
  on failure or no key -> fallbackOutline():
      split text into sentences, group by 4, heading = first clause
  return { title, subject, sections, provider }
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
POST /api/attempts { deckId, answers: [{ cardId, given, usedExplanation }], skippedCardIds?: [] }:
  deck = findFirst(id = deckId, userId = caller) or 404 DECK_NOT_FOUND
  skippedOnly = skippedCardIds without a submitted answer
  cards = findMany(id in unique(answer cardIds + skippedOnly), deckId = deck.id)
  if cards.count != allCardIds.count -> 400 CARD_MISMATCH
  ensure knowledge components and kpIds for the linked outline (failure is logged, never blocks)
  now = current time
  for each answer:
      isCorrect = compareAnswer(given, card.answer)
      quality = isCorrect ? (usedExplanation ? 4 : 5) : 2
      next = scheduleReview(card, quality, now)
  transaction:
      apply BKT mastery updates and error types to linked components (4.3.9)
      increment skippedCount for components of skippedOnly cards
      if graded is empty: return null (all-skipped round, no empty attempt)
      update each card: easiness, intervalDays, repetitions, dueAt, lastReviewedAt
      create Attempt(userId, deckId, score, total, finishedAt)
      createMany Answer(attemptId, cardId, given, isCorrect, errorType)
      for each item:
          if correct: mark open WrongItem for (user, card) resolved
          else: upsert WrongItem(user, card), wrongCount + 1, lastWrongAt = now, resolved = false
  return 201 { attempt summary or null, items[] with correct, answer, explanation, nextDueAt, intervalDays, kpUpdates }

scheduleReview(state, quality, now):              # server/src/lib/srs.ts, pure
  q = clamp(round(quality), 0, 5)
  if q < 3: easiness -= 0.2; interval = 1; repetitions = 0
  else if repetitions = 0: interval = 1; repetitions = 1
  else if repetitions = 1: interval = 3; repetitions = 2
  else: interval = max(1, round(interval * easiness)); easiness += 0.1; repetitions += 1
  easiness clamped to [1.3, 2.8], rounded to 2 decimals; dueAt = now + interval days
```

Answer comparison is deliberately forgiving: `compareAnswer()` lower-cases the text, removes whitespace and strips a fixed set of Chinese and English punctuation before comparing, so `"Photosynthesis"`, `"photosynthesis."` and `"PHOTO SYNTHESIS"` all count as the same answer. The all-or-nothing transaction is what makes the next home screen agree with the result screen: a half-written round cannot happen. Skipped cards are deliberately outside that transaction's denominator: they create no answer row and no wrong item, but their components receive a `skippedCount` increment that the next plan reads as a priority retest; an all-skipped submission returns `attempt: null` and does not create a zero-score round. One current limitation is recorded here for honesty: the quiz screen does not yet send `usedExplanation`, so the quality-4 branch exists in the scheduling function and its unit tests but is not triggered by the app today; a correct answer is scored as quality 5.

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

`POST /api/solve` accepts one image up to 8 MB (`server/src/routes/solve.ts`) with an optional `mode` (`auto`, `question` or `notes`) and calls `analyzeImage()` in `server/src/services/ai/vision.ts`; `POST /api/solve/text` takes 4–8,000 characters and calls `analyzeText()` on the same normaliser, so a corrected question or OCR text can be explained again without another upload. On the client, `client/app/solve.tsx` offers cropping before upload: `ImageCropper.tsx` draws a rectangle with four draggable corners over the picked image, `cropMath.ts` clamps it to the image (at least 6% per side) and maps it to pixel bounds, and `expo-image-manipulator` crops and re-encodes the photo with the longest side at most 1,600 px; pasted screenshots on web go through the same cropper.

`normalizeSolve()` reads the reply into one of three content types. A `question` result carries up to three `hints`, up to eight `steps` as `{ title, detail }` (plain strings from older replies are wrapped with a numbered title), an `answer`, up to four `knowledge` items and `rawText`. A `multi_question` result adds a `candidates` list of at most ten labelled excerpts, and fewer than two candidates demote it to a single question. A `notes` result drops `hints`, `steps` and `answer`, keeps a short title, up to eight `summary.points` and up to `suggestedCards` passed through `sanitizeCard()` (self-test cards whose answer is too long for a blank are skipped). When an explicit `AI_VISION_MODEL` and a chat API key are configured — with optional `AI_VISION_BASE_URL` / `AI_VISION_API_KEY` so the vision model can use a different provider from the text model — the vision model is asked for this JSON with a 60-second timeout (the text model such as `deepseek-chat` is never sent an image when no vision model is set); on any error the route falls back to local Tesseract OCR, whose single worker is created once per process and reused (caching decompressed `.traineddata` files in `server/.ocr/`, unpacking bundled `.gz` packs in place and downloading from the default CDN on first use if no local pack exists) and cleans the spacing Tesseract inserts between Chinese characters, and — if a text model is configured — sends the OCR text through the same solve prompt so the result still carries an explanation (`ocrFallback: true`). Without a model the response has empty `steps` and `degraded: true`; if no text is recovered at all the endpoint returns 422 `OCR_EMPTY`. The client renders the three shapes through `SolveResultView.tsx` (layered reveal for questions, candidate picker for multiple questions, points and selectable cards for notes), and saves the selected cards either as a new deck (`POST /api/decks` with `cards`) or into an existing deck (`POST /api/decks/:id/cards`). The same module provides `extractDocumentText()` for image-based material import, which uses a transcription prompt instead of the solving prompt so notes are not rewritten into questions.

### 4.3.7 Community questions and accepted answers

`server/src/routes/community.ts` implements a small question-and-answer board scoped to the app's users. Listing returns questions with author nickname and answer counts; detail returns the question with answers ordered oldest first. Creating a question and answering require only a non-empty body within length limits. Accepting an answer is restricted to the asker (`403 NOT_QUESTION_OWNER` otherwise) and runs in one transaction: all answers on that question are set `accepted = false`, the chosen one is set `accepted = true`, and the question is marked `resolved = true`, so at most one answer is ever accepted. Deletion is limited to the question's author via `deleteMany({ id, userId })`, returning 404 when nothing matched.

### 4.3.8 Knowledge components and question tagging

The learner model starts by slicing an outline into knowledge components (KCs). `extractKnowledgePoints()` in `server/src/services/learner/kc.ts` calls the chat model with the outline title and Markdown when a key is configured and asks for `{ name, sectionHeading, summary, keywords[], prerequisites[] }` per component; the JSON is parsed with zod, names are deduplicated and trimmed to 2–18 characters, and the whole request has a 30-second timeout. Without a key, or after a model failure, `extractKcFallback()` splits the Markdown by section headings, takes a short name and keyword list from each section, and returns `provider: "fallback"`; a failed extraction never blocks practice or submission.

`ensureKpsForDocument()` is the idempotent entry point. It creates the component rows only when the document has none, then tags any cards of the outline's deck whose `kpIds` is `"[]"` by `matchCardToKps()`: a card whose prompt contains a keyword or section heading is linked to that component, and a card that matches nothing is assigned to a component in round-robin order so every card still contributes to the profile. It is called when a practice is created or reused, when a submission finds untagged cards and when a plan is generated; a missing table or failed model call is logged and the rest of the request proceeds. `GET /library/focus` reads the resulting rows to build the profile (`overallMastery`, four level counts and up to six weak components).

### 4.3.9 Bayesian Knowledge Tracing at submission

`applyAttemptKpUpdates()` in `server/src/services/learner/engine.ts` runs inside the same Prisma transaction as the attempt. For each graded answer and each linked component it:

1. reads the previous `KpMastery` row (creating the defaults in memory when absent);
2. computes the BKT posterior — `P(L | correct) = P(L)(1−slip) / (P(L)(1−slip) + (1−P(L))·guess)` and the analogous wrong-answer posterior — and, only for a correct answer, adds the learning gain `P' + (1−P')·0.22`;
3. classifies a wrong answer as `memory_decay` when the learner had two or more consecutive correct answers and at least three days have passed, `careless` when those consecutive answers were recent, and `concept_gap` otherwise;
4. increments `attempts`, `correct` and `consecutiveCorrect`, stores the last error type and time, and advances a component-level `nextReviewAt` through the same SM-2 function used for cards;
5. upserts the row and returns `{ kpId, before, after, delta, masteryScore, level }` for the response.

The pure functions `updateMastery()`, `paramsForCard()`, `classifyError()` and `assessMastery()` in `bkt.ts` are unit-tested without a database. Parameters are prior 0.25, learn 0.22 and slip 0.10; the guess probability is `1 / optionCount` clamped to 0.10–0.30 for multiple choice and 0.05 for fill-in-the-blank. A component is `untested` with no attempts, `mastered` after at least three attempts at `P ≥ 0.95`, `weak` below `P < 0.5`, and `consolidating` otherwise. The model never supplies these numbers: it may only name components, tag questions and suggest error labels in prompts, while the probability arithmetic is deterministic code covered by 12 unit tests.

### 4.3.10 Personalised study plan

`server/src/services/learner/planner.ts` contains `buildStudyPlan()`, a pure function that receives the user's components with their BKT probability, attempts, last error type, `nextReviewAt`, prerequisites and `skippedCount`, plus a daily minute budget and horizon. It returns a list of tasks with a day index, type (`diagnose`, `relearn`, `practice`, `review`), deterministic reason text, estimated minutes, target mastery and sort order. The scheduler enforces three constraints: the sum of a day's `estMinutes` never exceeds `dailyMinutes`; a prerequisite component must have been studied or mastered before a dependent component is scheduled; and one component receives at most one task per day. Priorities put skipped components first (230), then due reviews (`200 + 10 × overdueDays`), weak/relearn tasks (`150 + (1−P) × 40`), practice (`110 + (1−P) × 40`) and first-time diagnosis (80). A component at `P ≥ 0.95` that is not due is not scheduled; a diagnosis-only component is revisited the next day; and an existing plan's skip marks are re-ranked into priority retests when the plan is reloaded.

`GET /api/plan` calls `getOrCreatePlanForUser()`: if a plan exists and no component has an unconsumed `skippedCount`, the latest plan is returned; otherwise `createPlanForUser()` extracts any missing components, calls `buildStudyPlan()` and stores the plan and its items in one nested Prisma create. `POST /api/plan/generate` always rebuilds with the supplied `dailyMinutes` (15–180), `days` (1–14) and optional `targetDate`. `POST /api/plan/items/:itemId/skip` moves one item to the next day and returns the serialised plan; an item skipped on the final day is placed on an extra trailing day rather than dropped. Clients can then pass the item's component id to `GET /api/decks/:id?kpId=` or `POST /api/documents/:id/practice` to practise only that component.

### 4.3.11 Accounts, guest mode and plan cleanup

Registration in `server/src/routes/auth.ts` still accepts an e-mail and a password; the nickname defaults to the e-mail local part and can be changed later. The server allocates a random 8-digit `account` and retries on collision (at most 10 attempts), stores the bcrypt hash and returns `{ token, user }`, but the register screen shows the allocated account on a success page and does not sign the user in automatically. Sign-in accepts the numeric account or, for legacy accounts, the e-mail; an existing row without an account receives one lazily on sign-in or `/auth/me`. Guest mode creates a throwaway account with a random e-mail in `@guest.polaris.local`, a hashed random password and a 7-day JWT; `DELETE /api/auth/account` then removes the account and every cascade-linked row. Because `StudyPlan` has no foreign key to `User`, the delete handler explicitly removes that user's plans first; the same cleanup runs in `scripts/seed-demo.ts` before it recreates the demonstration account, and a boundary test asserts that no plan remains after deletion. Without it, restoring the demo would leave an old empty plan that `GET /api/plan` would return instead of generating a new one.

### 4.3.12 Skipping, deferral and sharing

The quiz screen sends `skippedCardIds` with the round; the attempt route excludes those cards from grading and the wrong-answer list, increments `skippedCount` on their components, and returns no attempt when every card was skipped. `POST /api/review/skip` changes a due card's `dueAt` to 00:01 the next day and restores the previous time when `restoreDueAt` is supplied; the review queue and home screen both read the same field. Plan items use `dayIndex` in the same way. Sharing a question from the quiz or review screen calls `shareCardToCommunity()` (`client/lib/shareCard.ts`): it creates a community question titled `【题目讨论】…`, includes the prompt and options but omits the answer, and the community detail screen reveals the reference answer only behind a collapsed control; list responses strip the answer-bearing body so it cannot be read from the preview.

### 4.3.13 Document export

`server/src/services/export.ts` renders the stored Markdown in four formats behind `GET /api/documents/:id/export?format=md|txt|docx|pdf`. Markdown is returned verbatim; plain text strips heading, quote and list markers and adds a UTF-8 BOM; `.docx` is a valid OOXML package built with JSZip (heading styles, table elements, cell shading for the diagrammatic outline) without adding a dependency; `.pdf` is written as PDF 1.4 with the built-in `STSong-Light` / `UniGB-UCS2-H` font and a ToUnicode map, with line wrapping and pagination implemented in the service. The same parser handles the old list-style outlines and the newer table/cards/colour-tag blocks, and the route sets the correct MIME type and an RFC 5987 `filename*` for Chinese titles.


### 4.3.14 Study pack: five derived forms and how they are cleaned

`POST /api/documents/:id/derive` (`server/src/routes/documents.ts`) takes a `type` from `mindmap`, `compare`, `cheatsheet`, `podcast` and `video`, checks that the outline belongs to the caller (404 otherwise), and delegates to `generateDerived()` in `server/src/services/derive.ts`. The title is `source title · 思维导图` (or the English label when the caller's locale is `en`) and the document is stored in the same subject folder with `kind` set to the derived type and `deckId` left empty. A second request without `force` returns the existing row with `reused: true`; `force: true` regenerates the content in place, and the suffix builder strips any existing suffix first so repeated generation does not stack it.

Each form has a prompt, a normaliser and a no-key fallback. The mind-map normaliser strips code fences and small talk, keeps two-space indentation and truncates long lines; the fallback builds first-level branches from the outline headings and bullet points. The comparison table normaliser drops the source header and separator rows, forces four columns (concept, contrast, confusion point, example) and keeps the pitfall list; the fallback writes a legal four-column Markdown table from the outline's own table. The cheat sheet normaliser removes a duplicated top heading, adds the standard title and keeps term tables. The podcast form produces a transcript with host and lecturer lines, and the explainer video produces one H2 page per slide with bullets and narration; its fallback splits the outline by H2. Derived documents are excluded from `GET /library/focus` and from knowledge-component extraction, so the learner profile continues to count only source outlines.

`server/src/services/reviewPresets.ts` builds the three plans returned by `GET /library/focus`. `buildReviewPresets()` receives the direction entries, the derived documents and `dailyMinutes`, and returns `balanced`, `light` and `intensive`, each with a labelled step list; the quiz step's count grows with the daily budget, derived documents are matched to steps by their title suffix (`targetDocId`), and exactly one plan is flagged `recommended` from wrong-answer count and recent accuracy. The four recall switches (`reviewMindmapRecall`, `reviewCompareMask`, `reviewCheatsheetMask`, `reviewPodcastPause`) and the chosen preset, review modes and daily minutes are columns on `User` written through `PATCH /api/auth/profile`, so they follow the account. On the client `StudyPackPanel.tsx` lists and opens the five forms on the document detail screen, and `ReviewPlanCard.tsx` with `ReviewSession.tsx` chains the steps (quiz, mind-map recall, masked comparison, cheat sheet hiding bold terms, podcast pause, Feynman self-rating); none of these screens changes BKT estimates except through a graded answer.

### 4.3.15 Bilingual interface and in-place translation

The client dictionary uses the Chinese source string as the key: `t()` in `client/lib/i18n.ts` looks the string up in `en.ts` (assembled from `en.part1.ts` and `en.part2.ts`, 841 lines together) and returns the key unchanged when no entry exists, so an untranslated string still reads as Chinese rather than breaking. The language is detected from the system locale on first launch, persisted in SecureStore or `localStorage`, and applied by `I18nProvider.tsx`, which remounts the root stack on switch so screens re-render with the new language; `LanguageToggle.tsx` sits on the sign-in screen and in settings. Changing the language also sends `preferredLanguage` to `PATCH /api/auth/profile` so signed-in responses agree with the interface.

On the server, `titleL10n.ts` caches a translated title in `titleZh` / `titleEn` and chooses the title for the caller's `preferredLanguage` in library, plan and deck listings; `communityL10n.ts` localises question and answer text the same way; `deckL10n.ts` and the translate routes implement the in-place switch. `POST /api/documents/:id/translate` with `target: 'zh' | 'en'` returns the document unchanged when it is already in the target language; otherwise it translates title and body, stores the previous version in `altLanguage` / `altTitle` / `altContent` and swaps them, so calling it again switches back without creating a second outline. `POST /api/decks/:id/translate` does the same for a deck title and every card (`altPrompt`, `altOptions`, `altAnswer`, `altExplanation`), and `ai/locale.ts` passes the target language into generation prompts so questions are written in the language the student is studying in. Without a model the route returns the existing text rather than writing an empty translation.

### 4.3.16 Account-bound personalisation

`uiPrefs` is a single JSON column on `User` validated by zod as an object and capped at 50,000 serialised characters (400 `UI_PREFS_TOO_LARGE`), returned by `/auth/me`, `/auth/login` and `PATCH /auth/profile`. The client wraps it in `CustomizationProvider.tsx`: `customization.ts` holds the defaults and sanitiser for the avatar choice, folder icons keyed by subject, deck icons keyed by deck id and pinned document ids, and `PersonalizeSheet.tsx` opens on long-press to edit them. `FolderIconPicker.tsx` and `DeckIcon.tsx` render the chosen icon from `folderIcons.ts`, while `PATCH /decks/:id` lets a deck be renamed in place. Because the object travels with the account, the same student sees the same icons and pins on another device after sign-in.

## 4.4 Important code components

Table 4.1 lists the files that carry rules or shared behaviour, with line counts (`wc -l`, taken from the tree on 29 December 2026); helper files under 50 lines are grouped with the component they serve. Screens are covered in Section 3.2 and are not repeated here.

### Table 4.1 — Key server components

| File | Lines | Responsibility |
|---|---|---|
| `server/src/index.ts` | 55 | `createApp()`: middleware order, health check, mounts 14 routers, `notFound` and `errorHandler` |
| `server/src/env.ts` | 30 | Reads `PORT`, `JWT_SECRET`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` and explicit `AI_VISION_MODEL` (plus optional `AI_VISION_BASE_URL` / `AI_VISION_API_KEY`); computes `ai.enabled` |
| `server/src/db.ts` | 10 | Single `PrismaClient` instance, kept on `globalThis` in development |
| `server/src/middleware/auth.ts` | 35 | `signToken()` (7-day JWT), `requireAuth()`, `currentUserId()` |
| `server/src/middleware/error.ts` | 64 | `ApiError`, `wrap()`, mapping of `ApiError`, `MulterError`, `ZodError` and unknown errors to one JSON shape |
| `server/src/lib/srs.ts` | 74 | Pure scheduling: `qualityFromAnswer()`, `scheduleReview()`, `isDue()`, easiness bounds |
| `server/src/routes/auth.ts` | 280 | Register (allocates the 8-digit account), login by account/e-mail, guest mode, `/me`, nickname change, password change, account deletion with plan cleanup |
| `server/src/routes/decks.ts` | 308 | Deck list/create/detail/delete, add questions, deck creation from pre-built cards, adding selected cards to an existing deck, optional `kpId` filter, response mappers `deckToJson()`/`cardToJson()` |
| `server/src/routes/outline.ts` | 107 | Upload filter and 20 MB limit, `POST /extract`, `POST /` outline generation |
| `server/src/routes/documents.ts` | 462 | Outline CRUD, Markdown-to-text conversion, `POST /:id/practice` one-deck-per-outline rule and component extraction |
| `server/src/routes/cards.ts` | 61 | Manual correction and deletion of an individual card |
| `server/src/routes/attempts.ts` | 199 | Round grading, `compareAnswer()`, skipped cards, transactional attempt/answer/wrong-item/BKT update |
| `server/src/routes/library.ts` | 455 | Grouped library, `toEntry()` accuracy and mastery, `planFor()`, weak-point and section extraction, profile assembly |
| `server/src/routes/review.ts` | 82 | Cross-deck due queue ordered by `dueAt`, optional deck filter, deferral (`POST /skip`) |
| `server/src/routes/wrongItems.ts` | 114 | Wrong-answer list, resolve one, resolve all |
| `server/src/routes/community.ts` | 226 | Questions, answers, accept transaction, owner-only delete |
| `server/src/routes/search.ts` | 25 | Query validation (2–200 characters) and call to `searchMaterials()` |
| `server/src/routes/solve.ts` | 54 | Image-only 8 MB upload with `mode` calling `analyzeImage()`; `POST /text` calls `analyzeText()` on 4–8,000 characters |
| `server/src/routes/stats.ts` | 74 | Totals, 7-day daily series built in local time |
| `server/src/routes/plan.ts` | 86 | Plan read/generate, daily budget and item skip |
| `server/src/services/ai/provider.ts` | 92 | Card generation: retry loop, timeout, JSON extraction, fallback switch |
| `server/src/services/ai/types.ts` | 46 | `draftCardSchema`, `aiResponseSchema`, `sanitizeCard()` |
| `server/src/services/ai/fallback.ts` | 117 | Deterministic card generator used without a key or after model failure |
| `server/src/services/ai/prompts.ts` | 314 | System and user prompts for cards, solve (question and notes modes), outline and search |
| `server/src/services/ai/outline.ts` | 251 | Outline generation, 45,000-character chunking and sentence-grouping fallback |
| `server/src/services/ai/search.ts` | 319 | Retrieval, scoring, snippets, answer grounding and citation filter |
| `server/src/services/ai/vision.ts` | 388 | `resolveVisionConfig()` gating vision calls to explicit `AI_VISION_MODEL`, vision or text model call by mode, `normalizeSolve()` shaping, `prepareLanguageCache()` + Tesseract OCR worker with `.ocr` cache, OCR-then-text fallback, 422 codes |
| `server/src/services/doc/read.ts` | 141 | `detectDocKind()`, PDF via pdfjs, DOCX/PPTX via JSZip, readable 422 errors |
| `server/src/services/learner/bkt.ts` | 113 | Pure BKT update, parameters, level assessment and error classification |
| `server/src/services/learner/kc.ts` | 380 | Component extraction (model/fallback), card tagging, lazy ensure helpers |
| `server/src/services/learner/planner.ts` | 244 | Deterministic plan scheduler with daily budget, prerequisite and skip rules |
| `server/src/services/learner/engine.ts` | 518 | Transactional attempt→BKT updates, profile builder, plan create/load |
| `server/src/services/export.ts` | 859 | Markdown / text / DOCX / PDF rendering of outlines and search results |
| `server/src/services/outlineDoc.ts` | 332 | Parse/serialise the diagrammatic outline Markdown and its colour tags |
| `server/src/services/derive.ts` | 568 | Five study-pack forms: prompts, per-form normalisers, no-key fallbacks, stable title suffix |
| `server/src/services/reviewPresets.ts` | 322 | `buildReviewPresets()`: three preset plans, budget scaling, recommended choice, derived-document matching |
| `server/src/services/titleL10n.ts` | 200 | Translated-title cache (`titleZh` / `titleEn`) and locale-aware title lookup |
| `server/src/services/deckL10n.ts` | 206 | In-place deck translation with `alt*` cache and switch-back |
| `server/src/services/communityL10n.ts` | 173 | Locale-aware question and answer text |
| `server/src/services/ai/locale.ts` | 13 | Target-language helper passed into generation prompts |

### Table 4.2 — Key client components

| File | Lines | Responsibility |
|---|---|---|
| `client/lib/api.ts` | 245 | Base URL, token storage (SecureStore / `localStorage`), `request()` with unified error messages, `uploadRequest()`, `api.raw` and `api.get/post/patch/del/upload` |
| `client/lib/auth.tsx` | 97 | `AuthProvider`: restore token on start via `/auth/me`, `signIn`, `signUp`, `signInAsGuest`, `signOut`, `refreshUser` |
| `client/lib/doc.ts` | 178 | Outline/search Markdown conversion and four-format export (web download, native `Share`) |
| `client/lib/outlineDoc.ts` | 221 | Client-side parser/renderer for the diagrammatic outline format and inline colour tags |
| `client/lib/shareCard.ts` | 64 | One-tap share of a question to the community, with answer hidden from the preview |
| `client/lib/lastResult.ts` | 13 | Hands the round result from the quiz screen to the result screen without a second request |
| `client/lib/types.ts` | 309 | TypeScript shapes of API payloads used across screens |
| `client/components/ui.tsx` | 696 | `Screen`, `PageHeader`, `Button`, `Field`, `CardBox`, `Empty`, `Loading`, `ErrorText`, `Avatar`, `TopActions` |
| `client/components/MarkdownBlocks.tsx` | 319 | Renders the diagrammatic outline blocks (lead, head, paragraph, table, cards, red box) |
| `client/components/FolderIcon.tsx` | 499 | Shared subject-folder icon |
| `client/components/SolveResultView.tsx` | 748 | Renders a solve result by content type: layered hints, steps and answer for questions, candidate picker for multiple questions, points and selectable self-test cards for notes |
| `client/components/ImageCropper.tsx` | 294 | Four-corner drag crop over the chosen photo before upload, with confirm and full-image actions |
| `client/lib/cropMath.ts` | 70 | Pure crop geometry: move and resize by corner, 6% minimum side, pixel crop mapping, upload downscaling bound |
| `client/theme.ts` | 54 | Colour, spacing, radius and font-size tokens; no screen hard-codes values |
| `client/lib/i18n.ts` | 88 | `t()` lookup with Chinese source strings as keys, language detection, persistence and `applyLang()` |
| `client/lib/en.ts` | 4 | English dictionary assembled from `en.part1.ts` (382) and `en.part2.ts` (459) |
| `client/components/I18nProvider.tsx` | 69 | Language context; remounts the root stack on switch and syncs `preferredLanguage` |
| `client/lib/customization.ts` | 171 | `uiPrefs` defaults, types and sanitiser for avatar, icons and pins |
| `client/components/CustomizationProvider.tsx` | 255 | Loads and persists `uiPrefs` through `PATCH /auth/profile` |
| `client/components/PersonalizeSheet.tsx` | 547 | Long-press sheet for avatar, folder and deck icons and pinned documents |
| `client/components/StudyPackPanel.tsx` | 302 | Lists the five derived forms on document detail and triggers generation or reuse |
| `client/components/ReviewPlanCard.tsx` | 472 | Three preset plan cards with steps and a start action |
| `client/components/ReviewSession.tsx` | 521 | Chains preset steps (quiz, mind-map recall, masked comparison, podcast pause, Feynman self-rating) |
| `client/components/MindMapView.tsx` | 287 | Vertical mind-map outline with collapse-to-recall |
| `client/components/PodcastPlayer.tsx` | 293 | Two-voice script player with pause on host questions and a draggable progress bar that seeks playback |
| `client/components/VideoOverviewPlayer.tsx` | 244 | Slide-by-slide explainer view |
| `client/lib/mindmapSvg.ts` | 245 | Pure mind-map parser and SVG layout used by the web view and vector export, plus collapsed-tree data for the native view |
| `client/lib/folderIcons.ts` | 63 | Six warm folder-icon styles and the locally persisted per-subject icon preference |
| `client/components/FolderIconPicker.tsx` | 147 | Modal that picks a folder-icon style after a long press |
| `client/components/LanguageToggle.tsx` | 55 | Settings-screen segment that switches between Chinese and English |
| `client/components/DeckIcon.tsx` | 51 | Deck icon rendered from the stored `DeckIconStyle` and palette id |

Two implementation patterns repeat across the client and are worth naming. Every screen that fetches data keeps three explicit states — loading, error text, and content (often with an `Empty` branch) — using the shared components, so a failed request never leaves a blank page. The home screen and tabs use `useFocusEffect` rather than `useEffect` so returning from a practice round or an outline refreshes due counts and direction without a manual reload.

---

## 写作说明（给组内看，不进报告）

- 核对基线（2026-12-29）：`server/package.json`、`client/package.json`、`client/app.json`；`server/src/index.ts`、`env.ts`、`db.ts`、`middleware/auth.ts`、`middleware/error.ts`、`lib/srs.ts`、全部 14 个路由文件、`services/ai/`（provider、types、fallback、prompts、outline、search、vision）、`services/doc/read.ts`、`services/export.ts`、`services/outlineDoc.ts`、`services/learner/`（bkt、engine、kc、planner）；`client/lib/api.ts`、`auth.tsx`、`doc.ts`、`outlineDoc.ts`、`shareCard.ts`、`lastResult.ts`、`components/ui.tsx`、`components/MarkdownBlocks.tsx`、`components/FolderIcon.tsx`、`theme.ts`、`app/(tabs)/index.tsx`、`app/quiz/[deckId]/index.tsx`、`result.tsx`、`app/library/new.tsx`；12-29 新增核对 `services/derive.ts`、`reviewPresets.ts`、`titleL10n.ts`、`deckL10n.ts`、`communityL10n.ts`、`lib/i18n.ts`、`lib/en.part1-2.ts`、`lib/customization.ts`、`components/StudyPackPanel.tsx`、`ReviewPlanCard.tsx`、`ReviewSession.tsx`、`MindMapView.tsx`、`PodcastPlayer.tsx`、`VideoOverviewPlayer.tsx`、`PersonalizeSheet.tsx`。运行环境版本为当机实测（Node 22.23.4 / npm 10.9.9）；Vitest 解析版本 2.1.9。
- 表 4.1/4.2 于 2026-12-29 按当前源码重算（不含测试），当日 21:00 按 `48e4af7`（个人信息 / 设置页润色、背景图、头像同步、播客进度拖动）再校一次：`ui.tsx` 693 → 696、`PodcastPlayer.tsx` 253 → 293、`en.part2.ts` 442 → 459，并补入漏列的 5 个 ≥50 行客户端文件（`mindmapSvg.ts`、`folderIcons.ts`、`FolderIconPicker.tsx`、`LanguageToggle.tsx`、`DeckIcon.tsx`），两表 66 → 71 行；同次把 5 个无结尾换行的文件行数统一为 `wc -l` 口径（`MarkdownBlocks` 320 → 319、`FolderIcon` 500 → 499、`SolveResultView` 749 → 748、`ImageCropper` 295 → 294、`theme.ts` 55 → 54）；`AuthBackdrop.tsx`（19 行）等不足 50 行的辅助文件按规则并入所服务组件不单列。此前重算：原 48 行中 30 行行数有变（最多 `tabs/index.tsx` 之外的大文件如 `prompts.ts` 148 → 314、`library.ts` 339 → 455、`ui.tsx` 323 → 693、`FolderIcon.tsx` 46 → 500），并补入 12-29 新增的 6 个服务端文件与 12 个客户端文件，两表共 66 行；若后续改动代码，定稿前再重算。
- 4.3.3 已如实写明客户端暂未传 `usedExplanation`（quality=4 分支目前只被单测覆盖）；若提交前补上该参数，需同步改这一句和第 5 节测试说明。
- 4.3.1 的伪代码块和 4.3.4 的分支表可直接排版；若需要流程图，建议用 draw.io 画一张「材料 → 提纲 → 卡组 → 练习 → 方向」总图替换 4.3.1 的代码块，编号 4.1。
- 未写任何未实测内容：性能（P95、冷启动）、可用性测试、APK 与真机表现仍留第 6 节；如后续测了，只回填第 6 节，不动本节。
- 术语沿用 01–03：outline、deck、practice round（不写 attempt，除非指表名/字段）、direction engine、mastery、wrong answer、due、section；`documents` 只作表名，产品对象一律写 outline（或 document，仅指存储记录时）。
- 本节自检：`server` 下 `npx tsc --noEmit` 退出 0、`npx vitest run` 11 文件 150 例全过（测试 setup 强制关闭 AI，不联网，文件串行）；`client` 下 `npx tsc --noEmit` 退出 0。用例数演进：34/3 文件（12-24 前）→ 62/4（12-24 补主链路/方向/社区）→ 65（12-25 早加游客 3 例）→ 67（12-25 午加超长材料 2 例）→ 76/5（12-25 下午加多格式导出）→ 79（12-25 加图解提纲分段）→ 119/7（12-25 晚加学习者测试 12 例、导出与提纲测试增至 9/4 例、`boundary.test.ts` 增至 67 例）→ 124/8（12-27 加 `vision.test.ts` 3 例、`boundary.test.ts` 增至 69 例）；端点 39 → 43（新增 `/plan` 3 个端点与 `POST /review/skip` 1 个）→ 45（新增 `POST /decks/:id/cards` 与 `POST /solve/text`）→ 49（12-29 新增 `POST /documents/:id/derive`、`POST /documents/:id/translate`、`POST /decks/:id/translate`、`PATCH /decks/:id`）；12-28 晚 `vision.test.ts` 补视觉配置解析与 OCR 缓存 3 例后 124 → 127；12-29 加 `derive.test.ts` 9、`derive-api.test.ts` 5、`review-presets.test.ts` 9 后 127 → 150（11 文件）。
