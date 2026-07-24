# 系统架构文档

> 铁路轨道异常检测数据流 + AI分析 + 实时可视化预警系统
>
> **代码实际状态**以 [CURRENT_STATE.md](./CURRENT_STATE.md) 为准。本文档描述**架构设计**与**模块拆解**。

---

## 整体架构

```
边缘设备（鲁班猫/摄像头）
         ↓ MQTT (topic: railway/foreign_body/detect)
    MQTT Broker（Mosquitto 10.183.234.253:1883）
         ↓
    后端服务（Python FastAPI :8000）
         ↓
    ① 存SQLite  ② 调AI分析  ③ SSE实时推送
         ↓ HTTP API + SSE (经 Vite 代理)
    前端（React Router 多页面 :3000）
          ├─ /dashboard   实时监控大屏
          ├─ /alerts      告警管理
          ├─ /inspections 巡检任务 + Agent 智能调度
          ├─ /ai          AI 对话
          └─ /knowledge   知识库（RAG）
```

---

## 服务概览

| 服务 | 目录 | 技术栈 | 端口 |
|------|------|--------|------|
| Backend | `backend/` | Python 3.12.7 + FastAPI + paho-mqtt + openai SDK | 8000 |
| Frontend | `frontend/` | React 19 + Vite 8 + TypeScript 6 + TailwindCSS 4 | 3000 |

> ⚙️ 实际版本号、文件清单、依赖见 [CURRENT_STATE.md](./CURRENT_STATE.md#一-后端) 与 [CURRENT_STATE.md § 二、前端](./CURRENT_STATE.md#二-前端)。

---

## 后端架构

### 目录结构（v3.9.0 实际）

```
backend/
├── main.py              # FastAPI 入口、路由定义、SSE生成器、AI分析、Agent分析、Chat、Vision、中间件
├── mqtt_client.py       # MQTTSubscriber 类，Broker IP 环境变量可配置（v3.3.0）
├── db.py                # SQLite 持久化存储（sqlite3，data.db）— 8 表：detections / inspections / knowledge_items / alert_overrides / agent_decisions / conversations / messages（v3.2.0）
├── models.py            # Pydantic 模型（DetectionData / AIAnalyzeRequest / Inspection / KnowledgeItem / KnowledgeCollection / AlertStatusUpdate / AgentDecision / AlertReviewRequest）
├── domain/              # 领域层
│   ├── __init__.py      # 导出 detection_service / ai_analyzer + 类
│   ├── detection.py     # DetectionService(process_incoming/summarize_recent) + 单例
│   ├── ai.py            # AIAnalyzer(__init__/analyze) + _SYSTEM_PROMPT + 单例(None)
│   ├── agent.py         # AgentEngine(rules_analyze/ai_analyze/analyze) + 单例（v3.1.0）
│   ├── chat_engine.py   # ChatEngine(多轮对话 + VL + Tool Calling) + 单例（v3.2.0）
│   ├── roles.py         # ROLE_DEFINITIONS: 3 角色系统提示词（v3.2.0）
│   ├── vision.py        # DashScope VL（qwen-vl-plus）图片分析封装（v3.2.0）
│   ├── tool_executor.py # Tool Calling 工具分发器（v3.2.0）
│   ├── metrics.py       # Metrics(dict) + 单例 metrics + compute_analytics
│   ├── data_cleanup.py  # 数据保留清理（v3.5.0）
│   ├── inspection_scheduling.py # 巡检智能调度规则引擎（v3.9.0）
│   └── knowledge/       # RAG 基础设施：chunker / embedding / vector_store / doc_parser（v3.3.0）
├── ingestion/           # v2.6.2 填充
│   ├── __init__.py
│   └── sse_handler.py   # SseBroker + 单例 sse_broker
├── storage/             # v2.6.1 填充
│   ├── __init__.py      # 导出 detection_repo / inspection_repo / knowledge_repo / decision_repo
│   ├── repository.py    # DetectionRepository(save/get_all/get_latest/count/set_alert_status/set_agent_suggestion)
│   ├── inspection_repository.py  # InspectionRepository
│   ├── knowledge_repository.py   # KnowledgeRepository
│   └── decision_repository.py    # DecisionRepository（v3.1.0）
├── .env                 # 环境变量（DASHSCOPE_API_KEY）
└── requirements.txt     # Python 依赖
```

> ⚠️ `ai_service.py` 已删除（v2.3 死代码清理完成）。
> ⚠️ `db.py` 物理位置保留（v2.6.1 决策：保留向后兼容，由 `storage/repository.py` 包装；切 MySQL 时只动 repository）。

### 后端核心模块

| 文件 | 职责 | 状态 |
|------|------|------|
| `main.py` | FastAPI 入口、路由、SSE、AI 分析 | AI 调用使用 `openai.AsyncOpenAI` + `qwen-turbo`，通过阿里云百炼兼容模式 API |
| `mqtt_client.py` | MQTT 客户端订阅 | 使用 `paho-mqtt==1.6.1`（旧版 API） |
| `db.py` | 数据持久化 | SQLite（`sqlite3` 模块，`data.db` 文件），重启数据不丢 |
| `models.py` | Pydantic 模型定义 | `DetectionData`, `AIAnalyzeRequest` — AI 入口已接，MQTT 入口留 v2.6+ |

### 后端分层架构（v2.6.4 进展）

后端采用经典分层架构，按职责分离（**v2.6.1 起逐步实现；v2.6.4 起 4/4 全部完成**）：

```
backend/
├── main.py          # 路由层（FastAPI 路由定义、SSE 生成器）— 4.5.4 ✅ v2.6.4 + v2.7.0：AI 抽 domain.ai；删 latest_result；迁 client 到 lifespan；加 PUT /api/alerts/:id/status + slowapi
├── domain/          # 领域层（业务逻辑）— 4.5.1 ✅ v2.6.3（metrics / detection / ai）+ v3.1.0（agent）
├── storage/         # 数据层（数据持久化）— 4.5.2 ✅ v2.6.1 + v2.6.5 + v2.7.0 + v3.1.0（decision_repository）
│   ├── db.py        # SQLite 后端实现（物理位置保留，5 表）
│   ├── repository.py # DetectionRepository（v2.7.0 加 set_alert_status + alert_overrides merge）
│   ├── inspection_repository.py
│   ├── knowledge_repository.py
│   └── decision_repository.py # DecisionRepository（v3.1.0 新增）
├── ingestion/       # 接入层（MQTT、SSE）— 4.5.3 ✅ v2.6.2（sse_handler）；mqtt_client 物理位置保留
├── models.py        # 类型层（Pydantic 模型）— AI 入口已接，MQTT 入口留 v2.6+；v2.7.0 加 AlertStatusUpdate；v3.1.0 加 AgentDecision
└── (ai_service.py 已删除)
```

**职责划分**：
- **路由层** (`main.py`)：接收 HTTP 请求、参数校验、调用业务逻辑、返回响应
- **领域层** (`domain/`)：核心业务逻辑（告警等级判定、AI 触发条件、数据加工）
- **数据层** (`storage/`)：数据访问接口，屏蔽底层存储细节
- **接入层** (`ingestion/`)：外部数据接入（MQTT 订阅、客户端连接管理）
- **类型层** (`models.py`)：Pydantic 数据模型，用于请求/响应校验

**优点**：
- 路由、业务逻辑、数据访问分离
- 预留目录充分利用
- 后续扩展（SQLite/MySQL）只需替换 `storage/` 层
- 便于单元测试（业务逻辑与框架解耦）

### 生命周期管理

`main.py:64-69` 使用 `@asynccontextmanager` lifespan：
- 启动时：创建 `MQTTSubscriber` 实例并启动后台线程
- 关闭时：调用 `subscriber.stop()` 断开 MQTT 连接

### SSE 实现

`main.py:67-90`（`event_generator`）+ `backend/ingestion/sse_handler.py`（`SseBroker`）：
- 每个 SSE 连接由 `sse_broker.register()` 创建独立的 `asyncio.Queue`
- 新连接先推送最近 10 条历史数据（`all_data[-10:]`），**每条间隔 100ms**
- 之后等待队列消息，30 秒超时发送 keepalive 心跳
- 连接断开时由 `sse_broker.unregister(queue)` 移除（幂等）
- **跨线程安全**：`SseBroker.broadcast` 用 `loop.call_soon_threadsafe` 调度 MQTT 回调线程的 `put_nowait`，规避 Python 3.10+ 弃用警告

### AI 分析

- **路由入口**：`main.py:204-223`（`ai_analyze` 端点）— 仅做参数解析 + 限流 + 异常兜底
- **业务实现**：`backend/domain/ai.py`（`AIAnalyzer.analyze`）— Prompt 构建 + Qwen 调用
- **客户端构造**：`main.py:97-100`（lifespan 内 `openai_client = AsyncOpenAI(...)`）— v2.6.4 起从顶层常量迁入，避免模块级副作用
- **速率限制**：`@limiter.limit("5/minute")`（slowapi 0.1.10，每 IP）
- 使用 OpenAI SDK 兼容模式调用阿里云百炼 Qwen-Turbo
- `base_url`: `https://dashscope.aliyuncs.com/compatible-mode/v1`
- API Key 从 `.env` 读取（`DASHSCOPE_API_KEY`）

### 告警状态变更（v2.7.0）

- **路由入口**：`PUT /api/alerts/{alarm_id}/status`（`main.py:186-199`）— 接收 `AlertStatusUpdate`，调用 `detection_repo.set_alert_status()`
- **数据层**：`detection_overrides` 表 + `DetectionRepository.get_all/get_latest` read-time merge；原始 MQTT 事件流保持不可变
- **SSE 广播**：状态变更后向所有 SSE 客户端 broadcast merge 后事件，前端 `useEvents` in-place replace（按 `alarm_id`）
- **限流**：同 AI 接口走 slowapi 全局 limiter

**Prompt 设计**：
```
System: 你是一个针对智能铁路监控系统设计的高级AI助手。
        你将接收到由物联网传感器上传的异常JSON数据，请根据数据
        进行深度处理与分析，并且用清晰且具有科技感的语言返回
        分析结果、潜在的风险点以及建议的应对策略。

User:   这是传入的最新传感器事件数据段：
        {JSON格式化的事件数据}
        人员指令：{userMessage}
```

### Agent 分析（v3.1.0）

- **路由入口**：`on_mqtt_message()` 中异步调用 `agent_engine.analyze(data)`
- **业务实现**：`backend/domain/agent.py`（`AgentEngine.analyze`）— 规则分流 + AI 结构化分析
- **决策分层**：
  - 规则引擎（30-40%，免费、毫秒级）：confidence < 0.2 → 建议忽略；同设备 5 分钟重复 → 建议合并；一般告警 + confidence > 0.95 → 建议确认
  - AI 分析（60-70%，付费、秒级）：综合上下文分析，返回结构化 JSON 建议
- **结构化输出**：
  ```json
  {
    "suggested_action": "confirm" | "ignore" | "escalate",
    "confidence": 0.85,
    "reasoning": "分析理由",
    "risk_level": "high" | "medium" | "low"
  }
  ```
- **审计轨迹**：每次决策写入 `agent_decisions` 表，人工审批后更新 `human_action` 字段
- **SSE 广播**：Agent 建议通过 SSE 实时推送到前端，前端展示 Agent 分析卡片
- **人工审批**：`POST /api/alerts/{alarm_id}/review` 接收 approve / override / dismiss + 备注

### AI 智能对话（v3.2.0）

- **路由入口**：`main.py` 中 `/api/chat/*` 系列端点
- **业务实现**：`backend/domain/chat_engine.py`（`ChatEngine.chat`）— 多轮对话 + Tool Calling + VL
- **角色系统**：`backend/domain/roles.py` — 3 个角色（安全专家/维修工程师/调度指挥），各有独立系统提示词
- **视觉分析**：`backend/domain/vision.py` — DashScope `qwen-vl-plus` 图片分析
- **工具调用**：`backend/domain/tool_executor.py` — 分发 tool_call 到具体实现（search_knowledge / get_trend_data / get_device_status）
- **数据持久化**：`conversations` 表 + `messages` 表，对话历史 SQLite 存储
- **导出报告**：`POST /api/chat/export` — AI 读取所选对话 → 生成结构化分析报告 → 返回 Markdown
- **前端**：`AIPage.tsx` 重写为豆包式体验，`hooks/useChat.ts` 管理对话状态

---

## 前端架构

### 目录结构（v3.5.0 实际）

```
frontend/
├── index.html
├── package.json           # scripts: dev/build/lint/preview
├── vite.config.ts         # Vite + React + Tailwind v4 + proxy
├── src/
│   ├── main.tsx           # React 入口（BrowserRouter 包裹 App）
│   ├── App.tsx            # React Router 配置（5 条路由）
│   ├── index.css          # 全局样式（海军蓝工控风）
│   ├── components/
│   │   ├── Layout.tsx     # 整体布局（TopBar + SideNav + Outlet）
│   │   ├── SideNav.tsx
│   │   └── TopBar.tsx
│   ├── pages/             # 5 个页面
│   │   ├── DashboardPage.tsx
│   │   ├── AlertsPage.tsx
│   │   ├── InspectionsPage.tsx
│   │   ├── AIPage.tsx
│   │   └── KnowledgePage.tsx
│   ├── hooks/             # useEvents / useSSE / useClock / useAI / useAnalytics / useAgent / useChat（v3.2.0）
│   ├── services/
│   │   └── api.ts         # HTTP + SSE 客户端（VITE_USE_MOCK env；chat/vision API 不走 mock；v3.2.0 加 Chat API）
│   ├── types/
│   │   └── railway.ts     # RailwayEvent / ConnStatus / LEVEL_COLORS / AgentDecision（v3.1.0）
│   ├── mocks/
│   │   └── static/        # events.json / inspections.json / knowledge.json
│   └── assets/
```

> ⚠️ `src/stores/` 不存在（状态逻辑放在 `hooks/` 内的自定义 hooks 中）。
> ⚠️ `src/router.tsx` 不存在（路由配置在 `App.tsx` 中）。
> ⚠️ `server.ts` 不存在（Express+Vite 混合架构已在 v2.3 前后切换为纯 Vite + proxy 模式）。

### 开发服务器（v2.4 实际）

`vite.config.ts` 是 Vite 配置：
- Vite proxy（`server.proxy`）转发 `/api` / `/latest` / `/history` / `/health` → `BACKEND_URL` env 指定地址（默认 `http://localhost:8000`）
- `npm run dev` 直接运行 `vite`（**无 Express**）
- 端口 3000

> 旧版本曾使用 `server.ts`（Express + Vite middleware）混合架构，已废弃。
> `BACKEND_URL` env v2.5 起重新启用（代理目标地址可配置）。

### API 客户端（`services/api.ts`）

| 方法 | 说明 |
|------|------|
| `getRecentEvents()` | GET `/api/events/recent` 拉取最近 50 条历史数据 |
| `getLatestMessage()` | GET `/latest` 获取最新事件 |
| `getHistory()` | GET `/history` 获取全部历史 |
| `aiAnalyze(eventData, userMessage?)` | POST `/api/ai-analyze` 调 AI 分析 |
| `getInspections()` | GET `/api/inspections` 拉取巡检任务（v2.6.5） |
| `getInspectionScheduling()` | GET `/api/inspections/scheduling` 拉取 Agent 调度建议 + KPI（v3.9.0，mock 模式抛错降级） |
| `getKnowledge()` | GET `/api/knowledge` 拉取知识库 4 类（v2.6.5） |
| `getAlerts(status?)` | GET `/api/alerts` 拉取告警列表含 Agent 建议（v3.1.0） |
| `getAlertDecisions(alarmId)` | GET `/api/alerts/{alarm_id}/decisions` 拉取决策历史（v3.1.0） |
| `reviewAlert(alarmId, action, notes?)` | POST `/api/alerts/{alarm_id}/review` 人工审批（v3.1.0） |
| `getAgentStats()` | GET `/api/agent/stats` 拉取 Agent 统计（v3.1.0） |
| `getChatRoles()` | GET `/api/chat/roles` 拉取角色列表（v3.2.0） |
| `getConversations(role?)` | GET `/api/chat/conversations` 拉取对话列表（v3.2.0） |
| `createConversation(role, title?)` | POST `/api/chat/conversations` 新建对话（v3.2.0） |
| `deleteConversation(id)` | DELETE `/api/chat/conversations/{id}` 删除对话（v3.2.0） |
| `getMessages(conversationId)` | GET `/api/chat/conversations/{id}/messages` 拉取消息（v3.2.0） |
| `sendMessage(conversationId, content, imageBase64?)` | POST `/api/chat/conversations/{id}/messages` 发送消息（v3.2.0） |
| `exportChatSummary(conversationIds)` | POST `/api/chat/export` 导出汇总报告（v3.2.0） |

- 顶部 `USE_MOCK` 由 `VITE_USE_MOCK` env 控制（默认 true）：mock 模式直接返回 `mocks/static/*.json`，不走真实 API；设 `false` 时 5 个页面均走真实后端（Inspections/Knowledge v2.6.5 起接入）
- SSE 连接由 `hooks/useSSE.ts` 单独维护（不经过 `api.ts`），使用 `EventSource('/api/stream')`
- EventSource 出错后 3s 自动重连

### UI 组件

| 组件 | 文件 | 功能 |
|------|------|------|
| Layout | `components/Layout.tsx` | 全局布局：顶部栏（标题/时间/连接状态）+ 左侧导航（5 个模块） |
| SideNav | `components/SideNav.tsx` | 左侧导航栏（5 个页面入口） |
| TopBar | `components/TopBar.tsx` | 顶部栏（系统标题/实时时钟/连接状态） |
| DashboardPage | `pages/DashboardPage.tsx` | 实时监控大屏：KPI、趋势图、AI 分析矩阵、告警流 |
| AlertsPage | `pages/AlertsPage.tsx` | 告警管理：分级筛选、状态筛选、Agent 建议列、审批操作、详情抽屉（v3.1.0 增强） |
| InspectionsPage | `pages/InspectionsPage.tsx` | 巡检任务看板（待执行/执行中/已完成 三栏）+ Agent KPI 行 + 智能调度建议面板（v3.9.0）；v2.6.5 起接真实 API |
| AIPage | `pages/AIPage.tsx` | AI 智能对话：左侧对话历史（角色徽章 + 时间）+ 右侧聊天区（图片上传 + 知识引用 + Tool Calling 展示）+ 导出报告弹窗（v3.2.0 重写） |
| KnowledgePage | `pages/KnowledgePage.tsx` | 知识库：分类树 + 列表/详情视图（v2.6.5 起接真实 API） |

---

## 技术栈总览

| 层级 | 技术 |
|------|------|
| 后端框架 | FastAPI 0.109.0 + Uvicorn 0.27.0 |
| MQTT | paho-mqtt 1.6.1 |
| AI | OpenAI SDK 1.12.0 + 阿里云百炼 Qwen-Turbo |
| 存储 | SQLite（`sqlite3` 模块，`data.db` 文件） |
| 前端框架 | React 19 + Vite 8 |
| 语言 | TypeScript 6 |
| 样式 | TailwindCSS 4（CSS-first） |
| 图表 | Recharts + ECharts |
| 动画 | Motion（原 Framer Motion） |
| 图标 | Lucide React |
| Markdown | react-markdown |
| 开发服务器 | Vite（无 Express 中间件） |
| 路由 | react-router-dom 7 |
| 状态共享 | 自定义 hooks（无 Redux/Zustand） |
| 字体 | JetBrains Mono + Oxanium + Noto Sans SC |

> 实际版本号见 [CURRENT_STATE.md § 二、前端](./CURRENT_STATE.md#二-前端)。

---

## 已知限制

> 详细技术债与解决方案见 [DEVELOPMENT.md §五、踩过的坑](./DEVELOPMENT.md)。

1. **~~数据持久化~~**：✅ 已修复（v2.5.2，`db.py` 改用 SQLite，重启数据不丢）
2. **~~MQTT 配置硬编码~~**：✅ 已修复（v3.3.0，改为环境变量 `MQTT_BROKER` / `MQTT_PORT` / `MQTT_TOPIC`）
3. **~~Pydantic 模型部分使用~~**：✅ 已修复（v3.3.0，MQTT 入口接入 `DetectionData.model_validate()` 校验）
4. **~~SSE 跨线程隐患~~**：✅ 已修复（v2.6.2，`SseBroker.broadcast` 用 `loop.call_soon_threadsafe` 调度）
5. **~~AI 接口无速率限制~~**：✅ 已修复（v2.5.0，`slowapi` 5/min）
6. **~~CORS 全开~~**：✅ 已修复（v2.5.0，`ALLOWED_ORIGINS` env）
7. **~~空目录填充~~**：✅ 已完成（v2.6.1-2.6.3，`domain/` `ingestion/` `storage/` 均已填充）
8. **~~测试缺失~~**：✅ 已修复 2026-06-24 v2.5.3（pytest 单元测试 58 cases 全绿，v3.5.0；仍缺集成测试、E2E）
9. **~~`USE_MOCK` 硬编码~~**：✅ 已修复（`VITE_USE_MOCK` env，`api.ts` + `useSSE.ts` 均读取）

---

## 数据分离策略

### 设计理念

项目采用**动静分离**的数据管理策略：
- **静态数据**：用于初始演示、离线展示，加载快、可预测
- **动态数据**：用于真实场景的实时数据传递，与后端 API 同步
- **实时数据**：通过 SSE 持续推送的运行时数据

### 数据分类

| 数据类型 | 存储位置 | 用途 | 加载时机 |
|----------|----------|------|----------|
| **静态数据** | `frontend/src/mocks/static/` | 初始演示、离线展示 | 页面首次渲染 |
| **运行时数据** | `services/api.ts` + `hooks/useSSE.ts` | API 调用、SSE 推送 | 用户交互、实时推送 |

### 目录结构（v2.7.2 实际）

```
frontend/src/mocks/
└── static/                  # 静态演示数据
    ├── events.json          # 演示用事件
    ├── inspections.json     # 巡检任务 demo
    └── knowledge.json       # 知识库 demo
```

> ✅ `mocks/dynamic/` 已取消（v2.7.1 任务砍）；类型生成改走 `openapi-typescript`（v2.7.0 规划，未启动）。
> ⚠️ 旧文档提及的 `devices.json` 和 `alerts-history.json` 未创建。

### 数据流

```
静态数据 (mocks/static/)
    ↓ 初始渲染
页面组件 (pages/)
    ↓ 用户交互
动态数据 API (services/api.ts)
    ↓ 实时更新
状态层 (hooks/useEvents)
    ↓ 响应式更新
页面组件 (pages/)
```

### 使用规范

| 场景 | 数据来源 | 示例 |
|------|----------|------|
| 页面首次打开 | 静态数据 | `import inspections from '@/mocks/static/inspections.json'` |
| 后端接口未实现 | 静态数据 | 用 JSON 文件替代 API 响应 |
| 后端接口已实现 | 动态数据 | 通过 `services/api.ts` 调用（需 `USE_MOCK = false`） |
| 实时数据更新 | 运行时数据 | SSE 连接 + `hooks/useSSE.ts` |

### 后续切换策略

1. **开发阶段**：使用静态数据快速搭建 UI（`USE_MOCK = true`）
2. **后端就绪后**：将 `services/api.ts` 从 `mocks/static/` 切换到真实 API（`USE_MOCK = false`）
3. **字段对齐**：静态数据字段与未来 API 响应保持一致，避免后续改动

> ⚠️ `USE_MOCK` 由 `VITE_USE_MOCK` env 控制（`services/api.ts:4` + `hooks/useSSE.ts:6`，默认 true）。设 `false` 切真实后端。

### 后端数据访问（v2.6.4 完成）

后端通过分层架构实现数据访问（**v2.6.1-2.6.4 逐步完成**）：

```
路由层 (main.py)
    ↓ 调用
领域层 (domain/) — 业务逻辑
    ↓ 调用
数据层 (storage/) — 数据访问
    ↓ 访问
存储介质 (SQLite data.db / MySQL)
```

**优点**：
- 业务逻辑与数据存储解耦
- 静态/动态数据在前后端使用统一的数据模型
- 便于测试（可使用 mock 替换数据层）
- 数据结构定义集中管理，避免前后端字段不一致
