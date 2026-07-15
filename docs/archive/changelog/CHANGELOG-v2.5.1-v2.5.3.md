# 历史变更日志（v2.5.1 / v2.5.2 / v2.5.3）

> 归档自 [docs/CHANGELOG.md](../../CHANGELOG.md)（v2.6.2 文档瘦身时迁出）。
>
> 这三个补丁版本是 v2.5.0「基础加固三刀」之后的连续修补，已完成使命、不再被主 AI 上下文读取。
>
> 维护规则沿用 [../../DEVELOPMENT.md](../../DEVELOPMENT.md) §6.3。

---

## [2.5.3] - 2026-06-24

后端单元测试套件：pytest 框架 + 6 个测试文件 / 20 个 case。**零生产代码变更**。

### Added

- **`backend/requirements-dev.txt`**（新建）：`pytest>=7.4` / `pytest-asyncio>=0.23` / `httpx>=0.26`。与 `requirements.txt` 分离，生产环境无需安装
- **`backend/tests/`**（新建）：5 个测试文件 + 1 个 conftest
  - `tests/__init__.py`：空
  - `tests/conftest.py`：4 个 fixture（`tmp_db_path` / `main_module` / `db_module` / `client`），实现"测试间 SQLite 隔离"+"MQTT 跳过"+"全局状态重置"
  - `tests/test_db.py`（4 cases）：`save_data` / `get_all_data` / `get_latest_data` 三函数的行为契约
  - `tests/test_health.py`（3 cases）：`/health` 字段齐全、data_count 与 db 一致、counters 初始 0
  - `tests/test_middleware.py`（5 cases）：请求 ID 自动生成 / 透传、访问日志含 duration、未捕获异常→500+request_id、AI 限流 5/min 第 6 次 429
  - `tests/test_api.py`（4 cases）：`/` / `/api/events/recent` / `/latest` / `/history` 空库行为
  - `tests/test_ai.py`（4 cases）：`/api/ai-analyze` 缺 `eventData`→422、缺 `userMessage` 用默认值、mock OpenAI 正常路径、mock OpenAI 异常路径→500 通用提示
- **测试命令**：`cd backend && python -m pytest tests/ -v`（耗时约 2 秒）
- **新增依赖**：`pytest==8.4.2` / `pytest-asyncio==1.2.0` / `pluggy==1.6.0` 等（仅开发环境）

### 技术亮点

- **不污染生产 `requirements.txt`**：测试依赖独立在 `requirements-dev.txt`
- **不引入 mock 库**：使用 Python 标准库 `unittest.mock`（`AsyncMock` / `MagicMock`）mock OpenAI 客户端
- **不引入覆盖率库**：本期仅做测试存在性，不做覆盖率门禁
- **每测试独立 SQLite**：`tmp_path` fixture + `monkeypatch.setenv("DB_PATH", ...)`，无测试间污染
- **TestClient `raise_server_exceptions=False`**：让全局异常处理器把未捕获异常转为 500 JSON（与生产行为一致）

### 验证

- `python -m pytest tests/ -v` → **20/20 通过**，耗时 1.95s
- 连续跑两次稳定：1.95s / 1.94s
- 无 linter / typecheck 报错

### 未做

- 覆盖率门禁（`pytest-cov`）— 留 v2.6+
- CI 集成（GitHub Actions 等）— 项目无 CI
- 集成测试（TestContainer、E2E）
- 前端测试（Vitest）— 后续另开

---

## [2.5.2] - 2026-06-24

数据持久化：`db.py` 内存列表 → SQLite，重启数据不丢。零新依赖（Python 内置 `sqlite3`）。

### Changed

- **`backend/db.py` 全量重写**（18 行 → 61 行）
  - 存储介质：`database: List[Dict]` → SQLite 表 `detections`（`id` / `data` TEXT / `created_at` TEXT）
  - `DB_PATH`：默认 `os.path.join(os.path.dirname(__file__), "data.db")`（绝对路径，不受 uvicorn 工作目录影响）；可由 `DB_PATH` env 覆盖
  - `save_data(data)`：`list.append` → `INSERT`（JSON 序列化整条记录，schema 灵活不绑字段）
  - `get_all_data()`：返回 list → `SELECT … ORDER BY id` 反序列化
  - `get_latest_data()`：`list[-1]` → `SELECT … ORDER BY id DESC LIMIT 1`
  - 线程安全：每次调用创建独立短连接（`check_same_thread=False`），MQTT 回调线程与 FastAPI 请求线程互不干扰
  - 模块导入时自动建表（`_ensure_table()`，`CREATE TABLE IF NOT EXISTS`）
- **`backend/main.py` `/latest` 端点改用 `get_latest_data()`**
  - 旧：返回全局变量 `latest_result`（仅 MQTT 回调赋值，重启即空、且与 `/history` 数据源不一致）
  - 新：返回 `get_latest_data()`（读 SQLite 最新行，与 `/history` 同源、重启后仍有值）
  - `latest_result` 全局变量仍保留（MQTT 回调仍赋值），但不再被任何端点读取
- **`.gitignore` 新增 `*.db`**：防止 `data.db` 被提交

### 验证

- 启动后端（无 MQTT Broker，仅 API）
- 直连 `db.py` 插入测试数据 → `/history` 返回 1 条、`/latest` 返回该条、`/health` `data_count=1` ✅
- **重启后端** → `/history` 仍有该条、`/latest` 仍有值、`/health` `data_count=1` ✅（持久化生效）
- 清库重启回归：`/` 200、`/health` 200、`/api/events/recent` 200 空、`/latest` `null`、`/history` 200 空、`POST /api/ai-analyze` 422 ✅

### 未做

- `latest_result` 全局变量未删除（MQTT 回调仍赋值，但已无读取方；留分层重构时清理）
- 未加 `count_data()` 优化 `/health` 的 `data_count`（当前仍 `len(get_all_data())` 全表读；数据量小无碍，留 v2.6+ 优化）
- SQLite WAL 模式 / 索引 / 连接池等优化未做（当前单文件 + 短连接足够）

---

## [2.5.1] - 2026-06-24

基础可观测性加固（**非 MQTT 版**，设备不便测试故跳过 7.2）。零业务变更。

### Changed

- **请求 ID 中间件**（`backend/main.py`）
  - 新增 `request_id_middleware`：读 `X-Request-ID` 请求头，无则 `uuid.uuid4().hex` 生成
  - 写入 `request.state.request_id`、响应头 `X-Request-ID`
  - 通过 `ContextVar(_request_id_var)` + `logging.Filter(_RequestIdFilter)` 注入到所有日志格式 `%(request_id)s`
  - 客户端可传自定义 ID 串联前后端日志；后端默认生成 32 位十六进制
- **访问日志中间件**（`backend/main.py`）
  - 新增 `access_log_middleware`：每个 HTTP 请求记一行 `method / path / status / duration_ms / client`
  - **`/api/stream` 跳过**（由 `event_generator` 的 `finally` 在连接关闭时记一行，避免长连接刷屏）
- **全局异常兜底 handler**（`backend/main.py`）
  - `app.add_exception_handler(Exception, unhandled_exception_handler)`：未捕获异常 → `500` JSON + 完整堆栈进 ERROR 日志 + 响应体含 `request_id`
  - 不影响 FastAPI 内置 `RequestValidationError`（422）、slowapi `RateLimitExceeded`（429）、`ai-analyze` 自身 try/except
- **轻量内存计数器**（`backend/main.py`）
  - 4 项：`mqtt_msgs_total` / `ai_calls_total` / `ai_errors_total` / `sse_connections_total`
  - 递增点：`on_mqtt_message` 保存后 / `ai_analyze` 入口 / `ai_analyze` except 块 / `event_generator` 入队后
  - 供 `/health` 读取展示
- **`/health` 增强**（`backend/main.py`）
  - 旧：`{"status": "healthy"}` → 新：`{status, version, uptime_seconds, data_count, sse_clients, counters}`
  - **不**反映 MQTT 状态（设备不便测试，7.2 留 v2.6+ 设备可达时再做）
- **未引入新依赖**：`time` / `uuid` / `contextvars.ContextVar` / `logging.Filter` 均为标准库

### 验证

- 启动 uvicorn 端口 8765
- `GET /health` → 200 + 新字段 + `X-Request-ID` 响应头
- `GET / -H "X-Request-ID: my-test-001"` → 200 + 响应头回带 `my-test-001`
- `POST /api/ai-analyze -d '{}'` → 422 + 响应头回带自定义 ID + 日志含 `status=422`
- SSE 客户端断开 → 终端日志含 `path=/api/stream status=200 duration_ms=…`
- 再次 `GET /health` → `sse_connections_total` 累加正确

### 未做

- 7.2 MQTT 断连告警/重连 — 留 v2.6+ 设备可达时再实现
- SSE 跨线程隐患 — 需 MQTT 实测验证，仍留 v2.6+
