# 语音前端交互说明（杜思翰，2026-12-30）

本文件约定前端已实现的语音交互、与后端语音服务的接口字段，以及文案 key，供陈奕闽接入语音识别服务时对齐。

## 1. 已实现的前端交互

| 位置 | 交互 | 文件 |
|---|---|---|
| 首页搜索 / 答疑入口 | 搜索框右侧麦克风按钮；点击后请求麦克风权限并聆听，识别结果自动填入并跳到搜索页发起问答；失败 / 权限被拒在搜索框下方给出提示 | `components/VoiceMicButton.tsx`、`lib/voiceInput.ts`、`app/(tabs)/index.tsx` |
| 搜索 / 答疑页 | 输入框右侧麦克风按钮；识别结果填进输入框，可修改后再点「搜索 / 问 AI」 | `app/search.tsx` |
| 提纲 / 文档详情 | 「朗读提纲」条：播放 / 暂停（从当前段继续）、倍速（1x → 1.25x → 1.5x → 2x 循环）、进度条；提纲、检索问答、对比表、速记单、讲解概览文字稿都可用 | `components/ReadAloudBar.tsx`、`lib/readAloud.ts`、`app/documents/[id].tsx` |

语音输入在 Web 上使用浏览器 Web Speech API（Chrome / Edge 支持），识别语言跟随当前界面语言：中文 `zh-CN`、英文 `en-US`。朗读使用 `expo-speech`，每段按 `speechLangFor()` 自动判断中英文语音。

## 2. 与后端的接口约定（Expo Go / Android / iOS）

Web Speech API 在 Expo Go 里不可用，原生端走「录音 → 上传转写」：

- 请求：`POST /api/voice/transcribe`，`multipart/form-data`
  - `audio`：录音文件（Android 一般为 `voice.m4a`，`audio/mp4`；Web 回落为 `voice.webm`，`audio/webm`），最长 30 秒
  - `locale`：`zh` 或 `en`（`api.upload()` 会自动追加当前界面语言）
  - 需要登录时沿用 `Authorization: Bearer <token>`（`api.upload()` 已自动携带）
- 成功响应（200）：`{ "text": "识别出的文字" }`
- 失败响应：沿用后端统一错误体 `{ "error": { "code": "...", "message": "..." } }`
  - 前端对 `404` 单独提示「语音识别服务尚未接入，请直接输入文字或稍后再试」
  - 其余错误统一提示「语音识别失败，请再试一次或直接输入文字」
- 超时：`api.upload` 为 120 秒；建议服务端把单次转写控制在 20 秒内

若后端最终采用其他路径或字段，只需改 `client/lib/voiceInput.ts` 中的 `api.upload('/voice/transcribe', form)` 和响应里的 `text` 取值。

## 3. 权限与失败提示文案

所有提示都会随界面语言切换英文（`lib/en.part2.ts` 已补齐译文）：

- 权限请求前：「首次使用会请求麦克风权限，只用于把语音转成文字」
- 聆听中：「正在聆听，请说话…」/ 实时回显「正在聆听：{0}」
- 原生录音中：「正在录音，再点一次麦克风结束并识别…」/ 转写中「正在识别语音…」
- 权限被拒：Web「麦克风权限被拒绝：请在浏览器地址栏允许使用麦克风后重试」；原生「需要麦克风权限才能语音输入：请在系统设置中允许 Polaris 使用麦克风，或直接输入文字」
- 无麦克风：「没有检测到可用的麦克风设备」
- 没听到声音：「没有听到声音，请靠近麦克风再试一次」/「没有听清，请再说一次或直接输入文字」
- 网络异常：「语音识别网络异常，请检查网络后重试（也可以直接输入文字）」
- 浏览器不支持：「当前浏览器不支持语音识别，请使用 Chrome 或 Edge 浏览器，或直接输入文字」
- 朗读失败：「朗读失败：设备不支持或语音服务不可用，请检查系统语音设置后重试」
- 无内容：「暂无可朗读内容」

## 4. 验证记录（2026-12-30）

- Web（Edge / Chromium，Expo Web `localhost:8081`）：
  - 麦克风按钮在首页搜索框、搜索页显示正常
  - 拒绝麦克风权限时显示权限被拒提示（Playwright 实测）
  - 授予麦克风并模拟设备时进入「正在聆听，请说话…」，按钮变为停止键，再点停止可退出（Playwright 实测）
  - 提纲详情显示「朗读提纲」条；点播放进入「正在朗读 第 1 / 2 段」，点倍速到 `1.25x` 并从当前段重播，点暂停显示「已暂停 · 点播放从当前段继续」（Playwright 实测）
  - Web 生产构建通过：`npx tsc --noEmit` exit 0，`npx expo export --platform web` 成功生成单文件 bundle（2026-12-30 复检）
- Expo Go / 原生：
  - `npx tsc --noEmit` 通过（2026-12-30 复检）；本轮未做 Android 真机实测
  - 真机麦克风权限与录音转写依赖后端 `/api/voice/transcribe`，后端尚未接入，真机实测由陈奕闽在语音服务合并后补充

## 5. 依赖变更

- 新增 `expo-audio ~1.1.1` 与 `expo-asset ~12.0.14`（Expo SDK 54 对应版本），用于原生端录音；`app.json` 的 plugins 自动加入 `expo-audio`、`expo-asset`。
- 未改动 `client/lib/i18n.ts`、`client/theme.ts` 与其他队友文件。