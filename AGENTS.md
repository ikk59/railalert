# AGENTS.md — rail_ai

> 代码事实细节请引用 [docs/CURRENT_STATE.md](./docs/CURRENT_STATE.md)

---

## Critical Setup

- **Python 环境**: Anaconda `D:\Anaconda\envs\rail_ai`（Python 3.12.7），运行后端前必须 `conda activate rail_ai`
- **启动顺序**（必须依次）：
  1. `net start mosquitto`（MQTT Broker）
  2. `cd backend && uvicorn main:app --reload --host 0.0.0.0 --port 8000`
  3. `cd frontend && npm run dev`
- **环境变量**：`backend/.env` 存放 `DASHSCOPE_API_KEY`（gitignored，绝不入库）

---

## Architecture Gotchas

| 问题 | 说明 |
|------|------|
| MQTT 静默失败 | Broker 不可达时后端仍启动，前端 SSE 一直空 |
| Mock Mode vs Demo Mode | `VITE_USE_MOCK=true` 走静态 JSON（纯前端开发）；`DEMO_MODE=true` 走后端模拟数据流（含 AI 分析） |
| Mock 默认值 | `frontend/.env` 中 `VITE_USE_MOCK=false`（默认走真实后端） |
| Detections 不可变 | 状态覆盖走 `alert_overrides` 表，`DetectionRepository` read-time merge |
| SSE 跨线程 | 已修复 v2.6.2（`loop.call_soon_threadsafe`） |
| TestClient 配置 | `raise_server_exceptions=False` 让全局异常 handler 转 500 JSON |

---

## Testing

**后端测试**（在 `backend/` 目录）：

```bash
# 单文件
pytest tests/test_ai.py -v
pytest tests/test_api.py -v
pytest tests/test_db.py -v

# 全量
pytest tests/ -v
```

**前端验证**（在 `frontend/` 目录）：

```bash
npm run lint
npx tsc -b
```

---

## File Impact Map

| 改了 | 影响 |
|------|------|
| `domain/ai.py` | AI 分析逻辑，需跑 `test_ai.py` |
| `domain/agent.py` | Agent 决策逻辑，需跑 `test_ai.py`（v3.1.0 新增） |
| `domain/chat_engine.py` | AI 对话引擎，需跑 `test_ai.py`（v3.2.0 新增） |
| `domain/roles.py` | 角色系统提示词（v3.2.0 新增） |
| `domain/vision.py` | DashScope VL 视觉分析（v3.2.0 新增） |
| `domain/knowledge/*` | RAG 切块/Embedding/向量库，需跑 `test_ai.py`（v3.2.0 新增） |
| `domain/tools/*` | Tool Calling 工具，需跑 `test_ai.py`（v3.2.0 新增） |
| `domain/camera_manager.py` | 摄像头管理（v3.4.0 新增） |
| `main.py` 路由 | API 端点，需跑 `test_api.py` |
| `db.py` / 仓库 | 数据层，需跑 `test_db.py` |
| `storage/decision_repository.py` | 决策审计表，需跑 `test_db.py`（v3.1.0 新增） |
| `mqtt_client.py` | 数据源，影响 SSE 推送 |
| `frontend/src/services/api.ts` | 前后端数据交互 |
| `frontend/src/types/railway.ts` | 类型定义，影响所有页面 |

---

## Development Workflow

### 简单模式（默认）

功能刀直接在 main 上改，功能完成时打 tag：

```bash
git add . && git commit -m "v{ver}: {描述}"
git tag -a v{ver} -m "v{ver}: {描述}"
```

### 分支模式（大改动时可选）

```bash
git checkout -b v{ver}-{name}
# ... 改 ...
git add . && git commit -m "{ver}: {刀名}"
git checkout main && git merge --no-ff v{ver}-{name} -m "Merge ..."
git tag -a v{ver} -m "v{ver}: {刀名}"
```

### 测试门槛

| 改了 | 跑 |
|---|---|
| `domain/ai.py` | `pytest tests/test_ai.py -v` |
| `main.py` 接口 | `pytest tests/test_api.py -v` |
| `db.py` / 仓库 | `pytest tests/test_db.py -v` |
| 前端组件 | `npm run lint` + `npx tsc -b` |
| 跨多模块 | **全量** `pytest tests/ -v` |

### 文档同步

功能刀结束时（打 tag 前）：检查 `docs/CURRENT_STATE.md` 版本号 + 核心内容是否还对得上，触及 API 才更 `docs/API.md`。

**不强制每把刀都同步文档**，但功能完成时统一检查一次。

---

## Agent Boundaries

- ✅ **写**：单元测试、debug 排错、查 API 文档、boilerplate、SQL/类型定义
- ❌ **不主动写**：业务逻辑、架构决策、CHANGELOG/ROADMAP、备份脚本、AGENTS.md 规范章节
- ⚠️ **用户明确要求时才写文档**，且要小而精
- ⚠️ **业务代码由用户主写**，agent 副驾
