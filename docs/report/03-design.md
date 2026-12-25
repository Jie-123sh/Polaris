# 3. System Design

> C1 初稿 ｜ 2026-12-18 ｜ 目标长度：4–5 页 ｜ 英式拼写 ｜ 报告语言：英语

This section describes how Polaris is put together: the three-tier architecture and how a request travels through it (3.1), the screen inventory and navigation (3.2), the visual system and the layout decisions behind it (3.3), and the database schema with the relations, indexes and cascade rules that follow from it (3.4). Every statement below was checked against the source tree at the date above: `server/src/index.ts`, `server/prisma/schema.prisma`, `client/app/` (21 screens and 2 layouts), `client/components/ui.tsx` and `client/theme.ts`.

## 3.1 Overall system architecture

Polaris has three tiers and one optional external service. The Expo client is a thin presentation layer: it holds no scheduling logic and no mastery arithmetic. The Express API owns all rules, scoping and validation. SQLite, through Prisma, is the only store. The AI provider is called from the API only and is never required for the flow to complete.

### Figure 3.1 — System architecture (draft for redraw)

```
┌─────────────────────────────────────────────┐
│  Expo App (React Native 0.81, Expo SDK 54)  │
│  expo-router · TypeScript strict            │
│  client/app/   21 screens + 2 layouts       │
│  client/lib/   api.ts · auth.tsx · doc.ts   │
│  client/theme.ts + components/ui.tsx        │
└──────────────────────┬──────────────────────┘
                       │ HTTPS would replace this
                       │ HTTP/JSON, Authorization: Bearer <JWT>
┌──────────────────────▼──────────────────────┐
│  Express 4 API (TypeScript strict)           │
│  server/src/index.ts                         │
│  middleware/  requireAuth · ApiError         │
│  routes/      13 files, 39 endpoints         │
│  lib/         srs.ts (SM-2, pure)            │
│  services/    ai/ (provider, outline,        │
│               vision, search, fallback)      │
│               doc/ (PDF/DOCX/PPTX extraction)│
└───────┬──────────────────────────┬───────────┘
        │ Prisma Client            │ fetch, only when the user
        │ (single process)         │ triggers generate/solve/search
┌───────▼──────────────┐   ┌───────▼─────────────────────┐
│ SQLite, 9 tables     │   │ OpenAI-compatible endpoint  │
│ server/prisma/       │   │ (DeepSeek by default)       │
│ schema.prisma        │   │ when unconfigured:          │
│ 4 migrations         │   │ rule-based fallback         │
└──────────────────────┘   └─────────────────────────────┘
```

`createApp()` in `server/src/index.ts` makes the middleware order explicit:

1. `cors()` and `express.json({ limit: '1mb' })` run first, so every route receives parsed JSON and a size-capped body.
2. `GET /api/health` is registered before any router and needs no token; it reports `{ ok, aiEnabled, time }`, where `aiEnabled` is true only when both `AI_API_KEY` and `AI_BASE_URL` are set (`server/src/env.ts`).
3. Thirteen routers are mounted under `/api/auth`, `/api/decks`, `/api/outline`, `/api/cards`, `/api/attempts`, `/api/review`, `/api/solve`, `/api/wrong-items`, `/api/community`, `/api/search`, `/api/documents`, `/api/library` and `/api/stats`.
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
| AI services | `server/src/services/ai/` | Provider call, JSON validation, prompt assembly, fallback | Deciding whether the user needs revision |
| Document extraction | `server/src/services/doc/read.ts` | Local text extraction from PDF, DOCX and PPTX | Persisting uploads |
| Data | `server/prisma/schema.prisma` | Tables, relations, indexes, cascades | — |

Three architectural decisions follow from the product goal and are worth stating before the details:

- **The direction is computed, not generated.** The seven priority rules live in `planFor()` as ordinary branches over the caller's own rows (`dueCards`, `wrongCount`, latest-three-round accuracy, last practice time). No model call is made on the home screen. This keeps the answer reproducible, testable and free of latency, and lets the report argue each rule in Table 2.1.
- **An outline owns at most one deck.** `Document.deckId` is nullable and unique in practice because `POST /api/documents/:id/practice` reuses the bound deck whenever it already holds cards. Practice history therefore aggregates per outline rather than scattering across decks regenerated on each tap.
- **The AI provider is a replaceable dependency behind a boundary.** `services/ai/provider.ts` speaks the OpenAI-compatible chat-completions protocol; `outline.ts`, `vision.ts` and `search.ts` assemble prompts, validate the JSON with zod and fall back to `fallback.ts` (rule-based sentence splitting) or `provider: "fallback"` search hits when no key is configured or a call fails. The rule that no route may crash because the model is unavailable is enforced by the automated suites running without a key (NFR-04).

## 3.2 App structure

The client uses Expo Router, so the file tree under `client/app/` is the navigation graph. There are 21 screen files and 2 layout files (`_layout.tsx`), plus one shared component module (`components/ui.tsx`) and a theme module (`theme.ts`).

### Figure 3.2 — Navigation map (draft for redraw)

```
Root Stack (app/_layout.tsx)
├── AuthGate: no session → /login ; session on (auth) → /(tabs)
├── (auth)
│   ├── login
│   └── register
├── (tabs)  ← bottom tab bar, 4 tabs
│   ├── index      Home: today's direction
│   ├── outline    My library, grouped by subject
│   ├── wrong      Wrong-answer list
│   └── community  Question list
└── pushed screens (header shown, back button)
    ├── library/new          new outline (paste, pick file, take photo)
    ├── documents/index      saved outlines and search results
    ├── documents/[id]       document detail (practise, move subject, export, delete)
    ├── deck/new             new deck from pasted notes
    ├── deck/[id]            deck detail (edit / delete cards)
    ├── quiz/[deckId]/index  practice round
    ├── quiz/[deckId]/result round result
    ├── review               due cards across all decks
    ├── solve                photo solve
    ├── search               search own material
    ├── practice             list of decks to practise
    ├── profile              profile and seven-day statistics
    ├── settings             nickname, password, wrong items, account, sign out
    ├── community/new        post a question
    └── community/[id]       question detail and answers
```

Session gating is handled in `client/app/_layout.tsx`. `AuthProvider` (`client/lib/auth.tsx`) loads the stored token at launch and exchanges it for `GET /auth/me`; while `ready` is false the gate holds still, then redirects a signed-out visitor to `/login` and a signed-in user who is still in `(auth)` to the home tab. Tokens are stored in `expo-secure-store` on iOS and Android and fall back to `localStorage` on web, because SecureStore has no web implementation. `api.ts` clears the token and lets the screen redirect on a 401.

### Table 3.2 — Screen inventory

| # | Screen | Route | Group | Primary purpose | Main API calls |
|---|---|---|---|---|---|
| 1 | Sign in | `(auth)/login` | Auth | E-mail and password sign-in, or a guest option that skips registration; redirects to home | `POST /auth/login`, `POST /auth/guest` |
| 2 | Register | `(auth)/register` | Auth | Create an account (e-mail, password, nickname) | `POST /auth/register` |
| 3 | Home | `(tabs)/index` | Tab | Today's direction; search entry; three quick actions; deck list | `GET /library/focus`, `GET /library` |
| 4 | My library | `(tabs)/outline` | Tab | Outlines grouped by subject with due count, accuracy and mastery bar | `GET /library` |
| 5 | Wrong answers | `(tabs)/wrong` | Tab | Unresolved wrong answers with count, mark resolved, filter by deck | `GET /wrong-items`, `POST /wrong-items/:id/resolve` |
| 6 | Community | `(tabs)/community` | Tab | Question list with filters all / unsolved / mine and keyword search | `GET /community/questions` |
| 7 | New outline | `library/new` | Library | Paste material, import a file or photo, optionally structure into an outline | `POST /outline`, `POST /documents`, `POST /outline/extract` |
| 8 | My documents | `documents/index` | Library | Saved outlines and search results | `GET /documents` |
| 9 | Document detail | `documents/[id]` | Library | Edit subject, generate or open the deck, export as Markdown, Word, PDF or plain text, delete | `GET /documents/:id`, `GET /documents/:id/export`, `PATCH`, `DELETE`, `POST /documents/:id/practice` |
| 10 | New deck | `deck/new` | Practice | Build a deck from pasted notes | `POST /outline`, `POST /decks` |
| 11 | Deck detail | `deck/[id]` | Practice | Inspect, edit or delete cards; regenerate more | `GET /decks/:id`, `POST /decks/:id/generate`, `PATCH/DELETE /cards/:id` |
| 12 | Practice round | `quiz/[deckId]/index` | Practice | One question at a time; multiple choice or fill in the blank; submit round | `GET /decks/:id`, `POST /attempts` |
| 13 | Result | `quiz/[deckId]/result` | Practice | Accuracy, per-question correctness, expected answer, explanation, next due date | reads the stored result from `lastResult.ts` |
| 14 | Review queue | `review` | Practice | Due cards across all decks, one by one | `GET /review/queue`, `POST /attempts` |
| 15 | Photo solve | `solve` | Tools | Image to transcribed question, steps and answer; save as a deck | `POST /solve`, `POST /decks` |
| 16 | Search | `search` | Tools | Search own outlines and cards; optional synthesised answer with citations; save or export | `POST /search`, `POST /documents` |
| 17 | Practice entry | `practice` | Practice | Choose a deck to practise; links to photo solve | `GET /decks` |
| 18 | Profile | `profile` | Account | Nickname, e-mail, totals, seven-day activity | `GET /stats`, `GET /auth/me` |
| 19 | Settings | `settings` | Account | Change nickname or password, clear wrong answers, delete account, sign out | `PATCH /auth/profile`, `POST /auth/password`, `POST /wrong-items/resolve-all`, `DELETE /auth/account` |
| 20 | New question | `community/new` | Community | Post a question (title and body) | `POST /community/questions` |
| 21 | Question detail | `community/[id]` | Community | Read answers, post an answer, accept an answer (asker only), delete own question | `GET/POST /community/questions/:id...` |

## 3.3 UI/UX design

### Visual tokens

All colours, spacing, radii and font sizes are declared once in `client/theme.ts`; screens import them and do not hard-code hex values. Changing the theme module re-skins the app, and the report can cite one source for the palette.

| Token group | Values | Use |
|---|---|---|
| Colour — surfaces | `bg #F6F7FB`, `surface #FFFFFF`, `border #E4E7EF` | Page background, cards, dividers |
| Colour — text | `text #12172A`, `textMuted #6B7280` | Titles and body; hints and metadata |
| Colour — brand | `primary #2F5BEA`, `primarySoft #E8EEFF` | Primary buttons, active tab, focus hints |
| Colour — semantic | `success #16A34A` / `#E7F7EC`, `danger #DC2626` / `#FDECEC`, `warning #B45309` / `#FEF3C7` | Correct, wrong, due and attention states |
| Spacing | 4, 8, 12, 16, 24, 32 | Consistent rhythm; screen padding 16 |
| Radius | 8, 12, 16, 999 | Inputs and buttons 12; cards 16; pills 999 |
| Font size | 12, 15, 18, 22, 32 | Caption, body, title, heading, display |

### Shared components

`client/components/ui.tsx` holds the ten building blocks every screen reuses: `Screen` (safe-area scroll container), `PageHeader` (avatar left, title and subtitle, settings action right), `PageTitle` (for pushed screens without the tab header), `Button` (primary, ghost, danger, loading and disabled states), `Field` (labelled text input, 48 pt minimum height), `CardBox`, `Empty` (title and hint), `Loading`, `ErrorText`, `Avatar`, and `TopActions`. Interaction states are therefore uniform: every form shows the same inline error position, every list shows the same empty-state pattern, and every primary action is a 48 pt-high button.

### Layout decisions

- **The first screen is the direction, not the question bank.** The home tab renders, in order: `PageHeader`; a "今日复习方向" block with up to four entries, each showing the outline title, the reason and the weak points (or a first-run prompt when the library is empty); a search bar linking to `/search`; three quick cards (新建提纲, 开始练习, 拍照解题); and the deck list. A student who opens the app to revise sees where to go before seeing any questions.
- **Four tabs, two header actions.** The bottom tabs are Home, My library, Wrong answers and Community. Profile is the avatar at the top left of every tab header and Settings is the only action at the top right; everything else (photo solve, per-deck practice, search) is reached from the home quick cards or a list, keeping the tab bar to the four destinations a student uses daily.
- **One outline, one place for its history.** The library tab groups outlines under subject headings, each showing document count and due count; each row shows accuracy and a mastery bar only when at least one round exists, so an untested outline shows no misleading zero.
- **Empty states are instructions, not blanks.** Every list screen has an explicit empty state that says what to do next (`docs/empty-state-walkthrough.md` records the walkthrough of all 21 screens): an empty library tells the user to create an outline; an empty review queue says no cards are due and that spaced repetition will bring them back; an empty result page explains it may have been opened directly.
- **Honest numbers.** Mastery subtracts the due-card penalty (`min(4 × dueCards, 24)`) on the server, and the client renders exactly the number returned; accuracy is shown only after the first round. No placeholder percentages are shown for untested material.
- **Light theme, portrait orientation.** `app.json` fixes `userInterfaceStyle: "light"` and `orientation: "portrait"`; dark mode is listed as out of scope in Section 2.4.

### Figure 3.3 — Home screen layout (wireframe, redrawn from `client/app/(tabs)/index.tsx`)

```
┌──────────────────────────────────────┐
│ (SJ)  早安，…                设置    │  PageHeader: avatar → profile, settings
│ 今日复习方向                          │
│ ┌──────────────────────────────────┐ │
│ │ React 基础 · 先练，2 处错题没消化 │ │  priority, reason
│ │ 第 2 节 Hooks · 依赖数组           │ │  section names from ##/###
│ │ [开始练习]                         │ │  action: read / practice
│ └──────────────────────────────────┘ │
│ (up to four entries, highest first)  │
│ ┌──────────────────────────────────┐ │
│ │ ⌕ 搜我的材料，AI 给答案            │ │  → /search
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

Screenshots for this figure and for the library, practice and community screens have not yet been re-captured against the final data; the existing set in `docs/logs/shots/2026-12-11/` predates the current copy and question content. The placeholders are tracked as a pending manual item in the team plan, and the screen descriptions above come from the current source rather than from the old images.

## 3.4 Database design

The schema has nine tables, defined in `server/prisma/schema.prisma` and applied through four Prisma migrations on 11 December 2026 (`init`, `community`, `documents`, `document_subject`). SQLite is the provider; every table uses a `cuid()` string primary key and `DateTime` columns defaulting to `now()` where noted.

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
```

### Table 3.3 — `users`

| Field | Type | Constraints / default | Purpose |
|---|---|---|---|
| `id` | String | PK, cuid | Owner id used as JWT `sub` |
| `email` | String | unique | Sign-in identifier; normalised before storage |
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

### Relations, cascades and indexes

- **Ownership cascades from `User`.** Deleting an account (`DELETE /api/auth/account`) removes decks, attempts, wrong answers, questions, answers and documents. Because `Answer` cascades from both `Attempt` and `Card`, deleting a deck or a card also removes its answer rows; `WrongItem` follows the card.
- **The outline-to-deck link survives deck deletion.** `Document.deckId` uses `onDelete: SetNull`, so deleting a deck leaves the outline in the library, ready to grow a new deck.
- **Cross-user access is prevented in queries, not in UI.** Every table reachable by a user carries `userId` or hangs from a row that does; each route filters by `currentUserId(req)` and returns 404 when a row is absent, so the API does not reveal whether another user's resource exists (NFR-01).
- **Indexes follow the read paths.** `Card(dueAt)` supports the review queue; `Card(deckId)` and `Answer(attemptId)` support deck and result reads; `WrongItem(userId, cardId)` unique serves both the list and the upsert; `Document(userId, subject)` serves the grouped library; `Question(createdAt)` orders the community feed.
- **SQLite string columns instead of enums.** `Card.type`, `Document.kind` and `QuestionAnswer.accepted` are strings or booleans rather than database enums because Prisma's SQLite connector does not support enums; allowed values are enforced by zod at every write boundary.

### Table 3.10 — Design decisions and alternatives

| Decision | Alternative considered | Reason chosen |
|---|---|---|
| One outline bound to at most one deck (`Document.deckId`) | Deck per generation, linked by title | Practice history aggregates per outline; regeneration does not fragment accuracy |
| Direction computed in `planFor()` on the server | Ask the language model which outline to study | Reproducible, testable without a key, zero added latency, explainable rules (Table 2.1) |
| SM-2 as a pure function in `lib/srs.ts` | Inline scheduling inside `POST /attempts` | Ten unit tests cover all branches without a database |
| Submission in one transaction (`POST /attempts`) | Separate calls for attempt, cards and wrong items | A round cannot half-succeed; the result screen and the next home screen agree |
| Token in SecureStore with web `localStorage` fallback | Cookie session | The API stays stateless across Expo Web and native; no CSRF surface on native |
| Uploads parsed in memory, text stored only | Save files to disk and serve them | Keeps storage and privacy simple (NFR-07); only extracted text is needed |
| Client hand-off of the result via `lastResult.ts` | Re-fetch the result by attempt id | Avoids a second round-trip; the result page still handles a missing hand-off with an empty state |

---

## 写作说明（给组内看，不进报告）

- 核对基线（2026-12-18）：`server/prisma/schema.prisma` 9 个 model、4 个迁移目录；`server/src/index.ts` 13 个 router 挂载 + 不鉴权的 `/api/health`；`server/src/middleware/auth.ts`、`error.ts`；`server/src/env.ts`；`client/app/` 21 个页面 + 2 个 `_layout.tsx`；`client/theme.ts`；`client/components/ui.tsx`；`client/lib/api.ts`、`auth.tsx`；`client/app.json`。
- 图 3.1、3.2、3.3 目前是可直接读的文本草图（代码块），排版 PDF 前用 draw.io / Excalidraw 重画并统一编号；图 3.4 是 Mermaid `erDiagram`，可先用 mermaid-cli 导出 PNG，再由 schema 核对字段。
- 图 3.3 旁的界面截图尚未重截：`docs/logs/shots/2026-12-11/` 是旧版文案与旧题目，不能直接进报告。重截后按编号插入 1.3 后、3.3、3.4 三处，并在图题注明「Polaris app, 2026-12」。
- 文中不写任何未测数字：性能、可用性、Android 真机表现均留给第 6 节；3.3 只说设计取舍与现有代码行为。
- 术语沿用 01/02：outline、deck、practice round（不写 attempt，除非指表名/字段）、direction engine、mastery、wrong answer、due、section；`documents` 是表名，正文用 outline 或 document 均指同一对象，本稿统一用 outline 指产品对象、`documents` 只出现在表名处。
- 已顺手把 `docs/team-plan.md` §2.1 的「36 个 REST 接口」改为 37、§15 的「11 次渐进提交」改为 36 次（含本批 2 笔未推提交）；仓库外的 `05_Final_Project/Design_Plan.md` §4 仍写「三十六个接口 / AI 3」，不在 git 仓库内，定稿前人工同步一次。
