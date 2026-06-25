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

## [2.7.0] - 2026-06-25

告警状态变更 API（L2 标准刀）。**事件流保持不可变**，人工确认状态通过独立 `alert_overrides` 表做 read-time merge，并广播 SSE 让多客户端实时同步。

### Added · 后端

- **`backend/db.py`**：`alert_overrides` 表（`alarm_id` PK / `status` / `updated_at`）+ `get_all_overrides` / `get_alert_override` / `set_alert_override` 3 函数
- **`backend/models.py`**：`AlertStatus` Literal + `AlertStatusUpdate` Pydantic 模型
- **`backend/storage/repository.py`**：`DetectionRepository.set_alert_status` + `_apply_overrides` + `_alarm_exists`；`get_all` / `get_latest` 返回 merge 后的 effective status
- **`backend/main.py`**：`PUT /api/alerts/{alarm_id}/status`；校验 404（alarm_id 不存在）/ 422（非法状态）；成功后 `sse_broker.broadcast(merged_event)`
- **`backend/domain/metrics.py`**：新增 `alert_status_updates_total` 计数器

### Added · 前端

- **`frontend/src/types/railway.ts`**：导出 `AlertStatus = "未确认" | "已确认"`
- **`frontend/src/services/api.ts`**：`updateAlertStatus(alarmId, status)`；mock 模式抛 `MOCK_MODE_NO_BACKEND` 由调用方本地更新
- **`frontend/src/hooks/useEvents.ts`**：SSE 合并逻辑改为「已存在的 `alarm_id` 替换 / 不存在追加」，支持状态变更实时同步到 Dashboard / AI / Alerts 三页
- **`frontend/src/pages/AlertsPage.tsx`**：告警详情面板加「确认告警 / 撤销确认」按钮；loading + error 状态；mock/real 双路径

### Changed · 文档清理

- **`docs/ROADMAP.md`**：§4.6 勾选「告警状态变更 API」✅；删除 §4.3.2 `mocks/dynamic/` 与 §4.3.4 API 契约两项；新增「后端 Pydantic → 前端 TS 类型自动生成（openapi-typescript）」任务

### 技术决策

- **独立表覆盖，不改 detections** — 事件流（MQTT 原始数据）必须不可变；运维状态变更写在 `alert_overrides`，读时 merge
- **Read-time merge 在 repository 层** — `db.py` 保持原始 JSON；所有读路径自动拿到 effective status
- **2 态机而非 4 态** — 当前业务只需要「未确认 / 已确认」；转派/忽略等留独立刀
- **SSE 广播 merged event** — 多客户端实时同步；`useEvents` in-place replace 保证 Dashboard / AI / Alerts 三页一致
- **乐观更新 + SSE 兜底** — 前端先更新本地 state，SSE 到达后再次 reconcile，避免网络抖动导致 UI 闪烁
- **`_alarm_exists` 当前 O(n) 扫描** — 测试与演示规模足够；后续数据量大时建 `alarm_id` 索引（独立刀）

### 验证

- `pytest` **26/26 passed**（原 22 + 新增 4）
- `npm run lint` clean
- `npx tsc -b` clean
- `npm run build` 通过（可选）
- 手动 smoke：mock 模式点确认 → 本地状态更新；real 模式点确认 → 后端持久化 + SSE 广播

### 未做

- 巡检/知识库 CRUD（按钮先 disabled 标建设中）
- ErrorBoundary / 全局 fetch 拦截
- MQTT 可观测性
- openapi-typescript 自动生成 TS 类型
- 数据分析 API

---

## [2.6.9] - 2026-06-25

README 漂移修复刀（L1 小刀）。**单文件、零代码逻辑变更**（README.md 15 处修复）。

### Changed · README.md 漂移

| # | 行 | 旧 | 新 |
|---|----|---|---|
| 1 | 3 | 顶部版本 v2.6.5 | v2.6.8 |
| 2 | 28, 30 | `/inspections` `/knowledge` 后标 `(mock)` | 去掉（v2.6.5 起接真实 API） |
| 3 | 39 | `v2.4 事实基准` | `v2.6.5 事实基准` |
| 4 | 46, 48 | 链接 `FRONTEND-BRIEF.md` / `IMPROVEMENTS.md` | 删除（v2.5 文档整合已并入） |
| 5 | 49 | 链接 `docs/DATA-ANALYSIS-REQUIREMENTS.md` | 改 `docs/archive/future/DATA-ANALYSIS-REQUIREMENTS.md`（v2.6.2 归档） |
| 6 | 53 | `## 项目结构（v2.4 实际）` | `## 项目结构（v2.6.5 实际）` |
| 7 | 64-66 | `domain/` `ingestion/` `storage/` 标"空目录（分层重构预留）" | 改 v2.6.1-2.6.5 实际填充状态 |
| 8 | 147 | `跑 20 个 case` | `跑 22 个 case` |
| 9 | 162, 216 | Vite proxy 标"硬编码" + 旧行号 16-20 | 改 `BACKEND_URL` env + 新行号 18-23 |
| 10 | 206-212 | API 表缺 2 端点 | 加 `/api/inspections` + `/api/knowledge`（v2.6.5） |
| 11 | 308 | `python backup.py v2.5` | `python backup.py v2.6.7` |

### 验证

- `git diff --stat` → 仅 `README.md` 修改
- `Select-String` 死链 / 旧版号 / mock 标注 → 均无命中
- `pytest 22/22` + `npm run lint` + `npx tsc -b` 全绿

### 未做

- `docs/` 其他文件扫荡（v2.6.6 文档同步刀已涵盖；本次范围限定 README）

---

## [2.6.8] - 2026-06-25

文档滚动归档刀（L2 标准）。**零代码逻辑变更**（4 份文档表述 + 2 个新归档文件）。

### Added · 滚动归档规则化

- **`docs/DEVELOPMENT.md §6.4 文档滚动归档`**（新建小节）：4 类文档阈值化
  - **CHANGELOG.md**：超 4 版本段 → `archive/changelog/CHANGELOG-v{from}-v{to}.md`
  - **ROADMAP.md**：附录"实施详情"段超 3 刀 → `archive/roadmap/ROADMAP-v{from}-v{to}-detail.md`
  - **LEARN.md**：单条 > 80 行 → 拆为 `docs/learn/{topic}.md`
  - **CURRENT_STATE.md**：版本号替换 → `archive/snapshots/CURRENT_STATE-v{old_ver}.md`
  - 执行原则：每刀合并前检查；超阈值先归档再合并；`docs/archive/` 已 gitignore 不入库
- **`AGENTS.md` 刀工作流第 6 步**加"超阈值归档 → DEVELOPMENT.md §6.4"引用

### Changed · 立即执行归档

- **CHANGELOG 滚动**：8 段 → 4 段（迁出 v2.5.0 / v2.6.1 / v2.6.2 / v2.6.3 / v2.6.4 共 5 段）→ 新建 `docs/archive/changelog/CHANGELOG-v2.5.0-v2.6.4.md`；主 CHANGELOG 顶部"归档历史"段补 2 条链接 + §6.4 引用
- **ROADMAP 滚动**：附录"阶段四额外任务 / v2.6.3 刀 3 实施详情 / v2.6.4 刀 4 实施详情"段迁出 → 新建 `docs/archive/roadmap/ROADMAP-v2.6.1-v2.6.4-detail.md`；主 ROADMAP 末尾加归档链接；保留"改动方案"段（1.1-9.1 任务描述）
- **`docs/README.md` 索引**加 3 条归档链接（v2.5.0-v2.6.4 / v2.5.1-v2.5.3 / v2.6.1-v2.6.4 detail）+ `docs/archive/` gitignore 说明

### 技术决策

- **归档 4 段而非 2 段** — 原计划"v2.5.0 + v2.6.2"低估了总量；实际 CHANGELOG 有 8 段（v2.5.0/v2.6.1-v2.6.7），超 4 段阈值的是 4 段；一刀清干净优于分段清
- **ROADMAP 只迁"实施详情"，不迁"改动方案"** — 后者是"任务描述 + 实施代码片段"，对应可勾选任务，是 ROADMAP 主体内容；前者是"事后复盘"，是滚动归档对象
- **L2 而非 L3** — 不写自动检查脚本：4 条规则人工 grep 足够；脚本化留 v3+
- **CURRENT_STATE / LEARN 本刀不动** — 写规则不执行：v2.6.5 仍活跃，下次替换时再触发；LEARN 经检查无 > 80 行单条，无需拆
- **`docs/archive/` 已 gitignore** — 归档文件不入库，与 `archive/`（根级 backup.py 产物）待遇一致；主 AI 上下文只读主文档

### 验证

- `pytest 22/22` + `npm run lint` + `npx tsc -b` 全绿（门槛按 v2.6.7 工作流执行）
- `wc -l docs/CHANGELOG.md` → 493 → 约 215 行（减约 280 行）
- `wc -l docs/ROADMAP.md` → 564 → 约 498 行（减约 66 行；ROADMAP 主要膨胀源是附录细段）
- 归档文件顶部"归档自..."说明完整
- `grep "6.4" docs/DEVELOPMENT.md` → 6.4 节标题 + 4 行规则表格 + 执行原则段
- `grep "6.4" AGENTS.md` → 刀工作流第 6 步含 §6.4 链接

### 未做

- 自动化检查脚本（`scripts/doc_archive.py`）— L2 范围外，留 v3+
- LEARN 单条拆解 — grep 检查无 > 80 行条目，暂不需要
- CURRENT_STATE 旧版快照归档（v2.6.5 仍活跃，下次版本号替换时触发）
- `archive/v2.x/` 整树快照清理 — 是 backup.py 产物，规则在 §4.2，本刀不动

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

## 归档历史

> 📜 **v2.5.0 → v2.6.4**（5 段）已归档至 [archive/changelog/CHANGELOG-v2.5.0-v2.6.4.md](./archive/changelog/CHANGELOG-v2.5.0-v2.6.4.md)，不在主 AI 上下文加载。
>
> 📜 **v2.5.1 / v2.5.2 / v2.5.3** 三个补丁版本已归档至 [archive/changelog/CHANGELOG-v2.5.1-v2.5.3.md](./archive/changelog/CHANGELOG-v2.5.1-v2.5.3.md)，不在主 AI 上下文加载。
>
> 滚动规则：主 CHANGELOG 仅保留最近 4 个版本（v2.6.8 / v2.6.7 / v2.6.6 / v2.6.5）；超出后由 [DEVELOPMENT.md §6.4 文档滚动归档](./DEVELOPMENT.md#64-文档滚动归档防膨胀)触发归档。

> 📌 **v2.6.4 顺手修正**：v2.6.3 段之前误插在底部，已按倒序规则上移到 v2.6.2 之前；v2.6.4 段同时加在顶部。
> 📌 **v2.6.5 注册规则扩展**：本版含"清理刀"和"前端真实接入·标准版"两把子刀，按 [2.5.0] 三刀一段先例合并为单段，用 `### Sub-Knife` 细分。
> 📌 **v2.6.8 触发滚动归档**：v2.5.0 / v2.6.1 / v2.6.2 / v2.6.3 / v2.6.4 五段迁出至 `archive/changelog/CHANGELOG-v2.5.0-v2.6.4.md`；规则升级到 §6.4（4 类文档阈值化）。
