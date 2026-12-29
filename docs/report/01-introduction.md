# 1. Introduction

> C1 初稿 ｜ 2026-12-12 ｜ 目标长度：一页 ｜ 英式拼写 ｜ 报告语言：英语

## 1.1 What Polaris is

Polaris is a personal outline library for university revision. Each student pastes their own lecture notes into the app; the material is organised into an outline with sections, and the app watches how that one student performs on it — which sections produce wrong answers, which outlines have not been opened for days, which cards fall due today. The home screen answers one question: **what should I revise today, down to the outline, the section, and the reason**.

Revision questions still exist, but they are the measuring instrument, not the product. A practice round scores mastery; the score and the wrong-answer record feed back into the direction engine. The loop is: paste material → generate questions → practise → the app tells you where to go back to.

## 1.2 Why existing tools do not answer this

Three widely used tools cover parts of this loop, and none of them starts the session with a direction:

- **Anki** schedules every card with SM-2/FSRS, but the review screen is a flat queue. A student with several hundred cards sees "due today: 214", not "your Section 2 on React hooks still has two unsolved mistakes".
- **Quizlet** is organised around pre-made card sets and study modes. It can tell a student that a set is due, but the unit of advice stops at the set; it has no view of the student's own course notes as a structure.
- **RemNote** ties spaced repetition to note-taking hierarchies, which is close to our problem, but it assumes the user is willing to build a knowledge base by hand before any scheduling value appears.

The common gap: all three answer "here are some cards", none answers "here is where your weakness is, in your own material, today".

## 1.3 What we built to close the gap

1. **Outline-first data model.** An outline (a `documents` row, Markdown, with a subject field) is the primary object; each outline grows at most one deck of questions. Practice records therefore aggregate per outline, not per scattered deck.
2. **A direction engine with stated reasons.** Every outline gets a priority from seven rules (unsolved wrong answers, accuracy below 60% in the last three rounds, cards due today, never tested without a deck, deck built but never practised, untouched for 7+ days, healthy), and the home screen shows the top entries with the reason and the exact section names extracted from the Markdown headings.
3. **Honest mastery.** Mastery subtracts a penalty for due-but-unrevised cards (−4 per card, capped at −24), so a student who has seen material but cannot currently recall it does not score the same as one who can.
4. **A learner model on top of the rules.** Each outline is decomposed into knowledge components; every practice round updates a Bayesian Knowledge Tracing (BKT) estimate and error type per component, and a deterministic planner turns those estimates, the SM-2 due state and the student's daily time budget into mastery, remediation and review tasks. The seven rules remain in place for cold starts, empty libraries and explainable fallbacks.
5. **A study pack, and two languages.** One outline can be turned into five derived forms (mind map, comparison table, cheat sheet, podcast script and explainer slides), and the home screen offers three preset revision plans (balanced, light, intensive) that chain these forms with quizzes and Feynman self-explanation. The interface and generated content switch between Chinese and English, and an outline or deck can be translated in place with the other language cached, so the same library serves both languages a student studies in.

The rest of this report describes the design (Section 3), the implementation on React Native/Expo and Express/Prisma (Section 4), testing including 150 automated cases in eleven files (Section 5), an evaluation against Anki and Quizlet (Section 6), and the use of AI tools (Section 7).

---

## 写作说明（给组内看，不进报告）

- 定位一句 = 1.1 第一段的加粗句；三条差异 = 1.3 的三点，与 `docs/evaluation.md` 的判据一致，报告里两处数字别抄岔。
- 1.2 的三条产品事实来自 C4 表的判据，C1 定稿前若 C4 有改动需同步。
- 字数约 300，排版后约 2/3 页，给 1.2 或 1.3 留扩写余地（截图编号插入点：1.3 后可放首页方向卡截图）。
