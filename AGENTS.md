# AGENTS.md — rail_ai

> 本文件供 AI 编码助手快速了解项目结构。**代码事实细节请引用 [docs/CURRENT_STATE.md](./docs/CURRENT_STATE.md)**。

---

## Project overview

铁路轨道异物检测系统。两个独立服务，无 monorepo 工具：

| 服务 | 目录 | 技术栈 | 端口 |
|------|------|--------|------|
| Backend | `backend/` | Python 3.9 + FastAPI + paho-mqtt + openai SDK | 8000 |
| Frontend | `frontend/` | React 19 + Vite 8 + TypeScript 6 + TailwindCSS 4 | 3000 |

**Python 环境**: Anaconda 虚拟环境 `D:\Anaconda\envs\rail_ai`（Python 3.9），运行后端前需先激活：`conda activate rail_ai`

数据流：边缘设备(鲁班猫) → MQTT → FastAPI → SSE → React 实时展示

**项目维护者背景**：非开发背景，代码主要由 agent 写，用户负责提需求、反思、学习。

---

## Startup order (must be sequential)

1. **MQTT Broker** — `net start mosquitto` (Windows, Mosquitto 需预先安装)
2. **Backend** — `cd backend && uvicorn main:app --reload --host 0.0.0.0 --port 8000`
3. **Frontend** — `cd frontend && npm run dev`

---

## 开发工作流

### 简单模式（默认）

功能刀直接在 main 上改，功能完成时打 tag：

```bash
# 改代码...
git add . && git commit -m "v{ver}: {描述}"
git tag -a v{ver} -m "v{ver}: {描述}"
```

### 分支模式（大改动时可选）

如果改动较大或不确定，可以走分支：

```bash
git checkout -b v{ver}-{name}
# ... 改 ...
git add . && git commit -m "{ver}: {刀名}"
git checkout main && git merge --no-ff v{ver}-{name} -m "Merge ..."
git tag -a v{ver} -m "v{ver}: {刀名}"
```

### 测试门槛（"改什么跑什么"）

| 改了 | 跑 |
|---|---|
| `domain/ai.py` | `pytest tests/test_ai.py -v` |
| `main.py` 接口 | `pytest tests/test_api.py -v` |
| `db.py` / 仓库 | `pytest tests/test_db.py -v` |
| 前端组件 | `npm run lint` + `npx tsc -b` |
| 跨多模块 / 文档大改 | **全量** `pytest tests/ -v` |
| 打主版本 tag 前（v{major}.0） | 全量 |

### 文档同步

功能刀结束时（打 tag 前）：检查 `docs/CURRENT_STATE.md` 版本号 + 核心内容是否还对得上，触及 API 才更 `docs/API.md`。

**不强制每把刀都同步文档**，但功能完成时统一检查一次。

---

## Agent 职责约定

- ✅ **写**：单元测试、debug 排错、查 API 文档、boilerplate、SQL/类型定义
- ❌ **不主动写**：业务逻辑、架构决策、CHANGELOG/ROADMAP、备份脚本、AGENTS.md 规范章节
- ⚠️ **用户明确要求时才写文档**，且要小而精
- ⚠️ **业务代码由用户主写**，agent 副驾

---

## Backend key facts

- **Entry point**: `backend/main.py` → `uvicorn main:app`
- **MQTT broker hardcoded** in `mqtt_client.py` → `10.183.234.253:1883`, topic `railway/foreign_body/detect`
- **Storage**: SQLite (`db.py` — `sqlite3`, `data.db`). Tables: `detections` (immutable) / `inspections` / `knowledge_items` / `alert_overrides` (read-time merged)
- **AI provider**: DashScope Qwen-Plus, key from `backend/.env` → `DASHSCOPE_API_KEY`, `openai.AsyncOpenAI` 兼容模式
- **SSE endpoint**: `GET /api/stream`，30s keepalive
- **CORS**: `ALLOWED_ORIGINS` env, default `http://localhost:3000`
- **Tests**: `backend/tests/` 6 文件 / 26 cases pytest 套件
- **Layered**: `domain/` 业务逻辑 + `ingestion/` SSE broker + `storage/` repository

## Frontend key facts

- **Dev server**: `npm run dev` → `vite`（无 Express 混合）
- **Vite proxy** (`vite.config.ts`) forwards `/api` `/latest` `/history` `/health` → `BACKEND_URL` env (default `http://localhost:8000`)
- **State**: custom hooks in `src/hooks/`（`useEvents` / `useSSE` / `useClock` / `useAI`）
- **Data layer**: `src/services/api.ts`，`VITE_USE_MOCK` env (default `true`) 切换 mock / 真实后端
- **Types**: `src/types/railway.ts`
- **Routes**: defined in `src/App.tsx`（5 routes）

---

## Important gotchas

- **MQTT silent fail**: broker 不可达时后端仍启动；前端 SSE 一直空
- **SSE cross-thread**: ✅ fixed v2.6.2（`loop.call_soon_threadsafe`）
- **TestClient** `raise_server_exceptions=False` 让全局异常 handler 转 500 JSON
- **Detections immutable**: 状态覆盖走 `alert_overrides` 表，`DetectionRepository` read-time merge
- **`backend/.env` gitignored**，绝不入库
- **`VITE_USE_MOCK` 默认 true**：true 时所有数据走 mock JSON，不走后端

---

## 文档地图

| 想了解什么 | 读这个 |
|---|---|
| 代码事实（最权威） | [docs/CURRENT_STATE.md](./docs/CURRENT_STATE.md) |
| API 端点 / 数据模型 | [docs/API.md](./docs/API.md) |
| 架构 / 模块拆解 | [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) |
| 数据流细节 | [docs/DATA-FLOW.md](./docs/DATA-FLOW.md) |
| 部署 / 启动 | [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) |
| 开发规范 / 踩过的坑 | [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) |
| 概念入门（MQTT / SSE / FastAPI / AI） | [docs/LEARN.md](./docs/LEARN.md) |

> 📖 数据流 / API 详细端点：见 [docs/DATA-FLOW.md](./docs/DATA-FLOW.md) / [docs/API.md](./docs/API.md)
