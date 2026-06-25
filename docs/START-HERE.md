# 从这里开始 — 阅读路径指南

> v2.5 文档整合后，本文件给出 3 条典型阅读路径，帮助你快速找到需要的文档。
>
> **全部 11 份文档清单见 [README.md](./README.md)**。

---

## 路径 1：我是新来的（30 分钟上手）

> 目标：理解项目全貌，跑通"看到实时数据 + 调通 AI"。

```
1. ../AGENTS.md                          ← 项目概览（5 分钟）
2. ./CURRENT_STATE.md                    ← 代码事实基准（10 分钟）
3. ./ARCHITECTURE.md                     ← 整体架构（5 分钟）
4. ./DEPLOYMENT.md                       ← 启动三个服务（5 分钟）
5. 启动起来后再回来 → ./LEARN.md         ← 不懂的术语查这里
```

**关键产物**：能跑通 `net start mosquitto` + 后端 + 前端，看到 Dashboard 页面（mock 数据）。

---

## 路径 2：我要改代码

> 目标：找到目标模块的入口、调用链、规范约束。

### 改后端

```
1. ./DEVELOPMENT.md §三.1 后端代码规范   ← 先看规范
2. ./API.md                              ← 所有 HTTP 端点
3. ./DATA-FLOW.md §3                     ← MQTT 回调 → SSE 推送的完整链路
4. ./CURRENT_STATE.md §一                ← 文件清单、依赖、硬编码位置
```

**关键文件**：
- `backend/main.py` — 路由层
- `backend/mqtt_client.py` — MQTT 订阅
- `backend/db.py` — 数据存储
- `backend/models.py` — Pydantic 模型（v2.5 起 AI 入口已接 `AIAnalyzeRequest`；MQTT 入口仍宽松接收）

### 改前端

```
1. ./FRONTEND-REDESIGN.md §十一         ← 技术约束、依赖、视觉规范
2. ./DEVELOPMENT.md §三.2 前端代码规范   ← 补充规范
3. ./FRONTEND-REDESIGN.md §一            ← 视觉风格（配色/字体/组件）
4. ./FRONTEND-REDESIGN.md §六            ← RailwayEvent 数据模型
5. ./FRONTEND-REDESIGN.md §七            ← SSE 协议
```

**关键文件**：
- `frontend/src/App.tsx` — 路由
- `frontend/src/services/api.ts` — HTTP/SSE 客户端（`VITE_USE_MOCK` env，默认 mock）
- `frontend/src/hooks/useSSE.ts` — SSE 封装（3s 自动重连）
- `frontend/src/types/railway.ts` — 类型定义 + 告警等级配色

### 改样式/视觉

```
1. ./FRONTEND-REDESIGN.md §1.2-1.4       ← 配色 / 字体 / 组件样式
2. frontend/src/index.css                ← 全局样式（实际定义）
3. frontend/tailwind.config.*            ← Tailwind v4 配置（CSS-first）
```

---

## 路径 3：我要加新功能

> 目标：找到"待开发"清单，挑一项开干。

### 看现在要做什么（v2.5 基础加固）

```
1. ./ROADMAP.md §阶段三 §7.1/7.2        ← 可观测性：v2.5.1 已完成 5 项（请求ID/访问日志/全局异常/计数器/增强 /health）；MQTT 部分留 v2.6+ 设备可达时再做
2. ./ROADMAP.md §阶段二/三              ← 剩余：后端分层重构 / 4.4 视觉优化 / 7.2 MQTT 可观测性（设备可达时）
3. 选定一项 → ./ROADMAP.md 附录          ← 该项的代码改动方案 + 验证方法
```

### 看未来方向（远期规划）

```
1. ./archive/future/DATA-ANALYSIS-REQUIREMENTS.md  ← 数据分析扩展（⏸ 本季度不实施；已归档，仅作思路参考）
2. ./ROADMAP.md §阶段二/三/四            ← 分层重构 / 数据持久化 / 测试 / 视觉优化
```

### 后端新功能接口契约

```
1. ./FRONTEND-REDESIGN.md §五            ← 待开发的告警/巡检/知识库 API 契约
2. ./API.md §三                          ← 当前已实现的 API 端点
```

---

## 路径 4：我想了解技术原理

```
1. ./LEARN.md                            ← MQTT / SSE / FastAPI / AI 分析的概念解释（白话）
2. ./PITFALLS.md                         ← 开发中踩过的坑（避坑指南）
3. ./ARCHITECTURE.md §后端核心模块       ← 后端架构细节
```

---

## 文档速查表

| 我想知道... | 看这里 |
|------------|--------|
| 代码现在长什么样 | [CURRENT_STATE.md](./CURRENT_STATE.md) |
| 系统整体架构 | [ARCHITECTURE.md](./ARCHITECTURE.md) |
| 后端 API 怎么调 | [API.md](./API.md) |
| 数据从哪到哪 | [DATA-FLOW.md](./DATA-FLOW.md) |
| 怎么启动服务 | [DEPLOYMENT.md](./DEPLOYMENT.md) |
| 怎么改代码 | [DEVELOPMENT.md](./DEVELOPMENT.md) |
| 前端怎么设计/写 | [FRONTEND-REDESIGN.md](./FRONTEND-REDESIGN.md) |
| 下一步要做什么 | [ROADMAP.md](./ROADMAP.md) |
| 不懂的概念 | [LEARN.md](./LEARN.md) |
| 踩过的坑 | [PITFALLS.md](./PITFALLS.md) |
| 未来数据分析方向 | [archive/future/DATA-ANALYSIS-REQUIREMENTS.md](./archive/future/DATA-ANALYSIS-REQUIREMENTS.md) |
| AI Agent 引导 | [../AGENTS.md](../AGENTS.md) |

---

## 文档维护原则（写文档前必读）

> 来自 [PITFALLS.md §7](./PITFALLS.md) 的教训：v2.3 切到纯 Vite + proxy、删除 `ai_service.py`、`server.ts` 后，多份文档仍描述旧架构，导致"文档与代码漂移"。

1. **CURRENT_STATE.md 是唯一事实基准** — 其他文档涉及"代码现状"统一引用它
2. **改代码 → 同步 CURRENT_STATE.md**（删/改/新增文件）
3. **改 API → 同步 API.md + DATA-FLOW.md**
4. **完成任务 → 在 ROADMAP.md 勾选**
5. **发现新坑 → 追加 PITFALLS.md**
6. **新人不读 FRONTEND-BRIEF**（已并入 FRONTEND-REDESIGN.md §六-§八、§十一）
7. **新人不读 IMPROVEMENTS**（已并入 ROADMAP.md 附录）
