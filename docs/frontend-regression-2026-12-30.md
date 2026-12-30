# 前端交互回归走查记录（2026-12-30）

- 负责人：杜思翰（832404103）
- 环境：Windows 本地、Expo Web（`http://localhost:8081`，CI 模式）、Express 本地后端（`http://localhost:4000`，SQLite `dev.db`）、Edge / Playwright 1.66 headless
- 视口：430 × 932（手机宽度）；截图交付物另用 1280 × 900
- 演示账号：`demo@mu.ie`（seed 演示账号，昵称“揭仕涵”）
- 结论：**本轮要求的前端交互项全部通过**；语音后端接口与 Android 真机/真实音频出声未在本轮验证范围内，详见“边界与未验证项”。

## 一、逐项结果

| 检查项 | 操作步骤 | 实测结果 | 结论 |
|---|---|---|---|
| 个人中心新版布局 | 登录 demo 账号 → 点首页左上角个人信息图标 | 进入 `/profile`；页面包含“学习概览”“最近 7 天”“登录账号”“练习次数”等区块；`profile-bg.jpg` 背景图加载成功（1024 × 512）；中文界面文案正常 | 通过 |
| 个人页背景图 | 打开个人中心并检查页面内 `<img>` 实际加载尺寸 | `profile-bg.jpg`，`naturalWidth=1024`、`naturalHeight=512`，可见且无破图 | 通过 |
| 登录页背景图 | 打开 `/login` 并检查页面内 `<img>` | `auth-bg.jpg`，720 × 1280，加载成功；中文/EN 语言切换胶囊可见 | 通过 |
| 首页背景图 | 登录后检查首页 hero 背景图 | `home-hero-bg.jpg`，1200 × 520，加载成功；新版暖白 + 森林绿 hero 正常显示 | 通过 |
| 设置页“个性外观” | 个人中心更换头像为“绿叶” → 进设置页；再切 English 检查 | 中文设置页显示“个性外观”“已自定义 1 项”“当前：绿叶”“头像”；切英文后对应 `Language`、`Appearance`、`1 custom items`、`Current: Leaf`、`Avatar` | 通过 |
| 全局头像同步 | 个人中心把头像设为“绿叶” → 进入“我的库”（`/outline`）和设置页 → 再恢复“默认首字” | 个人中心头像显示绿叶图标；“我的库”页头头像同步为同一绿叶图标；设置页“当前：绿叶”；恢复“默认首字”后个人中心头像回到“揭”。首页 hero 左上角为固定的个人信息入口图标（不使用 `Avatar` 组件），因此不在头像同步范围内 | 通过 |
| 播客进度条点击 | 打开含 8 段对话的播客文档 → 点击进度条约 75% 位置 | 进度跳转生效，文本更新为“正在播放 第 7 / 8 段（主持人）” | 通过（测试播客文档随后被 seed 重置删除） |
| 中英文文案 | 设置页切 English → 依次看首页、搜索页、我的文档、文档详情、设置页；再切回简体中文 | 中文：首页 placeholder“搜我的材料，或直接问 AI 问题…”，搜索页麦克风 `语音输入`；英文：首页 placeholder `Search my materials or ask AI…`，搜索页 `Voice input`（中文 label 计数为 0），文档列表标题 `My Documents`，文档详情 `Read aloud` / `Listen while you read` 均显示；切回简体中文即时恢复 | 通过（发现 1 处文案差异，见下） |
| 语音输入（首页 / 搜索页） | 拒绝麦克风权限 → 检查提示；再授权并使用 fake media → 点麦克风 → 点停止 | 拒绝时提示“麦克风权限被拒绝：请在浏览器地址栏允许使用麦克风后重试”；授权后显示“正在聆听，请说话…”，按钮切换为“停止录音”；再点停止无报错退出，无页面异常 | 通过 |
| 提纲朗读条 | 打开提纲文档 → 点播放 → 点倍速 → 点暂停 | 显示“正在朗读 第 1 / 2 段”；点倍速后为 `1.25x` 且仍从第 1/2 段开始；点暂停显示“已暂停 · 点播放从当前段继续”；播放期间无页面报错 | 通过（真实出声见“未验证项”） |
| 页面运行错误 | 全流程监听 Playwright `pageerror` | 无未捕获运行时错误 | 通过 |
| 类型检查与 Web 生产构建 | `cd client && npx tsc --noEmit`；`npx expo export --platform web` | 两条命令均 exit 0；导出单个 web bundle（约 2.03 MB）到临时目录，未改动仓库文件 | 通过 |

## 二、发现与说明

1. **英文设置页标签为 `Language`，不是 `Interface language`**。旧回归脚本里的期望字符串已过时；以当前界面实际英文文案为准（`Language` / `Appearance` / `1 custom items` / `Current: Leaf` / `Avatar`），中文对应“界面语言 / 个性外观 / 已自定义 1 项 / 当前：绿叶 / 头像”。
2. **AI 未配置时的降级提示属于预期行为**。本地 `server/.env` 的 `AI_API_KEY` 为空：搜索页在材料库未命中时显示“材料库没有命中，AI 这次也没返回结果”；英文文档详情自动翻译会提示 `Translation is temporarily unavailable — please try again`。这不是前端文案或交互缺陷。
3. **首页 hero 不显示用户头像**。首页左上角“个人信息”入口是 hero 内的固定图标；用户预设头像在个人中心、我的库页头、设置页等使用公共 `Avatar` 组件的页面生效并同步。
4. **语音按钮是点按开始/点按停止**，不是按住说话；Web 端先请求麦克风权限再启动浏览器 `SpeechRecognition`，失败、拒绝权限、无语音、无设备、浏览器不支持均有中文提示，英文界面有对应英文文案。

## 三、边界与未验证项（勿写成已通过）

- **语音识别后端尚未接入**：本轮按约定只完成前端交互；`POST /api/voice/transcribe` 的服务端实现由陈奕闽负责。前端对 404 单独提示“语音识别服务尚未接入，请直接输入文字或稍后再试”。因此“说一句话 → 返回文字 → 自动搜索”的端到端链路未验证；Web fake media 仅验证了聆听态与按钮状态。
- **朗读真实出声未验证**：自动化环境（Playwright + Edge headless）中 `speechSynthesis.getVoices()` 返回 0 个语音，无法验证真实扬声器出声；已验证的是朗读条状态机、段落进度、倍速与暂停/继续的界面文案与状态切换。
- **Android / Expo Go 真机未实测**：本地仅执行 `npx tsc --noEmit`（通过）与 Expo Web 验证；原生录音（`expo-audio`）、麦克风权限框、`/voice/transcribe` 上传与原生 TTS 需真机或 Expo Go 验证。APK 真机检查由陈奕闽负责（1 月 2 日）。
- **演示视频无音轨**：最终 `demo.mp4` 为字幕演示（烧录中文字幕），不含旁白；见 `03_Submission/README.md`。

## 四、复现方式

1. 后端：`cd server && npx tsx src/index.ts`（4000）；前端：`cd client && npx expo start --web --port 8081`。
2. 用 `demo@mu.ie / demo1234` 登录 Expo Web（建议 Edge，手机宽度 430 × 932）。
3. 演示数据可运行 `cd server && npx tsx scripts/seed-demo.ts` 重置（会重置 demo 用户的语言、`uiPrefs` 与演示文档）。
4. 本次走查脚本与截图在临时目录 `%TEMP%\polaris-e2e\`（`regression.js`、`global-avatar.js` 等）；最终展示截图在 `03_Submission/04_Screenshots/`，最终视频在 `03_Submission/03_Demo_Video/`。