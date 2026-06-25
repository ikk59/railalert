# 代码实际状态快照（v2.7.0）

> 本文档是 v2.7.0 告警状态变更 API 完成后的事实基准。所有 docs/ 下的其他文档涉及"代码现状"的描述，统一引用本文件。
>
> 快照日期：2026-06-25
> 适用版本：v2.7.0（v2.6.9 → v2.7.0，告警状态变更刀：独立 `alert_overrides` 表 + read-time merge + SSE 广播 + 前端确认按钮）

---

## 一、后端

### 1.1 文件清单

```
backend/
├── main.py              # FastAPI 入口、路由、SSE、AI 分析（已抽到 domain.ai）、可观测中间件（请求 ID / 访问日志 / 全局异常）、/health 增强；改用 detection_repo + inspection_repo + knowledge_repo + sse_broker + metrics + detection_service + domain_ai.ai_analyzer；v2.6.5 新增 /api/inspections 与 /api/knowledge，lifespan 内调用 db.seed_initial_data()
├── mqtt_client.py       # MQTTSubscriber 类，硬编码 Broker IP
├── db.py                # SQLite 持久化存储（sqlite3，data.db）— detections / inspections / knowledge_items / alert_overrides 四张表；启动自动 seed（表空时从 frontend mocks 导入）
├── models.py            # Pydantic 模型（DetectionData / AIAnalyzeRequest / Inspection / KnowledgeItem / KnowledgeCollection / AlertStatusUpdate）
├── requirements.txt     # 生产依赖
├── requirements-dev.txt # 开发依赖（pytest，仅测试用）
├── tests/               # pytest 单元测试套件（v2.5.3 新增，6 文件 / 26 cases）
│   ├── __init__.py
│   ├── conftest.py      # 4 个 fixture：tmp_db_path / main_module / db_module / client；main_module 重置范围 9 模块（v2.6.5 删 domain.alarm）
│   ├── test_db.py       # 4 cases
│   ├── test_health.py   # 3 cases
│   ├── test_middleware.py # 5 cases
│   ├── test_api.py      # 10 cases（v2.6.5 新增 inspections / knowledge；v2.7.0 新增 alert status 4 cases）
│   └── test_ai.py       # 4 cases — patch 目标 `main_module.domain_ai.ai_analyzer._client`（v2.6.3 起；v2.6.4 起 test_middleware.py 1 case 也改用此路径）
├── .env                 # 环境变量（DASHSCOPE_API_KEY）
├── domain/              # v2.6.3 填充
│   ├── __init__.py      # 导出 detection_service / ai_analyzer + 2 个类
│   ├── detection.py     # DetectionService(process_incoming/summarize_recent) + 单例 detection_service
│   ├── ai.py            # AIAnalyzer(__init__/analyze) + _SYSTEM_PROMPT + 单例 ai_analyzer=None
│   └── metrics.py       # Metrics(dict) 类 + 单例 metrics；保留 dict 风格调用
├── ingestion/           # v2.6.2 填充
│   ├── __init__.py      # 导出 sse_broker
│   └── sse_handler.py   # SseBroker(register/unregister/broadcast/bind/subscriber_count) + 单例 sse_broker
└── storage/             # v2.6.1 填充
    ├── __init__.py      # 导出 detection_repo / inspection_repo / knowledge_repo
    ├── repository.py    # DetectionRepository(save/get_all/get_latest/count/set_alert_status)；get_all/get_latest 自动 merge alert_overrides
    ├── inspection_repository.py  # InspectionRepository(save/get_all)
    └── knowledge_repository.py   # KnowledgeRepository(save/get_all/get_by_category)
```

> ⚠️ `ai_service.py` 已删除（v2.3 完成的死代码清理）。
> ⚠️ `domain/`、`ingestion/`、`storage/` 不再是空目录（v2.6.1/2/3 填充完毕）；4 个分层目录职责清晰，详见 ARCHITECTURE.md §后端分层架构。

### 1.2 依赖（`requirements.txt` 实际内容）

```
fastapi==0.109.0
uvicorn==0.27.0
paho-mqtt==1.6.1
pydantic==2.5.3
pydantic-settings>=2.6.0
sse-starlette==1.8.2
slowapi==0.1.10
openai==1.12.0
python-dotenv==1.0.1
```

> ⚠️ rail_ai 实际安装的 pydantic 是 2.13.1、fastapi 是 0.128.8（远高于 requirements.txt 声明值）。本轮选择不 pip freeze 同步，留 v2.6+ 统一处理。

### 1.3 配置（硬编码 / 环境变量）

| 配置项 | 值 | 位置 | 性质 |
|--------|-----|------|------|
| MQTT Broker | `10.183.234.253:1883` | `mqtt_client.py:6-7` | 硬编码 |
| MQTT Topic | `railway/foreign_body/detect` | `mqtt_client.py:8` | 硬编码 |
| DASHSCOPE_API_KEY | — | `backend/.env` | 环境变量（**已 gitignore 保护**） |
| DashScope base_url | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `main.py:97-100`（lifespan 内） | 硬编码 |
| AI 模型 | `qwen-plus` | `main.py:101`（lifespan 内） | 硬编码 |
| `ALLOWED_ORIGINS` | `http://localhost:3000`（默认） | `main.py:116-117` | 环境变量（逗号分隔多源） |
| `LOG_LEVEL` | `INFO`（默认） | `main.py:41` | 环境变量 |
| AI 接口限流 | `5/minute`（每 IP） | `main.py:205` `@limiter.limit` | 硬编码（slowapi 装饰器） |
| 启动时间戳 | `time.monotonic()` | `main.py:48` `START_TIME` | 进程内常量，供 `/health` 计算 uptime |

> 前端对应 env：`VITE_USE_MOCK`（`src/services/api.ts:4`，默认 true；v2.6.5 起 `InspectionsPage` / `KnowledgePage` 已接真实 API，设 `false` 即走后端）、`BACKEND_URL`（`vite.config.ts`，默认 `http://localhost:8000`）。

### 1.4 启动命令

```bash
# 1. 激活 Python 虚拟环境
conda activate rail_ai   # Anaconda 路径 D:\Anaconda\envs\rail_ai

# 2. 启动 MQTT Broker（Windows）
net start mosquitto

# 3. 启动后端（自动执行 lifespan → 启动 MQTT 订阅线程）
cd backend
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 1.5 已知问题

| 问题 | 位置 | 状态 |
|------|------|------|
| MQTT 断连静默失败 | `mqtt_client.py` 改用 logging 后仅 WARNING | 已知，留 v2.6+ 加重连机制 |
| SSE 跨线程隐患 | `main.py:44`（MQTT 回调线程调用 `asyncio.Queue.put_nowait`） | ✅ 已修复 2026-06-25 v2.6.2（`SseBroker.broadcast` 用 `loop.call_soon_threadsafe` 调度） |
| main.py 含 `latest_result` 死代码 | `main.py:51/60/69`（define / global / assign，无任何读取） | ✅ 已修复 2026-06-25 v2.6.4（删除 3 处，grep 确认仓库已无引用） |
| main.py 顶层 `client = AsyncOpenAI(...)` | `main.py:53-56`（模块级副作用） | ✅ 已修复 2026-06-25 v2.6.4（迁到 lifespan 内构造） |
| 后端分层重构未完成 | 4.5.1/4.5.4 任务 | ✅ 已完成 2026-06-25 v2.6.4（**4/4 全部完成**；详见 §1.6） |
| 错误响应泄露完整堆栈 | `main.py:155-163` | ✅ 已修复 2026-06-24 |
| 数据持久化为内存列表 | — | ✅ 已修复 2026-06-24 v2.5.2（`db.py` 改用 SQLite，`data.db` 持久化） |
| `models.py` 路由使用 | — | ✅ AI 入口已接 2026-06-24；MQTT 入口仍不用 |
| CORS 允许所有来源 | — | ✅ 已修复 2026-06-24（`ALLOWED_ORIGINS` env） |
| AI 接口无限流 | — | ✅ 已修复 2026-06-24（`slowapi` 5/min） |
| `print()` 替代 logging | — | ✅ 已修复 2026-06-24（`main.py` + `mqtt_client.py`） |
| 无访问日志 | — | ✅ 已修复 2026-06-24 v2.5.1（`access_log_middleware`，SSE 由 `event_generator.finally` 接管） |
| 无请求 ID | — | ✅ 已修复 2026-06-24 v2.5.1（`request_id_middleware` + `ContextVar` + `logging.Filter`，所有日志自动带 `request_id`） |
| `/health` 过于简单 | — | ✅ 已修复 2026-06-24 v2.5.1（新增 uptime / version / data_count / sse_clients / counters） |
| 无全局异常兜底 | — | ✅ 已修复 2026-06-24 v2.5.1（`unhandled_exception_handler` 返回 500 JSON + request_id） |
| 无运行计数器 | — | ✅ 已修复 2026-06-24 v2.5.1（4 项：mqtt_msgs / ai_calls / ai_errors / sse_connections；v2.7.0 加 alert_status_updates_total） |
| `/health` 不反映 MQTT 状态 | — | ⏭️ 留 v2.6+（设备不便测试，7.2 同步跳过） |
| 无后端单元测试 | — | ✅ 已修复 2026-06-24 v2.5.3（pytest 套件 6 文件 / 26 cases 全绿，v2.7.0） |
| AlertsPage 无状态变更入口 | — | ✅ 已修复 2026-06-25 v2.7.0（`PUT /api/alerts/:alarm_id/status` + 前端按钮 + SSE 广播） |

### 1.6 后端分层架构完成状态

**v2.6.4 起后端分层重构 4/4 全部完成**：

| 层 | 目录 | 关键类 / 单例 | 状态 |
|----|------|---------------|------|
| **路由层** | `backend/main.py` | 11 个 FastAPI 路由 + 4 个中间件 + lifespan | ✅ 4.5.4 完成（v2.6.4：删 `latest_result` 死代码 + 迁 `client` 到 lifespan） |
| **领域层** | `backend/domain/` | `metrics` / `detection_service` / `ai_analyzer` | ✅ 4.5.1 完成（v2.6.2 metrics + v2.6.3 detection/ai） |
| **数据层** | `backend/storage/` | `detection_repo` / `inspection_repo` / `knowledge_repo` | ✅ 4.5.2 完成（v2.6.1 detection；v2.6.5 inspections/knowledge） |
| **接入层** | `backend/ingestion/` | `sse_broker: SseBroker` | ✅ 4.5.3 完成（v2.6.2） |

> 📖 详细架构图与职责划分：[ARCHITECTURE.md §后端分层架构](./ARCHITECTURE.md#后端分层架构)
> 📖 4 刀详细实施记录：通过 git log / git tag 查询（v2.6.1 / v2.6.2 / v2.6.3 / v2.6.4）

---

## 二、前端

### 2.1 文件清单

```
frontend/
├── index.html
├── package.json
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── vite.config.ts                # Vite + React + TailwindCSS v4 + proxy
├── eslint.config.js
├── public/
├── dist/                         # 构建产物（已 .gitignore）
├── node_modules/                 # 已 .gitignore
└── src/
    ├── main.tsx                  # 入口（BrowserRouter 包裹 App）
    ├── App.tsx                   # 路由配置（5 条）
    ├── index.css                 # 全局样式（海军蓝工控风）
    ├── components/
    │   ├── Layout.tsx            # 整体布局（TopBar + SideNav + Outlet）
    │   ├── SideNav.tsx           # 左侧导航（5 模块）
    │   ├── TopBar.tsx            # 顶部栏（标题 + 时钟 + 状态灯）
    │   └── ui/
    │       ├── Panel.tsx         # 通用面板（硬边框）
    │       ├── KpiCard.tsx       # KPI 指标卡
    │       ├── StatusLight.tsx   # 状态指示灯
    │       └── PageHeader.tsx    # 页头组件
    ├── hooks/
    │   ├── useClock.ts           # 实时时钟
    │   ├── useEvents.ts          # 事件列表（封装 SSE 数据合并）
    │   ├── useSSE.ts             # EventSource 封装（自动重连）
    │   └── useAI.ts              # AI 对话
    ├── pages/
    │   ├── DashboardPage.tsx
    │   ├── AlertsPage.tsx
    │   ├── InspectionsPage.tsx
    │   ├── AIPage.tsx
    │   └── KnowledgePage.tsx
    ├── services/
    │   └── api.ts                # HTTP + SSE 客户端（含 USE_MOCK 开关）
    ├── types/
    │   └── railway.ts            # RailwayEvent / ConnStatus / LEVEL_COLORS
    ├── mocks/
    │   └── static/               # ⚠️ dynamic/ 不存在
    │       ├── events.json
    │       ├── inspections.json
    │       └── knowledge.json
    └── assets/
```

### 2.2 依赖与版本（`package.json`）

| 类别 | 包 | 版本 |
|------|-----|------|
| Framework | react / react-dom | 19.2.6 |
| Build | vite | 8.0.12 |
| Language | typescript | 6.0.2 |
| Router | react-router-dom | 7.18.0 |
| Styling | tailwindcss + @tailwindcss/vite + @tailwindcss/typography | 4.3.1 / 0.5.20 |
| Charts | recharts | 3.8.1 |
| Animation | motion | 12.40.0 |
| Icons | lucide-react | 1.21.0 |
| Markdown | react-markdown | 10.1.0 |
| Lint | eslint + typescript-eslint | 10.3.0 / 8.59.2 |

> ⚠️ `openai`、`@google/genai` 已从依赖中移除（v2.3 完成）。
> ⚠️ `express`、`tsx` 不再是依赖（v2.3 前后已切换到纯 Vite + proxy 模式）。

### 2.3 npm 脚本

| 脚本 | 命令 | 用途 |
|------|------|------|
| `dev` | `vite` | 启动开发服务器（端口 3000） |
| `build` | `tsc -b && vite build` | 类型检查 + 生产构建到 `dist/` |
| `lint` | `eslint .` | ESLint 代码检查 |
| `preview` | `vite preview` | 本地预览构建产物 |

> ⚠️ `start`、`clean` 脚本已删除（v2.3 前后简化）。
> ⚠️ `dev` 是纯 Vite（不是 `tsx server.ts`），代理逻辑在 `vite.config.ts` 中。

### 2.4 代理配置（`vite.config.ts`）

```typescript
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:8000'

server: {
  port: 3000,
  proxy: {
    '/api':    { target: BACKEND_URL, changeOrigin: true },
    '/latest': { target: BACKEND_URL, changeOrigin: true },
    '/history':{ target: BACKEND_URL, changeOrigin: true },
    '/health': { target: BACKEND_URL, changeOrigin: true },
  },
}
```

> v2.5 起：目标地址由 `BACKEND_URL` env 决定，默认 `http://localhost:8000`。

### 2.5 路由（`App.tsx`）

| 路径 | 组件 |
|------|------|
| `/` | `<Navigate to="/dashboard" replace />` |
| `/dashboard` | `DashboardPage` |
| `/alerts` | `AlertsPage` |
| `/inspections` | `InspectionsPage` |
| `/ai` | `AIPage` |
| `/knowledge` | `KnowledgePage` |
| `*` | `<Navigate to="/dashboard" replace />` |

外层由 `Layout`（`<Route element={<Layout />}>`）包裹，渲染 `TopBar` + `SideNav` + `<Outlet />`。

### 2.6 Mock 数据

| 文件 | 用途 |
|------|------|
| `src/mocks/static/events.json` | 演示用事件数据 |
| `src/mocks/static/inspections.json` | 巡检任务演示数据 |
| `src/mocks/static/knowledge.json` | 知识库演示数据 |

> ⚠️ `mocks/dynamic/` 目录不存在（v2.7.1 任务砍）；类型生成改走 `openapi-typescript`（v2.7.0 规划，未启动）。
> ⚠️ `devices.json` 和 `alerts-history.json` 旧文档提及但实际未创建。
> ✅ `services/api.ts` 顶部 `USE_MOCK` 读取 `import.meta.env.VITE_USE_MOCK`（默认 true）。`InspectionsPage` / `KnowledgePage` v2.6.5 起已接真实 API，设 `VITE_USE_MOCK=false` 即走后端。

### 2.7 视觉风格

| 项目 | 值 |
|------|-----|
| 主背景 | `#152238`（海军蓝） |
| 次背景 | `#1C2D4A` |
| 面板 | `#243B5E` / `#1A2F50` |
| 边框 | `#2E4470` / `#3A5585` / `#4A6590` |
| 主色 | `#06B6D4`（Cyan） |
| 成功 / 警告 / 危险 | `#10B981` / `#F59E0B` / `#EF4444` |
| 网格纹理 | `rgba(58,85,133,0.08)` 72px |
| 字体 | JetBrains Mono（数据） + Oxanium（标题） + Noto Sans SC（中文） |
| 圆角 | 4px（硬边框直角感） |

### 2.8 环境变量

| 变量 | 用途 | 默认值 |
|------|------|--------|
| `VITE_USE_MOCK` | 数据源开关（`src/services/api.ts:4` + `src/hooks/useSSE.ts:6` 均读 env） | `true`（设 `false` 切真实后端） |
| `BACKEND_URL` | Vite proxy 目标地址（`vite.config.ts` 读 env） | `http://localhost:8000` |

> ⚠️ 旧文档提及的 `VITE_API_BASE_URL`、`VITE_SSE_URL` 均不再使用；`BACKEND_URL` v2.5 起重新启用（之前被 `server.ts` 用过，v2.3 删除后 v2.5 恢复）。

---

## 三、API 实际暴露

| 方法 | 路径 | 说明 | 实现位置 |
|------|------|------|----------|
| GET | `/` | 系统信息 | `main.py:101-103` |
| GET | `/health` | 健康检查 + 运行状态（uptime / data_count / sse_clients / counters，**不反映 MQTT**） | `main.py:265-274` |
| GET | `/api/events/recent` | 最近 50 条事件 | `main.py:106-109` |
| GET | `/api/stream` | SSE 实时数据流 | `main.py:112-122` |
| POST | `/api/ai-analyze` | AI 分析（Qwen-Plus） | `main.py:125-163` |
| GET | `/latest` | 最新一条事件（无数据返 `null`） | `main.py:166-168` |
| GET | `/history` | 全部历史 | `main.py:171-173` |
| GET | `/api/inspections` | 全部巡检任务（v2.6.5） | `main.py:176-178` |
| GET | `/api/knowledge` | 知识库 4 类数据（v2.6.5） | `main.py:181-183` |
| PUT | `/api/alerts/{alarm_id}/status` | 更新告警状态（v2.7.0） | `main.py:186-199` |

> CORS：`allow_origins` 来自 `ALLOWED_ORIGINS` env，默认 `http://localhost:3000`（`main.py:88-89`）。
>
> AI 入参强校验：v2.5 起 `ai-analyze` 入参为 `AIAnalyzeRequest`（`eventData: DetectionData` 23 字段必填 + `userMessage: str` 可选默认提示词），缺/错自动 422。
>
> AI 限流：v2.5 起 `ai-analyze` 同 IP 5/min（`@limiter.limit("5/minute")`），超限返 429。

### RailwayEvent 数据模型（20 字段）

```typescript
interface RailwayEvent {
  device_id: string;
  device_name: string;
  install_position: string;
  rail_section: string;
  detect_event: string;
  foreign_body_type?: string;
  foreign_body_size?: string;
  foreign_body_position?: string;
  algorithm_version: string;
  alarm_id: string;
  alarm_level: "紧急告警" | "重要告警" | "一般告警" | string;
  alarm_status: "未确认" | "已确认" | string;
  env_temperature: string;
  env_humidity: string;
  light_intensity: string;
  device_status: "online" | "offline" | string;
  server_time: string;
  timestamp: number;
  confidence: number;
}
```

后端 Pydantic 模型 `DetectionData`（`backend/models.py:6-25`）已定义 19 字段（不含 `detect_event`），路由 handler 未引用。

---

## 四、SSE 行为

| 行为 | 实现位置 |
|------|----------|
| 新连接回放最近 10 条历史 | `main.py:50-52` |
| 每条历史间 100ms 间隔 | `main.py:52` (`await asyncio.sleep(0.1)`) |
| 30s 无数据发送 keepalive | `main.py:56-59` |
| MQTT 回调线程 → `asyncio.Queue.put_nowait` | `main.py:37-38`（⚠️ 跨线程隐患） |
| 状态变更 → SSE broadcast | `main.py:186-199` 调用 `sse_broker.broadcast(merged_event)`（v2.7.0） |
| 前端 EventSource 自动重连（3s 延迟） | `frontend/src/hooks/useSSE.ts:5,52` |
| SSE 事件 in-place replace | `frontend/src/hooks/useEvents.ts`：已存在的 `alarm_id` 替换而非丢弃（v2.7.0） |

### 响应头

```
Content-Type: text/event-stream
Cache-Control: no-cache
Connection: keep-alive
X-Accel-Buffering: no
```

---

## 五、启动顺序

```
1. net start mosquitto                    # Windows 启动 MQTT Broker
2. conda activate rail_ai                 # 激活 Python 虚拟环境
3. cd backend && uvicorn main:app --reload --host 0.0.0.0 --port 8000
4. cd frontend && npm run dev              # Vite 启动（端口 3000，自动代理到 8000）
```

---

## 六、引用关系

本文件作为 v2.7.0 文档同步的事实基准，被以下文档引用：

- [ARCHITECTURE.md](./ARCHITECTURE.md) — 整体架构与模块拆解
- [DEPLOYMENT.md](./DEPLOYMENT.md) — 部署与启动
- [DEVELOPMENT.md](./DEVELOPMENT.md) — 开发指南与代码规范
- [API.md](./API.md) — 后端 API 参考
- [DATA-FLOW.md](./DATA-FLOW.md) — 数据流细节
- [LEARN.md](./LEARN.md) — 知识点通俗解释

> v2.7.1 起 `ROADMAP.md` / `CHANGELOG.md` / `PITFALLS.md` / `FRONTEND-REDESIGN.md` / `FRONTEND-BRIEF.md` / `IMPROVEMENTS.md` 已统一并入 git tag + DEVELOPMENT.md §五，引用统一指向 git 历史（`git log --oneline --grep v2.6.x`）。

> 涉及"代码现状"的描述（如版本号、文件清单、API 路径）应统一指向本文件。
> 涉及"开发指南"或"应如何实现"的内容引用 [DEVELOPMENT.md](./DEVELOPMENT.md)。
