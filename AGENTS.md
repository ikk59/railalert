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
| Mock 体系已删除 | v4.0.0 起 `VITE_USE_MOCK` 与 `src/mocks/` 不复存在；纯演示统一用后端 `DEMO_MODE=true` |
| Detections 不可变 | 状态覆盖走 `alert_overrides` 表，`DetectionRepository` read-time merge |
| SSE 跨线程 | 已修复 v2.6.2（`loop.call_soon_threadsafe`） |
| TestClient 配置 | `raise_server_exceptions=False` 让全局异常 handler 转 500 JSON |

---

## Testing

**后端测试**（在 `backend/` 目录）：

```bash
# 单文件
pytest tests/test_agent.py -v
pytest tests/test_api.py -v
pytest tests/test_db.py -v
pytest tests/test_knowledge.py -v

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
| `domain/agent.py` | Agent 决策逻辑，需跑 `test_agent.py` |
| `domain/orchestrator.py` | 多Agent编排器（感知/知识/风险/决策），需跑 `test_agent.py` |
| `domain/chat_engine.py` | AI 对话引擎，需跑 `test_agent.py` |
| `domain/roles.py` | 咨询专家角色提示词（Chat用） |
| `domain/knowledge/*` | RAG 切块/Embedding/向量库，需跑 `test_knowledge.py` |
| `domain/tool_executor.py` | Tool Calling 工具 + 共享 `safe_parse_args` |
| `domain/data_cleanup.py` | 数据保留清理 |
| `domain/demo_mode.py` | Demo 数据生成（置信度区间与 agent 规则阈值对齐，改动需同步检查） |
| `domain/dispatch_mapper.py` | Inspection → Dispatch 数据映射（巡检仪表盘 API 数据源） |
| `main.py` / `routers/*` | API 端点，需跑 `test_api.py` |
| `openai_client.py` / `rate_limit.py` | 共享 AI 客户端单例 / 限流器，影响 routers 与 lifespan |
| `db.py` / 仓库 | 数据层，需跑 `test_db.py` |
| `data/seed/` | 种子数据（后端自包含，不再读前端 mocks） |
| `mqtt_client.py` | 数据源，影响 SSE 推送 |
| `frontend/src/services/api.ts` | 前后端数据交互 |
| `frontend/src/types/railway.ts` | 类型定义，影响所有页面 |
| `frontend/src/features/alerts/*` | 告警域组件（AgentStatusBar / AlertDetail / 决策时间线 / 相似案例） |
| `frontend/src/features/agents/*` | 多Agent可视化（Pipeline时间线 / Agent状态条） |
| `frontend/src/features/inspections/*` | 巡检域组件（DispatchQueue / RailwayMap / SubjectSpecs / EquipmentPanel / PatrolSchedule） |
| `frontend/src/features/knowledge/*` | 知识库域组件（KnowledgeTable / KnowledgeDetail / MicroGraph / CitationTimeline / constants） |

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

> 改完跑单文件 → Phase 完跑相关 → tag 前全量

| 改了 | 跑 |
|---|---|
| `domain/agent.py` / `domain/orchestrator.py` | `pytest tests/test_agent.py -v` |
| `main.py` 接口 | `pytest tests/test_api.py -v` |
| `db.py` / 仓库 | `pytest tests/test_db.py -v` |
| `domain/knowledge/*` | `pytest tests/test_knowledge.py -v` |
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
