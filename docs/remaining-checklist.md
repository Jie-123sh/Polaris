# Polaris 剩余事项核对（2026-12-28 晚）

基线：`02_Workspace` 本地 `main` = `8ada654`（ahead 7，未 push，`origin/main` = `198248b`）；server 8 个测试文件 124 例全过、前后端 `tsc --noEmit` 0；45 个端点 / 14 个路由文件。本文只列「还没做的」，已完成项不重复。

图例：⬜ 未做 ｜ 🟡 半成品 / 待人工证据 ｜ ✅ 完成

## 一、课程交付缺口（都要真人或人工决策）

| 状态 | 项 | 现状 | 还差什么 | 谁配合 |
|---|---|---|---|---|
| ⬜ | 可用性走查 | `docs/usability.md` 是空骨架；`usability-record.csv` 未填；报告表 6.2 全为「待测」；NFR-05 与 Abstract 末句仍写 pending | 小组 3 人（揭仕涵、陈奕闽、杜思翰）各开新账号，按 `docs/usability-kit.md` 第 5 节跑五步 → 填 `usability-record.csv` → `node docs/usability-summary.mjs` → 回填表 6.2、6.2 正文、NFR-05 状态、Abstract 末句 → 重排 PDF 覆盖 `03_Submission/01_Final_Report/` | 三位组员 |
| ⬜ | Android 真机走查 | APK 存在但无人装过；NFR-06、05-testing 5.4、06-evaluation 6.1 都是「pending」 | 真机跑完整流程并记录：冷启动、社区键盘遮挡、`expo-document-picker` 选 PDF、接口耗时、拍照分流 | 有安卓手机的组员 |
| ⬜ | 演示视频重录 | `demo.mp4` 62.8 秒、0.8 MB、12-26 录，**未含拍照分流 / 四角裁剪 / 分层讲解** | 按 `docs/demo-script.md`（12-28 已重写为 9 镜头：主链路 1–7、拍照 8、导出 9）重录 1–3 分钟，满足 1–3 分钟要求 | 录制人 |
| 🟡 | 截图 | 4 张 12-26 版仍有效；脚本新增可选镜头 05-solve、06-export | 补拍可选，不补不影响提交 | 同上 |
| ⬜ | Git 推送 | 本地领先远端 7 笔（`7618259`、`7a89f64`、`2a73dec`、`0ddc9be`、`d650b41`、`19e6a34`、`8ada654`） | 推送前需本人确认；推完 `origin/main` 才与本地一致 | 揭仕涵确认 |
| ⬜ | 提交包 zip | `02_Project_Code/…zip` 按 `0ddc9be` 打（54.9 MB、325 条），不含 `d650b41` 之后的 3 笔 | 按最新 HEAD 重打 zip，更新 `03_Submission/README.md` 的基线与大小 | 可自动 |
| ⬜ | 个人贡献报告 | 只有 832404116 的中英两版；正文仍写「12 月 27 日重排 36 页 PDF」「后续 5 人可用性测试」 | 改这两处；另外两人是否写由组里定 | 揭仕涵 / 组员 |
| ⬜ | 1 月 22 日课堂展示 | `06_Pending_Materials/03_Presentation_20270122/` 只有 `说明.md` | PPT + 讲稿 + 现场演示步骤（可复用 `demo.mp4`、报告 PDF、4 张截图） | 全组 |
| 🟡 | 报告页数 | 38 页，超团队计划 20–25 页目标 | 组里定是否裁减（可裁测试明细表或数据库逐字段表） | 全组 |
| 🟡 | rubric 剩余 🟡 | 「核心功能符合预期 5 分」等真机走查；「视觉统一、体验良好 10 分」等可用性走查 | 随上面前两项一起消掉 | 同上 |

## 二、文档小不一致（可自动改）

| 位置 | 现在写的 | 实际 |
|---|---|---|
| 根 `README.md` 第 336 行 | zip「约 49 MB，含代码、docs、报告 PDF、APK 与演示视频」 | 54.9 MB，**不含 APK**；`03_Submission/README.md` 写的是对的 |
| `docs/rubric-checklist.md`、`02-requirements.md`、`05-testing.md`、`06-evaluation.md` 多处 | `03_Submission/Polaris_Team14_android.apk` | 实际路径 `03_Submission/05_Android_APK/Polaris_Team14_android.apk` |
| `docs/team-plan.md` §10 里程碑 | 仍写 D+5 12/16 视频+APK、D+14 12/25 提交 | 已过期，未标实际状态（可选：补一句实际时间线） |

## 三、程序离「真的能用」还差什么

### P0｜不解决，别人手机上就跑不起来

| 问题 | 证据 | 处理方向 |
|---|---|---|
| 后端只在本机 / 同一 Wi-Fi 可达 | `client/lib/api.ts` 仅认 `EXPO_PUBLIC_API_URL`，默认 `http://localhost:4000/api`；APK 里写死 `http://192.168.1.101:4000/api`；仓库无 Dockerfile、无部署配置、无域名 | 课程演示继续走 Expo Go + 同网段。长期用要能托管 Node + SQLite 且挂持久盘：Render 免费档 15 分钟休眠且免费服务不能挂盘；Fly.io 无新用户免费档，最低约 $2/月且支持卷；Railway 免费档每月 $1 额度不够常驻 |
| Release APK 很可能请求被系统拦 | 解包 `Polaris_Team14_android.apk` 看 `AndroidManifest.xml`：无 `usesCleartextTraffic`、无 `networkSecurityConfig`；targetSdk 36（Android 9+ 默认禁明文 HTTP），内置地址还是 `http://`。Expo 正确做法是装 `expo-build-properties` 并在 `app.json` 设 `android.usesCleartextTraffic: true`（直接改 manifest 会被 prebuild 覆盖）。未真机验证，但首屏登录报 `Network request failed` 的概率很高 | 要么后端上 HTTPS；要么装 `expo-build-properties` 重打一版仅用于演示的 APK，并在报告写明是演示配置 |
| APK 是旧版且覆盖面窄 | 12-26/27 构建，不含 12-27 晚的拍照分流与裁剪；arm64-v8a only；debug 签名；25.8 MB | 重打或在文档里明确「真机演示用 Expo Go 跑最新代码」 |
| 拍照「读图」走不通，实际退到 OCR | `server/.env` 没配 `AI_VISION_MODEL`，`env.ts` 回落到 `AI_MODEL`（deepseek-chat 不支持图片）→ 视觉失败 → tesseract OCR → 文本模型补讲 | 想真读图就配多模态模型（glm-4v-flash、qwen-vl-max 等）；否则报告和演示统一按「OCR 兜底」口径讲 |
| OCR 语言包不在提交包里 | `vision.ts` 读 `server/.ocr/{chi_sim,eng}.traineddata.gz`；本机有，zip 排除了 `.ocr` | 首次使用要联网下载；断网或校园网限制就失效。部署时预下载或随包带 |

### P1｜公开给别人用之前必须补

| 问题 | 证据 |
|---|---|
| 无速率限制、无 AI 额度上限 | `server/package.json` 无 rate-limit 依赖；登录、注册、`/solve`、`/search`、出题都是同步调 AI，按量计费且可无限刷 |
| 认证只有 7 天 JWT，无刷新、无找回密码 | `middleware/auth.ts` 的 `expiresIn: '7d'`；账号靠邮箱 + 密码，无邮件验证 / 重置入口 |
| CORS 全开、链路明文 HTTP | `server/src/index.ts` 是 `app.use(cors())`；局域网明文传密码 |
| 没测过生产形态 | 基准是 `tsx` 直跑，不是 `dist/`；表 6.1 只测 16 个非 AI 接口，AI 调用、`/plan` 三端点、BKT upsert 都没计时 |

### P2｜体验与质量

| 问题 | 证据 |
|---|---|
| 客户端零自动化测试、无 E2E | `client/package.json` 只有 `start/android/ios/web/typecheck`；124 例全在后端 |
| AI 路径不在测试套件，慢且看网络 | 服务端超时 30–60 s（`provider.ts` 30 s、`vision.ts` 60 s/45 s），客户端 60 s 超时；OCR 慢 |
| 单机假设 | SQLite 单文件、无并发用户验证、无备份策略 |
| 范围外但会被问 | 离线不可用；提醒只在首页到期列表，无推送；仅中文界面；iOS 未构建 |

## 四、参考链接

- Expo 自定义 Android 构建属性（`usesCleartextTraffic`）：<https://docs.expo.dev/versions/latest/sdk/build-properties/>
- 同一问题的实操例：<https://stackoverflow.com/questions/76475785/add-usescleartexttraffic-true-on-expo-react-native>
- 2026 年各平台免费档对比（Render 休眠 / 无持久盘、Railway 额度、Fly 无免费档）：<https://render.com/articles/platforms-with-a-real-free-tier-for-developers-in-2026>
- Render 免费档限制（750 小时/月、15 分钟休眠、盘要付费）：<https://render.com/hosting/nodejs>

## 五、建议顺序

1. **今晚/明天（可自动，半小时）**：重打 zip → 改 README 第 336 行与 APK 路径引用 → 推 7 笔（先确认）。
2. **本周（需人）**：三人各跑一次五步走查 + 真机走查 → 回填表 6.2 / NFR-05 / Abstract → 重排 PDF → 覆盖 `01_Final_Report/` → 重录视频（按新脚本第 8 镜头）。
3. **提交前**：重打含最新代码的 zip（若重录了视频同时替换 `demo.mp4`），确认 Moodle 两个文件为最新版。
4. **1 月 22 日前**：展示 PPT 与讲稿。
5. **可选（不在课程要求内）**：装 `expo-build-properties` 重打带 cleartext 与拍照新功能的 APK；后端上 HTTPS/托管；限流与 AI 额度上限。
