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

## [2.6.7] - 2026-06-25

工作流规范刀（L2 标准）。**零代码逻辑变更**（仅文档 + 1 处 `backup.py` docstring）。

### Added · 工作流规范化

- **`AGENTS.md` 新增"刀工作流（Git 化）"小节**（L2 标准）：定义 6 步流程
  1. 切分支：`git checkout -b v{ver}-{name}`，分支命名 `v{major}.{minor}.{patch}-{kebab-name}`
  2. 改：分支内编辑；短刀一 commit、长刀可多 commit；长刀中途可 `python backup.py v{ver}-{name}-mid` 打不入库快照
  3. 测（门槛）：`pytest`（22 cases）+ `npm run lint` + `npx tsc -b` 全绿才能 merge；纯文档刀可只跑 grep
  4. 合并：`git merge --no-ff` 强制保留分支拓扑
  5. 打 tag：annotated tag `v{ver}`；多把子刀合并到同一版本时共用一个 tag（先例 [2.5.0] / [2.6.5]）
  6. 文档同步：CURRENT_STATE（必更）+ CHANGELOG（必更）+ API/DEVELOPMENT/ROADMAP 视改动
- **`AGENTS.md` "版本管理"小节**：明确"Git 是主版本控制；backup.py 是本地不入库快照（二保）"，列 3 个适用场景

### Changed

- **`docs/DEVELOPMENT.md §四 备份与版本管理`**：拆为两小节
  - **4.1 Git 版本控制（主）** — 分支/tag/merge 示例，指向 AGENTS.md 刀工作流
  - **4.2 backup.py 本地快照（辅）** — 现有用法 + 长刀中途快照场景
- **`backup.py` 顶部 docstring**：加"定位"段（Git 主 / 本脚本辅），列 3 个适用场景；用法示例版本号更新到 `v2.6.6 → v2.6.7`

### 技术决策

- **L2 而非 L3** — 不新建 `docs/WORKFLOW.md`：用户决策"标准版"，把工作流写进 AI 协作入口（AGENTS.md）+ 开发指南（DEVELOPMENT.md §4.1）已足够；L3 完整版（专职 WORKFLOW.md）留独立刀
- **不删 `backup.py`、不当 deprecated** — 用户决策"保留为二保"：长刀中途本地快照比 Git commit 更直观、Git 不可用时仍能存档
- **不动 `backup.py` 实现逻辑** — 只更新 docstring；代码本轮本就稳定（v2.6.5 已修正则）
- **先做刀 A（doc-sync）再做刀 B** — A 修漂移后 B 在干净事实基准上立工作流，避免工作流节引用到陈旧表述

### 验证

- `python backup.py --help`（rail_ai 环境直跑）→ 输出新 docstring，`--docs-only` 选项保留 ✅
- AGENTS.md 节标题扫描：9 个 `## ` 头（Project overview / Startup order / 刀工作流 / 版本管理 / Backend key facts / Frontend key facts / Important gotchas / Directory ownership / Documentation lookup / Data flow detail），无重复 ✅
- `git status` 工作树干净；改动仅 3 文件（AGENTS.md / DEVELOPMENT.md / CHANGELOG.md / backup.py）

### 未做

- L3 完整版（新建 `docs/WORKFLOW.md` + 索引链）— 留独立刀
- Git hooks / `.gitattributes` 统一行尾（当前 Windows 有 LF→CRLF warning，不影响功能）— 留独立刀
- CI 集成（lint/pytest 自动门禁）— 留独立刀

---

## [2.6.6] - 2026-06-25

文档同步刀（漂移修复）。**零代码逻辑变更**（8 份文档表述更新）。

> v2.6.5 两把子刀（清理刀 + 前端真实接入·标准版）做完后未同步文档，本轮专门修漂移。提交对象：`8` 个文件，`166` 行增 + `38` 行减。

### Changed · 8 份文档漂移修复

| 文档 | 漂移点 | 改动 |
|------|--------|------|
| `docs/CHANGELOG.md` | 顶部止于 [2.6.4] | 新增 [2.6.5] 段（Sub-Knife 1 清理刀 + Sub-Knife 2 前端真实接入），含技术决策 / 验证 / Git 基线记录 |
| `docs/ROADMAP.md` | 执行顺序止 v2.6.4；4.5.1 仍写 alarm.py 新增；20→22；"后端新功能\|待定" | 加 v2.6.5；4.5.1 注 alarm.py v2.6.5 删；新增 §4.6 v2.6.5 勾选；测试 20→22；新功能改"巡检/知识库只读已实现\|告警状态待做" |
| `docs/DEVELOPMENT.md` | §一 "USE_MOCK 硬编码为 true"；§五 CORS/限流"待修复" | §一 改 `VITE_USE_MOCK` env；§五 两条改"✅ 已修复 v2.5"；§四 预留衔接刀 B |
| `docs/ARCHITECTURE.md` | "USE_MOCK=true 硬编码"；页面"mock 数据"；"20 cases" | 树注释改 env；API 客户端表加 getInspections/getKnowledge；页面描述加"v2.6.5 起接真实 API"；20→22 |
| `docs/FRONTEND-REDESIGN.md` | 4 处"USE_MOCK 硬编码";§11.3 表"当前无任何环境变量";L326 "[ ] 环境变量化" | 4 处改"✅ VITE_USE_MOCK env (v2.5 起)"；§11.3 表补 VITE_USE_MOCK/BACKEND_URL；L326 勾选 ✅ |
| `docs/LEARN.md` | L125 "allow_origins=['*']"未补修复;USE_MOCK 说明段 | L125 补"v2.5 已改 env"；USE_MOCK 段补 env 描述 |
| `docs/START-HERE.md` | L56 "api.ts — USE_MOCK 硬编码" | 改 `VITE_USE_MOCK` env |
| `README.md` | L61/289 "20 cases";L91/272/286 "USE_MOCK 硬编码" | 头部 v2.6.5 + Git 基线提示；20→22（2 处）；USE_MOCK 表述统一改 env（3 处）；已知问题表更新 SSE/分层/测试状态 |

### 验证

- `git status` → 8 个文件 modified，无新增
- `grep "20 cases\|6 文件 / 20"` 排除历史记录后 → 无命中（CHANGELOG v2.5.3 / v2.6.1-2.6.4 的历史段保留，不动）
- `grep "USE_MOCK.*硬编码"` 排除 ~~删除线~~/已修复后 → 无命中
- `grep "allow_origins.*待\|CORS.*待修\|AI 接口无限流\|无任何环境变量"` → 无命中
- `pytest 22/22` / `npm run lint` / `npm run build` 不在本刀门槛（纯文档）；改的 3 个非 docs 文件是 README（项目根）/ AGENTS.md（项目根）/ backup.py，其中前两个是 Markdown 不需编译，backup.py 仅改 docstring 不改逻辑

### 技术决策

- **保留 CHANGELOG / ROADMAP 附录的历史段原文** — v2.5.3 / v2.6.1-2.6.4 详细回溯里的"20/20 通过""硬编码 USE_MOCK"是当时事实记录，改它们会让历史段失真；只改"事实基准"段（CURRENT_STATE / 现行 ROADMAP 主流程）
- **两刀拆 A→B 而非合并** — 用户决策：A 修漂移（纯表述）先做完进 tag v2.6.6，B 立工作流（结构性新增）再进 tag v2.6.7；两刀责任边界清晰
- **不在刀 A 引入工作流节** — 工作流节引用的是"当前事实基准"，若先 B 后 A，工作流节会引用到尚未修的陈旧 USE_MOCK/CORS 表述

### 未做

- 刀 B 工作流规范化（AGENTS.md 加节 / DEVELOPMENT.md §四 拆分 / backup.py docstring）— 紧接 [2.6.7]

---

## [2.6.5] - 2026-06-25

v2.6.5 合并两把子刀：清理刀（third-party 架构 review 的 P0/P1 低风险清单）+ 前端真实接入·标准版。**Git 基线在此刀建立**（initial commit `a53b8d3`）。

### Sub-Knife 1 · 清理刀

依据第三方架构 review（`rail_ai_architecture_review_2026-06-25.md`）的 P0/P1 低风险清单逐项落地。**零功能变更**。

#### Removed · 删死代码 / 临时快照

- **`backend/domain/alarm.py`**（整个文件删除）— `AlarmClassifier.classify` 仅做白名单透传，0 消费者（grep 确认 `on_mqtt_message` 未调用 `alarm_classifier.classify`）；CHANGELOG v2.6.3 自承"无消费者调用，为未来留接口"。同步删 `backend/domain/__init__.py` 导出（`AlarmClassifier` / `AlarmLevel` / `alarm_classifier`）+ `backend/tests/conftest.py` reload 列表去掉 `domain.alarm`
- **`backend/models.py::AIAnalysisResult` + `DetectionResult`** — Pydantic 模型定义后无路由引用（grep 0 命中），属 v2.5 死代码遗留
- **`archive/v2.5-incomplete` / `archive/v2.5-pre` / `archive/v2.5-pre3rd`** — 3 个临时快照（review 命中"每次 backup.py 复制 ~16 个旧版"恶化点）；archive/ 从 11 → 8 个快照
- **`backend/*.log`** — pytest 残留日志；同步 `.gitignore` 加 `backend/*.log`

#### Changed · 修复 / 优化

- **`backend/storage/repository.py::count()`** O(n) → O(1)：`len(self.get_all())` → `db.count_data()`（新增 `SELECT COUNT(*)` 函数）。`/health` 的 `data_count` 在数据量增长时不再随表扫描
- **`backend/ingestion/sse_handler.py`** SSE 队列无界 → 有界：`asyncio.Queue()` → `asyncio.Queue(maxsize=100)`。慢消费者不再无限堆积内存
- **`frontend/src/hooks/useSSE.ts`** mock 开关硬编码 `true` → 读 `import.meta.env.VITE_USE_MOCK`（与 `api.ts` 统一）
- **`backup.py::get_next_version()`** 正则修复：`r"^v(\d+)\.(\d+)$"` → `r"^v(\d+)\.(\d+)(?:\.(\d+))?$"`，支持 3 段版本号（`v2.6.4`）；递增逻辑改为优先 patch。实测 `get_next_version()` 正确返回 `v2.6.4`
- **5 份文档漂移**：DEPLOYMENT / DATA-FLOW / ARCHITECTURE / CURRENT_STATE / AGENTS — 修 CORS 表述、AI 代码位置、`USE_MOCK` env、`BACKEND_URL` env、"未来重构"→"已完成"等

#### 验证（清理刀）

- `python -m pytest tests/ -v` → **20/20 通过**
- `npm run lint` / `npx tsc -b` → clean
- `backup.py get_next_version()` 实测 → `v2.6.4` ✅
- `git ls-files archive/` 确认 archive/ 已在 .gitignore，不污染新 Git 基线

#### 技术决策（清理刀）

- **保留 `DetectionService`** — `process_incoming` 虽薄壳透传，但 `main.py::on_mqtt_message` 实际调用它，删会破坏路由链路；只删真正 0 消费者的 `AlarmClassifier`
- **`db.count_data()` 而非内联 SQL** — 保留 repository 边界，`count()` 仍走 `DetectionRepository`，未来切 MySQL 只动 `db.py`
- **SSE `maxsize=100`** 满队列走默认 `put_nowait` 抛 `QueueFull`，由 SSE broker 的 `call_soon_threadsafe` 调度吞掉异常（不崩进程），相比无界队列是更安全的失败模式

### Sub-Knife 2 · 前端真实接入·标准版

目标：把 `VITE_USE_MOCK` 从 `true`（mock 模式）切到 `false` 不再让前端崩。新加巡检 / 知识库两个只读端点，前端两个页面接入真实 API。**对新功能开放**，但范围限于"只读 + seed 数据"，不做 CRUD / 状态变更（留独立刀）。

#### Added · 后端

- **`backend/models.py`** 新增 3 个 Pydantic 模型（`Inspection` 15 字段 / `KnowledgeItem` 含 `ConfigDict(extra="allow")` / `KnowledgeCollection` 4 类列表）
- **`backend/db.py`** 新增 2 张表（`inspections` / `knowledge_items`，后者带 `category` 索引）+ 5 个函数（`save_inspection` / `get_all_inspections` / `save_knowledge_item(data, bucket=None)` / `get_knowledge_by_category` / `get_all_knowledge`）+ **`seed_initial_data()`**：表空时从 `frontend/src/mocks/static/*.json` 自动导入
  - **`bucket` 参数**：存储分组 key（`devices` 等），item 自身的 `category` 字段（如"轨道设备"）保留在 `data` 内不动 —— 修复了首批实现误把中文 `category` 当桶 key 导致归类失败的 bug
- **`backend/storage/inspection_repository.py`**（新建）：`InspectionRepository(save / get_all)`
- **`backend/storage/knowledge_repository.py`**（新建）：`KnowledgeRepository(save(data, bucket) / get_all / get_by_category)`
- **`backend/storage/__init__.py`** 导出扩展为 3 个 repo
- **`backend/main.py`** 新增 2 个端点 + lifespan 调 seed：
  - `GET /api/inspections` → `List[Inspection]`
  - `GET /api/knowledge` → `KnowledgeCollection`
  - lifespan 内 `db.seed_initial_data()`（MQTT 启动前）
- **`backend/tests/test_api.py`** 加 2 个 case：`test_api_inspections_returns_list` / `test_api_knowledge_returns_collection`（→ 总 22 cases）

#### Changed · 前端

- **`frontend/src/types/railway.ts`** 新增 3 个类型（`Inspection` / `KnowledgeItem` 含索引签名 `[key: string]: string | string[] | number | null | undefined` / `KnowledgeCollection`）
- **`frontend/src/services/api.ts`** 新增 `getInspections()` / `getKnowledge()`，沿用 `USE_MOCK ? mock : fetch` 模式
- **`frontend/src/pages/InspectionsPage.tsx`** 去掉 `import mockInspections`，改 `useEffect` 拉 `getInspections()`，加 `isLoading` / `error` 占位；本地 `interface Inspection` 删除，改 import `@/types/railway`
- **`frontend/src/pages/KnowledgePage.tsx`** 同上模式拉 `getKnowledge()`；本地 `interface BaseItem` 改为各 `DeviceItem` / `RepairItem` / `RegulationItem` / `CaseItem` 直接 `extends KnowledgeItem`（修复空接口 lint + downcast 类型错误）；`CATEGORIES` 加 `as const` 修 `string` 索引签名错误

#### 验证（前端真实接入刀）

- `python -m pytest tests/ -v` → **22/22 通过**（4.95s）
- `npm run lint` / `npx tsc -b` → clean
- `npm run build` → 2509 modules transformed，dist/ 生成正常
- **后端 smoke test**（真实 uvicorn，端口 8001）：`/api/inspections` 返回 15 条 ✅；`/api/knowledge` 4 类均非空（devices 8 / repairs 6 / regulations 5 / cases 8）✅
- **mock/real 切换**：`VITE_USE_MOCK=true`（默认）走 mock JSON；`false` 走 `/api/*`（同一套代码，env 控制），tsc 两路径都通过

#### 技术决策（前端真实接入刀）

- **启动自动 seed 而非 manual CLI** — 零配置开箱可用（`VITE_USE_MOCK=false` 一跑就有数据）；seed 仅在表空时执行，不覆盖已有数据；测试用 tmp DB，seed 也走真实路径，无需 mock
- **`KnowledgeItem` 用 `ConfigDict(extra="allow")`** — 知识库 4 类字段差异大（device 有 model/manufacturer，case 有 confidence/foreign_body），强类型 union 会让渲染层大量 narrow；用索引签名 + downcast 更实用，前端已有 `(i as DeviceItem).location` 模式
- **不补 Inspection/Knowledge 的 CRUD / 状态变更** — UI 有"+新增"按钮但无表单，工作量大；本刀目标是"mock→real 切换可用"，CRUD 留独立刀
- **不补 Alerts 状态变更** — AlertsPage 当前无"确认"按钮后端接口；独立刀
- **不加 ErrorBoundary / 全局 fetch 拦截** — 完整版范围，本刀只加每页本地 `error` 状态

#### 文档同步（前端真实接入刀，已并刀 A）

- `docs/API.md` 加 2 端点文档 + "规划中接口"状态更新 + USE_MOCK 切换段改为 env 化
- `docs/CURRENT_STATE.md` 升级为 v2.6.5 快照（文件清单 / 22 cases / API 表 / env 说明）
- `AGENTS.md` 更新版本号、22 cases、模型/存储层描述

### Git 基线（v2.6.5）

- **`git init` + initial commit** `a53b8d3` "v2.6.5: 清理刀 (initial commit)"
- **commit** `e0feaad` "v2.6.5: 前端真实接入刀 (standard)" on `v2.6.5-real-mock` branch
- **merge** `b05011d` "Merge v2.6.5-real-mock: 前端真实接入刀 (standard)" to `main`（`--no-ff`）
- **tag** `v2.6.5`（annotated）
- archive/ 8 个旧快照 + backup.py 是**本刀前的回滚二保**；Git 为主控

### 未做

- 刀 A 文档同步（CHANGELOG/ROADMAP/DEVELOPMENT/ARCHITECTURE... 漂移修复）— 留 v2.6.6
- 刀 B Git 工作流规范化（AGENTS.md 加"刀工作流"节、DEVELOPMENT.md §四 拆分、backup.py 降二保）— 留 v2.6.7
- AlertsPage "确认告警"按钮 + `PUT /api/alerts/:id/status` — 独立刀
- 完整版：ErrorBoundary / 全局 fetch 拦截 / 骨架屏 — 独立刀
- 覆盖率门禁（pytest-cov）+ CI 集成 — 独立刀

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
> 滚动规则：主 CHANGELOG 仅保留最近 4 个版本（v2.6.5 / v2.6.4 / v2.6.3 / v2.6.2）；超出后由 [DEVELOPMENT.md §6.3 文档维护规则](./DEVELOPMENT.md#63-文档维护规则)触发归档。

> 📌 **v2.6.4 顺手修正**：v2.6.3 段之前误插在底部，已按倒序规则上移到 v2.6.2 之前；v2.6.4 段同时加在顶部。
> 📌 **v2.6.5 注册规则扩展**：本版含"清理刀"和"前端真实接入·标准版"两把子刀，按 [2.5.0] 三刀一段先例合并为单段，用 `### Sub-Knife` 细分。
