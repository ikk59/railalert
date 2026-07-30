# 代码实际状态快照（v4.10.0）

> 本文档是代码事实基准。所有 docs/ 下的其他文档涉及"代码现状"的描述，统一引用本文件。
>
> 快照日期：2026-07-31
> 适用版本：v4.10.0（登录鉴权 + 语音 Agent 工具调用 + 数字人预设指令对齐 + 人工审批持久化修复 + 甘特图布局/动画修复）

---

## 一、后端

### 1.1 核心文件

| 文件 | 职责 |
|------|------|
| `main.py` | FastAPI 入口、中间件、MQTT/Demo 数据管线、Agent 分析流水线、lifespan（~312 行） |
| `routers/` | HTTP 路由层（events / inspections / dispatch / analytics / knowledge / alerts / chat / agents / voice / auth 十个业务域） |
| `openai_client.py` | 共享 AsyncOpenAI 单例 + 模型名常量（TEXT_MODEL=qwen-plus / VL_MODEL=qwen-vl-plus） |
| `rate_limit.py` | slowapi 限流器单例（供 main 与 routers 共享） |
| `db.py` | SQLite 持久化（8张表 + 迁移 + 种子）；`_compute_inspection_offset` 偏移目标 ~2d（使种子巡检数据落在 now-2d ~ now+3d 范围） |
| `data/seed/` | 种子数据（inspections.json: 30条任务/11资源 / knowledge.json / dispatch_config.json: 装备+规格+编码映射） |
| `mqtt_client.py` | MQTT 客户端（环境变量可配置 Broker IP，内置断连重连） |
| `models.py` | Pydantic 数据模型 |
| `domain/` | 业务逻辑层（agent.py / orchestrator.py / chat_engine.py / roles.py / tool_executor.py / demo_mode.py / demo_dispatch.py / metrics.py / data_cleanup.py / inspection_scheduling.py / tts_service.py / voice_agent.py / dispatch_mapper.py / llm_utils.py） |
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
dashscope>=1.23.1
```

### 1.3 配置

| 配置项 | 值 | 性质 |
|--------|-----|------|
| MQTT Broker | `10.183.234.253:1883`（默认） | 环境变量 `MQTT_BROKER` / `MQTT_PORT` |
| MQTT Topic | `railway/foreign_body/detect`（默认） | 环境变量 `MQTT_TOPIC` |
| DASHSCOPE_API_KEY | — | 环境变量（.env） |
| AI 模型 | `qwen-plus`（文本）/ `qwen-vl-plus`（视觉） | `openai_client.py` 常量 |
| 登录凭证 | `admire` / `admire`（演示用硬编码） | `routers/auth.py`，内存会话 token（24h 过期），详见 §1.20 |
| `ALLOWED_ORIGINS` | `http://localhost:3000`（默认） | 环境变量 |
| API 限流 | chat 发消息 `30/minute`、chat 导出 `10/minute`、voice chat `30/minute`、voice quick `20/minute`（每 IP） | routers/chat.py, routers/voice.py |
| TTS_PROVIDER | `dashscope` / `none` | 环境变量（.env），`none` 时纯文字输出 |
| TTS_MODEL | `cosyvoice-v3.5-flash` | 环境变量（.env），DashScope CosyVoice TTS 模型 |
| TTS_VOICE | `longanxiang` | 环境变量（.env），音色 ID（男声） |

### 1.4 数据库表结构

| 表名 | 关键内容 | 备注 |
|------|----------|------|
| `detections` | `id`, `data TEXT`（JSON）, `created_at` | 原始检测事件，不可变 |
| `alert_overrides` | `alarm_id PK`, `status`, `decided_by`, `agent_action/confidence/reasoning/source`, `notes`, `resolved_at` | 告警状态覆盖 + Agent 建议 + 人工审批 |
| `agent_decisions` | `id PK`, `alarm_id`, `source`, `action`, `confidence`, `reasoning`, `tool_calls JSON`, `reasoning_steps JSON`, `agent_id`, `sub_decisions JSON`, `human_action/notes` | Agent 决策审计轨迹（含编排器子决策） |
| `inspections` | `id TEXT PK`, `data TEXT`（JSON）, `created_at` | 巡检任务 |
| `equipment_overrides` | `id TEXT PK`, `status` | 传感器装备状态覆盖（前端切换装备状态循环写入，读时合并到 config 装备清单） |
| `knowledge_items` | `id TEXT PK`, `category`, `data TEXT`（JSON）, `reference_count`, `created_at` | 知识库条目 + 引用计数 |
| `knowledge_references` | `id`, `knowledge_id`, `source_type`, `source_id`, `alarm_id`, `created_at` | 引用日志 |
| `conversations` | `id TEXT PK`, `role`, `title`, `created_at`, `updated_at` | AI 对话会话 |
| `messages` | `id TEXT PK`, `conversation_id FK`, `role`, `content`, `image_url`, `cited_knowledge JSON`, `tool_calls JSON`, `audio_base64`, `audio_format`, `created_at` | AI 对话消息（含语音合成结果） |

### 1.5 已知问题

| 问题 | 状态 |
|------|------|
| MQTT 断连静默失败 | 已加 `on_disconnect` 自动重连 + `/health` 暴露 `mqtt_connected` 状态 |

### 1.6 Demo Mode

| 配置项 | 值 | 说明 |
|--------|-----|------|
| `DEMO_MODE` | `true` / `false`（默认 false） | 启用后自动生成模拟检测事件（4秒/条），无需 MQTT Broker |
| 历史回填 | 启动时生成 15 条回溯事件（0-72h） | 确保趋势图（AreaTrendChart）有多个时间桶 |
| 数据格式 | 与 `DetectionData` 完全一致 | 20 字段，走同一处理管线（Pydantic 校验 + SSE 推送） |
| 设备数量 | 10 台（DEV-001~010） | 随机分配，告警级别加权（紧急 10% / 重要 30% / 一般 60%） |
| 置信度区间 | 紧急 (0.78,0.99) / 重要 (0.40,0.92) / 一般 (0.05,0.97) | 与规则阈值对齐，规则引擎真实分流 ~20% |
| AI 分析 | 所有告警统一走 Agent 引擎（规则优先 → AI 兜底） | Demo/非Demo 同一管线 |
| 巡检推演 | `domain/demo_dispatch.py` 每 10s 推进任务 | 待执行按 30% 概率错峰转入执行中；执行中无人机 +1~5%/轮、人工 +1~2%/轮；达 100% 自动完成并填 `actual_end`。前端 `useInspectionData` 每 15s 静默轮询 dispatch API 反映动态 |

### 1.7 容器化部署

| 文件 | 说明 |
|------|------|
| `Dockerfile.backend` | Python 3.12-slim + uvicorn |
| `Dockerfile.frontend` | Node 20-alpine + Vite |
| `docker-compose.yml` | mqtt + backend + frontend 三服务编排 |

启动命令：`docker-compose up --build`（默认 `DEMO_MODE=true`）

### 1.7b RAG 基础设施

| 组件 | 选型 | 说明 |
|------|------|------|
| 向量数据库 | ChromaDB（PersistentClient） | 本地持久化，启动时自动索引知识条目 |
| Embedding | 双 Provider：Ollama `qwen3-embedding`（默认）/ DashScope `text-embedding-v3`（备选） | 无 provider 时优雅降级为关键词搜索 |
| 文本切分 | 按段落切分（500字/块，50字重叠） | `domain/knowledge/chunker.py` |
| 集成 | `tool_executor._search_knowledge()` 优先走向量搜索，降级关键词匹配 | `domain/tool_executor.py` |

### 1.7c Agent 自主工具调用 + 推理链

| 组件 | 说明 |
|------|------|
| 工具定义 | `domain/tool_executor.py` 导出 `TOOLS_DEFINITION`（7 个工具，见下表） |
| Agent 工具调用 | `AgentEngine.ai_analyze()` 支持工具调用循环（最多 3 轮） |
| 推理链 | 从执行轨迹自动生成（告警接收 → 工具调用 → AI 补充步骤 → 分析结论） |
| 异常 Fallback | AI 失败/超时/JSON 解析失败 → `escalate`（需人工审核） |
| 前端渲染 | 推理链时间线 + 工具调用折叠面板；AI 对话页工具调用链垂直流程链 |

**工具清单**：

| 工具 | 用途 |
|------|------|
| `search_knowledge` | 搜索知识库（向量优先 → 关键词降级） |
| `get_trend_data` | 告警趋势统计（7d/30d，按等级/类型/设备） |
| `get_device_status` | 设备当前状态 + 最近告警 |
| `get_device_health` | 设备健康概览（在线率/通信时间/故障频次，不含告警处置） |
| `get_inspection_tasks` | 巡检任务列表（按区段/状态筛选） |
| `get_scheduling_recommendations` | Agent 智能调度建议（KPI + 建议列表） |
| `get_inspection_detail` | 单巡检任务详情 + 该区段告警摘要（DH-4 新增） |

### 1.7d Chat 角色工具隔离 + 反幻觉

`domain/roles.py` 每个角色定义 `tools` 白名单 + 职责边界 + 回答聚焦 + 数据纪律；`chat_engine.py` 按角色过滤传入 LLM 的工具集，防止跨域回答和幻觉。

| 角色 | 可用工具 |
|------|----------|
| 安全分析专家 | `search_knowledge` / `get_trend_data` / `get_device_status` / `get_scheduling_recommendations` |
| 设备维修工程师 | `search_knowledge` / `get_device_health` / `get_inspection_tasks` |
| 调度指挥官 | `search_knowledge` / `get_trend_data` / `get_scheduling_recommendations` / `get_inspection_tasks` |

**提示词三层约束**：
- **回答聚焦**：安全专家→位置+风险+处置；设备工程师→设备编号+健康指标+维修动作；调度指挥官→资源+时间窗口+指令
- **职责边界**：明确不做什么，遇到越界问题引导用户切换角色
- **数据纪律**：只引用工具返回的真实数据，无数据时明确告知，禁止虚构引用/案例/法规条号

**工具时间格式**：`get_device_status` / `get_device_health` 返回 `YYYY-MM-DD HH:MM:SS` 可读字符串（非 epoch 整数），避免 LLM 自行转换出错。

### 1.8 数据保留策略

| 表 | 保留期 | 清理规则 |
|------|--------|----------|
| `detections` | 7 天 | 按 `created_at` 删除过期记录 |
| `alert_overrides` | 关联存在 | 仅当 `alarm_id` 不再出现于任何 detection 时删除 |
| `agent_decisions` | 7 天 | 按 `created_at` 删除过期记录 |
| `conversations` / `messages` | 30 天 | 按 `updated_at` 删除过期会话及其消息 |
| `inspections` / `knowledge_items` | 不清理 | 有长期业务价值 |

> 定时清理每 6 小时执行；手动清理 `POST /api/admin/cleanup`。清理后 `VACUUM` 回收空间。

### 1.9 知识库

- **引用热度**：`reference_count` 列，Agent/Chat 调用 `search_knowledge` 时实时 +1
- **引用日志**：`knowledge_references` 表记录每次引用的来源、source_id、alarm_id
- **引用去重**：`get_knowledge_citations()` 按 `(source_type, source_id, alarm_id)` GROUP BY 去重，每组取最新时间
- **语义搜索**：`GET /api/knowledge/search` 向量搜索优先，降级关键词匹配
- **KPI 统计**：`GET /api/knowledge/stats` 总条目 / 总引用 / 覆盖率 / Agent 今日引用
- **相似案例**：`GET /api/alerts/{alarm_id}/similar-cases` 向量搜索 cases 分类 Top-3
- **三栏联动**：KnowledgePage 分类+搜索 / 详情 / Agent关联 三栏布局
- **条目 CRUD**：`POST/PUT/DELETE /api/knowledge` + 向量索引同步重建
- **文档上传**：`POST /api/knowledge/upload`（TXT/MD/DOCX，≤5MB）自动切块入向量库
- **关联图谱**：MicroGraph 节点大小采用对数缩放 + 36px 封顶（`10 + log1p(refs) * 6`，`Math.min(36, ...)`）

### 1.10 巡检智能调度

| 组件 | 说明 |
|------|------|
| 实现 | 纯规则引擎（零 AI 成本），`domain/inspection_scheduling.py` |
| API | `GET /api/inspections/scheduling` → `{kpis, recommendations[], generated_at}` |
| 关联键 | 告警 `rail_section` 与巡检任务 `rail_section` 共享区段字段 |

**调度逻辑**：按 `rail_section` 聚合近 7 天告警（计数 + 等级加权），比对巡检覆盖（covered / stale / ok / none），评分判定 urgency（high / medium / low），输出中文理由 + 建议动作。设计为纯规则而非 LLM，与"规则优先 → AI 兜底"的 Agent 哲学一致。

**KPI 定义**：

| KPI | 计算口径 |
|------|----------|
| 在线设备 | 最新事件 `device_status="online"` 的去重设备数 |
| Agent 监控中 | 近 24h 有告警的去重 `rail_section` 数 |
| 今日异常 | 今日检测事件数 |
| 待巡检 | `status="待执行"` 的巡检任务数 |

### 1.11 重构除债

`main.py` 从 1138 行拆为 ~280 行 + 6 个 router 模块；AsyncOpenAI 客户端统一单例；种子数据迁入 `backend/data/seed/`；删除死代码（`domain/ai.py`、`domain/vision.py`、`domain/detection.py`、前端 `mocks/` 整目录等）；Demo 置信度区间与规则阈值对齐；前端 mock 体系整体移除。

### 1.12 多Agent协同决策

4-Agent 编排器（感知 → 知识 → 风险 → 决策），按序执行 SpecialistAgent 收集 SubDecision 后聚合最终决策。感知/知识 Agent 走规则+工具（零 LLM 成本），风险/决策 Agent 走 LLM。

| 组件 | 说明 |
|------|------|
| `domain/orchestrator.py` | 4-Agent 编排器：感知 → 知识 → 风险 → 决策 |
| `AgentOrchestrator.run()` | 按序执行 4 个 SpecialistAgent，收集 SubDecision，聚合最终决策 |
| `SpecialistAgent` | 单 Agent 执行器（感知/知识走规则+工具，风险/决策走 LLM） |
| `AGENT_REGISTRY` | 4 个 Agent 定义（id/name/color/description/uses_llm/tool_names/role_title/quick_action_label/quick_prompt/metrics） |
| `agent_decisions` 表增强 | 新增 `agent_id` + `sub_decisions`（JSON，4 个子决策） |
| SSE 中间广播 | 每个 Agent 完成后广播 `agent_pipeline_progress` 事件 |
| 规则短路 | 低置信度（<0.3）→ ignore；一般告警高置信度（>0.9）→ confirm |
| 降级链 | AI 异常/超时 → escalate（置信度 0.3）；编排器决策失败 → escalate |

### 1.13 明亮主题迁移 + Post-Theme 修复

从深色 SCADA 迁移到半亮混合主题（~40 文件），随后修复 5 项视觉/数据问题：

| 修复项 | 说明 |
|--------|------|
| RailwayMap 位置 | 从 DashboardPage 移至 InspectionsPage（v4.3.0 删除 → v4.5.0 以 GIS 风格重建，见 §1.17） |
| 告警频率趋势图 | `demo_mode.py` 启动回填 15 条历史事件（0-72h） |
| "决策历史"标题 | 改为"Agent 决策分析" |
| SimilarCases 百分比 | fallback 评分改为按关键词匹配数差异化（0.45-0.92）；v4.3.2 重写为加权字符重叠评分，见 §1.15 |
| 知识库分类差异化 | KnowledgeDetail 添加分类色带 + 内联分类/状态标签 |

### 1.14 巡检页重构（已被 v4.5.0 §1.17 替代）

~~从"数据卡片 + 静态地图 + 三栏任务列表"重构为排程表驱动的巡检调度中心。~~ v4.5.0 整体替换为 Maestro 仪表盘（见 §1.17），原组件已删除：`InspectionGantt` / `AgentDecisionLog` / `SchedulingCards` / `TaskDetailPanel`。

### 1.15 事件中心 Bug 修复集（v4.3.2）

| 修复项 | 说明 |
|--------|------|
| 审批持久化 | `db.set_agent_suggestion` 改 `ON CONFLICT DO UPDATE` 非破坏性 upsert：Agent 重分析只更新 `agent_*` 建议字段，永不覆盖人工决定（`decided_by`/`status`/`notes`/`resolved_at`）。修复"审批后迟到的异步分析把决定冲掉、切换页面就消失"；前端乐观更新同步对齐后端状态（驳回→已驳回/忽略→已忽略），`AlertStatus` 类型补全四值 |
| 待审批语义 | `review_status` 读时派生规则：人工已审批 → approved/overridden/dismissed；Agent `escalate` → `pending_review`；confirm/ignore → null（自动处理，不计入待审批）。`GET /api/agent/stats` 口径同步（`agent_action='escalate' AND status='未确认'`） |
| 相似案例评分 | 关键词降级改加权字符重叠：`foreign_body` ×0.35 / `alarm_level` ×0.2 / `location` ×0.2 / tags ×0.12 / 标题·正文字符；查询串为 `foreign_body_type` + `alarm_level` + `install_position`；向量搜索异常或空结果一律降级关键词（不再 500）；前端百分比显示一位小数 |
| RAG 初始化 | `vector_store` 单例在索引成功后才赋值，索引失败不再残留空库拦截请求 |
| 告警详情去重 | AlertDetail 顶部 `agent_reasoning` 文本块删除（与底部 DecisionTimeline 重复），分析文本唯一来源为决策时间线 |
| 布局对齐 | 驾驶舱实时告警流面板 h-48→h-64（三栏等高，消除底部空隙）；事件中心详情右栏改 grid 等高填充（`absolute inset-0`）+ 内部滚动，与左侧告警列表等长 |
| 测试 | 102 → 105（审批覆盖回归 / stats 待审批口径 / review_status 派生语义） |

### 1.16 数字人交互模块（v4.4.0，DH-1 + DH-2 + DH-3 + DH-4 均完成）

AI 数字人作为智能体协同中心的可视化形象，支持语音交互。

| 组件 | 说明 |
|------|------|
| `domain/tts_service.py` | TTS 服务抽象层，封装 DashScope CosyVoice SDK（`SpeechSynthesizer`），模型 `cosyvoice-v3.5-flash`，音色 `longanxiang`，失败降级返回 None |
| `domain/voice_agent.py` | 语音 Agent 入口，复用 `run_tool_calling_loop`（v4.10.0 起支持工具调用：按角色 `tools` 白名单过滤 `TOOLS_DEFINITION`，`max_iterations=3`；未传 `tool_executor` 时降级为纯文本），追加语音响应约束（口语化短句、≤150字）；签名 `voice_chat(role_key, history, user_content, context_text=None, tool_executor=None)`，非空 `context_text` 会被截断到 800 字并追加到 system prompt 的 `[当前上下文]` 段 |
| `routers/voice.py` | 语音 API 路由：`POST /api/voice/chat`（有状态对话）+ `POST /api/voice/quick`（无状态快捷问答，接收可选 `rail_section` + `task_id`，由路由端预聚合任务详情与区段告警摘要后注入 prompt）+ `GET /api/voice/messages/{id}/audio`（获取消息音频） |
| `hooks/useVoice.ts` | 前端 Web Speech API hook，状态机 idle → listening → thinking → speaking |
| `features/voice/DigitalHuman.tsx` | 4 种状态 CSS 思考云动画（脉冲/波形/点阵/音频条），供巡检页 QuickAnswerBar 使用 |
| ~~`features/voice/VoiceInputBar.tsx`~~ | ~~AI 页面语音输入栏~~ — v4.8.0 已删除（被 ChatPanel 内联 STT 替代） |
| ~~`features/voice/VoiceFAB.tsx`~~ | ~~巡检页右下角浮动按钮~~ — v4.8.0 已删除（被 DigitalHumanLauncher 替代） |
| `features/voice/LivingNebulaOrb.tsx` | Canvas 流体星云光核动画组件（3 态：idle/listening/thinking，60fps 粒子系统），供 Launcher 和 Overlay 使用 |
| `features/voice/DigitalHumanLauncher.tsx` | AI 页面右下角浮动可拖拽数字人入口（LivingNebulaOrb + 悬停提示） |
| `features/voice/DigitalHumanOverlay.tsx` | AI 页面全屏语音交互终端（星云光核 + 意图识别 + CoT 推演链 + 语音录入 + TTS 播报） |
| `features/voice/QuickAnswerBar.tsx` | 巡检页底部居中 fixed 快速问答面板：Header 显示当前选中 `rail_section` 上下文徽章、DigitalHuman 思考云、麦克风按钮 + 转写显示、AI 回答卡（含"重播"与"详细分析"→ `/ai?q=…&section=…` 占位跳转链接） |
| `features/ai/MessageBubble.tsx` | 助理消息增加"播放语音"按钮（cited_knowledge 与时间戳之间） |
| `pages/AIPage.tsx` | 集成数字人思考云 + 文字/语音模式切换 |
| `pages/InspectionsPage.tsx` | 集成 VoiceFAB + QuickAnswerBar，把甘特图选中任务的 `rail_section` / `id` 注入快速问答上下文 |
| `db.py` | messages 表新增 `audio_base64` / `audio_format` 列（迁移 `_migrate_messages_audio`）；新增 `get_inspection_by_id` 与 `get_alerts_summary_by_section` 聚合函数 |
| `storage/inspection_repository.py` | 新增 `get_by_id(task_id)` 查询单个巡检任务 |

**语音交互流程**：用户语音 → Web Speech API STT → `POST /api/voice/chat` → voice_agent 生成文本 → tts_service 合成音频 → 返回 text + audio_base64 → 前端保存消息 + 播放音频

**降级策略**：TTS_PROVIDER=none 或 API 异常时返回 `audio_base64: null`，前端显示纯文字

### 1.17 巡检仪表盘重构（v4.5.0，Maestro 迁移，已被 v4.7.0 §1.18 替代）

> ⚠️ v4.7.0 已用 remix v4.1 整体替换本方案：`features/inspections/dashboard/` 五组件与 `useDispatchData` 已删除。本节仅作历史留档，当前实现见 §1.18。

将外部 Maestro Railway Supervision 项目前端移植到巡检页面，替换原甘特图方案，适配现有浅色主题 + 后端 API 数据源。

**后端 Dispatch 模块**：

| 组件 | 说明 |
|------|------|
| `routers/dispatch.py` | 4 个 API 端点（tasks / specs / equipment / schedule），从 inspections 数据映射 |
| `domain/dispatch_mapper.py` | Inspection → DispatchTask/SubjectSpecs/EquipmentItem/ScheduleEvent 映射逻辑 |
| `data/seed/dispatch_config.json` | 装备清单（4项）+ 单元规格（11个 subject）+ 人员编码/电话映射 + 排班单元映射 |
| `models.py` | 新增 Pydantic 模型：DispatchDriver / DispatchTask / SubjectSpecs / EquipmentItem / ScheduleEvent |

**前端仪表盘组件**（`features/inspections/dashboard/`）：

| 组件 | 说明 |
|------|------|
| `DispatchQueue.tsx` | 左侧调度队列（筛选 pills + 任务卡片 + 动画条纹进度条），支持 6 种筛选 |
| `RailwayMap.tsx` | 中央 GIS 风格铁路地图（SVG 2400×1400 坐标系），支持鼠标拖拽平移 + 滚轮缩放（0.5x~3.0x），含地形色块、公路网、地标标注、里程标、双轨钢轨 + 枕木 + 接触网、无人机 FOV 锥体、底部遥测 HUD |
| `SubjectSpecs.tsx` | 右上单元规格面板（SVG 无人机/工人插图 + 2×2 指标网格 + 3 资质徽章） |
| `EquipmentPanel.tsx` | 右下装备面板（4 项传感器装备 + 状态徽章） |
| `PatrolSchedule.tsx` | 底部甘特排班表（固定 HOUR_WIDTH=160px 像素定位、sticky 标签列 + 时间头、实时 NOW 线、状态驱动卡片背景、巡检单元/工单列表双视图） |
| `useDispatchData.ts` | 数据加载 hook（并行请求 4 个 dispatch API + 选中单元规格联动） |

**已删除旧组件**：`InspectionGantt` / `AgentDecisionLog` / `SchedulingCards` / `TaskDetailPanel`

**新增依赖**：`motion`（动画库，保留条纹进度条等效果）

**新增 CSS**：`bg-striped-green/cyan/orange`（@keyframes moveStripes）+ `.no-scrollbar`

### 1.18 巡检页重构 v2（v4.7.0，remix v4.1 迁移）

用 remix v4.1 巡检 UI（Leaflet 实景地图 + 甘特排班 + Multi-Agent 建议）整体替换 v4.5.0 Maestro 仪表盘；后端新增 5 个写端点持久化交互（建任务/切装备/改排班/重规划/派发建议）。

**后端写端点**（均在 `routers/dispatch.py` 域，Inspection 经 `db.save_inspection` 落库，时间格式 `YYYY-MM-DD HH:MM`）：

| 端点 | 说明 |
|------|------|
| `POST /api/dispatch/tasks` | 新建巡检任务（返回 DispatchTask，201） |
| `PUT /api/dispatch/equipment/{id}` | 循环切换装备状态（Loaded→Scanning→Assigned→Pending），覆盖写 `equipment_overrides` |
| `PUT /api/dispatch/schedule/{id}` | 更新某巡检排班时间窗（`HH:MM`），id 形如 `sched-INSP-xxx` |
| `POST /api/dispatch/schedule/replan` | 对未完成任务错峰重排（±偏移 + clamp 06:00–22:00） |
| `POST /api/dispatch/suggestions/apply` | 由 Agent 建议创建并派发巡检任务（201） |

| 组件 | 说明 |
|------|------|
| `models.py` | 新增请求模型：CreateDispatchTaskRequest / ScheduleUpdateRequest / ApplySuggestionRequest |
| `domain/dispatch_mapper.py` | 新增装备覆盖 read-time 合并、`create_inspection_from_request`（INSP id 自增）、`replan_schedules`、`next_inspection_id`、`next_equipment_status` |
| `db.py` | 新增 `equipment_overrides` 表 + `set/get_equipment_override` |

**前端重构**（`features/inspections/`，替换已删的 `dashboard/` + `useDispatchData`）：

| 组件 | 说明 |
|------|------|
| `types.ts` | UI 类型（PatrolTask / InspectionEquipment / GanttScheduleItem / AgentSuggestion） |
| `lineGeometry.ts` | 上行/下行线坐标（南宁枢纽）+ 按累计弧长沿线插值 |
| `scheduleTime.ts` | 甘特时间↔百分比换算（06:00–20:00，5min 吸附） |
| `adapters.ts` | 后端→UI 映射；marker/flyTo 位置按里程 K 值 + 进度插值（`t=(originK+(destK-originK)×progress)/120`）；`deriveSuggestions` 从任务状态动态生成建议（续航预警/待指派/推进监控/多单元并行/归档复检，LOW 上限 3 条） |
| `useInspectionData.ts` | 数据 hook：15s 静默轮询 + 写穿 mutation；采纳/忽略建议改为标记 status 历史（不删除） |
| `components/PatrolQueueSidebar` | 左侧巡检队列（6 筛选 + 任务卡） |
| `components/GisLeafletMap` | 中央 Leaflet 实景地图（高德瓦片 + 干线/支线 polyline + 站点标注 + 单元 divIcon 标记 + 遥测 HUD），flyTo 仅在选中 id 变化时触发 |
| `components/RightDetailPanel` | 右侧三 tab（Agent 建议/单元研判/装备），AI 问答框接 `sendQuickVoice`，建议三态渲染 + 采纳动画（光带扫过/脉冲环/对勾弹出） |
| `components/GanttSchedulePanel` | 底部甘特排班（日/周视图、拖拽改班写穿、AI 重规划动画）；周视图卡片由 25 条描述池按 `(id哈希+team+day)` 确定性生成 |
| `components/CreateTaskModal` | 新建任务弹窗（线别/单元类型/人员下拉/里程区间/优先级，坐标由后端按里程派生） |

**关键决策**：
- 删除 v4.5.0 `dashboard/` 五组件与 `useDispatchData`；Agent 建议弹窗合并进右侧面板 Agent tab（删 `AgentSuggestionsModal`）
- 新增依赖 `leaflet` + `@types/leaflet`，`main.tsx` 引 `leaflet/dist/leaflet.css`
- 语音保留现有 `QuickAnswerBar` 真实语音，由甘特麦克风按钮触发；丢弃 remix mock 语音弹窗
- 底图用高德在线瓦片（现场联网已确认）；`grid-cols-15` 改任意值 `grid-cols-[repeat(15,1fr)]`

**测试**：`test_api.py` 新增 8 个写端点用例；`conftest.py` 显式 reload `domain.dispatch_mapper` / `routers.dispatch`（修复跨测试 DB 引用串用）

### 1.19 AI 协助页重构（v4.8.0）

整体替换 `AIPage.tsx`（501行 → 148行），从单面板聊天改为多区域协同布局。

**新页面布局**：

```
AgentHeaderCards  — 4 张 Agent 状态卡（指标 + 巡航切换 + 快捷指令）
CollaborationList — 可折叠协作记录列表（风险徽章 + 展开详情 + 发起分析）
ChatPanel         — 主聊天面板（左侧对话历史栏 + 右侧消息流 + 工具链 + STT/图片/导出）
DigitalHuman      — 浮动入口 Launcher + 全屏 Overlay 语音终端
```

**后端增强**：

| 组件 | 说明 |
|------|------|
| `AGENT_REGISTRY` 扩展 | 新增 `role_title` / `quick_action_label` / `quick_prompt` / `metrics`（accuracy/latency/model）4 个字段 |
| `db.get_agent_metrics_counts()` | 新增 per-agent 今日决策计数查询 |
| `GET /api/agents/metrics` | 新增端点，返回 4 个 Agent 的完整指标（静态配置 + 动态 count + status） |

**前端新增组件**：

| 组件 | 说明 |
|------|------|
| `features/ai/AgentHeaderCards.tsx` | 4 张 Agent 状态卡（消费 `AgentMetric[]` + `AgentStats`），含巡航切换 + 快捷指令按钮 |
| `features/ai/CollaborationList.tsx` | 可折叠协作记录列表，数据源 `useEvents()` → `RailwayEvent[]`，风险徽章 + 展开详情 + "发起分析"按钮 |
| `features/ai/ChatPanel.tsx` | 主聊天面板（左侧对话历史 + 右侧消息流），集成 MessageBubble / ToolCallsDisplay / 内联 STT / 图片上传 / ExportDialog |
| `features/ai/TrendChartModal.tsx` | 工具调用趋势图弹窗（ECharts AreaChart），集成到 ToolCallsDisplay 的 `get_trend_data` "展开图表"按钮 |
| `features/voice/LivingNebulaOrb.tsx` | Canvas 流体星云光核（3 态动画，60fps 粒子系统） |
| `features/voice/DigitalHumanLauncher.tsx` | 可拖拽浮动数字人入口 |
| `features/voice/DigitalHumanOverlay.tsx` | 全屏语音交互终端（意图识别 + CoT 推演链 + 语音录入 + TTS 播报） |

**已删除组件**：`VoiceInputBar.tsx`（被 ChatPanel 内联 STT 替代）、`VoiceFAB.tsx`（被 DigitalHumanLauncher 替代）

**前端类型**：新增 `AgentMetric` 接口（`types/railway.ts`），新增 `getAgentMetrics()` API 函数（`services/api.ts`）

**测试**：131 tests passed；`npm run lint` + `npx tsc -b` clean

### 1.20 登录鉴权 + 语音工具调用 + 交互修复集（v4.10.0）

**① 登录鉴权（新增）**

| 组件 | 说明 |
|------|------|
| `routers/auth.py` | 登录态端点：`POST /api/auth/login`（校验硬编码凭证 `admire`/`admire`，签发 `secrets.token_hex(32)` 内存会话 token，24h 过期）、`POST /api/auth/logout`（Bearer token，清除会话）、`GET /api/auth/me`（Bearer token，返回 user/role，过期/无效 401）。**会话存于进程内存，重启即失效；非生产级鉴权** |
| `hooks/useAuth.tsx` | `AuthProvider` + `useAuth()`：token 存 `localStorage.auth_token`，`login`/`logout`/`getMe` 封装，`loading` 初始化态 |
| `pages/LoginPage.tsx` | 登录页（用户名/密码表单） |
| `App.tsx` | 路由守卫：无 token 时全部路径重定向 `/login`；有 token 才渲染 Layout 子路由 |
| `components/TopBar.tsx` | 顶栏新增"退出"按钮（logout → 跳 `/login`） |
| `services/api.ts` | 新增 `login()` / `logout()` / `getMe()` |

**② 语音 Agent 工具调用（增强）**

- `voice_agent.voice_chat` 新增 `tool_executor` 参数；`routers/voice.py` 的 `/api/voice/chat` 与 `/api/voice/quick` 均传入 `execute_tool`，语音对话可调用 `get_trend_data`/`get_device_status`/`get_inspection_tasks`/`search_knowledge` 等实时工具。
- `/api/voice/chat` 新增 `_build_voice_context()`：自动聚合最近检测事件 + 最近 50 条告警分级统计 + 活跃巡检任务，注入 prompt 上下文（≤600 字）。
- `features/voice/DigitalHumanOverlay.tsx` 预设指令重写为与真实工具能力对齐的 5 条（告警趋势 / 设备状态 / 巡检任务 / 知识库规程 / 排班建议），`detectIntent()` CoT 动画 toolName 同步改为真实工具名——修复旧预设（预警单号 / DAS 振动 / 角色切换 / 派工单）因后端无对应数据/能力而被 AI 拒答的问题。

**③ 人工审批持久化修复**

- `routers/alerts.py` `review_alert` 在 SSE 广播前调用 `detection_repo.invalidate_cache()`（新增公开方法）——修复审批写入 DB 后，1 秒 TTL 缓存导致 SSE 广播旧数据、前端乐观更新被覆盖回滚的 bug。
- `db.update_alert_review` 由 `UPDATE` 改为 `INSERT ... ON CONFLICT DO UPDATE` upsert——override 行不存在时不再静默失败。

**④ 甘特图布局/动画修复（`GanttSchedulePanel`）**

- 面板根容器改 `flex flex-col overflow-hidden`，滚动区由写死 `maxHeight: panelHeight-50` 改 `flex-1 min-h-0`——修复拖拽把手+工具栏+表头实际占 ~81px 导致末行被页面 `overflow-hidden` 裁切、信息看不全的问题；拖拽高度上限 600→`min(800, 视口高-120)`。
- 任务条改 `motion.div`（`animate` left/width + 入场宽度展开动画，拖拽时 `duration:0` 跟手）；"采取建议"后触发 `isReplanning` + `replan()`，任务条可见滑动。
- 日视图卡片去除与左列重复的 `workerName` 及无行为复选框；周视图卡片位置由写死百分比改为按 7 列网格 `dayIdx*(100/7)` 计算对齐。
- 删除"当前时间锚点"红线 + 头部 badge + 定位按钮（用户要求）。

**⑤ 其它**：`AlertDetail` 置信度显示 `agent_confidence ?? confidence` 兜底；`AlertsPage` 审批后自动切换到对应审批筛选。

---

## 二、前端

### 2.1 核心文件

| 文件 | 职责 |
|------|------|
| `App.tsx` | 路由配置（含 `/login` 登录页 + token 路由守卫，见 §1.20） |
| `pages/` | 6个页面组件（Dashboard / Alerts / Inspections / AI / Knowledge / Login） |
| `features/alerts/` | 告警域组件（AlertDetail / DecisionTimeline / SimilarCases / CitedKnowledgeList / AlertGroupList / constants） |
| `features/agents/` | 多Agent可视化（AgentPipelineTimeline / AgentStatusBar / constants） |
| `features/ai/` | AI 域组件（AgentHeaderCards / ChatPanel / CollaborationList / MessageBubble / ToolCallsDisplay / TrendChartModal / CitedKnowledgeDisplay / LoadingIndicator / ExportDialog / constants） |
| `features/inspections/` | 巡检域组件（components/：PatrolQueueSidebar / GisLeafletMap / RightDetailPanel / GanttSchedulePanel / CreateTaskModal + types / adapters / lineGeometry / scheduleTime / useInspectionData） |
| `features/knowledge/` | 知识库域组件（KnowledgeTable / KnowledgeDetail / MicroGraph / CitationTimeline / RelatedAlerts / constants） |
| `features/voice/` | 语音数字人组件（DigitalHuman / LivingNebulaOrb / DigitalHumanLauncher / DigitalHumanOverlay / QuickAnswerBar） |
| `components/` | UI 组件（Layout / TopBar / KnowledgeForm / ui 小组件） |
| `hooks/` | 自定义 hooks（useEvents / useSSE / useClock / useAnalytics / useChat / useDeviceList / useVoice / useAuth） |
| `services/api.ts` | HTTP + SSE 客户端（直连后端，无 mock 分支） |
| `types/railway.ts` | TypeScript 类型定义 |
| `utils/format.ts` | 共享时间格式化（formatTime / formatIsoMinute / parseDt） |

### 2.2 依赖（package.json）

| 类别 | 包 | 版本 |
|------|-----|------|
| Framework | react / react-dom | 19.2.6 |
| Build | vite | 8.0.12 |
| Language | typescript | 6.0.2 |
| Router | react-router-dom | 7.18.0 |
| Styling | tailwindcss | 4.3.1 |
| Charts | echarts / echarts-for-react | 6.1.0 / 3.0.6 |
| Icons | lucide-react | 1.21.0 |
| Animation | motion | 12.43.0 |
| Maps | leaflet | 1.9.4 |
| Markdown | react-markdown | 10.1.0 |

### 2.3 路由

| 路径 | 组件 |
|------|------|
| `/login` | LoginPage（无 token 时全站重定向至此） |
| `/dashboard` | DashboardPage |
| `/alerts` | AlertsPage |
| `/inspections` | InspectionsPage |
| `/ai` | AIPage |
| `/knowledge` | KnowledgePage |

### 2.4 环境变量

| 变量 | 用途 | 默认值 |
|------|------|--------|
| `BACKEND_URL` | Vite proxy 目标 | `http://localhost:8000` |

> `VITE_USE_MOCK` 与 mock 体系已整体删除；纯前端演示统一用后端 `DEMO_MODE=true`。

### 2.5 视觉风格

| 项目 | 值 |
|------|-----|
| 页面背景 | `#f0f4f8`（浅蓝灰） |
| 面板/卡片 | `#FFFFFF` + border `#e2e8f0` |
| 顶部导航栏 | 白色 `bg-white` + border `#e2e8f0`（TopBar 横向 5 入口，激活态 `#0066ff`） |
| 主色 | `#0066ff`（纯蓝） |
| 成功/警告/危险 | `#059669` / `#d97706` / `#dc2626` |
| 主文字 | `#0f172a` |
| 次文字 | `#475569` |
| 弱文字 | `#64748b` |
| 字体 | Inter (body) + Syne (titles) + Noto Sans SC (中文) |
| 最小字号 | 10px（`text-[10px]`） |
| 圆角 | 8px（Panel/Card） |

---

## 三、API 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/` | 系统信息 |
| GET | `/health` | 健康检查（含 `mqtt_connected` 状态） |
| GET | `/api/events/recent` | 最近 50 条事件 |
| GET | `/api/stream` | SSE 实时数据流 |
| GET | `/api/inspections` | 全部巡检任务 |
| GET | `/api/inspections/scheduling` | Agent 智能调度建议 |
| GET | `/api/dispatch/tasks` | 调度队列（Inspection → DispatchTask 映射） |
| GET | `/api/dispatch/specs/{subject_id}` | 单元规格（装备重量/覆盖/巡检里程/利用率） |
| GET | `/api/dispatch/equipment` | 传感器装备列表 |
| GET | `/api/dispatch/schedule` | 排班时间线事件 |
| POST | `/api/dispatch/tasks` | 新建巡检任务（201） |
| PUT | `/api/dispatch/equipment/{id}` | 循环切换装备状态 |
| PUT | `/api/dispatch/schedule/{id}` | 更新排班时间窗 |
| POST | `/api/dispatch/schedule/replan` | 错峰重排排班 |
| POST | `/api/dispatch/suggestions/apply` | 由建议派发巡检任务（201） |
| GET | `/api/knowledge` | 知识库数据（含 `reference_count`） |
| GET | `/api/knowledge/search` | 语义搜索（向量优先 → 关键词降级） |
| GET | `/api/knowledge/stats` | 知识库统计 |
| GET | `/api/knowledge/{id}/neighbors` | 关联邻居 |
| GET | `/api/knowledge/{id}/citations` | 引用此条目的决策记录 |
| GET | `/api/knowledge/{id}/related-alerts` | 引用此条目的关联告警列表 |
| POST | `/api/knowledge` | 创建知识条目 |
| PUT | `/api/knowledge/{id}` | 更新知识条目 |
| DELETE | `/api/knowledge/{id}` | 删除知识条目 |
| POST | `/api/knowledge/upload` | 上传文档解析入库 |
| GET | `/api/analytics` | 数据分析聚合 |
| PUT | `/api/alerts/{alarm_id}/status` | 更新告警状态 |
| GET | `/api/alerts` | 告警列表（含 Agent 建议） |
| GET | `/api/alerts/{alarm_id}/decisions` | 决策历史时间线 |
| GET | `/api/alerts/{alarm_id}/similar-cases` | 相似历史案例 Top-3 |
| GET | `/api/alerts/{alarm_id}/cited-knowledge` | Agent 决策实际引用的知识条目 |
| POST | `/api/alerts/{alarm_id}/review` | 人工审批 |
| GET | `/api/agent/stats` | Agent 统计（含 `by_agent` 分组） |
| GET | `/api/agents` | Agent 注册表（4个Agent元信息） |
| GET | `/api/agents/metrics` | Agent 丰富指标（role_title / quick_action / metrics / count / status） |
| POST | `/api/admin/cleanup` | 数据保留清理 |
| GET | `/api/chat/roles` | AI 对话角色列表 |
| GET | `/api/chat/conversations` | 对话列表 |
| POST | `/api/chat/conversations` | 新建对话 |
| DELETE | `/api/chat/conversations/{id}` | 删除对话 |
| GET | `/api/chat/conversations/{id}/messages` | 获取对话消息 |
| POST | `/api/chat/conversations/{id}/messages` | 发送消息（限流 30/min） |
| POST | `/api/chat/export` | 对话汇总导出（限流 10/min） |
| POST | `/api/voice/chat` | 语音对话（限流 30/min，返回 text + audio_base64） |
| POST | `/api/voice/quick` | 语音快捷问答（限流 20/min，可选 `rail_section` / `task_id` 上下文注入，响应含 `detail_url`） |
| GET | `/api/voice/messages/{id}/audio` | 获取消息音频 |
| POST | `/api/auth/login` | 登录（返回 token/user/role，演示凭证 admire/admire） |
| POST | `/api/auth/logout` | 登出（Bearer token，清除内存会话） |
| GET | `/api/auth/me` | 当前会话信息（Bearer token，过期/无效 401） |

---

## 四、启动命令

```bash
# 一键启动（Demo 模式）
start-demo.bat

# 手动步骤
conda activate rail_ai
net start mosquitto                                    # MQTT Broker
cd backend && uvicorn main:app --reload --host 0.0.0.0 --port 8000
cd frontend && npm run dev

# 容器化（默认 DEMO_MODE=true）
docker-compose up --build
```

> 详细部署说明见 [DEPLOYMENT.md](./DEPLOYMENT.md)。

---

## 五、引用关系

本文档作为事实基准，被以下文档引用：

- [ARCHITECTURE.md](./ARCHITECTURE.md) — 整体架构
- [API.md](./API.md) — API 参考
- [DEPLOYMENT.md](./DEPLOYMENT.md) — 部署指南
