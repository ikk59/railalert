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

### 目录结构（v4.1.0 实际）

```
backend/
├── main.py              # FastAPI 入口、中间件、MQTT/Demo 数据管线、Agent 分析流水线、lifespan（~312 行）
├── mqtt_client.py       # MQTTSubscriber 类，Broker IP 环境变量可配置
├── db.py                # SQLite 持久化存储（sqlite3，data.db）— 8 表
├── models.py            # Pydantic 模型（DetectionData / Inspection / KnowledgeItem 等）
├── openai_client.py     # 共享 AsyncOpenAI 单例 + 模型名常量
├── rate_limit.py        # slowapi 限流器单例
├── routers/             # HTTP 路由层（7 个业务域）
│   ├── events.py        # 根信息 / 最近事件 / SSE 流 / 健康检查
│   ├── inspections.py   # 巡检任务 + 智能调度
│   ├── analytics.py     # Dashboard 聚合
│   ├── knowledge.py     # 知识库 CRUD + 搜索 + 上传
│   ├── alerts.py        # 告警 + Agent 决策 + 相似案例 + 数据清理
│   ├── chat.py          # AI 对话
│   └── agents.py        # Agent 注册表（v4.1.0）
├── domain/              # 领域层
│   ├── agent.py         # AgentEngine(rules_analyze/ai_analyze/analyze) + 单例
│   ├── orchestrator.py  # 4-Agent 编排器：感知→知识→风险→决策（v4.1.0）
│   ├── chat_engine.py   # ChatEngine(多轮对话 + VL + Tool Calling) + 单例
│   ├── roles.py         # ROLE_DEFINITIONS: 3 角色系统提示词
│   ├── tool_executor.py # Tool Calling 工具分发器
│   ├── metrics.py       # Metrics(dict) + 单例 metrics + compute_analytics
│   ├── demo_mode.py     # Demo 模式模拟数据生成器（v4.1.0 含历史回填）
│   ├── data_cleanup.py  # 数据保留清理
│   ├── inspection_scheduling.py # 巡检智能调度规则引擎
│   └── knowledge/       # RAG 基础设施：chunker / embedding / vector_store / doc_parser
├── ingestion/           # SSE 推送层
│   └── sse_handler.py   # SseBroker + 单例 sse_broker（跨线程安全广播）
├── storage/             # 数据仓库层
│   ├── repository.py    # DetectionRepository（read-time merge）
│   ├── inspection_repository.py
│   ├── knowledge_repository.py
│   └── decision_repository.py # DecisionRepository
├── data/seed/           # 种子数据（inspections.json / knowledge.json）
├── .env                 # 环境变量（DASHSCOPE_API_KEY）
└── requirements.txt     # Python 依赖
```

> ⚠️ `domain/detection.py`、`domain/ai.py`、`domain/vision.py` 已在 v4.0.0 删除（死代码清理）。
> ⚠️ `db.py` 物理位置保留（向后兼容，由 `storage/repository.py` 包装）。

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

- **客户端构造**：`openai_client.py`（`get_openai_client()` → `AsyncOpenAI(...)`）— lifespan 内初始化
- **速率限制**：chat 发消息 `30/minute`、chat 导出 `10/minute`（slowapi 0.1.10，每 IP）
- 使用 OpenAI SDK 兼容模式调用阿里云百炼 Qwen-Turbo
- `base_url`: `https://dashscope.aliyuncs.com/compatible-mode/v1`
- API Key 从 `.env` 读取（`DASHSCOPE_API_KEY`）
- AI 分析逻辑已整合到 `domain/agent.py` + `domain/orchestrator.py`（v4.1.0）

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

### Agent 分析（v3.1.0 → v4.1.0 多Agent协同）

- **路由入口**：`on_mqtt_message()` 中异步调用 `agent_engine.analyze(data, on_progress)`
- **规则短路**：`AgentEngine.rules_analyze()` — confidence < 0.3 → ignore；一般告警 + confidence > 0.9 → confirm
- **多Agent编排器**：`backend/domain/orchestrator.py`（`AgentOrchestrator.run`）— 4 个 SpecialistAgent 按序执行
  - ① 感知Agent（perception）：数据校验、置信度评分、环境异常检测（规则，~0ms）
  - ② 知识Agent（knowledge）：RAG 检索规范/案例/设备档案（工具调用，~300ms）
  - ③ 风险Agent（risk）：多维度风险评估（LLM，~1-2s）
  - ④ 决策Agent（decision）：处置方案 + 巡检调度建议（LLM，~1-2s）
- **SSE 中间广播**：每个 Agent 完成后广播 `agent_pipeline_progress` 事件，前端实时展示流水线进度
- **子决策持久化**：`agent_decisions` 表新增 `agent_id` + `sub_decisions` JSON（4 个子决策）
- **降级链**：AI 异常/超时 → escalate（置信度 0.3）；编排器决策失败 → escalate
- **审计轨迹**：每次决策写入 `agent_decisions` 表，人工审批后更新 `human_action` 字段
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

### 目录结构（v4.1.0 实际）

```
frontend/
├── index.html
├── package.json           # scripts: dev/build/lint/preview
├── vite.config.ts         # Vite + React + Tailwind v4 + proxy
├── src/
│   ├── main.tsx           # React 入口（BrowserRouter 包裹 App）
│   ├── App.tsx            # React Router 配置（5 条路由）
│   ├── index.css          # 全局样式（半亮混合主题 v4.1.0）
│   ├── components/
│   │   ├── Layout.tsx     # 整体布局（TopBar + SideNav + Outlet）
│   │   ├── SideNav.tsx    # 左侧导航栏（深色 #0b1221）
│   │   ├── TopBar.tsx     # 顶部栏（白色）
│   │   └── ui/            # Panel / PageHeader / KpiCard / Field / Modal / StatusLight / RailwayMap / *Chart
│   ├── pages/             # 5 个页面
│   │   ├── DashboardPage.tsx      # 铁路智能体驾驶舱
│   │   ├── AlertsPage.tsx         # 智能事件中心
│   │   ├── InspectionsPage.tsx    # 巡检任务管理（含 RailwayMap）
│   │   ├── AIPage.tsx             # 智能体协同中心
│   │   └── KnowledgePage.tsx      # 铁路知识大脑
│   ├── features/          # 域组件
│   │   ├── alerts/        # AgentStatusBar / AlertDetail / DecisionTimeline / SimilarCases
│   │   ├── agents/        # AgentPipelineTimeline / AgentStatusBar / constants（v4.1.0）
│   │   ├── ai/            # MessageBubble / ToolCallsDisplay / CitedKnowledgeDisplay
│   │   └── knowledge/     # KnowledgeTable / KnowledgeDetail / MicroGraph / CitationTimeline / constants
│   ├── hooks/             # useEvents / useSSE / useClock / useAnalytics / useChat / useDeviceList
│   ├── services/
│   │   └── api.ts         # HTTP + SSE 客户端（直连后端，无 mock 分支；v4.0.0 起）
│   ├── types/
│   │   └── railway.ts     # RailwayEvent / SubDecision / PipelineProgressEvent / AgentStats 等
│   └── utils/
│       └── format.ts      # 共享时间格式化
```

> ⚠️ `src/mocks/` 已在 v4.0.0 整体删除；纯前端演示统一用后端 `DEMO_MODE=true`。
> ⚠️ `src/stores/` 不存在（状态逻辑放在 `hooks/` 内的自定义 hooks 中）。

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
| `getInspections()` | GET `/api/inspections` 拉取巡检任务 |
| `getInspectionScheduling()` | GET `/api/inspections/scheduling` 拉取 Agent 调度建议 + KPI |
| `getKnowledge()` | GET `/api/knowledge` 拉取知识库 4 类 |
| `getAlerts(status?)` | GET `/api/alerts` 拉取告警列表含 Agent 建议 |
| `getAlertDecisions(alarmId)` | GET `/api/alerts/{alarm_id}/decisions` 拉取决策历史 |
| `getSimilarCases(alarmId)` | GET `/api/alerts/{alarm_id}/similar-cases` 相似案例 Top-3 |
| `reviewAlert(alarmId, action, notes?)` | POST `/api/alerts/{alarm_id}/review` 人工审批 |
| `getAgentStats()` | GET `/api/agent/stats` 拉取 Agent 统计（含 `by_agent`） |
| `getAgents()` | GET `/api/agents` 拉取 Agent 注册表（v4.1.0） |
| `getChatRoles()` | GET `/api/chat/roles` 拉取角色列表 |
| `getConversations(role?)` | GET `/api/chat/conversations` 拉取对话列表 |
| `createConversation(role, title?)` | POST `/api/chat/conversations` 新建对话 |
| `deleteConversation(id)` | DELETE `/api/chat/conversations/{id}` 删除对话 |
| `getMessages(conversationId)` | GET `/api/chat/conversations/{id}/messages` 拉取消息 |
| `sendMessage(conversationId, content, imageBase64?)` | POST `/api/chat/conversations/{id}/messages` 发送消息 |
| `exportChatSummary(conversationIds)` | POST `/api/chat/export` 导出汇总报告 |

- v4.0.0 起 `VITE_USE_MOCK` 与 mock 体系已整体删除；所有数据走后端 API
- SSE 连接由 `hooks/useSSE.ts` 单独维护，使用 `EventSource('/api/stream')`
- EventSource 出错后 3s 自动重连

### UI 组件

| 组件 | 文件 | 功能 |
|------|------|------|
| Layout | `components/Layout.tsx` | 全局布局：顶部栏 + 左侧导航（5 个模块） |
| SideNav | `components/SideNav.tsx` | 左侧导航栏（深色 #0b1221，5 个页面入口） |
| TopBar | `components/TopBar.tsx` | 顶部栏（系统标题/实时时钟/连接状态） |
| DashboardPage | `pages/DashboardPage.tsx` | 铁路智能体驾驶舱：KPI + Agent状态条 + 告警流 + 趋势图 |
| AlertsPage | `pages/AlertsPage.tsx` | 智能事件中心：分级筛选 + Agent分析 + 审批 + Pipeline时间线 |
| InspectionsPage | `pages/InspectionsPage.tsx` | 巡检任务管理：RailwayMap + KPI + 调度建议 + 三栏任务看板 |
| AIPage | `pages/AIPage.tsx` | 智能体协同中心：Agent编排概览 + 对话 + 工具调用展示 |
| KnowledgePage | `pages/KnowledgePage.tsx` | 铁路知识大脑：分类树 + 列表/详情 + 分类差异化展示 |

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
| 图表 | ECharts（echarts-for-react） |
| 动画 | Motion（原 Framer Motion） |
| 图标 | Lucide React |
| Markdown | react-markdown |
| 开发服务器 | Vite（无 Express 中间件） |
| 路由 | react-router-dom 7 |
| 状态共享 | 自定义 hooks（无 Redux/Zustand） |
| 字体 | Inter (body) + Syne (titles) + Noto Sans SC (中文) |

> 实际版本号见 [CURRENT_STATE.md § 二、前端](./CURRENT_STATE.md#二-前端)。

---

## 已知限制

1. **~~数据持久化~~**：✅ 已修复（v2.5.2，SQLite）
2. **~~MQTT 配置硬编码~~**：✅ 已修复（v3.3.0，环境变量）
3. **~~Pydantic 模型部分使用~~**：✅ 已修复（v3.3.0，MQTT 入口校验）
4. **~~SSE 跨线程隐患~~**：✅ 已修复（v2.6.2，`call_soon_threadsafe`）
5. **~~AI 接口无速率限制~~**：✅ 已修复（v2.5.0，slowapi）
6. **~~CORS 全开~~**：✅ 已修复（v2.5.0，`ALLOWED_ORIGINS`）
7. **~~空目录填充~~**：✅ 已完成（v2.6.1-2.6.3）
8. **~~测试缺失~~**：✅ 已修复（102 tests 全绿）
9. **~~`USE_MOCK` 硬编码~~**：✅ 已修复（v4.0.0，mock 体系整体删除）
10. **~~单Agent全包~~**：✅ 已修复（v4.1.0，4-Agent 协同编排器）

---

## 数据策略（v4.0.0 起）

### 设计理念

v4.0.0 起，前端 mock 体系（`VITE_USE_MOCK` + `src/mocks/`）已整体删除。所有数据统一走后端 API：
- **实时数据**：SSE 推送（`/api/stream`），前端 `useSSE` + `useEvents` 消费
- **REST 数据**：`services/api.ts` 调用后端端点
- **Demo 模式**：后端 `DEMO_MODE=true` 自动生成模拟事件，前端无需感知

### 数据流

```
后端 Demo Mode / MQTT 硬件
    ↓ 检测事件
Agent 分析流水线（4-Agent 编排器）
    ↓ 决策结果
SQLite 持久化 + SSE 广播
    ↓ HTTP API + SSE (经 Vite 代理)
前端 React 页面
    ↓ 响应式更新
UI 组件
```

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
