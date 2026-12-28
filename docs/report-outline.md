# 报告结构与写作要求

对应作业说明 Report Structure（PDF 第 7-10 页）。目标篇幅 20-25 页，不含附录。

## Abstract

一段话讲完：做的是什么 App、给谁用、用了什么技术、做出了什么结果、验证了什么。
结果要给数字（接口数量、页面数量、测试用例通过数、响应时间），不要只写「效果良好」。

## 1. Introduction

- **Background and motivation**：这类需求现在有什么问题，为什么值得做一个 App。
- **Problem statement**：一句话说明要解决的具体问题。
- **Target users**：描述清楚目标用户，最好有一个人物画像。
- **Project goals and scope**：要做什么，明确不做什么（scope 边界写得清楚反而是加分）。

## 2. Requirements Analysis

- **Functional requirements**：编号 FR-01、FR-02，每条可验证。
- **Non-functional requirements**：性能、安全、可用性，每条给可测指标（如接口 P95 < 300ms）。
- **User stories / use cases**：每个核心场景一条，格式「作为…我想要…以便…」。

## 3. System Design

- **Overall system architecture**：一张架构图（客户端 / API / 数据库 / AI 服务）。
- **App structure**：页面清单 + 导航流程图。
- **UI/UX design**：线框图或原型截图，说明设计取舍。
- **Database design**：ER 图 + 每张表的字段说明（可由 Prisma schema 生成）。

## 4. Implementation

- **Development environment and tools**：Node / Expo 版本、编辑器、测试工具。
- **Key technologies**：为什么选这套技术栈。
- **Core functionalities**：每个核心功能怎么实现的，配流程图或关键逻辑伪代码。
- **Important code components**：摘要级说明，不贴整段代码。指出文件路径，说明职责。

## 5. Testing

- **Testing strategy**：单元测试 / 集成测试 / 手工 UI 测试各覆盖什么。
- **Test cases**：表格形式，编号、输入、预期、实际、结果。
- **Results and bug fixes**：通过率；挑 2-3 个真实 bug 写「现象 → 原因 → 修复」。

## 6. Evaluation

- **Performance evaluation**：接口响应时间、冷启动时间，给测量方法。
- **UX evaluation / user feedback**：小组 3 人内部走查（各开新账号跑五步，记录完成情况与反馈，注明非独立用户研究）。
- **Requirement comparison**：预期需求 vs 实际交付，逐条打勾或说明未完成原因。

## 评分点映射

| 报告章节 | 直接对应的评分项 |
|---|---|
| 2 Requirements Analysis | 功能 25 中的「核心功能符合预期」 |
| 3 System Design | 技术实现 30 中的「后端结构清晰、API 明确」 |
| 3 UI/UX design | UI/UX 20 |
| 4 Implementation | 技术实现 30 中的「代码整洁」 |
| 5 Testing | 技术实现 30 中的「认证与校验恰当」 |
| 6 Evaluation | 完整性 5 |
