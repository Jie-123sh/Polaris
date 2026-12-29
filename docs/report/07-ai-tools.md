<div style="page-break-before: always;"></div>

# 7. Use of AI Tools

AI tools were used as development aids and as an optional runtime service in Polaris. They did not replace the team's decisions on requirements, design, data rules or submission content: AI output was treated as a draft that had to be reviewed, executed and corrected before it was kept.

## 7.1 Tools used and their roles

### Table 7.1 — AI tools used in the project

| Tool | Role | Main uses |
|---|---|---|
| Doubao Work (Doubao AI desktop assistant) | Development assistant | Codebase inspection, React Native/Expo frontend and Express/TypeScript/Prisma backend edits, refactoring, debugging, test-case suggestions, bilingual UI copy and documentation drafts. Used in the local workspace with access to project files; prompts supplied file paths, constraints, error output and acceptance criteria. |
| DeepSeek API (OpenAI-compatible chat endpoint, `deepseek-chat` default) | Product runtime service, not a coding assistant | Powers outline summarisation, question generation, photo-solve explanations and material-grounded search inside the app. Configured through environment variables (never committed); rule-based and OCR fallbacks remain available when no key or vision model is configured. |

## 7.2 How AI was used

Work was broken into small, verifiable changes rather than open-ended requests. For each change the relevant route, component, schema or error message was identified first, the assistant was asked to inspect the surrounding code and keep the edit minimal, and the result was then checked locally. Typical tasks were implementing or refactoring screens and API routes, adjusting UI states and bilingual strings, reproducing runtime errors, proposing boundary test cases and drafting documentation sections.

The team retained ownership of decisions. Features, data model rules, scope boundaries and UI compromises were agreed by the group; AI proposed options and produced code or text for review. No assistant was allowed to commit, push or submit work on its own, and secrets such as API keys stayed in `.env` rather than in prompts or version control.

## 7.3 Checking, revising and owning AI-generated content

**Code and behaviour.** Every accepted change was read as a diff and checked with strict TypeScript (`npx tsc --noEmit` in both packages), the Vitest suites for API boundaries, authentication, ownership, scheduling, BKT mastery and planning, and manual API checks against SQLite data. Features were then exercised in Expo Web at phone width with a demonstration account, covering empty, loading, error and partial states; the bilingual switch and the main navigation paths were checked in the same way. UI changes that looked plausible in code were rejected when they proved inconsistent in the running app. For example, a fixed "generate all" action was replaced by a state-aware action that only fills missing study-pack items and shows a completed state; secondary-page back controls were unified on the native stack header and duplicate in-page headings were removed.

**Product AI output.** Generated outlines, questions and explanations were compared with the source material and checked for language, structure and answerability; the missing-key and OCR-failure paths were tested separately so that degraded output is labelled rather than hidden. When English mode still produced Chinese interface labels or generated content, the server-returned strings and generation prompts were localised and the flow was re-tested end to end.

**Documentation and reporting.** AI-drafted text was checked against the code, test output and measured results; inaccurate counts, overclaimed completion and internal writing notes were removed before the final PDF was built. All final files, including this report, were reviewed by the team, which remains accountable for their content.