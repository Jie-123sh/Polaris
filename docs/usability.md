# Usability walkthrough — Polaris（C5）

> 状态：**尚未测试**。本文件是空骨架，3 场内部走查后逐行填入；在那之前报告 6.2、Table 6.2、NFR-05 与 Abstract 末句保持"待测"，不要引用本文件当数据。

- Dates: 2026-__-__
- Participants: the three team members (codes P1–P3; no names recorded in this file)
- Type: **internal walkthrough**, not an independent user study — the participants built the app, so the result shows whether the five-step flow works from a new account and where it stalls, not how a first-time user would perform
- Platform: Expo Go on Android / Expo Web; AI key: not configured (rule-based fallback) / configured
- Protocol: `docs/usability-kit.md`（对应报告 06-evaluation.md §6.2；5 步、10 分钟目标）
- Raw records: `docs/usability-record.csv`（由 `usability-record-template.csv` 复制，P1–P3 三行）

## Per-participant record

| Participant | Platform | S1 register | S2 add material | S3 generate | S4 one round | S5 say direction | Steps unaided (of 5) | Time to first direction | Blocking point (step + verbatim) | Clarity (1–5) |
|---|---|---|---|---|---|---|---|---|---|---|
| P1 | | | | | | | | | | |
| P2 | | | | | | | | | | |
| P3 | | | | | | | | | | |

## Summary

- Completion rate: __ / __ team members completed all five steps from a new account within 10 minutes (NFR-05 target: all three; internal walkthrough).
- Median time to first direction: __:__ (range __:__–__:__).
- Most common blocking point: __
- Clarity: mean __ (range __–__).
- Numbers produced by: `node docs/usability-summary.mjs`（输出粘到这里后人工核对）。

## Quotes

- P_ on __: ""
- P_ on __: ""

## Notes and limits

- 只记录实际发生的事：没跑的场次不写、没听到的话不编；报告只用代号 P1–P3。
- 三人都熟悉界面，结论只能当内部走查用，不冒充首次用户完成率。
- Android on-device checks (keyboard overlap, document picker) remain separate manual items in docs/team-plan.md §10.
