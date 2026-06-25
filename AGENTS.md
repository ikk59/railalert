# AGENTS.md — rail_ai（v2.7.0 文档快照）

> 文档快照：v2.7.0（v2.6.9 → v2.7.0，告警状态变更刀：独立 `alert_overrides` 表 + read-time merge + SSE 广播 + 前端确认按钮，2026-06-25）
>
> 本文件供 AI 编码助手快速了解项目结构。**所有"代码实际状态"的细节请引用 [docs/CURRENT_STATE.md](./docs/CURRENT_STATE.md)**。

---

## Project overview

铁路轨道异物检测系统。两个独立服务，无 monorepo 工具：

| 服务 | 目录 | 技术栈 | 端口 |
|------|------|--------|------|
| Backend | `backend/` | Python 3.9 + FastAPI + paho-mqtt + openai SDK | 8000 |
| Frontend | `frontend/` | React 19 + Vite 8 + TypeScript 6 + TailwindCSS 4 | 3000 |

**Python 环境**: Anaconda 虚拟环境 `D:\Anaconda\envs\rail_ai`（Python 3.9），运行后端前需先激活：`conda activate rail_ai`

数据流：边缘设备(鲁班猫) → MQTT → FastAPI → SSE → React 实时展示

---

## Startup order (must be sequential)

1. **MQTT Broker** — `net start mosquitto` (Windows, Mosquitto 需预先安装)
2. **Backend** — `cd backend && uvicorn main:app --reload --host 0.0.0.0 --port 8000`
3. **Frontend** — `cd frontend && npm run dev`

---

## 刀工作流（Git 化）

> 自 v2.6.5 起建立 Git 基线，"刀"（一组边界清晰的改动）是版本推进的固定粒度。每个刀走"分支 → 改 → 测 → 合并 → tag"。

### 1. 切分支

```bash
git checkout -b v{ver}-{name}   # 例：v2.6.7-workflow
```

分支命名：`v{major}.{minor}.{patch}-{kebab-name}`，`{name}` 简短英文概括刀主题。

### 2. 改

- 在分支内编辑；commit 粒度灵活：短刀一分支一 commit，长刀可多 commit（都留在同一分支）
- 长刀中途可打**不入库快照**保护（archive/ 已 gitignore，不会污染仓库）：
  ```bash
  python backup.py v{ver}-{name}-mid
  ```

### 3. 测（门槛）

合并前**必须全绿**：

```bash
# 后端（在 backend/，需先 conda activate rail_ai）
python -m pytest tests/ -v          # v2.7.0 起 26 cases

# 前端（在 frontend/）
npm run lint                         # eslint
npx tsc -b                           # 类型检查
npm run build                        # 生产构建（可选，改了前端代码时跑）
```

纯文档刀可只跑 grep 验证（无代码改动），不必强跑 pytest。

### 4. 合并（保留分支结构）

```bash
git add .
git commit -m "{ver}: {刀名} ({scope})"
git checkout main
git merge --no-ff v{ver}-{name} -m "Merge v{ver}-{name}: {刀名}"
```

`--no-ff` 强制生成 merge commit，保留分支拓扑。

### 5. 打 tag

```bash
git tag -a v{ver} -m "v{ver}: {刀名}"
```

tag 命名 `v{major}.{minor}.{patch}`（annotated tag）。多把子刀合并到同一版本时共用一个 tag（先例：[2.5.0] 三刀一段、[2.6.5] 两刀一段）。

### 6. 文档同步

每个刀完成后同步：

- `docs/CURRENT_STATE.md` — 事实基准（必更）
- `docs/CHANGELOG.md` — 追加一段（必更）
- 触及 API / 文件清单 → `docs/API.md` / `docs/DEVELOPMENT.md`
- 触及任务勾选 → `docs/ROADMAP.md`
- **超阈值归档** → 详见 [docs/DEVELOPMENT.md §6.4 文档滚动归档](./docs/DEVELOPMENT.md#64-文档滚动归档防膨胀)

详见 [docs/DEVELOPMENT.md §6.3 文档维护规则](./docs/DEVELOPMENT.md#63-文档维护规则)。

---

## 版本管理（Git 主 + backup.py 辅）

**Git 是主版本控制**（分支 + tag，见上文"刀工作流"）。

**`backup.py` 是本地不入库快照**（二保），用途：

1. **长刀中途本地保护**：长刀跑 1-2 小时后打 `v{ver}-mid` 快照，出错可回退。
2. **离线归档**：Git 不可用时仍能存档。
3. **整树快照**：比 Git commit 更直观地回滚整个目录树。

```bash
# 自动递增版本号（v2.6.5 → v2.6.6 ...）
python backup.py

# 指定版本号
python backup.py v3.0
```

脚本将项目文件复制到 `archive/v{version}/`，自动排除 `node_modules`、`__pycache__`、`.env`、`.git`、`archive/` 等。

> archive/ 目录在 `.gitignore` 内，**不入库**，仅作本地保护。

---

## Backend key facts

- **Entry point**: `backend/main.py` → `uvicorn main:app`
- **MQTT broker hardcoded** in `mqtt_client.py:6-8` → `10.183.234.253:1883`, topic `railway/foreign_body/detect`. Not configurable via env.
- **Storage is SQLite** (`db.py` — `sqlite3` module, `data.db` file). Data persists across restarts. No MySQL/Redis yet.
- **AI provider**: DashScope (阿里云百炼) Qwen-Plus, key from `.env` → `DASHSCOPE_API_KEY`. Uses OpenAI SDK compatible mode (`openai.AsyncOpenAI`).
- **SSE endpoint**: `GET /api/stream` — pushes new MQTT events to all connected clients, 30s keepalive
- **CORS**: `ALLOWED_ORIGINS` env, default `http://localhost:3000` (v2.5.0 收紧)
- **Tests**: `backend/tests/` 6 文件 / 26 cases pytest 套件（v2.5.3 / v2.7.0）。命令：`cd backend && python -m pytest tests/ -v`
- **`models.py` Pydantic models** — `DetectionData` + `AIAnalyzeRequest` + `Inspection` + `KnowledgeItem` + `KnowledgeCollection` + `AlertStatusUpdate`; AI entry uses `DetectionData`; `/api/inspections` and `/api/knowledge` use the new models; `/api/alerts/{alarm_id}/status` uses `AlertStatusUpdate`.
- **`ai_service.py` has been deleted** (v2.3 dead code cleanup). AI logic lives in `domain/ai.py` (`AIAnalyzer.analyze`); `main.py` lifespan constructs the `AsyncOpenAI` client and injects it.
- **Layered architecture complete** (`domain/` `ingestion/` `storage/` all filled v2.6.1-2.6.4). `domain/alarm.py` removed v2.6.5 (dead code, 0 consumers).

### Backend env (`backend/.env`)

```
DASHSCOPE_API_KEY=sk-...
```

Loaded via `python-dotenv` in `main.py:16`.

### Backend dependencies (`requirements.txt`)

```
fastapi==0.109.0
uvicorn==0.27.0
paho-mqtt==1.6.1
pydantic==2.5.3
sse-starlette==1.8.2
openai==1.12.0
python-dotenv==1.0.1
```

> 📖 完整后端状态：见 [docs/CURRENT_STATE.md § 一、后端](./docs/CURRENT_STATE.md#一-后端)

---

## Frontend key facts

- **Dev server is plain Vite** — `npm run dev` runs `vite` (NOT `tsx server.ts`; the Express+Vite hybrid was removed in v2.3)
  - Vite proxy (`vite.config.ts:18-23`) forwards `/api`, `/latest`, `/history`, `/health` → `BACKEND_URL` env (default `http://localhost:8000`)
  - `BACKEND_URL` env var supported (v2.5+)
- **Build**: `npm run build` → `tsc -b && vite build` → `dist/`
- **Lint**: `npm run lint` → `eslint .` (NOT `tsc --noEmit`)
- **Preview**: `npm run preview` → `vite preview`
- **No `start` / `clean` scripts** (removed in v2.3)
- **Routing**: defined in `src/App.tsx` (NOT `src/router.tsx`)
- **State management**: custom hooks in `src/hooks/` (`useEvents`, `useSSE`, `useClock`, `useAI`). No `src/stores/` directory.
- **Data layer**: `src/services/api.ts` — single HTTP/SSE client with `VITE_USE_MOCK` env switch (default true); `getInspections()` / `getKnowledge()` now fetch from real backend when mock is off
- **TypeScript types**: `src/types/railway.ts` (NOT `src/types.ts`)
- **UI components**: `src/components/ui/` (`Panel`, `KpiCard`, `StatusLight`, `PageHeader`) + `src/components/Layout.tsx`, `SideNav.tsx`, `TopBar.tsx`
- **Mock data**: `src/mocks/static/` with 3 JSON files (`events.json`, `inspections.json`, `knowledge.json`). No `dynamic/` subdirectory.

### Frontend env

> `VITE_USE_MOCK` env（`src/services/api.ts:4` + `src/hooks/useSSE.ts:6`，默认 true）。
> `BACKEND_URL` env（`vite.config.ts:6`，默认 `http://localhost:8000`）。
> 旧文档提及的 `VITE_API_BASE_URL`、`VITE_SSE_URL` 均不再使用。

> 📖 完整前端状态：见 [docs/CURRENT_STATE.md § 二、前端](./docs/CURRENT_STATE.md#二-前端)

---

## Important gotchas

- **No CI / no coverage gate** — 测试存在但无强制门槛（v2.6+ 再做）
- **TestClient `raise_server_exceptions=False`** — 让全局异常处理器把未捕获异常转为 500 JSON（与生产一致）
- **MQTT connection will fail silently** if broker at `10.183.234.253` is unreachable — backend still starts and serves API
- **~~SSE cross-thread hazard~~**: ✅ fixed v2.6.2 — `SseBroker.broadcast` uses `loop.call_soon_threadsafe` to schedule `put_nowait` on the loop thread
- **Python version**: project uses Python 3.9
- **Layered architecture complete**: `backend/domain/` `ingestion/` `storage/` all filled (v2.6.1-2.6.4). `domain/alarm.py` removed v2.6.5 (dead code, 0 consumers).
- **`VITE_USE_MOCK` env (default true)** in `src/services/api.ts:4` + `src/hooks/useSSE.ts:6` — when true, all data flows through mock JSON, not real backend API
- **Detection event stream is immutable** — `backend/db.py` detections table stores raw MQTT JSON; manual alert status changes go to `alert_overrides` and are merged at read time by `DetectionRepository`
- **`backend/.env` is gitignored** — never commit real API keys
- **`vite.config.ts` proxy target** is `BACKEND_URL` env (default `localhost:8000`) — changing backend port can use env or edit this file

---

## Directory ownership (v2.4)

```
backend/
  main.py        — FastAPI app, routes, SSE, 4 middlewares, lifespan (+ /api/inspections / /api/knowledge / /api/alerts/:id/status)
  mqtt_client.py — MQTTSubscriber class, hardcoded broker IP
  db.py          — SQLite storage (sqlite3, data.db) + inspections / knowledge_items / alert_overrides tables + startup seed
  models.py      — Pydantic models (DetectionData, AIAnalyzeRequest, Inspection, KnowledgeItem, KnowledgeCollection, AlertStatusUpdate)
  domain/        — Business logic (detection / ai / metrics; alarm.py removed v2.6.5)
  ingestion/     — Data ingestion (SSE handler / sse_broker)
  storage/       — Data access layer (repository pattern over db.py)
    repository.py              — DetectionRepository (read-time merge alert_overrides)
    inspection_repository.py   — InspectionRepository
    knowledge_repository.py    — KnowledgeRepository

frontend/
  index.html
  package.json   — scripts: dev/build/lint/preview (no start, no clean)
  vite.config.ts — Vite + React + Tailwind v4 + proxy to :8000
  src/
    main.tsx     — React entry (mounts BrowserRouter + App)
    App.tsx      — React Router configuration (5 routes)
    index.css    — Global styles (navy industrial control theme)
    components/
      Layout.tsx — Top bar + side nav + main content
      SideNav.tsx
      TopBar.tsx
      ui/
        Panel.tsx
        KpiCard.tsx
        StatusLight.tsx
        PageHeader.tsx
    pages/       — 5 page components (Dashboard, Alerts, Inspections, AI, Knowledge)
    hooks/       — Business logic (useEvents, useSSE, useClock, useAI)
    services/
      api.ts     — MonitorService-style client (HTTP + SSE + USE_MOCK switch)
    types/
      railway.ts — TypeScript types (RailwayEvent, ConnStatus, LEVEL_COLORS)
    mocks/
      static/    — events.json, inspections.json, knowledge.json
```

> ⚠️ `archive/` 目录有 `v2.1/` 和 `v2.2/` 历史版本备份。
> ⚠️ `archive/v2.4/` 是 v2.4 文档同步前的代码快照。
> ⚠️ `docs/archive/` 有 `FRONTEND-BRIEF.md.old` 和 `FRONTEND-REDESIGN.md.old` 历史归档。

---

## Documentation lookup

> 所有 docs/ 文档涉及"代码现状"的描述，已统一引用 [docs/CURRENT_STATE.md](./docs/CURRENT_STATE.md)。本节仅说明各文档的**主题**与**应如何用**。

| 任务 | 读这个 | 内容性质 |
|------|--------|----------|
| 了解代码当前状态 | [docs/CURRENT_STATE.md](./docs/CURRENT_STATE.md) | **事实基准**（v2.4 快照） |
| 整体架构 / 模块拆解 | [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | 架构设计 |
| 后端 API 端点 / 数据模型 | [docs/API.md](./docs/API.md) | API 参考 |
| MQTT → SSE → React 链路 | [docs/DATA-FLOW.md](./docs/DATA-FLOW.md) | 数据流细节 |
| 部署 / 启动 / 环境变量 | [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) | 运维 |
| 开发环境 / 代码规范 / 备份 | [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) | 开发指南 |
| 已完成 / 进行中 / 待办任务 | [docs/ROADMAP.md](./docs/ROADMAP.md) | 路线图 |
| 前端**应如何设计**（SCADA 风格） | [docs/FRONTEND-REDESIGN.md](./docs/FRONTEND-REDESIGN.md) | 设计方案 |
| 前端**应如何写代码** | [docs/FRONTEND-BRIEF.md](./docs/FRONTEND-BRIEF.md) | 开发指南 |
| 按优先级改进的清单 | [docs/IMPROVEMENTS.md](./docs/IMPROVEMENTS.md) | 改进项 |
| MQTT / SSE / FastAPI / AI 概念 | [docs/LEARN.md](./docs/LEARN.md) | 通俗解释 |
| 开发中的坑 | [docs/PITFALLS.md](./docs/PITFALLS.md) | 经验 |
| 后续数据分析需求（前端视角） | [docs/archive/future/DATA-ANALYSIS-REQUIREMENTS.md](./docs/archive/future/DATA-ANALYSIS-REQUIREMENTS.md) | v1.0 需求稿（已归档，⏸ 未实施） |

---

## Data flow detail

```
1. Edge device (鲁班猫) publishes JSON → MQTT topic "railway/foreign_body/detect"
2. MQTTSubscriber (mqtt_client.py) receives message → on_mqtt_message callback (main.py:27)
3. Callback: save_data(data) → INSERT into SQLite
4. Callback: push data to all SSE queues → clients receive via EventSource
5. Frontend useSSE() → EventSource onmessage → useEvents merges into state
6. User confirms an alert → PUT /api/alerts/:id/status → write to alert_overrides → SSE broadcast → all clients update state
7. User triggers AI analysis → POST /api/ai-analyze → AsyncOpenAI.chat.completions.create(qwen-plus)
```

> 📖 完整数据流：见 [docs/DATA-FLOW.md](./docs/DATA-FLOW.md) 与 [docs/CURRENT_STATE.md § 四、SSE 行为](./docs/CURRENT_STATE.md#四-sse-行为)
