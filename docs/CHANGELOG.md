# 变更日志

> 所有对代码、配置、依赖、文档有影响的"刀"粒度改动，按版本倒序登记于此。
>
> **维护规则**：完成一组改动（一个"刀"）后，**必须**在此追加一段。详见 [DEVELOPMENT.md §6.3 文档维护规则](./DEVELOPMENT.md#63-文档维护规则)。
>
> 旧版本变更历史参考：
> - [FRONTEND-REDESIGN.md §十二](./FRONTEND-REDESIGN.md) — 前端方案版本表
> - [CURRENT_STATE.md](./CURRENT_STATE.md) — 顶部快照版本号
> - [ROADMAP.md](./ROADMAP.md) — 任务维度勾选

---

## [2.6.4] - 2026-06-25

后端分层重构 · 第四刀：main.py 全面瘦身。**零功能变更**（4.5.4 完成；后端分层重构 4/4 ✅）。

### Removed

- **`backend/main.py` 删 `latest_result` 全局变量**（3 处：定义 + `global` 声明 + 赋值）
  - 该变量是**死代码**——在 `on_mqtt_message` 中赋值后从未被读取
  - `/api/latest` 端点实际通过 `detection_repo.get_latest()`（SQLite）获取数据，与 `latest_result` 无依赖关系
- **`backend/main.py` 删 `client = AsyncOpenAI(...)` 顶层常量**（4 行 + 1 空行）
  - 迁移到 `lifespan` 内部构造：`openai_client = AsyncOpenAI(...)` 后传入 `AIAnalyzer(openai_client, "qwen-plus")`
  - 避免模块级副作用（`AsyncOpenAI` 构造需读 env，import 期不构造更可控）
- **`backend/main.py` 删 `from typing import List`**（1 行）— 早已不再使用

### Changed

- **`backend/tests/test_middleware.py` `test_ai_rate_limit_returns_429_on_sixth_call`**
  - 旧：`monkeypatch.setattr(main_module.client, "chat", ...)`
  - 新：`monkeypatch.setattr(main_module.domain_ai.ai_analyzer._client, "chat", ...)`
  - 原因：`main.py` 已无 `client` 顶层符号；patch 路径与 `test_ai.py` 4 个 case 对齐
- **`main.py` 行数**：252 → **245 行**（-7 行，-2.8%）
  - 净拆分：删 1（typing）+ 4（latest_result 块）+ 4（client 块）+ 2 空行 = -11 行；lifespan 加 4 行（openai_client 构造）= -7 行

### 技术决策

- **未新建 `infra/openai_client.py`** — `AsyncOpenAI(...)` 配置仅 4 行（api_key + base_url + 2 个 kwarg），不值得单独建层；放 lifespan 内已经足够隔离副作用
- **`latest_result` 死代码确认**：grep `latest_result` 全 backend 仅 3 处（main.py 内 define / global / assign），无任何读取；直接删除安全
- **test_middleware.py 改 patch 而非删除用例** — 该 case 测的是限流（429），不是 AI；保留用例、只调 mock 注入位置，最小化 diff
- **不重构 `/api/latest` 为 `detection_service.summarize_recent(limit=1)`** — 两者走的路径不同（前者 `DetectionRepository.get_latest` → SQLite 排序，后者 `DetectionService.summarize_recent` → 内存统计），强行统一会引入性能差异和契约变更

### 验证

- `python -m pytest tests/ -v` → **20/20 通过**，耗时 1.99s
- import 链路：`from main import app` 正常，11 个路由全部存在
- `lifespan` 启动正常：`openai_client` 构造 + `AIAnalyzer(openai_client, "qwen-plus")` 注入无报错
- 死代码 grep 确认：仓库已无 `latest_result` 任何引用

### 文档同步

- 本次顺手修正 v2.6.3 段位置（之前误插在底部）；现按"倒序登记"规则 2.6.4 → 2.6.3 → 2.6.2 → 2.6.1 → 2.5.0
- 备份：`python backup.py v2.6.3` 显式版本号（auto 检测因正则 bug 会落到 `v2.6`，已记入"未做"）

### 未做

- **`backup.py::get_next_version()` 正则 bug** — 仍只识别 2 段版本号（`v2.6.1` / `v2.6.2` / `v2.5.3` 都被误识别为 v2.1 / v2.2 / v2.3），本次 v2.6.3 备份时发现；用 `python backup.py v2.6.3` 显式版本号绕过；后续 fix 留 v2.6+
- **`models.py::DetectionData` 注释漂移** — 注释说"19 字段"但实际含 `detect_event` 共 20 字段；纯文档问题，不影响行为
- **`infra/openai_client.py` 抽取** — 见上文"技术决策"首条
- **domain 单元测试** — 用户约束"20 cases 不增不减"，留 v2.6+

---

## [2.6.3] - 2026-06-25

后端分层重构 · 第三刀：领域层填充。**零功能变更**（4.5.1 完成；4.5.4 待刀 4）。

### Added

- **`backend/domain/__init__.py`**（新建）：导出 `detection_service` / `DetectionService` / `alarm_classifier` / `AlarmClassifier` / `AlarmLevel` / `ai_analyzer` / `AIAnalyzer`
- **`backend/domain/detection.py`**（新建）：`DetectionService` 类
  - `process_incoming(raw)` — MQTT 入站数据加工（本期薄壳透传，预留扩展点）
  - `summarize_recent(recent)` — 告警等级分布统计（未来 Dashboard KPI 直调）
  - 模块级单例 `detection_service = DetectionService()`
- **`backend/domain/alarm.py`**（新建）：`AlarmClassifier` 类
  - `classify(event) -> AlarmLevel` — 告警等级判定（本期透传，预留基于 confidence / foreign_body_type 推断的扩展点）
  - 类型别名 `AlarmLevel = Literal["紧急告警","重要告警","一般告警"]`
  - 模块级单例 `alarm_classifier = AlarmClassifier()`
- **`backend/domain/ai.py`**（新建）：`AIAnalyzer` 类
  - `__init__(client: AsyncOpenAI, model: str)` — 注入依赖
  - `async analyze(event_data, user_message) -> str` — 封装 prompt 构建 + Qwen 调用
  - `_SYSTEM_PROMPT` 抽出为模块级常量
  - 模块级单例 `ai_analyzer: AIAnalyzer | None = None`（lifespan 启动时赋值）

### Changed

- **`backend/main.py` 改用 domain 模块**（行为不变）
  - import 加 `from domain import ai as domain_ai` + `from domain.detection import detection_service` + `from domain.ai import AIAnalyzer`
  - `on_mqtt_message`：在 `detection_repo.save(data)` 之前加 `data = detection_service.process_incoming(data)`（数据加工接入点）
  - `lifespan` 启动时 `domain_ai.ai_analyzer = AIAnalyzer(client, "qwen-plus")`
  - `ai_analyze` 函数体从 ~40 行缩到 ~10 行：删 prompt 构建 + `client.chat.completions.create()` 内联代码，改为 `await domain_ai.ai_analyzer.analyze(...)`
  - `ai_analyze` 异常分支（`traceback.format_exc()` 落日志 + 500 通用返回）保留不变
- **`backend/tests/conftest.py` `main_module` fixture 扩展**
  - reload 范围从 7 模块扩到 10 模块（加 `domain.detection` / `domain.alarm` / `domain.ai`）
- **`backend/tests/test_ai.py` 4 个 case 改 patch 目标**
  - 旧：`monkeypatch.setattr(main_module.client, "chat", ...)`
  - 新：`monkeypatch.setattr(main_module.domain_ai.ai_analyzer._client, "chat", ...)`
  - 原因：AI 调用入口已从 `main.client` 迁移到 `domain_ai.ai_analyzer._client`；test_ai.py 的 4 个 case 全部跟随更新

### 技术决策

- **`ai_analyzer` 单例延迟绑定**（lifespan 时赋值，不在 import 时构造）— `AsyncOpenAI` 构造需读 `DASHSCOPE_API_KEY` env，import 期不构造避免顺序耦合；测试也无需担心 env 状态
- **`alarm_classifier` 留接口不调用**— 本期无消费者调用，避免无意义循环；接口已就位，后续 Dashboard 接入 KPI 统计时直接 `alarm_classifier.classify(event)` 即可
- **`detection_service.process_incoming` 透传**— 本期数据加工逻辑仍只在 `on_mqtt_message` 内联（去重 / 字段补全暂无需求），薄壳化是为后续 Pydantic 校验或字段标准化提供接入点
- **`_SYSTEM_PROMPT` 移到 `domain/ai.py`**— Prompt 文本是 AI 业务语义的一部分，与 `AIAnalyzer` 类同模块比散落 `main.py` 路由层更内聚
- **不删 `main.py` 中的 `client = AsyncOpenAI(...)` 顶层常量**— 留作 lifespan 构造 `AIAnalyzer` 的工厂输入；删除会让 client 构造时机变成 lifespan 内（影响不大但增加 diff，未做）
- **`main.py` 中的 `latest_result` 全局变量保留**— 留刀 4（4.5.4）处理

### 验证

- `python -m pytest tests/ -v` → **20/20 通过**，耗时 1.99s（与重构前同档）
- import 链路：`from domain import detection_service, alarm_classifier, ai_analyzer, AIAnalyzer, DetectionService, AlarmClassifier, AlarmLevel` OK
- `from main import app` 正常加载，11 个路由全部存在
- AI 接口契约不变：响应 `{"result": str}`，422 / 429 / 500 错误语义保持
- MQTT → SSE 链路不变：`process_incoming` 薄壳透传，`on_mqtt_message` 行为与重构前完全一致

### 未做

- 4.5.4（main.py 全面瘦身）— 刀 4：删 `latest_result` 全局变量、删 `client` 顶层常量、把 AI 业务逻辑完全迁出 `main.py`
- `DetectionService` / `AlarmClassifier` / `AIAnalyzer` 加单元测试 — 用户约束「20 cases 全程作为安全网，不增不减」，留 v2.6+
- `domain/alarm.py` 接入实际 `classify` 调用（目前 `on_mqtt_message` 未调用 `alarm_classifier.classify`，仅留接口）
- `domain/detection.py` 接入实际 `process_incoming` 加工逻辑（目前薄壳透传）
- `client = AsyncOpenAI(...)` 工厂化（移到 lifespan 或独立 `infra/openai_client.py`）

---

## [2.6.2] - 2026-06-25

后端分层重构 · 第二刀：SSE 接入层 + 业务指标抽出。**零功能变更**（4.5.3 部分完成）。

### Added

- **`backend/ingestion/__init__.py`**（新建）：导出 `sse_broker` 与 `SseBroker`
- **`backend/ingestion/sse_handler.py`**（新建）：`SseBroker` 类 — 管理 SSE 订阅者集合 + 跨线程安全广播
  - `bind(loop)`：lifespan 启动时记录主事件循环
  - `register() -> asyncio.Queue`：创建并加入订阅者集合
  - `unregister(q)`：从集合移除（幂等）
  - `broadcast(data)`：向所有订阅者投递；若已 `bind` loop，则用 `loop.call_soon_threadsafe` 把 `put_nowait` 调度到 loop 线程（**修复了原 main.py:72-73 跨线程触碰 asyncio.Queue 的弃用风险**）
  - `subscriber_count` 属性
  - 模块级单例 `sse_broker = SseBroker()`
- **`backend/domain/__init__.py`**（新建）：导出 `metrics` 与 `Metrics`
- **`backend/domain/metrics.py`**（新建）：`Metrics(dict)` 子类 — 4 项计数器初始化 + `snapshot()` / `reset()`
  - 保留 `metrics["k"] += 1` dict 风格调用，最小化调用点改造
  - 模块级单例 `metrics = Metrics()`

### Changed

- **`backend/main.py` 改用 broker + metrics 单例**
  - import 加 `from ingestion.sse_handler import sse_broker` + `from domain.metrics import metrics`
  - 删模块级 `_metrics = {...}`（原 45-50 行）与 `sse_queues: List[asyncio.Queue] = []`（原 53 行）
  - `on_mqtt_message`：4 行 `for queue in sse_queues: queue.put_nowait(data)` → 1 行 `sse_broker.broadcast(data)`
  - `event_generator`：`asyncio.Queue()` + `sse_queues.append/remove` → `sse_broker.register/unregister`
  - 4 处 `_metrics[k] += 1` → `metrics[k] += 1`
  - `/health`：`len(sse_queues)` → `sse_broker.subscriber_count`；`dict(_metrics)` → `metrics.snapshot()`
  - `lifespan` 启动时 `sse_broker.bind(asyncio.get_running_loop())`（修复跨线程 bug 的关键）
- **`backend/tests/conftest.py` `main_module` fixture 扩展**
  - reload 范围从 4 模块扩到 7 模块（加 `ingestion` / `ingestion.sse_handler` / `domain` / `domain.metrics`）
  - 旧：`main.sse_queues.clear()` + `for k in main._metrics: main._metrics[k] = 0`
  - 新：`main.sse_broker._subscribers.clear()` + `main.sse_broker._loop = None` + `main.metrics.reset()`
- **`backend/tests/test_ai.py` `test_ai_analyze_openai_failure_returns_500_generic`**
  - `main_module._metrics["ai_errors_total"]` → `main_module.metrics["ai_errors_total"]`
  - 原因：main.py 顶层已无 `_metrics` 符号

### 技术决策

- **`SseBroker.broadcast` 双路径投递**（已 bind loop → `call_soon_threadsafe`；未 bind → 直接 `put_nowait`）— 测试同步路径无需 mock loop；生产路径自动安全
- **`Metrics` 继承 `dict`** 而非 `@dataclass` — 保留 `metrics["k"] += 1` 调用风格，零调用点改造（仅类型从 `_metrics` 变 `metrics`）
- **`_loop = None` + `bind()` 而非构造时注入 loop** — lifespan 启动时才有 loop，构造期注入会拿到 None；分开职责
- **`_subscribers.clear()` + `_loop = None` 而非 `sse_broker = SseBroker()`** — 保持 main_module 引用稳定，pytest 跨 test 的对象身份一致

### 验证

- `python -m pytest tests/ -v` → **20/20 通过**，耗时 2.06s
- import 链路验证：`from ingestion.sse_handler import sse_broker; from domain.metrics import metrics` OK
- `main.py` 行数：**274 → 217（-57 行，-21%）** — 超出预期（~250），主要因为 `for queue in sse_queues: queue.put_nowait(data)` 4 行缩到 1 行
- `/health` 接口契约不变（`sse_clients` / `counters` 字段、值、key 全部相同）
- 跨线程广播：lifespan 启动后 `sse_broker._loop` 为运行中的 loop；MQTT 回调线程调 `broadcast(data)` 走 `call_soon_threadsafe` 路径，规避 3.10+ 弃用警告

### 未做

- 4.5.1（domain/ 业务层：detection / alarm / ai 模块）— 刀 3
- 4.5.4（main.py 全面瘦身）— 刀 4（删 `latest_result` 全局变量、抽 AI 分析到 `domain/ai.py`）
- `SseBroker` 加单元测试（broadcast 跨线程投递路径）— 用户约束"20 cases 全程作为安全网，不增不减"，留 v2.6+
- `ingestion/mqtt_client.py` 物理位置调整 — 用户决策保留原位

---

## [2.6.1] - 2026-06-25

后端分层重构 · 第一刀：数据层包装。**零功能变更**（4.5.2 部分完成）。

### Added

- **`backend/storage/__init__.py`**（新建）：导出 `detection_repo` 与 `DetectionRepository`
- **`backend/storage/repository.py`**（新建）：`DetectionRepository` 类，4 个方法
  - `save(data)` → 委托 `db.save_data`
  - `get_all()` → 委托 `db.get_all_data`
  - `get_latest()` → 委托 `db.get_latest_data`
  - `count()` → `len(self.get_all())`（O(n) 当前实现，与 main.py 行为一致；留 v2.6+ 优化为 `SELECT COUNT(*)`）
- 模块级单例 `detection_repo = DetectionRepository()`，路由层 import 它即可

### Changed

- **`backend/main.py` 改用 repository**（行为不变）
  - `from db import save_data, get_latest_data, get_all_data` → `from storage.repository import detection_repo`
  - `save_data(data)` → `detection_repo.save(data)`（MQTT 回调）
  - `get_all_data()` → `detection_repo.get_all()`（`/api/events/recent` / SSE 启动回放 / `/history`）
  - `get_latest_data()` → `detection_repo.get_latest()`（`/latest`）
  - `len(get_all_data())` → `detection_repo.count()`（`/health` 的 `data_count`）
- **`backend/tests/conftest.py` `main_module` fixture 扩展 reload 范围**
  - 旧：仅重置 `("db", "main")` 两个模块
  - 新：重置 `("db", "storage", "storage.repository", "main")` 四个模块
  - 原因：`storage.repository` 顶层 `import db` 在首次加载时绑定；若不重置，`detection_repo` 会持有**旧** db 模块引用，写入会落到默认 `data.db` 而非测试 tmp 文件
- **`backend/tests/test_middleware.py` `test_unhandled_exception_returns_500_with_request_id`**
  - `monkeypatch.setattr(main_module, "get_latest_data", boom)` → `monkeypatch.setattr(main_module.detection_repo, "get_latest", boom)`
  - 原因：main.py 顶层已无 `get_latest_data` 符号；改为 patch 仓库实例方法

### 技术决策

- **保留 `db.py` 物理位置 + 包装层**：用户决策（plan 模式确认）— 不搬入 `storage/db.py`；后续切 MySQL 时只动 `storage/repository.py`，`db.py` 仍可作为 SQLite 后端实现共存
- **repository 方法薄壳、不加业务逻辑**：本期只引入抽象、不加缓存/索引/WAL 模式；优化留 v2.6+
- **`count()` 暂用 `len(get_all())`**：与重构前 `/health` 的行为完全一致，避免引入性能语义差异

### 验证

- `python -m pytest tests/ -v` → **20/20 通过**，耗时 2.02s（与重构前 1.95s 同档）
- `python -c "from main import app; from storage.repository import detection_repo; print(detection_repo)"` → 单例导入正常
- `/health` 行为不变：`data_count` 在 db 写入 3 条后返回 3（修复了 conftest 的 reload 缺失导致的 bug）
- 未捕获异常仍走 `unhandled_exception_handler` 兜底（修复了 patch 目标点）

### 未做

- 4.5.1（domain/ 业务层）— 刀 3
- 4.5.3（ingestion/ 接入层）— 刀 2
- 4.5.4（main.py 全面瘦身）— 刀 4
- `count()` 改为 `SELECT COUNT(*)` 优化 — 留 v2.6+ 数据量增长时
- `DetectionRepository` 改用依赖注入（当前为模块级单例）— 留 v2.6+

---

## [2.5.0] - 2026-06-24

基础加固三刀（配置外提 + 日志规范化 / AI 入参强校验 / AI 限流）。

### Changed · 第一刀

配置外提 + 日志规范化，**零功能变更**。

- **后端 · `print` → `logging`**
  - `backend/main.py`：新增 `logging.basicConfig` + 模块 `logger`，全部 `print` 改为 `logger.info` / `logger.error`；新增 lifespan 启停日志
  - `backend/mqtt_client.py`：新增模块 `logger`，全部 `print` 改为 `logger.info` / `logger.warning` / `logger.error`
  - 日志格式：`%(asctime)s [%(levelname)s] %(name)s: %(message)s`；级别由 `LOG_LEVEL` env 控制（默认 INFO）
- **后端 · CORS 限制来源**
  - `backend/main.py`：`allow_origins=["*"]` → 读 `ALLOWED_ORIGINS` env（逗号分隔），默认 `http://localhost:3000`
  - 启动时打印实际允许的来源列表
- **前端 · `USE_MOCK` 环境变量化**
  - `frontend/src/services/api.ts:4`：`const USE_MOCK = true` → `import.meta.env.VITE_USE_MOCK !== "false"`
  - 默认仍是 mock（保持现有行为）；设 `VITE_USE_MOCK=false` 切真实后端
- **前端 · Vite proxy `BACKEND_URL` 可配置**
  - `frontend/vite.config.ts`：硬编码 `http://localhost:8000` → 读 `process.env.BACKEND_URL`，fallback `http://localhost:8000`
  - 4 个 proxy target 全部走 `BACKEND_URL`
- **配套 · 新增环境变量模板**
  - 新建 `backend/.env.example`：`DASHSCOPE_API_KEY` / `LOG_LEVEL` / `ALLOWED_ORIGINS`
  - 新建 `frontend/.env.example`：`VITE_USE_MOCK` / `BACKEND_URL`

### Changed · 第二刀

AI 接口入参强校验 + 内部小修复。

- **AI 入参强校验**
  - `backend/models.py`：新增 `AIAnalyzeRequest(BaseModel)`，`eventData: DetectionData`（必填、强校验 23 字段）+ `userMessage: str`（可选，默认原提示词）
  - `backend/main.py`：`ai_analyze(request: Request)` → `ai_analyze(payload: AIAnalyzeRequest)`，删 `await request.json()` 与 `body.get(...)`，改 `payload.eventData.model_dump()` / `payload.userMessage`
  - FastAPI 自动 422：缺 `eventData` / `eventData` 字段不全 / 类型错均自动返回 422 校验错误，**保护 Qwen 不消费脏数据**
  - 外层 try/except 兜底保留：Qwen 调用异常 / 网络异常仍走 500 通用提示
  - **MQTT 入口保持现状**：本次**不**对 `on_mqtt_message` 引入 Pydantic，宽松接收所有上行 JSON
- **Pydantic v2 兼容性修复**
  - `backend/models.py`：`DetectionResult.created_at = datetime.now()` → `Field(default_factory=datetime.now)`，消除 v2 可变默认值警告
- **`/latest` 形状标准化**
  - `backend/main.py`：`get_latest()` 无数据时不再返回 `{"message": "暂无数据"}`，直接返回 `null`（标准 REST）
  - 前端 `useEvents` / `useLatest` 等需相应把判空从 `data.message` 改为 `data == null`
- **依赖声明同步**
  - `backend/requirements.txt`：新增 `pydantic-settings>=2.6.0`（修复 base env `anaconda-cloud-auth` ImportError 的元凶；同时防止 rail_ai 复现）

### Changed · 第三刀

AI 接口速率限制，保护 Qwen 额度不被恶意/意外刷爆。

- **新增 `slowapi==0.1.10` 依赖**（`backend/requirements.txt`）
- **全局 Limiter 初始化**（`backend/main.py`）
  - `key_func=get_remote_address`：按客户端 IP 计数
  - `app.state.limiter = limiter`
  - `app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)`：超限自动返回 429
- **`POST /api/ai-analyze` 加 `@limiter.limit("5/minute")`**
  - 函数签名加回 `request: Request`（slowapi 必需，与 Pydantic 入参并存）
  - 60 秒内同一 IP 第 6 次调用返回 HTTP 429 `{"error": "Rate limit exceeded: 5 per 1 minute"}`
  - **不**影响 Pydantic 校验顺序：422 仍由 FastAPI 处理、429 由 slowapi 处理、500 由外层 try/except 兜底
- **验证**：TestClient 连发 6 次 → 1-5 = 200、6 = 429 ✅
- **限制范围**：只对 ai-analyze 加；其他端点不受影响

---

## 归档历史

> 📜 **v2.5.1 / v2.5.2 / v2.5.3** 三个补丁版本已归档至 [archive/changelog/CHANGELOG-v2.5.1-v2.5.3.md](./archive/changelog/CHANGELOG-v2.5.1-v2.5.3.md)，不在主 AI 上下文加载。
>
> 滚动规则：主 CHANGELOG 仅保留最近 3 个版本；超出后由 [DEVELOPMENT.md §6.3 文档维护规则](./DEVELOPMENT.md#63-文档维护规则)触发归档。

> 📌 **v2.6.4 顺手修正**：v2.6.3 段之前误插在底部，已按倒序规则上移到 v2.6.2 之前；v2.6.4 段同时加在顶部。
