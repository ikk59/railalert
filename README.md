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
| [数据流](./docs/DATA-FLOW.md) | MQTT → 后端 → SSE → 前端完整链路 |
| [部署指南](./docs/DEPLOYMENT.md) | 环境搭建、启动流程、生产部署 |
| [开发指南](./docs/DEVELOPMENT.md) | 项目结构、代码规范、踩过的坑 |
| [知识点](./docs/LEARN.md) | MQTT / SSE / FastAPI / AI 概念通俗解释 |
| [数据分析需求](./docs/archive/future/DATA-ANALYSIS-REQUIREMENTS.md) | 远期规划稿（v1.0，⏸ 未实施，已归档） |

## 项目结构（v3.5.0 实际）

```
rail_ai/
├── backend/                # 后端服务（FastAPI，分层架构 v2.6.1-2.6.5 完成）
│   ├── main.py             # 路由层（API入口、SSE、AI分析、Agent、Chat、Vision、中间件、lifespan）
│   ├── mqtt_client.py      # MQTT订阅客户端（硬编码Broker）
│   ├── db.py               # SQLite 持久化（data.db，8 表：detections/inspections/knowledge_items/alert_overrides/agent_decisions/conversations/messages）
│   ├── models.py           # Pydantic 模型（DetectionData/AIAnalyzeRequest/Inspection/KnowledgeItem/AlertStatusUpdate/AgentDecision/AlertReviewRequest）
│   ├── tests/              # pytest 单元测试套件（58 cases）
│   ├── requirements.txt / requirements-dev.txt
│   ├── domain/             # 领域层（ai.py / agent.py / chat_engine.py / roles.py / vision.py / tool_executor.py / detection.py / metrics.py）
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
│       ├── index.css       # 全局样式（海军蓝工控风）
│       ├── components/
│       │   ├── Layout.tsx
│       │   ├── SideNav.tsx
│       │   ├── TopBar.tsx
│       │   └── ui/         # Panel / KpiCard / StatusLight / PageHeader
│       ├── pages/          # 5个页面
│       │   ├── DashboardPage.tsx
│       │   ├── AlertsPage.tsx
│       │   ├── InspectionsPage.tsx
│       │   ├── AIPage.tsx
│       │   └── KnowledgePage.tsx
│       ├── hooks/          # useEvents / useSSE / useClock / useAI / useAnalytics / useChat
│       ├── services/
│       │   └── api.ts      # HTTP + SSE客户端（VITE_USE_MOCK env；chat API 不走 mock）
│       ├── types/
│       │   └── railway.ts  # TypeScript类型（含 ChatRole/Conversation/ChatMessage 等）
│       └── mocks/
│           └── static/     # events.json / inspections.json / knowledge.json
├── docs/                   # 项目文档（8 份：ARCHITECTURE/API/CURRENT_STATE/DATA-FLOW/DEPLOYMENT/DEVELOPMENT/LEARN + archive/future/）
├── AGENTS.md               # AI Agent 指引
└── README.md               # 本文件
```

> ⚠️ `frontend/server.ts` 已删除（v2.3 前后切换为纯 Vite + proxy 模式）。
> ⚠️ `backend/ai_service.py` 已删除（v2.3 死代码清理）。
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

### 2.1 跑后端单元测试（v2.5.3 起，v3.5.0 58 cases）

```bash
cd backend
pip install -r requirements-dev.txt   # 一次性安装 pytest
python -m pytest tests/ -v           # 跑 58 个 case，约 2 分钟
```

测试套件覆盖 `db.py` / `/health` / 中间件 / API（root / events / latest / history / inspections / knowledge / alerts）/ AI 接口（mock OpenAI），无需 MQTT Broker 或真实 API Key。详细见 [docs/DEVELOPMENT.md §三、代码规范](./docs/DEVELOPMENT.md)。

> MQTT Broker 地址通过环境变量 `MQTT_BROKER` / `MQTT_PORT` / `MQTT_TOPIC` 配置（默认 `10.183.234.253:1883`）。若 Broker 不可达，后端仍可正常提供 API 服务，但不会接收 MQTT 数据。

### 3. 启动前端服务

```bash
cd frontend
npm install
npm run dev
```

> `npm run dev` 运行的是 `vite`（**不是** `tsx server.ts`）。Vite proxy 在 `vite.config.ts:18-23` 中配置，把 `/api` / `/latest` / `/history` / `/health` 转发到 `BACKEND_URL` env（默认 `http://localhost:8000`）。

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
| `/api/ai-analyze` | POST | AI分析对话（调用Qwen-Turbo，slowapi 5/min 限流） |
| `/api/inspections` | GET | 获取全部巡检任务列表 |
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
| `/api/chat/conversations/{id}/messages` | POST | 发送消息（含 Tool Calling + VL） |
| `/api/chat/export` | POST | 对话汇总导出报告 |
| `/api/vision/analyze` | POST | 图片视觉分析（qwen-vl-plus） |
| `/latest` | GET | 获取最新检测数据 |
| `/history` | GET | 获取所有历史数据 |
| `/health` | GET | 健康检查（含 `mqtt_connected` 状态） |

### 前端代理（Vite proxy :3000）

前端通过 Vite proxy（`vite.config.ts:18-23`）将 `/api` / `/latest` / `/history` / `/health` 请求转发到 FastAPI 后端，地址由 `BACKEND_URL` env 决定（默认 `http://localhost:8000`）。

## AI 分析接口

### 请求格式

```json
{
  "eventData": { ... },
  "userMessage": "请评估当前告警详情"
}
```

### 返回格式

```json
{
  "result": "1. 风险分析：检测到石块...\n2. 建议措施：..."
}
```

AI 调用使用 OpenAI SDK 兼容模式，文本模型为 `qwen-turbo`，视觉模型为 `qwen-vl-plus`，通过阿里云百炼 API（`https://dashscope.aliyuncs.com/compatible-mode/v1`）。

## AI 智能对话（v3.2.0）

AI 分析页已从单轮告警分析重构为多角色智能对话系统：
- **三个角色**：安全分析专家 / 设备维修工程师 / 调度指挥官
- **对话持久化**：豆包式多会话管理，SQLite 持久化
- **图片识别**：上传铁路图片 → `qwen-vl-plus` 分析异物
- **Tool Calling**：AI 自主调用 search_knowledge / get_trend_data / get_device_status
- **导出报告**：选择对话 → AI 汇总 → 下载 .md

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
| 图表 | Recharts |
| 动画 | Motion（原 Framer Motion） |
| 图标 | Lucide React |
| Markdown渲染 | react-markdown |
| 开发服务器 | Vite（无 Express 中间件） |
| 字体 | JetBrains Mono + Oxanium + Noto Sans SC |

## 数据分离策略

项目采用动静分离策略，便于前后端并行开发和后续维护：

| 数据类型 | 存储位置 | 用途 |
|----------|----------|----------|
| 静态数据 | `frontend/src/mocks/static/` | 初始演示、离线展示（JSON文件） |
| 运行时数据 | `services/api.ts` + `hooks/useSSE.ts` | API调用、SSE推送 |

`USE_MOCK` 由 `VITE_USE_MOCK` env 控制（`src/services/api.ts:4` + `src/hooks/useSSE.ts:6`，默认 true；设 `false` 走真实后端）。注意：AI 对话相关 API（chat/vision）不走 mock，始终调用真实后端。

详见 [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md#数据分离策略)

## 已知问题与注意事项

> 详细技术债与解决方案见 [docs/DEVELOPMENT.md §五、踩过的坑](./docs/DEVELOPMENT.md)。

- **✅ 数据持久化（已修复 2026-06-24 v2.5.2）**：`db.py` 改用 SQLite（`data.db`），重启后历史数据保留
- **⚠️ MQTT Broker 地址硬编码**：`mqtt_client.py:6-7` 中 `10.183.234.253:1883` 不可配置
- **✅ SSE 跨线程隐患（已修复 v2.6.2）**：`SseBroker.broadcast` 用 `loop.call_soon_threadsafe`
- **✅ 错误响应泄露堆栈（已修复 2026-06-24）**：AI 错误改为返回通用提示，堆栈仅在服务器日志
- **✅ CORS 全开（已修复 2026-06-24）**：`ALLOWED_ORIGINS` env，默认 `http://localhost:3000`
- **✅ AI 接口无限流（已修复 2026-06-24）**：`slowapi` 5/min（每 IP）
- **✅ `USE_MOCK` 硬编码（已修复 2026-06-24）**：`VITE_USE_MOCK` env，默认 true
- **✅ Vite proxy 硬编码（已修复 2026-06-24）**：`BACKEND_URL` env，默认 `http://localhost:8000`
- **✅ 无测试（已修复 2026-06-24 v2.5.3，v3.5.0 58 cases）**：pytest 套件全绿
- **✅ 空目录（已填充 v2.6.1-2.6.4）**：`backend/domain/`、`ingestion/`、`storage/` 分层重构完成；`domain/alarm.py` v2.6.5 删
- **✅ 告警状态覆盖（已修复 v2.7.0）**：独立 `alert_overrides` 表 + read-time merge，SSE 广播保证多端一致

## 前后端对接说明

1. **数据流**: 鲁班猫 → MQTT → FastAPI → SSE → React 实时展示
2. **AI对话**: React → Vite proxy → FastAPI → Qwen API → 返回分析结果
3. **历史数据**: React → Vite proxy → FastAPI → SQLite
4. **CORS**: FastAPI 已配置允许来源（`ALLOWED_ORIGINS` env，默认 `http://localhost:3000`）

## 版本管理

版本控制走 Git 全权负责（`AGENTS.md § 刀工作流`）。`backup.py` 已废弃（v2.7.1），归档目录在 `archive/`（gitignored）。
