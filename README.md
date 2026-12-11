# CS385-final-project

**CS385FZ Mobile Application Development — Final Project**
Maynooth International Engineering College · 2026-27 Semester 1

| 项 | 内容 |
|---|---|
| Author | SHIHAN JIE (GitHub: [@Jie-123sh](https://github.com/Jie-123sh)) |
| 学号 | 【待补】 |
| 提交形式 | 小组（3 人）· team【待补】 |
| 当前状态 | 主题已定，方案与分工见 `docs/team-plan.md` |

## 项目简介

把课件、笔记、讲义粘进去，自动生成选择题和填空题；答错的题进错题本，按遗忘曲线重新出现，直到记住为止。

目标用户是考前复习的大学生：看笔记会产生「我记住了」的错觉，做题才能暴露漏洞。同类产品有 Quizlet、Knowt、RemNote，本项目的取舍是只做「一段文字 → 一套题」这一条链路，不做卡组市场、社区和社交。

## 技术栈

| 层 | 选型 | 状态 |
|---|---|---|
| 前端 | React Native + Expo (Expo Router) | 待生成 |
| 后端 | Node.js + Express + TypeScript | 待生成 |
| 数据库 | SQLite + Prisma | 待生成 |
| 认证 | JWT | 待实现 |
| AI 能力 | OpenAI 兼容接口（默认 DeepSeek），无 key 时降级为规则解析 | 待实现 |

## 目录结构

```
CS385-final-project/
├── client/          # Expo 前端（待生成）
├── server/          # Express 后端（待生成）
├── docs/            # 报告大纲、评分点核对表
├── assets/          # 截图、演示视频、图表源文件
└── README.md
```

## 安装与运行

【待补 —— 主题确定、脚手架生成后补全：环境要求、两条启动命令、环境变量说明】

## 截图与演示

【待补 —— 至少 4 张界面截图 + 1-3 分钟演示视频链接】

## 开发进度

- [x] 初始化仓库与目录结构
- [x] 报告大纲与评分点核对表
- [ ] 确定应用主题
- [ ] 生成前端 / 后端脚手架
- [ ] 用户注册与登录
- [ ] 核心功能
- [ ] AI 能力接入
- [ ] 测试
- [ ] README 截图与演示视频
- [ ] 提交报告 PDF

## 课程要求对照

评分细则见 [`docs/rubric-checklist.md`](docs/rubric-checklist.md)，报告结构见 [`docs/report-outline.md`](docs/report-outline.md)，完整方案与三人分工见 [`docs/team-plan.md`](docs/team-plan.md)。
