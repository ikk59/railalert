# 项目文档索引

> 铁路轨道异常检测数据流 + AI分析 + 实时可视化预警系统
>
> **v2.5 文档整合**：14 份核心 → **9 份核心 + 1 份阅读路径 + 1 份远期规划** = 11 份。
> 原 `IMPROVEMENTS.md` / `FRONTEND-BRIEF.md` 已并入 `ROADMAP.md` 附录 / `FRONTEND-REDESIGN.md` §六-§八/§十一。

---

## 文档列表

| 文档 | 说明 |
|------|------|
| [START-HERE.md](./START-HERE.md) | **🆕 阅读路径指南**（新来 / 改代码 / 加功能 / 学原理 4 条路径） |
| [CURRENT_STATE.md](./CURRENT_STATE.md) | **代码实际状态快照**（v2.4 事实基准，优先阅读） |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | 系统架构文档：整体架构、后端/前端模块拆解、技术栈总览 |
| [DEVELOPMENT.md](./DEVELOPMENT.md) | 开发指南：项目结构、代码规范、备份管理、文档维护约定 |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | 部署与运维指南：环境要求、启动流程、环境变量、生产部署、常见问题 |
| [API.md](./API.md) | 后端 API 参考：所有 HTTP 接口、数据模型、告警等级说明 |
| [DATA-FLOW.md](./DATA-FLOW.md) | 数据流文档：MQTT → 后端 → SSE → 前端的完整链路、AI 分析流 |
| [FRONTEND-REDESIGN.md](./FRONTEND-REDESIGN.md) | 前端参考（设计 + 指南合一）：配色/字体、数据模型、SSE 协议、告警分级、技术约束 |
| [ROADMAP.md](./ROADMAP.md) | 开发路线图：已完成/进行中/待开发任务清单 + 改进项实施代码片段（附录） |
| [LEARN.md](./LEARN.md) | 知识点说明：MQTT、SSE、FastAPI、AI 分析等核心概念通俗解释 |
| [PITFALLS.md](./PITFALLS.md) | 踩坑记录：开发过程中遇到的问题及解决方案 |
| [CHANGELOG.md](./CHANGELOG.md) | **🆕 变更日志**（v2.5 起按"刀"粒度登记每次改动） |
> 📦 **远期规划稿**（未实施）已迁移至 [docs/archive/future/DATA-ANALYSIS-REQUIREMENTS.md](./archive/future/DATA-ANALYSIS-REQUIREMENTS.md)，不进 AI 主上下文。
>
> 📜 **滚动归档**（v2.6.8 起，见 [DEVELOPMENT.md §6.4](./DEVELOPMENT.md#64-文档滚动归档防膨胀)）：
> - [archive/changelog/CHANGELOG-v2.5.0-v2.6.4.md](./archive/changelog/CHANGELOG-v2.5.0-v2.6.4.md) — 历史 CHANGELOG 段（v2.5.0 / v2.6.1 / v2.6.2 / v2.6.3 / v2.6.4）
> - [archive/changelog/CHANGELOG-v2.5.1-v2.5.3.md](./archive/changelog/CHANGELOG-v2.5.1-v2.5.3.md) — 旧补丁段（v2.5.1 / v2.5.2 / v2.5.3）
> - [archive/roadmap/ROADMAP-v2.6.1-v2.6.4-detail.md](./archive/roadmap/ROADMAP-v2.6.1-v2.6.4-detail.md) — 历史 ROADMAP 实施详情复盘
>
> ⚠️ `docs/archive/` 已 `.gitignore`，归档文件**不入库**，仅本地保留。

---

## 快速开始

**第一步**：读 [START-HERE.md](./START-HERE.md) 选一条路径
- 路径 1（新来 30 分钟上手）→ AGENTS.md → CURRENT_STATE.md → ARCHITECTURE.md → DEPLOYMENT.md
- 路径 2（改代码）→ DEVELOPMENT.md + 相关模块文档
- 路径 3（加新功能）→ ROADMAP.md
- 路径 4（学原理）→ LEARN.md → PITFALLS.md

---

## 文档分类

### 事实类（描述"代码实际是什么"）

- [CURRENT_STATE.md](./CURRENT_STATE.md) — 事实基准（必读）
- [ARCHITECTURE.md](./ARCHITECTURE.md) — 架构
- [API.md](./API.md) — 后端 API
- [DATA-FLOW.md](./DATA-FLOW.md) — 数据流
- [DEPLOYMENT.md](./DEPLOYMENT.md) — 部署
- [DEVELOPMENT.md](./DEVELOPMENT.md) — 开发
- [FRONTEND-REDESIGN.md](./FRONTEND-REDESIGN.md) — 前端（设计 + 指南合一）

### 规划类（描述"应如何做 / 下一步"）

- [ROADMAP.md](./ROADMAP.md) — 路线图（含 9 个改进项的实施代码片段）
- [archive/future/DATA-ANALYSIS-REQUIREMENTS.md](./archive/future/DATA-ANALYSIS-REQUIREMENTS.md) — 远期规划（⏸ 未实施，已归档不进主上下文）

### 知识类

- [LEARN.md](./LEARN.md) — 知识点通俗解释
- [PITFALLS.md](./PITFALLS.md) — 踩坑记录

### 过程类

- [CHANGELOG.md](./CHANGELOG.md) — 变更日志（每次"刀"必登记）

### 阅读引导

- [START-HERE.md](./START-HERE.md) — 4 条阅读路径

---

## 其他根目录文件

| 文件 | 说明 |
|------|------|
| `README.md` | 项目入口说明 |
| `AGENTS.md` | AI Agent 开发指引（供 AI 编码助手使用） |

---

## v2.5 整合记录

| 操作 | 源 | 目标 |
|------|----|------|
| 合并 | `docs/IMPROVEMENTS.md`（9 个改进项 + 实施代码） | 并入 `ROADMAP.md` 附录 |
| 合并 | `docs/FRONTEND-BRIEF.md`（数据模型 + SSE 协议 + 告警分级 + 技术约束） | 并入 `FRONTEND-REDESIGN.md` §六-§八、§十一 |
| 精简 | `docs/DEVELOPMENT.md` | 删除与 DEPLOYMENT 重复的环境搭建段 |
| 修复冲突 | DATA-FLOW.md "Express 代理" | 改为 "Vite proxy" |
| 修复冲突 | FRONTEND-REDESIGN.md "待开发" 段 | 改为 "已完成" |
| 修复冲突 | FRONTEND-REDESIGN.md `VITE_API_BASE_URL` | 改为 "硬编码 USE_MOCK" |
| 删除 | `docs/archive/*.old` | 内容已被 `archive/v2.4/` 覆盖 |
| 新增 | `docs/START-HERE.md` | 阅读路径指南 |

> 整理后 docs/ 字节数：~123 KB → ~95 KB（-23%）
> 文档数：14 → 11（核心文档去重 5 份，新增 1 份阅读路径）

---

> 💡 文档维护原则（来自 PITFALLS.md §7）：**CURRENT_STATE.md 是唯一事实基准**；改代码后必须同步更新。
