# 代码实际状态快照（v4.0.0）

> 本文档是代码事实基准。所有 docs/ 下的其他文档涉及"代码现状"的描述，统一引用本文件。
>
> 快照日期：2026-07-25
> 适用版本：v4.0.0（重构除债完成，依据桌面《rail_ai-重构改进计划.md》）

---

## 一、后端

### 1.1 核心文件

| 文件 | 职责 |
|------|------|
| `main.py` | FastAPI 入口、中间件、MQTT/Demo 数据管线、Agent 分析流水线、lifespan（~280 行） |
| `routers/` | HTTP 路由层（events / inspections / analytics / knowledge / alerts / chat 六个业务域） |
| `openai_client.py` | 共享 AsyncOpenAI 单例 + 模型名常量（TEXT_MODEL=qwen-turbo / VL_MODEL=qwen-vl-plus） |
| `rate_limit.py` | slowapi 限流器单例（供 main 与 routers 共享） |
| `db.py` | SQLite 持久化（8张表 + 迁移 + 种子） |
| `data/seed/` | 种子数据（inspections.json / knowledge.json，随 backend 入库，不再耦合前端目录） |
| `mqtt_client.py` | MQTT 客户端（环境变量可配置 Broker IP，内置断连重连） |
| `models.py` | Pydantic 数据模型 |
| `domain/` | 业务逻辑层（agent.py / chat_engine.py / roles.py / tool_executor.py / demo_mode.py / metrics.py / data_cleanup.py / inspection_scheduling.py） |
| `domain/knowledge/` | RAG 基础设施（chunker.py / embedding.py / vector_store.py / doc_parser.py） |
| `ingestion/` | SSE 推送层（sse_handler.py） |
| `storage/` | 数据仓库层（detections 与 agent_decisions 走 repository；其余表经 db.py 直访） |

### 1.2 依赖（requirements.txt）

```
fastapi==0.109.0
uvicorn==0.27.0
paho-mqtt==1.6.1
pydantic==2.13.4
pydantic-settings>=2.6.0
sse-starlette==1.8.2
slowapi==0.1.10
openai==1.12.0
python-dotenv==1.0.1
python-multipart
chromadb>=0.5.0
python-docx>=1.0.0
```

### 1.3 配置

| 配置项 | 值 | 性质 |
|--------|-----|------|
| MQTT Broker | `10.183.234.253:1883`（默认） | 环境变量 `MQTT_BROKER` / `MQTT_PORT` |
| MQTT Topic | `railway/foreign_body/detect`（默认） | 环境变量 `MQTT_TOPIC` |
| DASHSCOPE_API_KEY | — | 环境变量（.env） |
| AI 模型 | `qwen-turbo`（文本）/ `qwen-vl-plus`（视觉） | `openai_client.py` 常量 |
| `ALLOWED_ORIGINS` | `http://localhost:3000`（默认） | 环境变量 |
| API 限流 | chat 发消息 `30/minute`、chat 导出 `10/minute`（每 IP） | routers/chat.py |

### 1.4 数据库表结构

```sql
-- detections 表（JSON 存储，不可变）
CREATE TABLE detections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- alert_overrides 表（告警状态覆盖 + Agent 建议 + 人工审批）
CREATE TABLE alert_overrides (
    alarm_id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    decided_by TEXT,          -- "agent" | "human"
    agent_action TEXT,        -- "confirm" | "ignore" | "escalate"
    agent_confidence REAL,    -- 0.0~1.0
    agent_reasoning TEXT,     -- Agent 分析理由
    agent_source TEXT,        -- "rule" | "ai"（历史数据可能含 "system"）
    notes TEXT,               -- 人工备注
    resolved_at TEXT          -- 处置完成时间
);

-- agent_decisions 表（Agent 决策审计轨迹）
CREATE TABLE agent_decisions (
    id TEXT PRIMARY KEY,
    alarm_id TEXT NOT NULL,
    source TEXT NOT NULL,       -- "rule" | "ai"
    action TEXT NOT NULL,       -- "confirm" | "ignore" | "escalate"
    confidence REAL,
    reasoning TEXT,
    human_action TEXT,          -- "approve" | "override" | "dismiss" | null
    human_notes TEXT,
    created_at TEXT NOT NULL
);
CREATE INDEX idx_agent_decisions_alarm_id ON agent_decisions(alarm_id);

-- inspections 表（JSON 存储）
CREATE TABLE inspections (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- knowledge_items 表（JSON 存储 + 分类索引 + 引用计数）
CREATE TABLE knowledge_items (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL,
    reference_count INTEGER DEFAULT 0   -- v3.6.0 新增
);
CREATE INDEX idx_knowledge_category ON knowledge_items(category);

-- knowledge_references 表（引用日志，v3.7.0 新增）
CREATE TABLE knowledge_references (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    knowledge_id TEXT NOT NULL,
    source_type TEXT NOT NULL,          -- "agent_decision" | "chat_message"
    source_id TEXT NOT NULL,            -- decision_id 或 message_id
    alarm_id TEXT,                      -- 关联告警 ID（agent_decision 时有值）
    created_at TEXT NOT NULL
);
CREATE INDEX idx_knowledge_refs_kid ON knowledge_references(knowledge_id);

-- conversations 表（AI 对话会话，v3.2.0 新增）
CREATE TABLE conversations (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL,          -- safety_expert / maintenance_eng / dispatch_cmd
    title TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- messages 表（AI 对话消息，v3.2.0 新增）
CREATE TABLE messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL,          -- user / assistant / tool
    content TEXT NOT NULL,
    image_url TEXT,
    cited_knowledge TEXT,        -- JSON array
    tool_calls TEXT,             -- JSON array
    created_at TEXT NOT NULL,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id)
);
CREATE INDEX idx_messages_conv ON messages(conversation_id, created_at);
```

### 1.5 已知问题（未修复）

| 问题 | 状态 |
|------|------|
| MQTT 断连静默失败 | 已加 `on_disconnect` 自动重连 + `/health` 暴露 `mqtt_connected` 状态 |

### 1.6 Demo Mode（v3.3.0 新增）

| 配置项 | 值 | 说明 |
|--------|-----|------|
| `DEMO_MODE` | `true` / `false`（默认 false） | 启用后自动生成模拟检测事件（4秒/条），无需 MQTT Broker |
| 数据格式 | 与 `DetectionData` 完全一致 | 20 字段，走同一处理管线（Pydantic 校验 + SSE 推送） |
| 设备数量 | 10 台（DEV-001~010，各异设备类型：球机/热成像/激光/雷达等） | 随机分配，告警级别加权（紧急 10% / 重要 30% / 一般 60%） |
| 置信度区间 | 紧急 (0.78,0.99) / 重要 (0.40,0.92) / 一般 (0.05,0.97) | v4.0.0 起与规则阈值对齐，规则引擎真实分流 ~20% |
| AI 分析 | 所有告警统一走 Agent 引擎（规则优先 → AI 兜底），不再硬编码占位符 | v3.4.0 起 Demo/非Demo 同一管线 |
| 历史数据 | SQLite 持续增长 | v3.5.0 起有定时清理（每 6h）+ 手动清理端点，见 §1.9 |

### 1.7 容器化部署（v3.3.0 新增）

| 文件 | 说明 |
|------|------|
| `Dockerfile.backend` | Python 3.12-slim + uvicorn |
| `Dockerfile.frontend` | Node 20-alpine + Vite |
| `docker-compose.yml` | mqtt + backend + frontend 三服务编排 |
| `.dockerignore` | 排除敏感/冗余文件 |

启动命令：`docker-compose up --build`

### 1.7b RAG 基础设施（v3.3.0 P1 完成）

| 组件 | 选型 | 状态 |
|------|------|------|
| 向量数据库 | ChromaDB 1.5.x（PersistentClient，本地持久化） | ✅ 已实现 |
| Embedding | 双 Provider：Ollama `qwen3-embedding`（默认）/ DashScope `text-embedding-v3`（备选） | ✅ 已实现 |
| 文本切分 | 按 category 拼接语义文本，短文本不切分，长文本按段落切分（500字/块，50字重叠） | ✅ 已实现 |
| 代码位置 | `domain/knowledge/chunker.py` / `embedding.py` / `vector_store.py` | ✅ 已实现 |
| 知识源 | 现有 `knowledge_items` 表（devices / repairs / regulations / cases） | ✅ 启动时自动索引 |
| 集成目标 | `tool_executor._search_knowledge()` 优先走向量搜索，降级关键词匹配 | ✅ 已实现 |
| 环境变量 | `EMBEDDING_PROVIDER=ollama`（默认）/ `dashscope`；`OLLAMA_URL`、`OLLAMA_EMBEDDING_MODEL` | ✅ 可配置 |
| 降级策略 | 无 embedding provider 时 `vector_store=None`，`tool_executor` 自动降级关键词搜索 | ✅ 优雅降级 |
| 存储路径 | `backend/data/chroma_db/`（已 gitignore） | ✅ |

### 1.7c Agent 自主工具调用 + 推理链（v3.3.0 P1 完成，v3.4.0 增强）

| 组件 | 说明 | 状态 |
|------|------|------|
| 工具定义 | `domain/tool_executor.py` 导出 `TOOLS_DEFINITION`（search_knowledge / get_trend_data / get_device_status） | ✅ 共享 |
| Agent 工具调用 | `AgentEngine.ai_analyze()` 支持工具调用循环（最多 3 轮） | ✅ 已实现 |
| 推理链 | **从执行轨迹自动生成**（告警接收 → 工具调用 → AI 补充步骤 → 分析结论），不依赖 AI 返回格式 | ✅ 已实现 |
| 输出解析 | 移除 `response_format={"type":"json_object"}`（与 tools 冲突）；`_extract_json` 容错提取 + `_safe_parse_args` 兜底参数 | ✅ 健壮 |
| `AgentDecision` | 新增 `tool_calls` 和 `reasoning_steps` 字段 | ✅ 已实现 |
| DB 扩展 | `agent_decisions` 表新增 `tool_calls TEXT` / `reasoning_steps TEXT`（JSON） | ✅ 自动迁移 |
| SSE 推送 | 广播合并后数据（含 `agent_tool_calls` 和 `agent_reasoning_steps`） | ✅ 已实现 |
| 前端渲染 | AlertsPage Agent 卡片：推理链时间线 + 工具调用折叠面板；AIPage 工具调用链垂直流程链（v3.4.0） | ✅ 已实现 |
| Prompt 判断标准 | v3.4.0：明确 confirm/ignore/escalate 适用场景，要求引用具体数据，避免千篇一律 | ✅ 已增强 |
| 异常 Fallback | v3.4.0：AI 失败/超时/JSON 解析失败 → `escalate`（需人工审核），不再默认 `confirm` | ✅ 已修复 |

> 📖 详细技术方案：[archive/future/RAG-SELF-HOSTED-PLAN.md](./archive/future/RAG-SELF-HOSTED-PLAN.md)

### 1.8 已修复问题（v3.3.0 前置修复 + v3.4.0）

| 问题 | 修复内容 |
|------|----------|
| `/health` 不反映 MQTT 状态 | 新增 `mqtt_connected` 字段，追踪 `on_connect` / `on_disconnect` |
| MQTT 入口不用 Pydantic 模型 | `on_mqtt_message` 增加 `DetectionData.model_validate()` 校验 |
| `get_trend_data` 运行时 Bug | `domain/metrics.py` 新增 `compute_analytics()` 函数 |
| MQTT Broker IP 硬编码 | 改为环境变量 `MQTT_BROKER` / `MQTT_PORT` / `MQTT_TOPIC` |
| `/api/analytics` 字段不完整 | 新增 topDevices / environment / trends + summary 扩展字段（todayDetections 等） |
| `useAnalytics` 真实 API 不轮询 | 添加 8 秒 setInterval，与 Mock 模式同步 |
| 告警频率趋势图空白 | trend 数据不足 12 点时回填递减模拟数据 |
| AI 工具参数非 dict 崩溃 | `'list' object has no attribute 'get'`：移除 `response_format` 与 tools 冲突 + `_safe_parse_args` 兜底 |
| AI 输出格式不可控 | 移除 `response_format={"type":"json_object"}`，`_extract_json` 容错提取，失败走默认值 |
| 推理链依赖 AI 格式 | 改为从执行轨迹自动生成（告警接收 → 工具调用 → 分析结论） |
| SSE 更新被丢弃 | `useSSE` 按 alarm_id 原地更新已有事件，审批/分析结果可实时反映 |
| "驳回"映射为"已同意" | `review_alert` 的 override 状态改为"已驳回"，`review_status` 正确归类为 `overridden` |
| SSE 广播缺 Agent 字段 | `on_mqtt_message` 统一广播 `get_all_with_agent()` 合并数据 |
| Demo Mode 占位符致分析千篇一律 | v3.4.0：移除硬编码 `"系统自动分析"` 占位符，所有告警统一走 Agent 引擎（规则 → AI） |
| AI 异常/超时一律"建议确认" | v3.4.0：fallback 由 `confirm` 改为 `escalate`（需人工审核），JSON 解析失败记录 warning 日志 |
| Agent Prompt 无判断标准 | v3.4.0：明确 confirm/ignore/escalate 适用场景，要求引用具体告警数据，避免千篇一律 |
| AIPage 工具链无可视化 | v3.4.0：`ToolCallsDisplay` 改为垂直流程链（编号节点 + 连接线 + 可展开 args/result） |
| 旧数据残留 `agent_source='demo'` | v3.4.0：数据库迁移 453 条 `'demo'` → `'system'`，reasoning 统一为"系统自动分析" |

### 1.9 数据管理 / 清理机制（v3.5.0 新增）

| 组件 | 说明 | 状态 |
|------|------|------|
| 代码位置 | `domain/data_cleanup.py`（cleanup_old_data / cleanup_conversations / vacuum_db / run_full_cleanup） | ✅ 已实现 |
| 定时清理 | `main.py` lifespan 启动 `_periodic_cleanup()`，每 6 小时执行一次 `run_full_cleanup` | ✅ 已实现 |
| 手动清理 | `POST /api/admin/cleanup?detection_retention_days=7&conversation_retention_days=30` | ✅ 已实现 |
| 种子时间同步 | `db.seed_initial_data()` 计算日期偏移，把 inspections 平移到"最近 6 天"，knowledge 历史日期保持不变 | ✅ 已实现 |

**保留策略**：

| 表 | 保留期 | 清理规则 |
|------|--------|----------|
| `detections` | 7 天 | 按 `created_at` 删除过期记录 |
| `alert_overrides` | 关联存在 | 仅当 `alarm_id` 不再出现于任何 detection 时删除（避免孤儿/误删） |
| `agent_decisions` | 7 天 | 按 `created_at` 删除过期记录 |
| `conversations` / `messages` | 30 天 | 按 `updated_at` 删除过期会话及其消息 |
| `inspections` / `knowledge_items` | 不清理 | 有长期业务价值，不自动删除 |

> 清理后执行 `VACUUM` 回收磁盘空间。`alert_overrides` 孤儿判定使用 `json_extract(data, '$.alarm_id')`（SQLite ≥ 3.38）。

### 1.10 知识库视觉升级（v3.6.0 → v3.7.0 Agent 关联增强）

| 组件 | 说明 | 状态 |
|------|------|------|
| 引用热度 | `knowledge_items` 表新增 `reference_count` 列（自动迁移）；Agent/Chat 调用 `search_knowledge` 时实时 +1 | ✅ 已实现 |
| 引用日志 | `knowledge_references` 表记录每次引用的来源（agent_decision/chat_message）、source_id、alarm_id | ✅ v3.7.0 新增 |
| 语义搜索 | `GET /api/knowledge/search`：向量搜索优先（ChromaDB），降级关键词匹配；前端 debounce 300ms 调用 | ✅ 已实现 |
| KPI 统计 | `GET /api/knowledge/stats`：总条目 / 总引用 / 覆盖率 / Agent 今日引用；KnowledgePage 顶部 4 卡片 | ✅ 已实现 |
| 相似案例 | `GET /api/alerts/{alarm_id}/similar-cases`：向量搜索 cases 分类 Top-3；AlertsPage 详情底部展示 | ✅ 已实现 |
| 三栏联动 | KnowledgePage 重构为分类+搜索 / 详情 / Agent关联 三栏布局，取消列表/图谱 Tab 切换 | ✅ v3.7.0 |
| 微图谱 | 右侧 260px 面板：ECharts force graph 展示选中条目的 Top-8 邻居，`tooltip.confine` + `animation: false` 防频闪 | ✅ v3.7.0 |
| Agent 引用时间线 | 右侧面板下半区：列出所有引用此条目的 Agent 决策，含操作类型、置信度、告警 ID 可点击跳转 | ✅ v3.7.0 |
| 决策历史 | AlertsPage 详情新增决策时间线，`search_knowledge` 工具调用的知识 ID 可点击跳转 KnowledgePage | ✅ v3.7.0 |
| 条目 CRUD | `POST/PUT/DELETE /api/knowledge`（ID 按分类前缀自动生成）；前端 Modal 表单（分类专属字段）+ 删除二次确认；写操作同步重建向量索引 | ✅ v3.8.0 |
| 文档上传 | `POST /api/knowledge/upload`（TXT/MD/DOCX，≤5MB）→ `doc_parser.py` 提取全文入 description + `source_file` 字段 → 自动切块入向量库；前端拖拽上传 Modal | ✅ v3.8.0 |

**前端变更**：
- `KnowledgePage`：新增 KPI 行、列表/图谱 Tab 切换、语义搜索、引用列、图谱视图
- `AlertsPage`：告警详情底部新增"相似历史案例"区块
- `types/railway.ts`：`KnowledgeItem` 新增 `reference_count?: number`

### 1.11 巡检智能调度（v3.9.0 新增，阶段 5 Phase 1）

| 组件 | 说明 | 状态 |
|------|------|------|
| 代码位置 | `domain/inspection_scheduling.py`（`compute_scheduling(events, inspections, now=None)`） | ✅ 已实现 |
| 实现方式 | 纯规则引擎（零 AI 成本），与 Agent "规则优先" 哲学一致；聚合放后端，沿用 `/api/analytics` 模式 | ✅ |
| API 端点 | `GET /api/inspections/scheduling` → `{kpis, recommendations[], generated_at}` | ✅ 已实现 |
| 关联键 | 告警（`DetectionData.rail_section`）与巡检任务（`Inspection.rail_section`）共享区段字段 | ✅ |

**调度逻辑**：
- 按 `rail_section` 聚合近 7 天告警：计数 + 等级加权（紧急×3 / 重要×2 / 一般×1）+ 最近告警时间
- 比对各区段巡检覆盖：`covered`（有待执行/执行中任务）/ `stale`（最近完成 > 3 天）/ `ok`（3 天内完成）/ `none`（无记录）
- 评分：覆盖缺口（stale/none）+5、在途任务 -3、24h 内 ≥2 起紧急 +6 → 判定 `high`(≥15) / `medium`(≥7) / `low`
- 每条建议输出 `urgency` / `reason`（中文理由）/ `suggested_action`（优先巡检 / 增加频次 / 常规）/ `related_task_id`

**KPI 定义**（替换巡检页原 TOTAL/TODO/DOING/DONE 行）：

| KPI | 计算口径 |
|------|----------|
| 在线设备 | 最新事件 `device_status="online"` 的去重设备数（`/ total_devices`） |
| Agent 监控中 | 近 24h 有告警的去重 `rail_section` 数 |
| 今日异常 | 今日（按 `timestamp`）的检测事件数 |
| 待巡检 | `status="待执行"` 的巡检任务数 |

**前端变更**：
- `InspectionsPage`：顶部 KPI 行替换为 4 个 Agent KPI；新增"Agent 智能调度建议"面板（urgency 徽章 + 区段 + 理由 + 等级分布 + 建议动作），点击建议联动高亮看板对应区段任务并选中在途任务
- `types/railway.ts`：新增 `SchedulingKpis` / `InspectionRecommendation` / `SchedulingData` / `SchedulingUrgency`
- `services/api.ts`：新增 `getInspectionScheduling()`（mock 模式抛 `MOCK_MODE_NO_BACKEND`，页面优雅降级）

> 阶段 5 Phase 2（任务时间线视图）尚未实现，见 [PLAN.md](./PLAN.md) 阶段 5。

### 1.12 重构除债（v4.0.0-rc，进行中）

依据全量代码体检（实证 8 Bug + ~1500 行死代码）执行的重构，已完成部分：

**Bug 修复**：
- `/api/knowledge/stats` NameError（datetime 未导入，端点必 500）→ 已修
- `PUT /api/alerts/{id}/status` 用 INSERT OR REPLACE 抹掉 Agent 研判列 → 改 ON CONFLICT DO UPDATE 保留
- `/api/agent/stats` 统计口径恒错（approved 要求 notes 非空；overridden 比较两个不同枚举域）→ 改为按 status 口径
- `chat_engine` 工具参数 JSON 解析无兜底 → 共享 `tool_executor.safe_parse_args`（agent.py 同步复用）
- Demo 置信度区间与规则阈值对齐（原区间下规则引擎数学不可达，100% 走 AI）→ 规则真实分流 ~20%，LLM 调用量大降
- 前端：审批乐观更新 override 状态错（已确认→已驳回）、知识库→告警 `?alarm_id=` 深链接通、KPI trend 语义错误卡片删除

**结构变更**：
- `main.py` 1138 行 → ~280 行；30 个端点拆入 `routers/` 六个模块
- `/api/analytics` 聚合下沉 `domain/metrics.compute_dashboard_analytics`，**删除 random 凑趋势点逻辑**（如实返回）
- AsyncOpenAI 客户端 ×3 → `openai_client.py` 单例；模型名常量化
- 种子数据从前端 mocks 迁入 `backend/data/seed/`，解除后端对前端目录耦合
- storage 层 docstring 如实化，删死方法

**删除（死代码）**：
- 端点：`/api/ai-analyze`、`/api/vision/analyze`、`/latest`、`/history`、`/api/knowledge/graph`
- 文件：`domain/ai.py`、`domain/vision.py`、`domain/detection.py`、`tests/test_ai.py`、前端 `src/mocks/` 整目录、`hooks/useAI.ts`、recharts 旧版图表组件 ×3、`KpiCardWithTrend`
- 前端 mock 体系整体（`VITE_USE_MOCK` 环境变量、18 个分支、`MOCK_MODE_NO_BACKEND` 哨兵协议、`generateFlowingData`）
- metrics 计数器 `ai_calls_total` / `ai_errors_total`（随 ai-analyze 删除）
- db.py 死函数 ×4、models.py 死模型 ×4

**新增限流**：chat 发消息 30/min、chat 导出 10/min（原 chat 完全不限流）

**前端结构**：新增 `features/alerts/`（AgentStatusBar / AlertDetail / DecisionTimeline / SimilarCases / constants）、`components/ui/Field.tsx`、`components/ui/EnvTrendChart.tsx`、`utils/format.ts`；AlertsPage 720→310 行；环境趋势图 recharts→echarts（recharts 已无引用，依赖待卸载）

---

## 二、前端

### 2.1 核心文件

| 文件 | 职责 |
|------|------|
| `App.tsx` | 路由配置（5条） |
| `pages/` | 5个页面组件 |
| `features/alerts/` | 告警域组件（AgentStatusBar / AlertDetail / DecisionTimeline / SimilarCases / constants） |
| `components/` | UI 组件（Layout / SideNav / TopBar / ui 小组件） |
| `hooks/` | 自定义 hooks（useEvents / useSSE / useClock / useAnalytics / useChat） |
| `services/api.ts` | HTTP + SSE 客户端（直连真实后端，无 mock 分支） |
| `types/railway.ts` | TypeScript 类型定义 |
| `utils/format.ts` | 共享时间格式化 |

### 2.2 依赖（package.json）

| 类别 | 包 | 版本 |
|------|-----|------|
| Framework | react / react-dom | 19.2.6 |
| Build | vite | 8.0.12 |
| Language | typescript | 6.0.2 |
| Router | react-router-dom | 7.18.0 |
| Styling | tailwindcss | 4.3.1 |
| Charts | recharts | 3.8.1（已无引用，待卸载） |
| Charts | echarts / echarts-for-react | 6.1.0 / 3.0.6（全站图表统一） |
| Animation | motion | 12.40.0（已无引用，待卸载） |
| Icons | lucide-react | 1.21.0 |
| Markdown | react-markdown | 10.1.0 |

### 2.3 路由

| 路径 | 组件 |
|------|------|
| `/dashboard` | DashboardPage |
| `/alerts` | AlertsPage |
| `/inspections` | InspectionsPage |
| `/ai` | AIPage |
| `/knowledge` | KnowledgePage |

### 2.4 环境变量

| 变量 | 用途 | 默认值 |
|------|------|--------|
| `BACKEND_URL` | Vite proxy 目标 | `http://localhost:8000` |

> v4.0.0 起 `VITE_USE_MOCK` 与 mock 体系已整体删除；纯前端演示统一用后端 `DEMO_MODE=true`。

### 2.5 视觉风格

| 项目 | 值 |
|------|-----|
| 主背景 | `#152238`（海军蓝） |
| 面板 | `#243B5E` / `#1A2F50` |
| 边框 | `#2E4470` |
| 主色 | `#06B6D4`（Cyan） |
| 成功/警告/危险 | `#10B981` / `#F59E0B` / `#EF4444` |
| 字体 | JetBrains Mono + Oxanium + Noto Sans SC |
| 圆角 | 4px |

---

## 三、API 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/` | 系统信息 |
| GET | `/health` | 健康检查（含 `mqtt_connected` 状态） |
| GET | `/api/events/recent` | 最近 50 条事件 |
| GET | `/api/stream` | SSE 实时数据流 |
| GET | `/api/inspections` | 全部巡检任务 |
| GET | `/api/inspections/scheduling` | Agent 智能调度建议（区段告警热度 + 巡检覆盖 → KPI + 建议）（v3.9.0） |
| GET | `/api/knowledge` | 知识库数据（含 `reference_count` 字段） |
| GET | `/api/knowledge/search` | 语义搜索（向量优先 → 关键词降级）（v3.6.0） |
| GET | `/api/knowledge/stats` | 知识库统计（总条目/引用/覆盖率/今日引用）（v3.6.0） |
| GET | `/api/knowledge/{id}/neighbors` | 指定条目的关联邻居（v3.7.0） |
| GET | `/api/knowledge/{id}/citations` | 引用此条目的 Agent/Chat 决策记录（v3.7.0） |
| POST | `/api/knowledge` | 创建知识条目（ID 按分类前缀自动生成 + 向量索引）（v3.8.0） |
| PUT | `/api/knowledge/{id}` | 更新知识条目（同步重建向量索引）（v3.8.0） |
| DELETE | `/api/knowledge/{id}` | 删除知识条目（同步清向量 + 引用日志）（v3.8.0） |
| POST | `/api/knowledge/upload` | 上传文档（TXT/MD/DOCX）解析入库（v3.8.0） |
| GET | `/api/analytics` | 数据分析聚合（trend / distribution / levelStats / topDevices / environment / summary / trends） |
| PUT | `/api/alerts/{alarm_id}/status` | 更新告警状态 |
| GET | `/api/alerts` | 告警列表（含 Agent 建议，支持 status 过滤） |
| GET | `/api/alerts/{alarm_id}/decisions` | 决策历史时间线 |
| GET | `/api/alerts/{alarm_id}/similar-cases` | 相似历史案例 Top-3（v3.6.0） |
| POST | `/api/alerts/{alarm_id}/review` | 人工审批（approve/override/dismiss） |
| GET | `/api/agent/stats` | Agent 统计 |
| POST | `/api/admin/cleanup` | 数据保留清理 + VACUUM（v3.5.0，参数 detection_retention_days / conversation_retention_days） |
| GET | `/api/chat/roles` | AI 对话角色列表（v3.2.0） |
| GET | `/api/chat/conversations` | 对话列表（支持 role 过滤）（v3.2.0） |
| POST | `/api/chat/conversations` | 新建对话（v3.2.0） |
| DELETE | `/api/chat/conversations/{id}` | 删除对话（v3.2.0） |
| GET | `/api/chat/conversations/{id}/messages` | 获取对话消息（v3.2.0） |
| POST | `/api/chat/conversations/{id}/messages` | 发送消息（含 Tool Calling，限流 30/min）（v3.2.0） |
| POST | `/api/chat/export` | 对话汇总导出报告（限流 10/min）（v3.2.0） |

---

## 四、启动命令

### 4.1 本地开发（连接真实硬件）

```bash
# 方式一：一键脚本
start-all.bat

# 方式二：手动步骤
# 1. 激活 Python 虚拟环境
conda activate rail_ai
# 2. 启动 MQTT Broker（Windows）
net start mosquitto
# 3. 启动后端
cd backend && uvicorn main:app --reload --host 0.0.0.0 --port 8000
# 4. 启动前端
cd frontend && npm run dev
```

### 4.2 Demo Mode（无需硬件，模拟数据流）

```bash
# 方式一：一键脚本
start-demo.bat

# 方式二：命令行
cd backend
set DEMO_MODE=true
conda activate rail_ai
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 4.3 容器化部署（一键演示）

```bash
docker-compose up --build
```

> 默认 `DEMO_MODE=true`，打开 `http://localhost:3000` 即有实时数据。
> 连接真实硬件时，将 `docker-compose.yml` 中 `DEMO_MODE` 改为 `false`。

---

## 五、引用关系

本文档作为事实基准，被以下文档引用：

- [ARCHITECTURE.md](./ARCHITECTURE.md) — 整体架构
- [API.md](./API.md) — API 参考
- [DEPLOYMENT.md](./DEPLOYMENT.md) — 部署指南
- [DEVELOPMENT.md](./DEVELOPMENT.md) — 开发指南
