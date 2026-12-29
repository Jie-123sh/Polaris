# 3. System Design

> C1 初稿 ｜ 2026-12-18 ｜ 目标长度：4–5 页 ｜ 英式拼写 ｜ 报告语言：英语

This section describes how Polaris is put together: the three-tier architecture and how a request travels through it (3.1), the screen inventory and navigation (3.2), the visual system and the layout decisions behind it (3.3), and the database schema with the relations, indexes and cascade rules that follow from it (3.4). Every statement below was checked against the source tree on 26 December 2026: `server/src/index.ts`, `server/prisma/schema.prisma`, `client/app/` (22 screens and 2 layouts), `client/components/ui.tsx` and `client/theme.ts`.

## 3.1 Overall system architecture

Polaris has three tiers and one optional external service. The Expo client is a thin presentation layer: it holds no scheduling logic and no mastery arithmetic. The Express API owns all rules, scoping and validation. SQLite, through Prisma, is the only store. The AI provider is called from the API only and is never required for the flow to complete.

### Figure 3.1 — System architecture (draft for redraw)

```
┌─────────────────────────────────────────────┐
│  Expo App (React Native 0.81, Expo SDK 54)  │
│  expo-router · TypeScript strict            │
│  client/app/   22 screens + 2 layouts       │
│  client/lib/   api.ts · auth.tsx · doc.ts   │
│  client/theme.ts + components/ui.tsx        │
└──────────────────────┬──────────────────────┘
                       │ HTTPS would replace this
                       │ HTTP/JSON, Authorization: Bearer <JWT>
┌──────────────────────▼──────────────────────┐
│  Express 4 API (TypeScript strict)           │
│  server/src/index.ts                         │
│  middleware/  requireAuth · ApiError         │
│  routes/      14 files, 49 endpoints         │
│  lib/         srs.ts (SM-2, pure)            │
│  services/    ai/ (provider, outline,        │
│               vision, search, fallback)      │
│               doc/ (PDF/DOCX/PPTX extraction)│
│               learner/ (kc, bkt, planner,    │
│               engine — deterministic except  │
│               the optional KC extraction)    │
└───────┬──────────────────────────┬───────────┘
        │ Prisma Client            │ fetch, only when the user
        │ (single process)         │ triggers generate/solve/search
┌───────▼──────────────┐   ┌───────▼─────────────────────┐
│ SQLite, 13 tables    │   │ OpenAI-compatible endpoint  │
│ server/prisma/       │   │ (DeepSeek by default)       │
│ schema.prisma        │   │ when unconfigured:          │
│ 12 migrations        │   │ rule-based fallback         │
└──────────────────────┘   └─────────────────────────────┘
```

`createApp()` in `server/src/index.ts` makes the middleware order explicit:

1. `cors()` and `express.json({ limit: '1mb' })` run first, so every route receives parsed JSON and a size-capped body.
2. `GET /api/health` is registered before any router and needs no token; it reports `{ ok, aiEnabled, time }`, where `aiEnabled` is true only when both `AI_API_KEY` and `AI_BASE_URL` are set (`server/src/env.ts`).
3. Fourteen routers are mounted under `/api/auth`, `/api/decks`, `/api/outline`, `/api/cards`, `/api/attempts`, `/api/review`, `/api/solve`, `/api/wrong-items`, `/api/community`, `/api/search`, `/api/documents`, `/api/library`, `/api/plan` and `/api/stats`.
4. Every router except `auth` and `health` applies `requireAuth`, which parses `Authorization: Bearer <token>`, verifies the JWT (HS256, 7-day expiry, `sub` = user id) and rejects a missing or invalid token with 401 `UNAUTHORIZED` / `INVALID_TOKEN`. Handlers read the caller through `currentUserId(req)`; no handler reads a user id from the request body or query.
5. Routers declare zod schemas for bodies and queries. A `ZodError` is mapped by the central `errorHandler` to 400 `VALIDATION_ERROR` with the first message and a `details` list. Known domain failures are raised as `ApiError(status, code, message)`; `MulterError` maps to 413 `FILE_TOO_LARGE` or 400 `UPLOAD_REJECTED`; anything else is logged and returned as a generic 500 `INTERNAL_ERROR` with no stack trace.
6. `notFound` answers unknown paths with 404 `NOT_FOUND` in the same `{ error: { code, message } }` shape, so the client has one error shape to render.

Async handlers are wrapped by `wrap()` in `middleware/error.ts` because Express 4 does not forward rejected promises to the error middleware on its own.

### Table 3.1 — Responsibilities by layer

| Layer | Location | Owns | Does not own |
|---|---|---|---|
| Screens | `client/app/` | Layout, local form state, calling the API, rendering loading / error / empty states | Business rules; scoring; mastery |
| Client services | `client/lib/` | `api.ts` (base URL, token storage, fetch wrapper, 401 handling), `auth.tsx` (session context), `doc.ts` (Markdown export), `lastResult.ts` (result hand-off), `types.ts` | Any decision about what to study |
| Client UI kit | `client/components/ui.tsx`, `client/theme.ts` | Shared components and design tokens | Screen-specific layout |
| API routes | `server/src/routes/` | Validation, ownership checks, transactions, response shape | Rendering |
| Scheduling | `server/src/lib/srs.ts` | Quality-to-interval update as a pure function | Persistence |
| Direction | `server/src/routes/library.ts` (`planFor`, `toEntry`) | Deterministic priority, reason text, mastery arithmetic | Calling the model |
| Learner model | `server/src/services/learner/` (`kc.ts`, `bkt.ts`, `planner.ts`, `engine.ts`) | Knowledge-component extraction and tagging, BKT mastery/error-type updates, plan scheduling and serialisation | Deciding the user's content; grading answers |
| AI services | `server/src/services/ai/` | Provider call, JSON validation, prompt assembly, fallback | Deciding whether the user needs revision |
| Document extraction | `server/src/services/doc/read.ts` | Local text extraction from PDF, DOCX and PPTX | Persisting uploads |
| Data | `server/prisma/schema.prisma` | Tables, relations, indexes, cascades | — |

Three architectural decisions follow from the product goal and are worth stating before the details:

- **The direction is computed, not generated.** The seven priority rules live in `planFor()` as ordinary branches over the caller's own rows (`dueCards`, `wrongCount`, latest-three-round accuracy, last practice time). No model call is made on the home screen. This keeps the answer reproducible, testable and free of latency, and lets the report argue each rule in Table 2.1.
- **An outline owns at most one deck.** `Document.deckId` is nullable and unique in practice because `POST /api/documents/:id/practice` reuses the bound deck whenever it already holds cards. Practice history therefore aggregates per outline rather than scattering across decks regenerated on each tap.
- **The AI provider is a replaceable dependency behind a boundary.** `services/ai/provider.ts` speaks the OpenAI-compatible chat-completions protocol; `outline.ts`, `vision.ts` and `search.ts` assemble prompts, validate the JSON with zod and fall back to `fallback.ts` (rule-based sentence splitting) or `provider: "fallback"` search hits when no key is configured or a call fails. The rule that no route may crash because the model is unavailable is enforced by the automated suites running without a key (NFR-04).
- **Mastery is inferred, not asserted by the model.** The model may name knowledge components and tag questions, but the probability that a student knows a component is updated by ordinary Bayesian Knowledge Tracing arithmetic in `bkt.ts`, and the plan is produced by a deterministic scheduler in `planner.ts`. Both are pure functions with unit tests; the model never decides whether a component is mastered or when it should be reviewed.

## 3.2 App structure

The client uses Expo Router, so the file tree under `client/app/` is the navigation graph. There are 22 screen files and 2 layout files (`_layout.tsx`), plus shared component modules under `components/` (UI primitives in `ui.tsx`, the outline renderer, study-pack and review-plan views, and the i18n and personalisation providers) and a theme module (`theme.ts`).

### Figure 3.2 — Navigation map (draft for redraw)

```
Root Stack (app/_layout.tsx)
├── AuthGate: no session → /login ; session on (auth) → /(tabs)
├── (auth)
│   ├── login
│   └── register
├── (tabs)  ← bottom tab bar, 5 tabs
│   ├── index      Home: today's direction
│   ├── outline    My library, grouped by subject
│   ├── practice   Practise: deck list, links to photo solve
│   ├── wrong      Wrong-answer list
│   └── community  Question list
└── pushed screens (header shown, back button)
    ├── library/new          new outline (paste, pick file, take photo)
    ├── library/folder       subject folder: its outlines and import button
    ├── documents/index      saved outlines and search results
    ├── documents/[id]       document detail (practise, move subject, export, delete)
    ├── deck/new             new deck from pasted notes
    ├── deck/[id]            deck detail (edit / delete cards)
    ├── quiz/[deckId]/index  practice round
    ├── quiz/[deckId]/result round result
    ├── review               due cards across all decks
    ├── solve                photo solve
    ├── search               search own material
    ├── profile              profile and seven-day statistics
    ├── settings             nickname, password, wrong items, account, sign out
    ├── community/new        post a question
    └── community/[id]       question detail and answers
```

Session gating is handled in `client/app/_layout.tsx`. `AuthProvider` (`client/lib/auth.tsx`) loads the stored token at launch and exchanges it for `GET /auth/me`; while `ready` is false the gate holds still, then redirects a signed-out visitor to `/login` and a signed-in user who is still in `(auth)` to the home tab. Tokens are stored in `expo-secure-store` on iOS and Android and fall back to `localStorage` on web, because SecureStore has no web implementation. `api.ts` clears the token and lets the screen redirect on a 401.

### Table 3.2 — Screen inventory

| # | Screen | Route | Group | Primary purpose | Main API calls |
|---|---|---|---|---|---|
| 1 | Sign in | `(auth)/login` | Auth | 8-digit account (or legacy e-mail) and password sign-in, or a guest option that skips registration; redirects to home | `POST /auth/login`, `POST /auth/guest` |
| 2 | Register | `(auth)/register` | Auth | Create an account (e-mail, password); the success screen shows the allocated 8-digit account and hands over to sign-in | `POST /auth/register` |
| 3 | Home | `(tabs)/index` | Tab | Today's direction, today's personalised plan, learner profile, search entry, three quick actions and deck list | `GET /library/focus`, `GET /plan`, `GET /stats`, `GET /decks` |
| 4 | My library | `(tabs)/outline` | Tab | Subject folders; each folder opens its outlines with due count, accuracy and mastery bar | `GET /library` |
| 5 | Wrong answers | `(tabs)/wrong` | Tab | Unresolved wrong answers with count, mark resolved, filter by deck | `GET /wrong-items`, `POST /wrong-items/:id/resolve` |
| 6 | Community | `(tabs)/community` | Tab | Question list with filters all / unsolved / mine and keyword search | `GET /community/questions` |
| 7 | New outline | `library/new` | Library | Paste material, import a file or photo, optionally structure into an outline | `POST /outline`, `POST /documents`, `POST /outline/extract` |
| 8 | My documents | `documents/index` | Library | Saved outlines and search results | `GET /documents` |
| 9 | Document detail | `documents/[id]` | Library | Edit subject, generate or open the deck, build or open the five study-pack forms (mind map, comparison table, cheat sheet, podcast script, explainer slides), translate the outline in place, export as Markdown, Word, PDF or plain text, delete | `GET /documents/:id`, `GET /documents/:id/export`, `PATCH`, `DELETE`, `POST /documents/:id/practice`, `POST /documents/:id/derive`, `POST /documents/:id/translate` |
| 10 | New deck | `deck/new` | Practice | Build a deck from pasted notes | `POST /outline`, `POST /decks` |
| 11 | Deck detail | `deck/[id]` | Practice | Inspect, edit or delete cards; rename the deck; translate it in place; regenerate more | `GET /decks/:id`, `PATCH /decks/:id`, `POST /decks/:id/translate`, `POST /decks/:id/generate`, `PATCH/DELETE /cards/:id` |
| 12 | Practice round | `quiz/[deckId]/index` | Practice | One question at a time; multiple choice or fill in the blank; submit round | `GET /decks/:id`, `POST /attempts` |
| 13 | Result | `quiz/[deckId]/result` | Practice | Accuracy, per-question correctness, expected answer, explanation, next due date | reads the stored result from `lastResult.ts` |
| 14 | Review queue | `review` | Practice | Due cards across all decks, one by one | `GET /review/queue`, `POST /attempts` |
| 15 | Photo solve | `solve` | Tools | Photo or pasted image, cropped in the client; routed by content type to a layered question explanation, a candidate list for multiple questions, or note points with self-test cards; selected cards save to a new or existing deck | `POST /solve`, `POST /solve/text`, `POST /decks`, `POST /decks/:id/cards` |
| 16 | Search | `search` | Tools | Search own outlines and cards; optional synthesised answer with citations; save or export | `POST /search`, `POST /documents` |
| 17 | Practice | `(tabs)/practice` | Tab | Choose a deck to practise; links to photo solve | `GET /decks` |
| 18 | Profile | `profile` | Account | Nickname, e-mail, totals, seven-day activity | `GET /stats`, `GET /auth/me` |
| 19 | Settings | `settings` | Account | Change nickname or password; switch interface language; edit review preferences (preset, review modes, daily minutes, four recall switches) and personalisation (avatar, icons); clear wrong answers; delete account; sign out | `PATCH /auth/profile`, `POST /auth/password`, `POST /wrong-items/resolve-all`, `DELETE /auth/account` |
| 20 | New question | `community/new` | Community | Post a question (title and body) | `POST /community/questions` |
| 21 | Question detail | `community/[id]` | Community | Read answers, post an answer, accept an answer (asker only), delete own question; shared questions hide the reference answer behind a collapsed control | `GET/POST /community/questions/:id...` |
| 22 | Subject folder | `library/folder` | Library | One subject's outlines and an import button scoped to that subject | `GET /library` |

## 3.3 UI/UX design

### Visual tokens

All colours, spacing, radii and font sizes are declared once in `client/theme.ts`; screens import them and do not hard-code hex values. Changing the theme module re-skins the app, and the report can cite one source for the palette.

| Token group | Values | Use |
|---|---|---|
| Colour — surfaces | `bg #F9F8F5`, `surface #FFFFFF`, `surfaceAlt #F2F1EC`, `border #ECE9E2`, `accentSoft #F1ECE3` | Warm off-white page background, white cards, dividers, secondary blocks |
| Colour — text | `text #2B2A26`, `textMuted #8A8780` | Titles and body; hints and metadata |
| Colour — brand | `primary #8EAD88`, `primaryDeep #6A8A66`, `primarySoft #EAF2E7`, `accent #C3B39B` | Sage-green primary buttons and active tab, soft green fills, warm camel accent |
| Colour — semantic | `success #6A8A66` / `#EAF2E7`, `danger #C06057` / `#FAECEA`, `warning #B08543` / `#F8F0E1` | Correct, wrong, due and attention states |
| Spacing | 4, 8, 12, 16, 24, 32 | Consistent rhythm; screen padding 16 |
| Radius | 10, 14, 20, 999 | Inputs and buttons 14; cards 20; pills 999 |
| Font size | 12, 15, 18, 22, 32 | Caption, body, title, heading, display |

### Shared components

`client/components/ui.tsx` holds the ten building blocks every screen reuses: `Screen` (safe-area scroll container), `PageHeader` (avatar left, title and subtitle, settings action right), `PageTitle` (for pushed screens without the tab header), `Button` (primary, ghost, danger, loading and disabled states), `Field` (labelled text input, 48 pt minimum height), `CardBox`, `Empty` (title and hint), `Loading`, `ErrorText`, `Avatar`, and `TopActions`. Interaction states are therefore uniform: every form shows the same inline error position, every list shows the same empty-state pattern, and every primary action is a 48 pt-high button.

### Layout decisions

- **The first screen is the direction, not the question bank.** The home tab renders, in order: `PageHeader` with the day's headline; a "今日复习方向" block showing the top three outlines, each with the reason and the weak points (or a first-run prompt when the library is empty); the "今日专属计划" card with the day's tasks, type chips, reasons and estimated minutes; the "学习状态画像" card with overall mastery and the four mastery levels; a compact statistics row; a search bar linking to `/search`; three quick cards (新建提纲, 开始练习, 拍照解题); and the deck list. A student who opens the app to revise sees where to go before seeing any questions.
- **Five tabs, two header actions.** The bottom tabs are Home, My library, Practise, Wrong answers and Community; Practise moved into the tab bar on 29 December because it is the screen a student opens before a round. Profile is the avatar at the top left of every tab header and Settings is the only action at the top right; everything else (photo solve, search, study pack) is reached from the home quick cards or a detail screen, keeping the tab bar to five destinations a student uses daily.
- **One outline, one place for its history.** The library tab shows one folder per subject, each with document count and due count; opening a folder shows its outlines with accuracy and a mastery bar only when at least one round exists, so an untested outline shows no misleading zero.
- **Empty states are instructions, not blanks.** Every list screen has an explicit empty state that says what to do next (`docs/empty-state-walkthrough.md` records a walkthrough of the 21 screens that existed on 12 December; the subject-folder screen added later reuses the same `Empty` component): an empty library tells the user to create an outline; an empty review queue says no cards are due and that spaced repetition will bring them back; an empty result page explains it may have been opened directly; a library with no components yet says the plan will be built after the first outline.
- **Honest numbers.** Mastery subtracts the due-card penalty (`min(4 × dueCards, 24)`) on the server, and the client renders exactly the number returned; accuracy is shown only after the first round. No placeholder percentages are shown for untested material.
- **Light theme, portrait orientation.** `app.json` fixes `userInterfaceStyle: "light"` and `orientation: "portrait"`; dark mode is listed as out of scope in Section 2.4.

### Figure 3.3 — Home screen layout (wireframe, redrawn from `client/app/(tabs)/index.tsx`)

```
┌──────────────────────────────────────┐
│ (头像) Hi，揭仕涵             设置    │  PageHeader: avatar → profile, settings
│ 把《React Hooks…》的错题清掉          │  direction headline
│ ┌─ 今日复习方向 ───────────────────┐ │
│ │ 1 React Hooks… 还有 2 处错题…     │ │  reason + weak points
│ │ 2 MySQL 索引… 5 张卡到期           │ │
│ │ [跨卡组清掉 11 张到期卡 →]         │ │  → /review
│ └──────────────────────────────────┘ │
│ ┌─ 今日专属计划        40 分钟 ─────┐ │  GET /plan
│ │ [摸底测试] useEffect 的依赖数组 10分│ │  → /quiz/[deckId]?kpId=
│ │ [摸底测试] 索引结构             10分│ │
│ │ ...  (今天的前 4 项，可跳过)       │ │
│ └──────────────────────────────────┘ │
│ ┌─ 学习状态画像        整体掌握度 42%┐ │  focus.profile
│ │ 已掌握 · 巩固中 · 薄弱 · 未摸底    │ │
│ └──────────────────────────────────┘ │
│ 2 篇提纲    11 道题    67% 正确率     │  stats row
│ ┌──────────────────────────────────┐ │
│ │ ⌕ 搜我的材料，或直接问 AI 问题  →  │ │  → /search
│ └──────────────────────────────────┘ │
│ ┌────────┐ ┌────────┐ ┌────────┐    │
│ │ 新建提纲│ │ 开始练习│ │ 拍照解题│    │  quick cards
│ └────────┘ └────────┘ └────────┘    │
│ 我的卡组                              │
│ ┌──────────────────────────────────┐ │
│ │ 卡组标题 · 题目数 · 到期数         │ │  → /deck/[id]
│ └──────────────────────────────────┘ │
├───────┬────────┬────────┬────────────┤
│ 首页  │ 我的库  │ 错题   │ 社区       │  bottom tabs
└───────┴────────┴────────┴────────────┘
```

The four current screens were captured on 26 December 2026 against the demonstration account and are included below (the older set in `docs/logs/shots/2026-12-11/` predates the current copy and question content).

<div class="shot-grid">
  <img src="../screenshots/01-home.png" alt="Polaris home screen">
  <img src="../screenshots/02-library.png" alt="Polaris library">
  <img src="../screenshots/03-quiz.png" alt="Polaris practice round">
  <img src="../screenshots/04-community.png" alt="Polaris community">
</div>

*Figure 3.5 — Current Polaris screens, 26 December 2026: home (direction, plan and profile), library folders, a practice round and the community list.*

## 3.4 Database design

The schema has thirteen tables, defined in `server/prisma/schema.prisma` and applied through twelve Prisma migrations: the four original ones on 11 December 2026 (`init`, `community`, `documents`, `document_subject`), three added on 25 December for the learner-model extension (`learner_model`, `user_account`, `kp_skipped_count`), one on 28 December for review preferences (`review_preferences`) and four on 29 December for language and appearance (`language_preferences`, `document_language_swap`, `content_language_swap`, `add_ui_prefs`). Those five later migrations add columns and no tables: `User` gains `reviewPreset`, `reviewTypes`, `dailyMinutes`, four recall switches, `preferredLanguage` and `uiPrefs` (JSON text); `Document`, `Deck`, `Card` and `Question` gain a `language` column plus `alt*` columns that cache the other language version, and `Document` and `Deck` also cache translated titles in `titleZh` / `titleEn`. Keeping the other language in the same row lets a translation switch back and forth without creating duplicate rows; the cost is that derived documents must be excluded from the direction engine with a `kind` filter. SQLite is the provider; every table uses a `cuid()` string primary key and `DateTime` columns defaulting to `now()` where noted. Tables 3.3–3.9 document the original nine tables; Tables 3.10–3.13 add the four learner-model tables.

### Figure 3.4 — Entity–relationship diagram

```mermaid
erDiagram
    User ||--o{ Deck : owns
    User ||--o{ Attempt : takes
    User ||--o{ WrongItem : records
    User ||--o{ Question : posts
    User ||--o{ QuestionAnswer : writes
    User ||--o{ Document : owns
    Deck ||--o{ Card : contains
    Deck ||--o{ Attempt : practised_by
    Deck ||--o{ Document : generates
    Attempt ||--o{ Answer : includes
    Card ||--o{ Answer : answered_as
    Card ||--o{ WrongItem : tracked_by
    Question ||--o{ QuestionAnswer : receives
    Document ||--o{ KnowledgePoint : decomposes
    KnowledgePoint ||--o{ KpMastery : tracked_by
    StudyPlan ||--o{ PlanItem : contains
    KnowledgePoint ||--o{ PlanItem : scheduled_as
```

`StudyPlan.userId` and `KpMastery.userId` are scalar owner columns without a declared foreign key to `users`; `KpMastery` is removed when its knowledge component is deleted, while `StudyPlan` rows are deleted explicitly when the account is removed (Section 3.4, relations).

### Table 3.3 — `users`

| Field | Type | Constraints / default | Purpose |
|---|---|---|---|
| `id` | String | PK, cuid | Owner id used as JWT `sub` |
| `account` | String? | unique | Allocated 8-digit numeric account; nullable only for legacy rows, filled lazily on first sign-in or `/auth/me` |
| `email` | String | unique | Registration and recovery identifier; normalised before storage |
| `passwordHash` | String | — | bcrypt hash (cost 10); never returned by any endpoint |
| `nickname` | String | — | Display name; defaults from the e-mail local part at registration |
| `createdAt` | DateTime | now() | Registration time |

### Table 3.4 — `decks`

| Field | Type | Constraints / default | Purpose |
|---|---|---|---|
| `id` | String | PK | — |
| `userId` | String | FK → `users.id`, cascade delete, indexed | Owner |
| `title` | String | — | Deck title (taken from the outline or first line of material) |
| `sourceText` | String | — | Material the deck was generated from |
| `createdAt`, `updatedAt` | DateTime | now() / updated | Audit |

### Table 3.5 — `cards`

| Field | Type | Constraints / default | Purpose |
|---|---|---|---|
| `id` | String | PK | — |
| `deckId` | String | FK → `decks.id`, cascade delete, indexed | Parent deck |
| `type` | String | `"mc"` or `"blank"` | Multiple choice or fill in the blank |
| `prompt` | String | — | Question text |
| `options` | String? | JSON array string | Choices for `mc`; null for `blank` |
| `answer` | String | — | Expected answer |
| `explanation` | String? | — | Explanation shown on the result screen |
| `easiness` | Float | default 2.5 | SM-2 ease factor |
| `intervalDays` | Int | default 0 | Current interval in days |
| `repetitions` | Int | default 0 | Consecutive correct answers |
| `dueAt` | DateTime | default now(), indexed | Next due time; drives the queue and the direction engine |
| `lastReviewedAt` | DateTime? | — | Last attempt time (null before the first round) |
| `kpIds` | String | default `"[]"` | JSON array of knowledge-component ids; filled lazily by the learner service |
| `createdAt` | DateTime | now() | — |

### Table 3.6 — `attempts` and `answers`

| Table | Field | Type | Constraints / default | Purpose |
|---|---|---|---|---|
| `attempts` | `id` | String | PK | One practice round |
| `attempts` | `userId`, `deckId` | String | FKs, cascade delete, both indexed | Who practised which deck |
| `attempts` | `score`, `total` | Int | — | Correct answers and question count |
| `attempts` | `startedAt`, `finishedAt` | DateTime | now() / nullable | Round timestamps |
| `answers` | `id` | String | PK | One answered question |
| `answers` | `attemptId`, `cardId` | String | FKs, cascade delete, both indexed | Round and card |
| `answers` | `given` | String | — | What the student submitted |
| `answers` | `isCorrect` | Boolean | — | Result after normalisation |
| `answers` | `errorType` | String? | nullable | `concept_gap`, `memory_decay` or `careless`; null for a correct answer |
| `answers` | `createdAt` | DateTime | now() | — |

### Table 3.7 — `wrongItems` (wrong-answer list)

| Field | Type | Constraints / default | Purpose |
|---|---|---|---|
| `id` | String | PK | — |
| `userId`, `cardId` | String | FKs, cascade delete; unique together; `userId` indexed | One open record per user and card |
| `wrongCount` | Int | default 1 | Times this card has been answered wrongly |
| `lastWrongAt` | DateTime | now() | Most recent wrong answer |
| `resolved` | Boolean | default false | Set true when the card is later answered correctly or resolved manually |

### Table 3.8 — `documents` (personal outline library)

| Field | Type | Constraints / default | Purpose |
|---|---|---|---|
| `id` | String | PK | — |
| `userId` | String | FK → `users.id`, cascade delete, indexed | Owner |
| `deckId` | String? | FK → `decks.id`, `SetNull`, indexed | Bound deck (0 or 1 per outline) |
| `kind` | String | `"outline"` or `"search"` | Draft outline or saved search result |
| `subject` | String? | nullable | Grouping key in the library; missing subject groups under 未分类 |
| `title` | String | — | Document title |
| `content` | String | Markdown | Outline or answer text; exported verbatim as `.md` |
| `createdAt`, `updatedAt` | DateTime | now() / updated | — |

Composite index `(userId, subject)` supports the library grouping query per user.

### Table 3.9 — `questions` and `questionAnswers` (community)

| Table | Field | Type | Constraints / default | Purpose |
|---|---|---|---|---|
| `questions` | `id` | String | PK | A posted question |
| `questions` | `userId` | String | FK, cascade delete, indexed | Asker |
| `questions` | `title`, `body` | String | — | Question content |
| `questions` | `resolved` | Boolean | default false | True once an answer is accepted |
| `questions` | `createdAt` | DateTime | now(), indexed | List ordering |
| `questions` | `updatedAt` | DateTime | updated | — |
| `questionAnswers` | `id` | String | PK | An answer |
| `questionAnswers` | `questionId`, `userId` | String | FKs, cascade delete, both indexed | Question and author |
| `questionAnswers` | `body` | String | — | Answer text |
| `questionAnswers` | `accepted` | Boolean | default false | Exactly one answer can be accepted; enforced in the route transaction |
| `questionAnswers` | `createdAt` | DateTime | now() | — |

### Table 3.10 — `knowledgePoints` (learner-model extension)

| Field | Type | Constraints / default | Purpose |
|---|---|---|---|
| `id` | String | PK | — |
| `documentId` | String | FK → `documents.id`, cascade delete, indexed | Outline it was extracted from |
| `userId` | String | indexed; no separate FK | Redundant owner for profile and plan queries |
| `name` | String | unique together with `documentId` | Knowledge-component name |
| `sectionHeading` | String | default `""` | Outline section it belongs to |
| `summary` | String | default `""` | Short description used in plan text |
| `keywords` | String | JSON array string, default `"[]"` | Terms used to tag questions in the fallback extractor |
| `prerequisites` | String | JSON array string, default `"[]"` | Knowledge-component ids that should be studied first |
| `orderIndex` | Int | default 0 | Teaching order inside the outline |
| `createdAt` | DateTime | now() | — |

### Table 3.11 — `kpMastery` (per-user BKT state)

| Field | Type | Constraints / default | Purpose |
|---|---|---|---|
| `id` | String | PK | — |
| `userId` | String | indexed; unique together with `knowledgePointId` | Learner |
| `knowledgePointId` | String | FK → `knowledgePoints.id`, cascade delete, indexed | Component |
| `pMastery` | Float | default 0.25 | BKT probability that the learner knows the component |
| `attempts`, `correct`, `consecutiveCorrect` | Int | default 0 | Evidence counters used by the BKT update and mastery threshold |
| `lastErrorType` | String? | nullable | Most recent error type: `concept_gap`, `memory_decay` or `careless` |
| `lastPracticedAt`, `nextReviewAt` | DateTime? | nullable | Last practice and the component-level review time |
| `skippedCount` | Int | default 0 | Skipped questions awaiting a priority retest; consumed when the plan is regenerated |
| `createdAt`, `updatedAt` | DateTime | now() / updated | — |

### Table 3.12 — `studyPlans`

| Field | Type | Constraints / default | Purpose |
|---|---|---|---|
| `id` | String | PK | — |
| `userId` | String | indexed; no declared FK | Owner (deleted explicitly with the account) |
| `dailyMinutes` | Int | 15–180 at the route | Daily time budget |
| `horizonDays` | Int | default 7; 1–14 at the route | Plan length |
| `targetDate` | DateTime? | nullable | Optional exam date supplied when the plan was generated |
| `createdAt` | DateTime | now() | Latest plan is chosen by this column |

### Table 3.13 — `planItems`

| Field | Type | Constraints / default | Purpose |
|---|---|---|---|
| `id` | String | PK | — |
| `planId` | String | FK → `studyPlans.id`, cascade delete, indexed | Parent plan |
| `knowledgePointId` | String | FK → `knowledgePoints.id`, cascade delete | Component to practise |
| `dayIndex` | Int | 0 = today; indexed with `planId` | Scheduled day |
| `type` | String | `diagnose`, `relearn`, `practice` or `review` | Task kind |
| `title`, `reason` | String | — | Show text and the deterministic explanation |
| `estMinutes` | Int | — | Budget contribution |
| `targetMastery` | Float | default 0.95 | Mastery threshold the task aims at |
| `sortOrder` | Int | default 0 | Order within a day |
| `completed` | Boolean | default false | Reserved for future progress tracking |

### Relations, cascades and indexes

- **Ownership cascades from `User`.** Deleting an account (`DELETE /api/auth/account`) removes decks, attempts, wrong answers, questions, answers and documents. Because `Answer` cascades from both `Attempt` and `Card`, deleting a deck or a card also removes its answer rows; `WrongItem` follows the card. Documents cascade to their `KnowledgePoint` rows, which cascade to `KpMastery` and `PlanItem`.
- **The plan table is cleaned explicitly.** `StudyPlan` stores `userId` without a foreign key, so deleting a user does not cascade to it. `DELETE /api/auth/account` and `scripts/seed-demo.ts` both delete that user's plans before deleting the user; `tests/boundary.test.ts` asserts that no plan remains after account deletion. Without this step a later `GET /api/plan` would return an old empty plan after the demo account was recreated.
- **The outline-to-deck link survives deck deletion.** `Document.deckId` uses `onDelete: SetNull`, so deleting a deck leaves the outline in the library, ready to grow a new deck.
- **Cross-user access is prevented in queries, not in UI.** Every table reachable by a user carries `userId` or hangs from a row that does; each route filters by `currentUserId(req)` and returns 404 when a row is absent, so the API does not reveal whether another user's resource exists (NFR-01).
- **Indexes follow the read paths.** `Card(dueAt)` supports the review queue; `Card(deckId)` and `Answer(attemptId)` support deck and result reads; `WrongItem(userId, cardId)` unique serves both the list and the upsert; `Document(userId, subject)` serves the grouped library; `Question(createdAt)` orders the community feed; `KnowledgePoint(documentId, name)` is unique and indexed; `KpMastery(userId, knowledgePointId)` is unique and indexed; `PlanItem(planId, dayIndex)` orders each day; `StudyPlan(userId, createdAt)` selects the latest plan.
- **SQLite string columns instead of enums.** `Card.type`, `Document.kind`, `QuestionAnswer.accepted`, `KpMastery.lastErrorType`, `PlanItem.type` and `PlanItem.dayIndex` are strings or booleans rather than database enums because Prisma's SQLite connector does not support enums; allowed values are enforced by zod at every write boundary.

### Table 3.14 — Design decisions and alternatives

| Decision | Alternative considered | Reason chosen |
|---|---|---|
| One outline bound to at most one deck (`Document.deckId`) | Deck per generation, linked by title | Practice history aggregates per outline; regeneration does not fragment accuracy |
| Direction computed in `planFor()` on the server | Ask the language model which outline to study | Reproducible, testable without a key, zero added latency, explainable rules (Table 2.1) |
| BKT mastery and the plan computed by deterministic code | Ask the model to judge mastery or schedule revision | Probabilities are monotone, bounded and unit-tested; the model is used only for semantic extraction |
| Four learner-model tables added by one migration | Reuse `documents` text for mastery | Queryable per-component state, indexes for profile/plan reads and cascade rules that follow the original schema |
| Explicit cleanup of `StudyPlan` rows on account deletion | Add a `User` foreign key and a migration | Preserves the existing user/plan decoupling while one boundary test locks the deletion behaviour |
| SM-2 as a pure function in `lib/srs.ts` | Inline scheduling inside `POST /attempts` | Ten unit tests cover all branches without a database |
| Submission in one transaction (`POST /attempts`) | Separate calls for attempt, cards and wrong items | A round cannot half-succeed; the result screen and the next home screen agree |
| Token in SecureStore with web `localStorage` fallback | Cookie session | The API stays stateless across Expo Web and native; no CSRF surface on native |
| Uploads parsed in memory, text stored only | Save files to disk and serve them | Keeps storage and privacy simple (NFR-07); only extracted text is needed |
| Client hand-off of the result via `lastResult.ts` | Re-fetch the result by attempt id | Avoids a second round-trip; the result page still handles a missing hand-off with an empty state |

---

## 写作说明（给组内看，不进报告）

- 核对基线（2026-12-18，2026-12-26 按最新代码更新）：`server/prisma/schema.prisma` 13 个 model、12 个迁移目录；`server/src/index.ts` 14 个 router 挂载 + 不鉴权的 `/api/health`；`client/app/` 22 个页面 + 2 个 `_layout.tsx`；`client/theme.ts`（12-29 暖色换肤）；`client/components/ui.tsx`；`client/components/MarkdownBlocks.tsx`；`client/lib/api.ts`、`auth.tsx`、`i18n.ts`、`en*.ts`；`client/app.json`。
- 图 3.1、3.2、3.3 目前是可直接读的文本草图（代码块），排版 PDF 前用 draw.io / Excalidraw 重画并统一编号；图 3.4 是 Mermaid `erDiagram`，可先用 mermaid-cli 导出 PNG，再由 schema 核对字段。
- 界面截图已于 2026-12-26 用演示账号重截并作为 Figure 3.5 插入 3.3（`docs/screenshots/01-home.png` … `04-community.png`，1280×900）；旧版 `docs/logs/shots/2026-12-11/` 不再使用。
- 文中不写任何未测数字：性能、可用性、Android 真机表现均留给第 6 节；3.3 只说设计取舍与现有代码行为。
- 术语沿用 01/02：outline、deck、practice round（不写 attempt，除非指表名/字段）、direction engine、mastery、wrong answer、due、section；`documents` 是表名，正文用 outline 或 document 均指同一对象，本稿统一用 outline 指产品对象、`documents` 只出现在表名处。
- 已顺手把 `docs/team-plan.md` §2.1 的「36 个 REST 接口」改为 37、§15 的「11 次渐进提交」改为 36 次（含本批 2 笔未推提交）；仓库外的 `05_Final_Project/Design_Plan.md` §4 仍写「三十六个接口 / AI 3」，不在 git 仓库内，定稿前人工同步一次。
