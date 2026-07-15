# 历史路线图实施细节（v2.6.1 → v2.6.4）

> 归档自 [docs/ROADMAP.md](../../ROADMAP.md)（v2.6.8 文档滚动刀迁出）。
>
> 这些是附录"阶段四额外任务"段中 v2.6.3 刀 3 / v2.6.4 刀 4 的"实施详情复盘"，以及前瞻性的"配置外提 / 前端可配置化 / 后端分层重构"方案稿。已完成使命、不再被主 AI 上下文读取。
>
> 主 ROADMAP 保留：执行顺序 + 任务勾选表 + "改动方案"段（1.1-9.1 各项任务描述）。
>
> 维护规则沿用 [../../DEVELOPMENT.md](../../DEVELOPMENT.md) §6.4 文档滚动归档。

---

### 配置外提 — SSE 跨线程隐患修复

**当前问题**: `main.py:37-38` MQTT 回调线程调用 `asyncio.Queue.put_nowait()`，跨线程操作

**改动方案**:
- 引入 `asyncio.run_coroutine_threadsafe` 把消息投递到主事件循环
- 或在 MQTT 客户端使用 `loop_start()` 配合 `loop.call_soon_threadsafe()`

**验证**: Python 3.13 启动后端，无 `RuntimeError: Queue.put_nowait from wrong thread`

#### 前端可配置化

**USE_MOCK 环境变量化**:
- 当前: `src/services/api.ts:4` 硬编码 `USE_MOCK = true`
- 改: `const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false"`（默认 true，`VITE_USE_MOCK=false` 切换到真实 API）

**Vite proxy backend URL 可配置**:
- 当前: `vite.config.ts:16-20` 硬编码 `localhost:8000`
- 改: 读 `process.env.BACKEND_URL`，fallback 到默认

#### 后端分层重构

将 `main.py` 中 4 类职责拆出：
- **路由层** (`main.py`)：只保留 FastAPI 路由和参数校验
- **领域层** (`domain/`)：告警等级判定、AI 触发条件、数据加工
- **数据层** (`storage/`)：`db.py` 已用 SQLite（v2.5.2），重构为 repository 模式
- **接入层** (`ingestion/`)：MQTT 订阅 + SSE 队列管理

**v2.6.3 刀 3 实施详情**（领域层填充）：

- **新增** `backend/domain/detection.py`：`DetectionService`（`process_incoming` / `summarize_recent`）+ 单例 `detection_service`
- **新增** `backend/domain/alarm.py`：`AlarmClassifier`（`classify`）+ `AlarmLevel` 类型别名 + 单例 `alarm_classifier`（**v2.6.5 已删除**：grep 确认 0 消费者，CHANGELOG [2.6.5] § 清理刀）
- **新增** `backend/domain/ai.py`：`AIAnalyzer`（`__init__(client, model)` / `async analyze`）+ `_SYSTEM_PROMPT` 常量 + 单例 `ai_analyzer=None`（lifespan 时赋值）
- **新增** `backend/domain/__init__.py`：聚合导出 3 个类 + 3 个单例
- **改** `backend/main.py`：
  - import 加 `from domain import ai as domain_ai` + `from domain.detection import detection_service` + `from domain.ai import AIAnalyzer`
  - `on_mqtt_message`：`data = detection_service.process_incoming(data)` 接入数据加工
  - `lifespan` 启动时 `domain_ai.ai_analyzer = AIAnalyzer(client, "qwen-plus")`
  - `ai_analyze` 函数体从 ~40 行缩到 ~10 行：删 prompt 构建 + `client.chat.completions.create()` 内联，改为 `await domain_ai.ai_analyzer.analyze(...)`
  - `ai_analyze` 异常分支（`traceback.format_exc()` + 500 通用返回）保留
- **改** `backend/tests/conftest.py`：`main_module` fixture reload 范围从 7 模块扩到 10 模块
- **改** `backend/tests/test_ai.py`：4 个 case 的 patch 目标从 `main_module.client` 改为 `main_module.domain_ai.ai_analyzer._client`

**验证**：`python -m pytest tests/ -v` → 20/20 通过；`from main import app` 正常加载 11 路由；AI 接口契约不变（422/429/500 语义保持）。

**v2.6.4 刀 4 实施详情**（main.py 全面瘦身）：

- **删** `backend/main.py::latest_result` 全局变量（3 处：定义 / `global` 声明 / 赋值）— 死代码，grep 确认无任何读取
- **删** `backend/main.py::client = AsyncOpenAI(...)` 顶层常量（4 行）— 迁到 lifespan 内构造 `openai_client`，再传给 `AIAnalyzer(openai_client, "qwen-plus")`
- **删** `backend/main.py::from typing import List`（1 行）— 已不再使用
- **改** `backend/tests/test_middleware.py::test_ai_rate_limit_returns_429_on_sixth_call` — patch 目标 `main_module.client` → `main_module.domain_ai.ai_analyzer._client`（与 test_ai.py 4 个 case 对齐）
- **改** `main.py` 行数：252 → **245 行**（-7 行，-2.8%）

**决策**：
- **不抽 `infra/openai_client.py`** — `AsyncOpenAI(...)` 配置仅 4 行（api_key + base_url + 2 个 kwarg），不值得单独建层；放 lifespan 内已经足够隔离副作用
- **不重构 `/api/latest`** — `detection_repo.get_latest()`（SQLite 排序）与 `detection_service.summarize_recent(limit=1)`（内存统计）路径不同，强行统一会引入性能差异
- **test_middleware.py 改 patch 而非删除用例** — 该 case 测限流（429），保留只调 mock 注入位置，最小化 diff
- **顺手修 CHANGELOG 段顺序** — v2.6.3 段之前误插在底部，按"倒序登记"规则上移；v2.6.4 段加在顶部

**备份**：本次先 `python backup.py v2.6.3` 显式版本号（auto 检测因 `backup.py::get_next_version()` 正则 bug 会落到 `v2.6`，bug 留 v2.6+ 修）

**验证**：`python -m pytest tests/ -v` → 20/20 通过（1.99s）；`from main import app` 正常，11 路由全；`lifespan` 启动正常；grep 确认仓库已无 `latest_result` 引用

**后端分层 4/4 完成**：路由层（main.py 245 行）/ 领域层（domain/ 4 文件）/ 数据层（storage/ 2 文件）/ 接入层（ingestion/ 2 文件）