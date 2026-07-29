# 铁路轨道异常检测数据流 + AI分析 + 实时可视化预警系统

> v3.5.0（数据管理 + 设备多样化 + 模型降本，2026-07-22）
>
> **代码实际状态**以 [docs/CURRENT_STATE.md](./docs/CURRENT_STATE.md) 为准。
> **"刀"工作流**见 [AGENTS.md § 刀工作流](./AGENTS.md#刀工作流3-步)。

## 项目简介

基于 MQTT 的铁路轨道异物检测系统，实现从边缘设备数据采集、AI智能分析到前端实时可视化预警的完整链路。

边缘设备（高清球机/热成像仪/激光检测仪等）检测轨道异物后，通过 MQTT 协议将告警数据推送至后端，后端存储数据并通过 SSE 实时推送至前端展示；前端还支持调用 AI（阿里云百炼 Qwen-Turbo）对告警事件进行智能分析。

## 整体架构

```
边缘设备（球机/热成像/激光等）
         ↓ MQTT (topic: railway/foreign_body/detect)
    MQTT Broker（Mosquitto 10.183.234.253:1883）
         ↓
    后端服务（Python FastAPI :8000）
         ↓
    ① 存SQLite  ② 调AI分析  ③ SSE实时推送
         ↓ HTTP API + SSE（经 Vite 代理）
    前端（React Router 多页面 :3000）
         ├─ /dashboard   实时监控大屏
         ├─ /alerts      告警管理
         ├─ /inspections 巡检任务
         ├─ /ai          AI 对话
         └─ /knowledge   知识库
```

## 项目文档

详细文档请查看 [`docs/`](./docs/) 目录：

| 文档 | 说明 |
|------|------|
| [代码实际状态](./docs/CURRENT_STATE.md) | v3.5.0 事实基准，优先阅读 |
| [系统架构](./docs/ARCHITECTURE.md) | 整体架构、模块拆解、技术栈 |
| [API 文档](./docs/API.md) | 后端 HTTP 接口参考 |
| [数据流](./docs/archive/past/DATA-FLOW.md) | MQTT → 后端 → SSE → 前端完整链路（已归档） |
| [部署指南](./docs/DEPLOYMENT.md) | 环境搭建、启动流程、生产部署 |
| [开发指南](./docs/archive/past/DEVELOPMENT.md) | 项目结构、代码规范、踩过的坑（已归档） |
| [知识点](./docs/archive/past/LEARN.md) | MQTT / SSE / FastAPI / AI 概念通俗解释（已归档） |
| [数据分析需求](./docs/archive/future/DATA-ANALYSIS-REQUIREMENTS.md) | 远期规划稿（v1.0，⏸ 未实施，已归档） |

## 项目结构（v4.0.0-rc 实际）

```
rail_ai/
├── backend/                # 后端服务（FastAPI）
│   ├── main.py             # 应用入口（中间件、MQTT/Demo 管线、Agent 流水线、lifespan，~280 行）
│   ├── routers/            # 路由层（events / inspections / analytics / knowledge / alerts / chat）
│   ├── openai_client.py    # 共享 AsyncOpenAI 单例 + 模型常量
│   ├── rate_limit.py       # slowapi 限流器单例
│   ├── mqtt_client.py      # MQTT订阅客户端（Broker 地址走环境变量）
│   ├── db.py               # SQLite 持久化（data.db，8 表 + 迁移 + 种子）
│   ├── data/seed/          # 种子数据（inspections.json / knowledge.json，后端自包含）
│   ├── models.py           # Pydantic 模型（DetectionData/Inspection/KnowledgeItem/AlertStatusUpdate/AlertReviewRequest）
│   ├── tests/              # pytest 单元测试套件（66 cases）
│   ├── requirements.txt / requirements-dev.txt
│   ├── domain/             # 领域层（agent.py / chat_engine.py / roles.py / tool_executor.py / demo_mode.py / metrics.py / data_cleanup.py / inspection_scheduling.py / knowledge/）
│   ├── ingestion/          # 接入层（sse_handler.py + sse_broker）
│   ├── storage/            # 数据层（repository.py / inspection_repository.py / knowledge_repository.py / decision_repository.py）
│   └── .env                # 环境变量（DASHSCOPE_API_KEY，gitignored）
├── frontend/               # 前端（React 19 + Vite 8 + TypeScript 6 + TailwindCSS 4）
│   ├── package.json        # scripts: dev/build/lint/preview
│   ├── vite.config.ts      # Vite配置 + TailwindCSS v4 + proxy → BACKEND_URL
│   ├── eslint.config.js
│   ├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
│   ├── index.html
│   └── src/
│       ├── main.tsx        # React入口（BrowserRouter + App）
│       ├── App.tsx         # 路由配置（5条）
│       ├── index.css       # 全局样式（半亮混合主题）
│       ├── components/
│       │   ├── Layout.tsx
│       │   ├── TopBar.tsx
│       │   ├── KnowledgeForm.tsx
│       │   └── ui/         # Panel / KpiCard / StatusLight / PageHeader / Field / ECharts 图表
│       ├── features/
│       │   ├── alerts/     # 告警域（AlertDetail / DecisionTimeline / SimilarCases / CitedKnowledgeList / AlertGroupList）
│       │   ├── agents/     # 多Agent可视化（AgentPipelineTimeline / AgentStatusBar）
│       │   ├── ai/         # AI 对话（MessageBubble / ToolCallsDisplay / ExportDialog）
│       │   ├── inspections/# 巡检仪表盘 dashboard/（DispatchQueue / RailwayMap / SubjectSpecs / EquipmentPanel / PatrolSchedule）
│       │   ├── knowledge/  # 知识库（KnowledgeTable / KnowledgeDetail / MicroGraph / CitationTimeline / RelatedAlerts）
│       │   └── voice/      # 语音数字人（DigitalHuman / VoiceInputBar / VoiceFAB / QuickAnswerBar）
│       ├── pages/          # 5个页面
│       │   ├── DashboardPage.tsx
│       │   ├── AlertsPage.tsx
│       │   ├── InspectionsPage.tsx
│       │   ├── AIPage.tsx
│       │   └── KnowledgePage.tsx
│       ├── hooks/          # useEvents / useSSE / useClock / useAnalytics / useChat / useVoice / useDispatchData
│       ├── services/
│       │   └── api.ts      # HTTP + SSE客户端（直连真实后端）
│       ├── types/
│       │   └── railway.ts  # TypeScript类型（含 ChatRole/Conversation/ChatMessage 等）
│       └── utils/
│           └── format.ts   # 共享时间格式化
├── docs/                   # 项目文档（8 份：ARCHITECTURE/API/CURRENT_STATE/DATA-FLOW/DEPLOYMENT/DEVELOPMENT/LEARN + archive/future/）
├── AGENTS.md               # AI Agent 指引
└── README.md               # 本文件
```

> ⚠️ v4.0.0 起前端 mock 体系（`src/mocks/` + `VITE_USE_MOCK`）已删除；演示统一用后端 `DEMO_MODE=true`。
> ⚠️ v4.0.0 起 `domain/ai.py` / `domain/vision.py` / `domain/detection.py` 及 `/api/ai-analyze` / `/api/vision/analyze` / `/latest` / `/history` / `/api/knowledge/graph` 端点已删除（死代码）。
> ⚠️ `frontend/server.ts` 已删除（v2.3 前后切换为纯 Vite + proxy 模式）。
> ⚠️ `frontend/src/router.tsx` 不存在（路由在 `App.tsx`）。
> ⚠️ `frontend/src/stores/` 不存在（状态逻辑在 `hooks/`）。

## 启动流程

### 1. 启动 MQTT Broker

```bash
# Windows 启动 Mosquitto 服务
net start mosquitto

# 验证服务状态
sc query mosquitto
```

> 首次使用需下载：https://mosquitto.org/download/

### 2. 启动后端服务

> **Python 环境**: 本项目使用 Anaconda 虚拟环境 `D:\Anaconda\envs\rail_ai`（Python 3.12.7）
> 启动后端前需先激活：`conda activate rail_ai`

```bash
cd backend
pip install -r requirements.txt

# 配置 AI API Key（编辑 .env 文件）
# DASHSCOPE_API_KEY=sk-your-actual-api-key

uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

后端启动后自动：连接 MQTT Broker 并订阅 `railway/foreign_body/detect` 主题、启动 HTTP API（REST + SSE）、配置 CORS。

### 2.1 跑后端单元测试（v4.0.0 共 66 cases）

```bash
cd backend
pip install -r requirements-dev.txt   # 一次性安装 pytest
python -m pytest tests/ -v           # 跑 66 个 case，约 1 分钟
```

测试套件覆盖 `db.py` / `/health` / 中间件（含限流）/ API（events / inspections / knowledge / alerts / analytics / scheduling）/ Agent 引擎（mock OpenAI）/ RAG 组件，无需 MQTT Broker 或真实 API Key。详细见 [docs/archive/past/DEVELOPMENT.md §三、代码规范](./docs/archive/past/DEVELOPMENT.md)。

> MQTT Broker 地址通过环境变量 `MQTT_BROKER` / `MQTT_PORT` / `MQTT_TOPIC` 配置（默认 `10.183.234.253:1883`）。若 Broker 不可达，后端仍可正常提供 API 服务，但不会接收 MQTT 数据。

### 3. 启动前端服务

```bash
cd frontend
npm install
npm run dev
```

> `npm run dev` 运行的是 `vite`（**不是** `tsx server.ts`）。Vite proxy 在 `vite.config.ts` 中配置，把 `/api` / `/health` 转发到 `BACKEND_URL` env（默认 `http://localhost:8000`）。

### 访问系统

| 服务 | 地址 | 说明 |
|------|------|------|
| 前端界面 | http://localhost:3000 | 5模块多页面：监控/告警/巡检/AI/知识库 |
| 后端API文档 | http://localhost:8000/docs | Swagger接口文档 |
| 健康检查 | http://localhost:8000/health | 服务状态检测 |

## MQTT 数据格式

数据由监测设备通过 MQTT 发送至 `railway/foreign_body/detect` 主题：

```json
{
  "device_id": "rail_cam_01",
  "device_name": "轨道高清智能摄像头",
  "install_position": "正线K125+300",
  "rail_section": "上海-苏州区间",
  "detect_event": "轨道异物检测",
  "foreign_body_type": "石块",
  "foreign_body_size": "30cm×20cm×10cm",
  "foreign_body_position": "轨道中心区域",
  "confidence": 0.92,
  "algorithm_version": "v2.1.0",
  "alarm_id": "rail_cam_01_1713340800",
  "alarm_level": "紧急告警",
  "alarm_status": "未处理",
  "env_temperature": "25.3℃",
  "env_humidity": "55%RH",
  "light_intensity": "正常",
  "device_status": "正常运行",
  "server_time": "2024-04-17 16:00:00",
  "timestamp": 1713340800
}
```

## API 接口

### 后端接口（FastAPI :8000）

| 接口 | 方法 | 说明 |
|------|------|------|
| `/` | GET | 系统信息 |
| `/api/events/recent` | GET | 获取最近50条监测数据 |
| `/api/stream` | GET | SSE实时数据流（30s keepalive，新连接回放10条历史，每条间隔100ms） |
| `/api/inspections` | GET | 获取全部巡检任务列表 |
| `/api/inspections/scheduling` | GET | Agent 智能调度建议（v3.9.0） |
| `/api/knowledge` | GET | 获取知识库全部分类数据 |
| `/api/analytics` | GET | 数据分析聚合（趋势/分布/统计） |
| `/api/alerts/{alarm_id}/status` | PUT | 修改告警状态（独立 alert_overrides 表 + SSE 广播） |
| `/api/alerts` | GET | 告警列表（含 Agent 建议，支持 status 过滤） |
| `/api/alerts/{alarm_id}/decisions` | GET | 决策历史时间线 |
| `/api/alerts/{alarm_id}/review` | POST | 人工审批（approve/override/dismiss） |
| `/api/agent/stats` | GET | Agent 统计 |
| `/api/admin/cleanup` | POST | 数据保留清理 + VACUUM（v3.5.0） |
| `/api/chat/roles` | GET | AI 对话角色列表 |
| `/api/chat/conversations` | GET | 对话列表（支持 role 过滤） |
| `/api/chat/conversations` | POST | 新建对话 |
| `/api/chat/conversations/{id}` | DELETE | 删除对话 |
| `/api/chat/conversations/{id}/messages` | GET | 获取对话消息 |
| `/api/chat/conversations/{id}/messages` | POST | 发送消息（含 Tool Calling + VL，限流 30/min） |
| `/api/chat/export` | POST | 对话汇总导出报告（限流 10/min） |
| `/health` | GET | 健康检查（含 `mqtt_connected` 状态） |

> v4.0.0 已删除死端点：`/api/ai-analyze`、`/api/vision/analyze`、`/latest`、`/history`、`/api/knowledge/graph`。

### 前端代理（Vite proxy :3000）

前端通过 Vite proxy 将 `/api` / `/health` 请求转发到 FastAPI 后端，地址由 `BACKEND_URL` env 决定（默认 `http://localhost:8000`）。

## AI 智能对话（v3.2.0）

AI 分析页已从单轮告警分析重构为多角色智能对话系统：
- **三个角色**：安全分析专家 / 设备维修工程师 / 调度指挥官
- **对话持久化**：豆包式多会话管理，SQLite 持久化
- **图片识别**：上传铁路图片 → `qwen-vl-plus` 分析异物（经 chat 消息通道）
- **Tool Calling**：AI 自主调用 search_knowledge / get_trend_data / get_device_status
- **导出报告**：选择对话 → AI 汇总 → 下载 .md

AI 调用使用 OpenAI SDK 兼容模式（共享 `backend/openai_client.py` 单例），文本模型 `qwen-turbo`，视觉模型 `qwen-vl-plus`，通过阿里云百炼 API。

## 告警等级说明

| 告警等级 | 异物类型 | 说明 |
|----------|----------|------|
| 紧急告警 | 石块、金属杂物、小动物 | 高危：影响行车安全 |
| 重要告警 | 施工废料、树枝 | 中危：需及时处理 |
| 一般告警 | 塑料袋等轻飘物 | 低危：需关注 |

## 技术栈

| 层级 | 技术 |
|------|------|
| 后端 | Python 3.12.7 + FastAPI 0.109.0 + paho-mqtt 1.6.1 + openai SDK 1.12.0 |
| AI | Qwen-Turbo（文本分析）+ Qwen-VL-Plus（图片识别）（阿里云百炼 DashScope） |
| 存储 | SQLite（`db.py` + `data.db`，8 表，重启数据不丢） |
| 前端 | React 19 + Vite 8 + TypeScript 6 + TailwindCSS 4 |
| 路由 | react-router-dom 7（多页面架构） |
| 图表 | ECharts 6（echarts-for-react，全站统一） |
| 图标 | Lucide React |
| Markdown渲染 | react-markdown |
| 开发服务器 | Vite（无 Express 中间件） |
| 字体 | JetBrains Mono + Oxanium + Noto Sans SC |

## 数据策略（v4.0.0 起）

前端不再内置 mock 数据，全部数据来自真实后端：

| 数据类型 | 来源 |
|----------|------|
| 检测事件流 | MQTT 真实接入，或 `DEMO_MODE=true` 时后端模拟生成（走完整 Agent 管线） |
| 种子数据（巡检/知识库） | `backend/data/seed/`，后端启动时自动导入空表 |
| 运行时数据 | `services/api.ts` + `hooks/useSSE.ts` 直连后端 |

## 已知问题与注意事项

> 详细技术债与解决方案见 [docs/archive/past/DEVELOPMENT.md §五、踩过的坑](./docs/archive/past/DEVELOPMENT.md)。

- **✅ 数据持久化（已修复 2026-06-24 v2.5.2）**：`db.py` 改用 SQLite（`data.db`），重启后历史数据保留
- **✅ MQTT Broker 地址可配置（已修复 v3.3.0）**：`MQTT_BROKER` / `MQTT_PORT` / `MQTT_TOPIC` env
- **✅ SSE 跨线程隐患（已修复 v2.6.2）**：`SseBroker.broadcast` 用 `loop.call_soon_threadsafe`
- **✅ CORS 全开（已修复 2026-06-24）**：`ALLOWED_ORIGINS` env，默认 `http://localhost:3000`
- **✅ LLM 接口限流（v4.0.0）**：chat 发消息 30/min、导出 10/min（每 IP）
- **✅ Vite proxy 硬编码（已修复 2026-06-24）**：`BACKEND_URL` env，默认 `http://localhost:8000`
- **✅ 无测试（已修复 2026-06-24 v2.5.3，v4.0.0 共 66 cases）**：pytest 套件全绿
- **✅ 告警状态覆盖（已修复 v2.7.0）**：独立 `alert_overrides` 表 + read-time merge，SSE 广播保证多端一致
- **✅ 重构除债（v4.0.0）**：实证修复 8 个 Bug（含 knowledge/stats 500、override 抹 Agent 数据、agent_stats 恒错、demo 规则不可达），净删 ~3400 行死代码，`main.py` 拆分为 `routers/` 六模块，前端 mock 体系整体移除

## 前后端对接说明

1. **数据流**: 鲁班猫 → MQTT → FastAPI → SSE → React 实时展示
2. **AI对话**: React → Vite proxy → FastAPI → Qwen API → 返回分析结果
3. **历史数据**: React → Vite proxy → FastAPI → SQLite
4. **CORS**: FastAPI 已配置允许来源（`ALLOWED_ORIGINS` env，默认 `http://localhost:3000`）

## 版本管理

版本控制走 Git 全权负责（`AGENTS.md § 刀工作流`）。`backup.py` 已废弃（v2.7.1），归档目录在 `archive/`（gitignored）。
