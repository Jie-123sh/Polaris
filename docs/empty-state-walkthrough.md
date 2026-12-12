# 空状态与新账号走查（B5）

日期：2026-12-12 ｜ 执行：揭仕涵（代 B 线）｜ 方式：逐页静态走查渲染路径 + 边界测试实测空库响应（`server/tests/boundary.test.ts` 的空库组，24 用例全过）

结论：**无白屏风险点，无 undefined 渲染点，空库均有引导文案**。走查中修掉一处过期指代（见末节）。

## 逐屏结果

| 页面 | 空态表现 | 依据 |
|---|---|---|
| 首页 `(tabs)/index` | `focusItems.length === 0` 显示引导；下方卡组列表空态有文案 | index.tsx:66、140 |
| 我的库 `(tabs)/outline` | 「库还是空的」+ 引导贴材料；掌握度条仅在有值时渲染 | outline.tsx:60、98 |
| 错题本 `(tabs)/wrong` | 「答错的题会自动收进这里」 | wrong.tsx:60 |
| 社区 `(tabs)/community` | `questions.length === 0` 空态分支 | community.tsx:95 |
| 文档列表 `documents/index` | 「还没有文档」+ 指路（已修指代，见下） | index.tsx:47 |
| 提纲详情 `documents/[id]` | `doc.deck ?` 三元，无卡组不显示空引用 | [id].tsx:124 |
| 卡组详情 `deck/[id]` | `cards.length === 0` 空态分支；`options.length > 0` 才渲染选项 | [id].tsx:103、117 |
| 答题 `quiz/[deckId]/index` | `cards.length === 0` 提前返回空态；选项仅在 `type === 'mc'` 分支渲染 | index.tsx:42、87 |
| 成绩 `quiz/[deckId]/result` | 全对显示「全部答对」，错题空数组走 else | result.tsx:43-48 |
| 复习队列 `review` | 「今天没有到期题目」+ SM-2 说明 | review.tsx:71 |
| 练习入口 `practice` | 「还没有卡组」+ 指路首页 | practice.tsx:69 |
| 个人信息 `profile` | `stats?.` 全程可空链；周正确率除零已判 0；`last7Days` 服务端恒返回 7 项 | profile.tsx:30-33、stats.ts |
| 设置 `settings` | 表单页，无数据依赖 | — |
| 登录 / 注册 | 表单页，校验有最小长度提示 | — |
| 新建提纲 `library/new` | 50 字下限实时提示「还差一点」 | new.tsx:26 |
| 新建卡组 `deck/new` | 20000 字计数器 + 50 字下限校验 | new.tsx:71、103 |
| 拍照解题 `solve` | `res.assets?.[0]` 可空链；`steps.length > 0` 才渲染分步 | solve.tsx:49、162 |
| AI 检索 `search` | 2 字下限；`hits.length > 0` 才渲染出处列表 | search.tsx:21、107 |
| 发帖 `community/new` | 表单页，标题 4 字下限 | new.tsx:16 |
| 问题详情 `community/[id]` | 0 回答显示「还没有人回答」 | [id].tsx:93 |

## 服务端空库实测（boundary.test.ts 空库组）

新注册账号对 `/library`、`/library/focus`、`/documents`、`/review/queue`、`/stats` 五个接口全部 200：空数组、空 items、全 0 汇总，方向页空库仍返回非空 `headline` 文案，不 500。

## 本次修掉的

- `documents/index.tsx` 空态指路写「在『提纲』页生成后点保存」，但 Tab 名 12-11 已改为「我的库」，新用户按文案找不到「提纲」页。已改为「在『我的库』页生成后点保存」。
