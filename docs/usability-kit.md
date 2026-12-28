# Polaris 可用性测试材料包（C5）

> 用途：给小组 3 位成员（P1–P3）各自做一遍 15 分钟内部可用性走查时，照着这份材料执行并记录。
> 口径（2026-12-28 定）：不找外部试用者，由小组 3 人各开一个新账号走五步；因三人都是开发者，结果按**内部走查**写，报告里注明熟悉度偏差，不写成独立用户研究。
> 状态：**协议与模板，尚未测试**。里面的表格都是空的，测完一场填一场；真实数据出来之前，报告 6.2、Table 6.2、NFR-05 和 Abstract 末句都保持现状（"pending / no data yet"），不要提前改。
> 对应任务：team-plan C5（小组 3 人内部可用性走查：记录任务完成率、卡住的步骤、原话引用）；对应报告 6.2 节的四步协议和 Table 6.2 的列。

---

## 1. 目标与判定标准

- **NFR-05 目标**：小组 3 名成员（P1–P3，揭仕涵 / 陈奕闽 / 杜思翰），每人在 **10 分钟内** 从新账号走完核心流程（注册 → 放入自己的材料 → 出题 → 答一轮 → 回首页说出今日复习方向），5 步都自己完成、不互相提示。
- **要产出的数字**：任务完成率（人 / 总人数）、每步独立完成率、首次看到方向耗时、卡住的步骤、原话引用、清晰度评分（1–5）。
- **产物**：测完后新建 `docs/usability.md`（记录每位参与者一行 + 原话），再把汇总填进 `docs/report/06-evaluation.md` 的 6.2 节和 Table 6.2。

---

## 2. 测试前准备（约 20 分钟）

| 项目 | 要求 |
|---|---|
| 参与者 | 小组 3 位成员（P1 揭仕涵 / P2 陈奕闽 / P3 杜思翰）；每人现场注册一个新账号，尽量用自己平时不开发的那一端（手机 Expo Go 或浏览器 Expo Web），操作时其他人不提示 |
| 设备 | 至少 2 台能跑的机器：装 Expo Go 的手机（扫 `npx expo start` 的二维码）或电脑浏览器开 Expo Web；提前确认能连上后端 `http://<电脑IP>:4000/api/health` 返回 200 |
| 账号 | 每位参与者用**新邮箱现场注册**（流程第 1 步就是注册）；提前确保后端数据库里没有该邮箱 |
| 备用材料 | 准备 1 段约 400–800 字的英文/中文课程笔记（纯文本）和 1 个 1–2 页的 PDF，放桌面；参与者没带自己材料时用这个 |
| 计时 | 手机秒表或电脑计时器，从主持人说 "Please begin" 开始 |
| 记录 | 打印或打开 `usability-record-template.csv`，复制成 `docs/usability-record.csv`（每人一行）+ 一份本文件第 6 节的单人记录表 |
| 知情同意 | 第 4 节一段话，读出或让对方看；同意后再开始 |
| AI Key | 不配 Key 也能跑（走规则降级）；为保证每次结果一致，测试时**可以不配** `AI_API_KEY`，在记录里写明 "fallback (no AI key)" 即可 |

---

## 3. 参与者与隐私

- 报告里只用代号 **P1–P3**，不写真实姓名、学号、联系方式。
- 内部走查要如实标注：参与者是开发者本人，熟悉界面，结论只能说明「新账号按五步能走通、哪里卡」，不能当成首次用户的完成率。
- 录音/录屏只在参与者明确同意后才做；不同意就只用手写记录。
- 原话引用只摘与卡点/理解相关的短句，去掉能识别身份的信息。
- 不补数据：没做的场次不写、没听到的话不编。

---

## 4. 知情同意与开场（主持人照着读）

**英文（建议照读）：**

> Hi, thanks for helping. I'm testing a study app called Polaris for our course project. It is not your exam and there are no wrong answers — I'm testing the app, not you. The session takes about 15 minutes. You'll try to use the app on your own while I watch and take notes. Please think aloud: say what you are looking at, what you expect to happen, and anything that confuses you. I can't answer questions about how to use it during the task, so if you get stuck just tell me what you would try next. With your permission I'd like to take written notes (and audio/photo only if you agree). Your name won't appear in the report; you'll be called P1, P2, and so on. You can stop at any time. Do you have any questions? Do you agree to take part?

**中文（对方更习惯中文时）：**

> 同学你好，麻烦帮我测一个学习 App，叫 Polaris，是我们课程项目的作品。这不是考试，没有对错，我测的是 App 不是你。大概 15 分钟。你自己操作，我在旁边只记录不提示。请你边操作边说出你在看什么、你觉得点下去会发生什么、哪里让你困惑。任务过程中我不能告诉你怎么用，卡住了就跟我说你下一步想试什么。可以的话我会记笔记（录音/拍照需要你另外同意）。报告里不会出现你的名字，只会写 P1–P3 这样的代号。随时可以停。有问题吗？同意参加吗？

同意后用一行记录：`P1 | 同意笔记：是 | 同意录音：否 | 平台：Expo Go Android | 日期：YYYY-MM-DD`。

---

## 5. 五步任务与完成判定

主任务（只给一次，不拆开教）：

> **English:** "Please use the app to: create an account, put in some of your own study material for one of your modules (you can paste text or import a file), generate practice questions from it, answer one round, and then go back to the home screen and tell me what it says you should revise today."
>
> **中文：** "请用这个 App：先注册一个账号，然后放一份你自己的课程复习材料进去（粘贴文字或导入文件都行），用它生成练习题，答一轮，最后回到首页告诉我它现在让你今天复习什么。"

| 步骤 | 参与者的目标 | 独立完成（Y/N）判定 | 开始计时的点 | 结束计时的点 |
|---|---|---|---|---|
| S1 | 注册并进入 App | 未让主持人指路、未让主持人代填 | 说开始 | 进入首页 |
| S2 | 放入一份材料（粘贴或导入 PDF/DOCX/PPTX） | 自己找到入口并提交成功 | 到达首页 | 看到提纲/卡组已生成 |
| S3 | 生成练习题 | 自己点出题并等到结果（规则或 AI 均可） | S2 结束 | 看到题目/卡组 |
| S4 | 答完一轮 | 自己完成一轮作答并提交 | S3 结束 | 看到结果页 |
| S5 | 回首页说出"今天让你复习什么" | 回到首页并用自己的话正确说出方向（哪份提纲/哪一节/为什么） | S4 结束 | 说出方向 |

**规则：**

- 每步只在参与者**明确卡住 30 秒以上**后，主持人才能开口："What would you try next?"；仍卡住 30 秒还没进展 → 该步记 **N**，并原话记下卡在哪、说了什么。
- 参与者选了 **游客模式（Guest）** 也算通过 S1，但备注 `guest`，因为协议写的是"create an account"；报告里分开说明。
- **首次看到方向耗时**（Time to first direction）：从说开始到参与者能说出首页方向的总时间（秒或 mm:ss），不要求每步都快；超过 10 分钟还没说出方向记 `DNF (>10:00)`。
- 清晰度评分：任务结束后问 "How clear was what the app told you to revise today? 1 = not clear at all, 5 = completely clear."，记 1–5。

**任务结束后 3 个访谈问题（都要记录原话）：**

1. Which step felt hardest or most confusing? What were you thinking at that moment?（哪一步最卡？当时怎么想的？）
2. What does the home screen tell you right now, in your own words? Why?（首页现在让你做什么？为什么它这么排？）
3. Would you open it again tomorrow? Why / why not?（明天还会打开吗？为什么？）

---

## 6. 主持人记录表（每位参与者一份）

```
Participant code: P__          Date: __ / __ / 2026
Facilitator: ______            Platform: Expo Go (Android / iOS) / Expo Web   AI: fallback (no key) / key
Consent: notes Y/N   audio Y/N

S1 注册          独立 Y/N   用时 __:__   卡点/原话：
S2 放入材料      独立 Y/N   用时 __:__   方式：粘贴 / 导入 PDF / DOCX / PPTX   卡点/原话：
S3 生成题目      独立 Y/N   用时 __:__   提供方：AI / fallback   卡点/原话：
S4 答一轮        独立 Y/N   用时 __:__   卡点/原话：
S5 说出今日方向  独立 Y/N   用时 __:__   原话：

独立完成步数（S1–S5 中 Y 的个数，___ / 5）
首次看到方向耗时：__:__ （从开始到 S5 说出方向；未完成写 DNF >10:00）
卡住的位置（步骤 + 一句原话）：
Clarity (1–5)：__
访谈原话 Q1：
访谈原话 Q2：
访谈原话 Q3：
主持人备注（如界面报错、网络波动、重新加载）：
```

---

## 7. 汇总方法（把原始记录变成报告里的数字）

| 指标 | 算法 | 写到哪里 |
|---|---|---|
| 参与者人数 | 实际完成的场次数 n（目标 3，小组 3 人各 1 场） | 6.2 第 1 段 |
| 任务完成率 | 独立完成全部 5 步的人数 ÷ n（NFR-05 要求 3/3 且 ≤10 分钟） | 6.2 第 1 段、NFR-05 状态 |
| 每步完成率 | 每步记 Y 的人数 ÷ n（可选，写进 `usability.md`） | `usability.md` |
| 首次看到方向耗时 | 各参与者耗时，写中位数 + 范围（如 "median 4:10, range 2:35–7:20"） | Table 6.2 "Time to first direction"、6.2 正文 |
| 卡点 | 按步骤归类，选 1–2 条代表性原话（引号逐字） | Table 6.2 "Blocking point"、6.2 正文 |
| 清晰度 | 各参与者评分的均值 + 范围（如 "mean 3.8, range 3–5"） | Table 6.2 "Clarity (1–5)"、6.2 正文 |

测完一场就在 `docs/usability-record.csv`（由 `usability-record-template.csv` 复制，不覆盖模板）里加一行，3 场填完后在 `02_Workspace/` 下运行：

```
node docs/usability-summary.mjs
```

脚本只读 CSV、不改任何文件，直接打印：人数、完成率、每步独立完成数、首次看到方向耗时的中位数与范围、清晰度均值与范围、最常卡点、NFR-05 建议状态、Table 6.2 可粘贴行和 6.2 正文那句英文数字；字段缺失或 `steps_unaided_of_5` 与五步不一致时会给出提醒。它只是算数工具，结果仍按第 7 节口径人工核对后再写进报告。

**NFR-05 怎么写：**

- 3 人均完成 5 步且都在 10 分钟内 → `Verified`，6.2 写完成率、中位耗时、主要卡点与原话，并注明是小组 3 人内部走查（开发者熟悉界面）。
- 只有 2/3 完成或有超时 → `Partially verified`，如实写完成率、卡点和原因，不写成"基本达成"；同时写明内部走查这一限制。
- 没测 → 保持现在的 `Not yet verified`，一段都别改。

---

## 8. 测完回填清单（逐项打勾）

- [ ] 复制 `docs/usability-record-template.csv` 为 `docs/usability-record.csv`（模板保留不动），3 场记录逐行填完，运行 `node docs/usability-summary.mjs` 得到汇总数字。
- [ ] 按第 9 节骨架新建或补全 `docs/usability.md`：表头 + 每位参与者一行（代号 P1…） + 原话引用 + 汇总数字；开头注明测试日期、平台、是否配 AI key。
- [ ] `docs/report/06-evaluation.md` 6.2 第 1 段：把 "No usability session has taken place yet…" 换成实际人数、完成率、耗时、清晰度；保留"未做 Android 真机"之类仍属实的保留项。
- [ ] 同文件 Table 6.2：把 `P1–P3 | 待测 | 待测 | 待测 | 待测` 换成每人一行（`| P1 | 5/5 | 4:10 | 卡在第 3 步，原话 "…" | 4 |`），并在 6.2 保留「内部走查、非独立用户研究」这句限制。
- [ ] 同文件 6.3 / Table 6.4 的 NFR-05 行：按第 7 节规则改 Status 与 Basis，指向 `docs/usability.md` 与 Table 6.2。
- [ ] `docs/report/00-abstract.md` 末句：把 "usability session … still pending" 改为已完成的结论（完成率 + 是否达标）。
- [ ] `docs/report/06-evaluation.md` 末尾 "Scope boundaries kept" / 6.4 里引用 6.2 的句子，核对是否还成立。
- [ ] 重排 PDF：在 `docs/report/pdf-build/` 下 `npm install` 后执行 `python build_report.py`（依赖与说明见该目录 `README.md`），确认页数并检查目录页码自动更新；当前 36 页，如课程严格限制 20–25 页需先裁减测试明细或数据库逐字段表。
- [ ] 在 `docs/logs/worklog-2026-12-25.md` 或当日日志加一行：测试日期、人数、完成率。

---

## 9. 附：可直接复制的 `docs/usability.md` 骨架

```markdown
# Usability sessions — Polaris（C5）

- Dates: 2026-__-__
- Participants: the three team members (codes P1–P3; no names recorded in this file); internal walkthrough, not an independent user study
- Platform: Expo Go on Android / Expo Web; AI key: not configured (rule-based fallback)
- Protocol: docs/report/06-evaluation.md §6.2 (5 steps, 10-minute target)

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

## Quotes

- P_ on __: ""
- P_ on __: ""

## Notes and limits

- Android on-device checks (keyboard overlap, document picker) remain separate manual items in docs/team-plan.md §10.
```
