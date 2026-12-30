# Polaris — 提交说明（Group 14）

> 课程：CS385FZ Mobile Application Development · Final Project · Group 14
> 代码仓库：https://github.com/Jie-123sh/Polaris
> 本说明维护人：杜思翰（832404103，前端与交互）
> 最后更新：2026-12-30

本目录（`03_Submission/`）存放最终提交材料。任务分工与截止日期依据 2026-12-29 群文件《Group14_剩余任务与分工_20261229.md》：陈奕闽负责评估与报告、Final Report、Android APK 与最终 ZIP；杜思翰负责前端与交互、演示视频、展示截图、本 README 与个人 AI 工具使用报告。**最终打包、Moodle 上传与回验由陈奕闽完成。**

## 一、交付物清单（截至 2026-12-30）

| 交付物 | 当前位置 / 文件名 | 当前状态与说明 |
|---|---|---|
| Final Report（PDF） | `03_Submission/CS385_Final_Report_Team14.pdf` | **2026-12-29 版，42 页**（陈奕闽排版增补第 7 节 AI 工具使用说明）。计划 1 月 4 日由陈奕闽补写最新 UI、语音功能、可用性结果与真机结果并重排；最终页数以重排后版本为准。提交版计划移至 `03_Submission/01_Final_Report/`（由陈奕闽创建与更新）。 |
| Android APK | `03_Submission/Polaris_Team14_android.apk` | **2026-12-26 版，25.8 MB**（arm64-v8a release，debug 签名）。陈奕闽计划 1 月 2 日补全明文 HTTP 配置并重打，移至 `03_Submission/05_Android_APK/Polaris_Team14_android.apk`；**当前文件不是最终 APK**。 |
| 演示视频 | `03_Submission/03_Demo_Video/demo.mp4` | **已更新（2026-12-30 录制版）**：2 分 02 秒（00:02:01.88），1280 × 720，H.264 High / yuv420p / 25 fps，约 1.7 MB；**无音轨**，采用烧录在画面底部的简体中文字幕。详见第四节。 |
| 展示截图 | `03_Submission/04_Screenshots/01-home.png`、`02-library.png`、`03-quiz.png`、`04-community.png` | **已更新（2026-12-30 重截版）**：4 张均为 1280 × 900 PNG，对应新版配色首页、我的库、练习答题页、社区页。详见第五节。 |
| 个人 AI 工具使用报告（杜思翰） | `03_Submission/02_AI_Tool_Reports/832404103_Du_Sihan_AI_Tools_Report.pdf`（源稿 `.md` 同目录） | **已新增（2026-12-30）**：2 页英文，说明杜思翰在语音前端、回归测试、录屏字幕与文档核对中的 AI 使用方式与核查责任。陈奕闽的个人报告由陈奕闽自行提交。 |
| 最终 ZIP | 待生成（陈奕闽） | **截至 2026-12-30 尚未生成**。由陈奕闽在 1 月 6–7 日基于最终 `main` 运行 `scripts/pack-submission.py` 重打，解压到新目录校验后上传 Moodle。最终 ZIP 的基线、SHA-256 与大小以打包时校验值为准，本 README 不预填。 |
| 代码基线 | GitHub `Jie-123sh/Polaris` | 当前提交说明分支：`feat/voice-frontend-and-submission-2026-12-30`（基于 `main` `48e4af7`；合并后以 `main` 最终提交为准）。最终 ZIP 基线 = 该分支合并后的最终 `main`。 |

> 旧版根目录 `Polaris/demo.mp4`（约 62.8 秒，旧蓝白主题）仍保留在仓库根目录作历史参考，**不是本次提交视频**；提交使用 `03_Submission/03_Demo_Video/demo.mp4`。

## 二、提交前仍需陈奕闽完成的事项

1. 语音识别后端接入与测试，并与前端联调；真机验证麦克风权限、录音上传与朗读。
2. 可用性走查：按 `docs/usability-kit.md` 完成 5 步走查并填写 `docs/usability-record.csv`（参与者为陈奕闽、杜思翰和 1 位同学），运行汇总脚本并回填报告。
3. Android 真机检查、明文 HTTP 配置与 APK 重打，移至 `03_Submission/05_Android_APK/`。
4. Final Report 增补与重排，覆盖 `03_Submission/01_Final_Report/` 提交版。
5. 基于最终 `main` 重打 ZIP、解压校验、Moodle 上传与回验，并回填本 README“最终 ZIP”一行。

## 三、语音功能说明

语音功能按分工拆为前端交互（杜思翰）与后端识别服务（陈奕闽），约定契约如下：

- 后端契约：`POST /api/voice/transcribe`，`multipart/form-data`，字段 `audio`（文件），并自动附带 `locale`；成功返回 `200 {"text": "..."}`。
- 前端已实现（Web 端 + 原生代码路径，TypeScript 通过 `npx tsc --noEmit`）：
  - **麦克风语音输入**：首页搜索栏与搜索页各有一个麦克风按钮（`client/components/VoiceMicButton.tsx` + `client/lib/voiceInput.ts`）。点按开始、再点停止；聆听时按钮变红并显示“正在聆听，请说话…”，识别后自动把文字填入搜索框并跳转搜索。Web 端先请求浏览器麦克风权限，再调用浏览器 `SpeechRecognition` / `webkitSpeechRecognition`（`zh-CN` / `en-US` 随界面语言切换）；原生端用 `expo-audio` 录音后上传 `audio` 到 `/voice/transcribe`，最长 30 秒自动停止。
  - **权限与失败提示**：权限被拒绝、无麦克风、未检测到语音、网络异常、浏览器不支持、录音启动失败等均有中文提示及对应英文文案；后端未接入（404）时明确提示“语音识别服务尚未接入，请直接输入文字或稍后再试”，不会静默失败。
  - **提纲朗读**：普通文档（提纲、对比表、速记单、讲解概览的文字稿等，思维导图与播客播放器除外）详情页在正文上方显示“朗读提纲”条（`client/components/ReadAloudBar.tsx` + `client/lib/readAloud.ts`），基于 `expo-speech` 按段朗读，支持播放/暂停（暂停后从当前段继续）、倍速循环（1× / 1.25× / 1.5× / 2×，切换即时从当前段重播）、段落进度显示；自动去除 Markdown 标记并中英文自动选语音。
  - **中英文文案**：新增文案均已加入 `client/lib/en.part2.ts`；英文界面下按钮标签为 `Voice input` / `Stop recording` / `Read aloud` 等。
- 现状与限制：前端交互已在 Expo Web 验证（见 `docs/frontend-regression-2026-12-30.md`）；**截至 2026-12-30 本地后端尚未接入 `/api/voice/transcribe`**，端到端语音转文字与 Android 真机录音/TTS 需陈奕闽接入后端并完成真机验证后更新本节。Playwright 自动化环境无 `speechSynthesis` 语音包，朗读真实出声未在自动化中验证。
- 前端实现说明详见 `client/VOICE_UI.md`；依赖变更见 `client/package.json`（`expo-audio ~1.1.1`、`expo-asset ~12.0.14`）与 `client/app.json`。

## 四、演示视频说明（`03_Demo_Video/demo.mp4`）

- 规格：时长 00:02:01.88；1280 × 720；H.264 High、yuv420p、25 fps；大小约 1.78 MB（1,784,069 字节）；**无音轨**，画面底部烧录简体中文字幕（共 15 段，品牌结尾句为森林绿底白字）。
- 录制方式：Expo Web（1280 × 720 视口）真实操作演示账号录制，经 ffmpeg 合成字幕；未使用静态拼接或伪造界面。
- 内容顺序（15 段字幕）：
  1. 新版配色登录页 → 演示账号登录；
  2. 首页 hero、待复习/掌握度/今日方案、均衡/碎片轻松/薄弱攻坚三套预设；
  3. 切到“碎片轻松包”、再切回“均衡提分包”，滚动到“AI 学习包工坊”；
  4. 打开思维导图并点“展开全部”；
  5. 返回“我的库” → React Native 文件夹（6 份学习资料：导图/提纲/对比表速记单/播客概览/题目）；
  6. 打开提纲详情，滚动到“朗读提纲”条，播放（显示“正在朗读 第 1 / 2 段”）、倍速 1.25×、暂停；
  7. 返回首页点麦克风，显示红底停止键与“正在聆听，请说话…”，点停止退出；
  8. 设置切 `English` → 英文首页 → 回设置点“简体中文”切回中文（演示中文字幕已同步说明两段操作）；
  9. 我的库长按 React Native 文件夹 → 个性化面板选“梅子手账”并开启置顶 → 关闭后显示紫色梅子图标与“置顶”徽标；
  10. 错题页 → 社区页 → 绿底品牌结尾“Polaris · 把笔记变成题，答错的题会自己回来找你”。
- 已知限制：无旁白音轨；音频朗读与语音识别仅展示界面状态（自动化环境无真实语音输出且后端语音接口未接入）；约 30 秒处文档加载有短暂 loading，可接受。

## 五、展示截图说明（`04_Screenshots/`）

4 张均为 2026-12-30 使用演示数据、Edge 1280 × 900 视口实拍：

| 文件 | 画面 | 关键内容 |
|---|---|---|
| `01-home.png` | 首页 | 暖白 + 森林绿 hero；`11 道待复习`、`25% 掌握度`、`4 步今日方案`；搜索框右侧麦克风按钮；均衡/碎片/薄弱三套预设 |
| `02-library.png` | 我的库 | `2 个科目文件夹 · 7 篇材料 · 平均正确率 67%`；React Native（雾蓝图标，`6 篇文件 · 6 张题到期`）与 MySQL（暖驼图标，`1 篇文件 · 5 张题到期`）默认样式，无置顶徽标 |
| `03-quiz.png` | 练习页 | 第 1 / 6 题选择题“关于 useEffect 的依赖数组，下列说法正确的是？”未作答状态 |
| `04-community.png` | 社区页 | 2 条待解决（Prisma EPERM、翻页动画）+ 2 条已解决（Expo Router (tabs)、useEffect 双执行） |

## 六、前端回归走查摘要

完整记录见 `docs/frontend-regression-2026-12-30.md`。本轮在 Expo Web（430 × 932）实测通过：个人中心新版布局、三张背景图（登录/首页/个人页）加载、设置页“个性外观”与英文文案、全局头像同步（个人中心 → 我的库 → 设置页；恢复默认首字后复位）、播客进度条点击跳转（第 7 / 8 段）、中英文切换、麦克风权限拒绝提示与聆听态、提纲朗读播放/暂停/倍速状态。未验证项：语音识别后端端到端链路、朗读真实出声、Android/Expo Go 真机；原因已记录在走查文档，报告中请勿写成已通过。