# 铁路轨道智能监测系统 — 功能演进计划

> 状态：规划中（2026-07-22 修订）
>
> 本文档是功能演进的路线图，记录从 v3.1.0 到后续版本的功能规划。
>
> **代码实际状态**以 [CURRENT_STATE.md](./CURRENT_STATE.md) 为准。
>
> ⚠️ 2026-07-16 重构：原阶段 3-5 方案已废弃，替换为以"AI 对话重构 + 知识库文档管理 + 摄像头监控"为核心的新方案。

---

## 一、项目愿景

从"被动监控"升级为"主动预警 + 智能辅助决策"系统：

1. **数据可视化**：将监测数据转化为直观的图表和趋势
2. **告警管理深化**：支持处置流程、人员分配、历史记录
3. **巡检任务管理**：完整的任务生命周期（创建→执行→完成）
4. **知识库可视化**：AI 外脑知识图谱，支持增删改查
5. **AI 联动**：AI 能查询知识库、结合趋势分析，提供智能建议

---

## 二、当前状态

**已完成功能**（v3.1.0）：
- ✅ 实时监控大屏（Dashboard + ECharts）
- ✅ 数据分析可视化（告警趋势/异物分布/等级占比）
- ✅ 告警管理 + Agent 驱动审批（规则引擎 + AI 分析 + 人工审批）
- ✅ 巡检任务展示（只读）
- ✅ AI 对话分析（单轮，绑定当前告警）
- ✅ 知识库展示（只读，4 分类）
- ✅ SSE 实时推送
- ✅ MQTT 数据接入
- ✅ SQLite 持久化（6 张表）

**技术债**（待处理）：
- MQTT Broker 地址硬编码
- `/health` 不反映 MQTT 状态
- MQTT 入口不用 Pydantic 模型

详见 [CURRENT_STATE.md](./CURRENT_STATE.md)

---

## 三、实施路线图

> 每个阶段采用 **前端先行** 策略：先用 mock 数据做 UI → 再补后端 API → 联调验证

---

### 阶段 1：数据分析可视化

**目标**：将监测数据转化为直观图表，让用户一眼看懂趋势。

> 📖 **详细图表方案**：详见 [archive/future/DATA-ANALYSIS-REQUIREMENTS.md](./archive/future/DATA-ANALYSIS-REQUIREMENTS.md)（15个分析模型、可视化参考模板）

**前端任务**（mock 数据先行）：
- [x] Dashboard 新增图表区域
- [x] 告警频率趋势图（折线图，按小时/天/周聚合）
- [x] 异物类型分布图（环形图/柱状图）
- [x] 告警等级占比图（饼图/堆叠图）
- [x] Mock 数据：`mocks/static/analytics.json`

**后端任务**：
- [x] 新增 API：`GET /api/analytics` — 数据分析聚合（趋势/分布/统计）
- [x] 数据库：复用现有 `detections` 表，后端聚合

**联调验证**：
- [x] 前端切换 `VITE_USE_MOCK=false`，验证数据对接
- [x] 图表数据与历史告警一致

**预估工作量**：前端 1-2 天，后端 0.5 天

**状态**：✅ 已完成 v2.9.0（2026-06-25）

**总结**：
- 前端使用 Recharts 实现 3 种图表（折线图/环形图/饼图），Dashboard 新增 KPI 卡片和图表区域
- 后端新增 `/api/analytics` 接口，复用现有 detections 表做 SQL 聚合
- 关键决策：数据聚合放在后端，前端只负责渲染

---

### 阶段 2：Agent 驱动告警管理

**目标**：引入 AI Agent 自动分析每条告警并给出处置建议，人工审批执行。人从"操作者"变为"审批者"。

**核心设计**：
- Agent 只建议，所有决策最终由人点击确认
- 规则引擎处理 30-40%（免费、毫秒级），AI 处理 60-70%（付费、秒级）
- UI 嵌入式（嵌入 AlertsPage），不设独立 Agent 页面
- 参考 PagerDuty / Datadog / BigPanda 的 AIOps 模式

**告警状态流转**：
```
新告警 → 规则引擎快速分流
  ├── 规则命中（~30-40%）→ 生成建议 → 待审批（pending_review）
  └── 规则未命中（~60-70%）→ AI 分析 → 生成建议 → 待审批（pending_review）

待审批 → 人工决策
  ├── 同意 Agent 建议 → approved
  ├── 推翻 Agent 建议 → overridden
  └── 忽略告警 → dismissed
```

**规则引擎 vs AI 分工**：
```
规则引擎（30-40%，免费）：
  ├── confidence < 0.2 → 建议忽略（误报可能性极高）
  ├── 同设备 5 分钟内重复告警 → 建议合并（去重）
  └── 一般告警 + confidence > 0.95 → 建议确认

AI 分析（60-70%，付费）：
  └── 综合上下文分析，返回结构化建议 JSON
```

**前端任务**（mock 数据先行）：
- [x] AlertsPage 顶部新增 Agent 状态栏（今日分析数 / 待审批数 / 规则/AI 比例）
- [x] 告警列表新增 Agent 建议列（建议确认/忽略/升级 + 置信度进度条）
- [x] 筛选标签新增：待审批 / 已同意 / 已驳回 / 已忽略
- [x] 告警详情抽屉新增：Agent 分析卡片（来源、建议、置信度、理由）
- [x] 告警详情抽屉新增：审批操作区（同意 / 驳回 / 覆写 + 备注）
- [x] Dashboard 新增 Agent 统计栏（今日分析 / 待审批 / AI 占比 / 平均置信度）
- [x] Mock 数据扩展：`mocks/static/events.json` 增加 Agent 决策字段 + `agent-stats.json`

**后端任务**：
- [x] 数据库扩展 `alert_overrides` 表（新增 decided_by / agent_action / agent_confidence / agent_reasoning / agent_source / notes / resolved_at）
- [x] 新建 `agent_decisions` 表（审计轨迹）
- [x] 新建 `domain/agent.py`：Agent 引擎（规则分流 + AI 结构化分析）
- [x] 新建 `storage/decision_repository.py`：agent_decisions 表 CRUD
- [x] 改造 `on_mqtt_message()`：接入 Agent 分析（异步）
- [x] 新增 API：`GET /api/alerts` — 告警列表（含 Agent 建议，支持 status 过滤）
- [x] 新增 API：`GET /api/alerts/{alarm_id}/decisions` — 决策历史时间线
- [x] 新增 API：`POST /api/alerts/{alarm_id}/review` — 人工审批
- [x] 新增 API：`GET /api/agent/stats` — Agent 统计

**联调验证**：
- [x] 新告警到达后 Agent 自动分析并生成建议
- [x] 人工审批后数据库正确更新（alert_overrides + agent_decisions）
- [x] Agent 建议通过 SSE 实时同步到前端
- [x] 前端 Agent 状态栏数据与后端一致

**预估工作量**：前端 2-3 天，后端 3-4 天

**状态**：✅ 已完成 v3.1.0（2026-07-16）

**总结**：
- 后端新增 `domain/agent.py` Agent 引擎，规则引擎处理 30-40%（低置信度忽略、高置信度确认），AI 分析 60-70%（结构化 JSON 输出）
- 扩展 `alert_overrides` 表 7 个字段，新建 `agent_decisions` 审计轨迹表
- 改造 `on_mqtt_message()` 异步接入 Agent 分析，通过 SSE 实时广播
- 前端 AlertsPage 全面改造：Agent 状态栏、建议列、审批筛选、Agent 分析卡片、审批操作区
- Dashboard 新增 Agent 统计栏
- 关键决策：Agent 只建议不执行，所有决策需人工审批

---

### 阶段 3：AI 智能对话重构（v3.2.0）

**目标**：将 AI 分析页从"单轮告警分析"重构为"多角色智能对话系统"，支持多轮对话历史、角色切换、图片上传（DashScope VL 视觉分析）、Tool Calling（自主搜索知识库/趋势/设备状态）。

**核心设计**：
- **三个角色**：安全分析专家 / 设备维修工程师 / 调度指挥官，各有独立系统提示词
- **多会话**：支持创建多个对话，豆包式体验，历史持久化到 SQLite
- **图片理解**：用户上传铁路图片 → `qwen-vl-max` 分析异物类型、位置、风险
- **Tool Calling**：AI 自主决定调用 `search_knowledge` / `get_trend_data` / `get_device_status`
- **导出报告**：选择对话 → AI 汇总生成结构化分析报告 → 下载 .md

**前端任务**：
- [x] AIPage 完全重写：左侧对话历史（角色徽章 + 创建/更新时间），右侧聊天区
- [x] 聊天区支持图片预览 + 知识引用卡片 + Tool Call 折叠面板
- [x] 底部输入栏增加图片上传按钮
- [x] 新增 `hooks/useChat.ts`：管理对话列表、消息、角色切换
- [x] 导出弹窗：勾选对话 → AI 汇总 → 预览 → 下载 .md

**后端任务**：
- [x] 新增 `domain/roles.py`：3 个角色的系统提示词
- [x] 新增 `domain/chat_engine.py`：多轮对话 + VL + Tool Calling
- [x] 新增 `domain/vision.py`：DashScope VL（`qwen-vl-max`）封装
- [x] 新增 `domain/tool_executor.py`：工具分发器
- [x] 新增 DB 表：`conversations` + `messages`
- [x] 新增 API：`/api/chat/roles` / `/api/chat/conversations` / `/api/chat/conversations/{id}/messages` / `/api/chat/export` / `/api/vision/analyze`

**预估工作量**：4-5 天

**状态**：✅ 已完成 v3.2.0（2026-07-16）

**总结**：
- 后端新增 `domain/chat_engine.py` 多轮对话引擎，支持 Tool Calling（search_knowledge / get_trend_data / get_device_status）和 DashScope VL 图片分析
- 新增 `conversations` + `messages` 两张表，对话历史 SQLite 持久化
- 前端 AIPage 完全重写为豆包式体验：左侧对话列表（全量加载、角色徽章、创建/更新时间），右侧聊天区（图片上传、知识引用、工具调用展示）
- 新增对话汇总导出功能：选择对话 → AI 生成结构化分析报告 → 下载 .md
- 关键决策：对话列表不按角色过滤，点击对话自动同步角色；chat API 不走 mock 模式

---

### 阶段 3.5：竞赛改造 — 让 Agent 成为核心（v3.3.0）

> 📖 **问题分析与竞赛策略**：详见 [COMPETITION-ANALYSIS.md](./COMPETITION-ANALYSIS.md)

**目标**：从"功能堆叠"转向"Agent 原生化"，使 AI 从检测链路的装饰品变成发动机。

**核心原则**：视频里讲好一个故事，比堆功能重要 10 倍。

**前置任务（Bug 修复 + 配置化）**：
- [x] 修复 `get_trend_data` 运行时 Bug（`tool_executor.py:67`，`compute_analytics` 不存在）
- [x] MQTT Broker IP 改为环境变量可配置（`mqtt_client.py:9-11`）
- [x] MQTT 入口增加 Pydantic 校验（`main.py:65-84`）
- [x] `/health` 增加 MQTT 连接状态字段

**P0：基础设施**
- [x] Demo Mode：后端模拟数据生成器，启动即有数据流（10 台设备，跳过 AI 分析）
- [x] docker-compose 一键启动全部服务
- [x] `/api/analytics` 补全前端所需字段（topDevices / environment / trends + summary 扩展）
- [x] `useAnalytics` 真实 API 模式添加 8 秒轮询
- [x] 告警频率趋势图：数据不足时回填模拟历史点
- [x] 前端 `.env`：`VITE_USE_MOCK=false` 走真实 API

**P1：Agent 核心增强**

> 调整顺序：先做 RAG 基础设施，让 `search_knowledge` 从关键词匹配升级为真正的语义搜索，
> 再接入 Agent 工具调用，这样 Agent 调工具时拿到的是有真实相关性的结果。

- [ ] **RAG 基础设施**（原 P2 提前）
  - [ ] `domain/knowledge/chunker.py`：文本切分（按段落/固定长度 300-500 字，重叠 50 字）
  - [ ] `domain/knowledge/embedding.py`：DashScope `text-embedding-v3` 封装
  - [ ] `domain/knowledge/vector_store.py`：ChromaDB 存取（collection: `railway_knowledge`）
  - [ ] 启动时自动索引现有 `knowledge_items` 表数据
  - [ ] 改造 `tool_executor._search_knowledge()`：优先走向量搜索，降级关键词匹配
  - 📖 技术方案详见 [archive/future/RAG-SELF-HOSTED-PLAN.md](./archive/future/RAG-SELF-HOSTED-PLAN.md)

- [ ] **Agent 自主工具调用**
  - [ ] `domain/agent.py` 加入工具调用循环（复用 `TOOLS_DEFINITION` + `tool_executor`）
  - [ ] 工具策略：`get_device_status` 总是调用，`get_trend_data` / `search_knowledge` 按需
  - [ ] `AgentDecision` 新增 `tool_calls` 字段
  - [ ] `agent_decisions` 表加 `tool_calls TEXT`（JSON）列

- [ ] **推理链可视化**
  - [ ] AI 提示词改为返回 `reasoning_steps: [{title, content}]` 结构化格式
  - [ ] `AgentDecision` 新增 `reasoning_steps` 字段
  - [ ] 前端 AlertsPage Agent 卡片重构：步骤时间线 + 工具调用折叠面板 + 引用知识

- [ ] **多步推理能力**（前 3 项组合的自然结果）
  - 规则初筛 → AI 感知 → 工具收集上下文 → AI 综合判断 → 输出推理链 + 决策

**P2：知识库文档管理**（原阶段 4，RAG 完成后再做上传/CRUD）
- [ ] KnowledgePage 增加"文档管理"标签页 + 上传区域
- [ ] 文档上传 → 自动切块 → Embedding → 入库
- [ ] 知识条目 CRUD + 删除（同步删 ChromaDB 向量）
- [ ] 向量搜索模式切换 UI

**P3：视觉与演示**
- [ ] 摄像头画面接入前端（预录视频模式）
- [ ] YOLO 检测演示画面

**预估工作量**：2-3 周

**状态**：⏳ P0 完成，P1 执行中（RAG 先行）

---

### 阶段 4：知识库文档管理 + RAG（v3.2.5）

**目标**：知识库从"只读展示"升级为"文档上传 + 自动切块 + 向量搜索 + CRUD"，为 AI 对话提供 RAG 知识源。

> 📖 **RAG技术方案**：详见 [archive/future/RAG-SELF-HOSTED-PLAN.md](./archive/future/RAG-SELF-HOSTED-PLAN.md)

**架构决策**：
- **向量数据库**：ChromaDB（纯Python，本地运行，零部署）
- **Embedding**：复用现有 DashScope API（`text-embedding-v3`）
- **不用 LangChain**：手写 RAG，~150 行代码，完全可控
- **文档格式**：先支持 TXT，后续扩展 PDF/Word
- **新增依赖**：`chromadb` + `python-multipart`

**前端任务**：
- [ ] KnowledgePage 大改：增加"文档管理"标签页 + 上传区域
- [ ] 向量搜索模式切换（文本搜索 ↔ 语义搜索）
- [ ] 知识条目 CRUD 表单 + 删除功能
- [ ] 搜索结果展示相似度分数 + 来源标签

**后端任务**：
- [ ] 新增 `domain/knowledge/chunker.py`：文本切片（500-1000 字，200 字重叠）
- [ ] 新增 `domain/knowledge/embedding.py`：DashScope text-embedding-v3 封装
- [ ] 新增 `domain/knowledge/vector_store.py`：ChromaDB 封装
- [ ] 新增 `storage/document_repository.py`：文档 CRUD
- [ ] 改造 `storage/knowledge_repository.py`：save 时自动 embed + 同步 ChromaDB
- [ ] 新增 DB 表：`documents`；`knowledge_items` 加 `embedding_id` + `content_text` 列
- [ ] 新增 API：`/api/knowledge/upload` / `/api/knowledge/documents` / `/api/knowledge/search` + CRUD

**预估工作量**：4 天

**状态**：⏳ 待开始

---

### 阶段 5：巡检任务 + 摄像头监控（v3.4.0）

**目标**：巡检页从"只读任务列表"升级为"摄像头实时监控 + 任务管理"，支持预录视频和 RTSP 摄像头双模式。

**视频流方案**：
- **预录视频模式**：FastAPI 文件服务 + Range 头 + `<video>` 循环播放（比赛演示用）
- **RTSP 摄像头模式**：ffmpeg 转 MJPEG/WebSocket（真实部署用，需系统安装 ffmpeg）

**前端任务**：
- [ ] InspectionsPage 重构：上半区摄像头网格（2x2），下半区任务看板
- [ ] 新增 `components/CameraFeed.tsx`：单摄像头组件，支持 file/rtsp 切换
- [ ] 摄像头状态指示器（LIVE/REC/离线）

**后端任务**：
- [ ] 新增 `domain/camera_manager.py`：摄像头/视频源管理
- [ ] 新增 DB 表：`cameras`
- [ ] 新增 API：`/api/cameras` / `/api/cameras/{id}/stream` / `/api/cameras/{id}/snapshot`

**预估工作量**：2-3 天

**状态**：⏳ 待开始

---

## 四、已决策 & 待讨论

### 4.1 数据分析可视化（已随阶段 1 完成解决）

- [x] 图表展示位置：Dashboard 内嵌
- [x] 时间粒度：4 小时桶
- [x] 数据范围：全部数据，取最近 12 个桶

### 4.2 告警管理（已随阶段 2 Agent 方案解决）

- [x] 处置人员：Agent 给建议，人工审批（无需独立用户系统）
- [x] 处置流程：Agent 建议 + 人工审批（无独立审批环节）
- [x] 历史记录：Agent 自动生成处置时间线

### 4.3 AI 对话（阶段 3 方案已确定）

- [x] 角色系统：3 个角色（安全分析专家 / 设备维修工程师 / 调度指挥官）
- [x] 对话历史：SQLite 持久化，支持多会话
- [x] 视觉分析：DashScope `qwen-vl-max`（同一 API key，无需 GPU）
- [x] Tool Calling：AI 自主调用 search_knowledge / get_trend_data / get_device_status
- [ ] 待定：对话结果是否自动存入知识库？

### 4.4 知识库（阶段 4 方案已确定）

- [x] 文档格式：先 TXT，后续扩展 PDF/Word
- [x] 切块策略：500-1000 字/块，200 字重叠
- [x] Embedding：DashScope `text-embedding-v3`（复用现有 API key）
- [x] 向量数据库：ChromaDB（本地持久化）
- [ ] 待定：知识条目是否支持关联（"类似案例"推荐）？

### 4.5 巡检监控（阶段 5 方案已确定）

- [x] 视频源：预录视频 + RTSP 摄像头双模式，可切换
- [x] 预录视频：FastAPI 文件服务 + `<video>` 标签
- [x] RTSP：ffmpeg 转 MJPEG（需系统安装 ffmpeg）
- [x] 巡检任务 CRUD 已取消（比赛展示价值低，摄像头监控取代）
- [ ] 待定：摄像头数量？演示时几个画面？

---

## 五、文档维护策略

### 5.1 文档结构

```
docs/
├── PLAN.md                    # 本文档（功能演进计划）
├── CURRENT_STATE.md           # 代码实际状态（事实基准）
├── API.md                     # API 文档
├── ARCHITECTURE.md            # 架构文档
├── DATA-FLOW.md               # 数据流文档
├── DEPLOYMENT.md              # 部署文档
├── DEVELOPMENT.md             # 开发指南
├── LEARN.md                   # 知识点
└── archive/                   # 归档文档
    └── future/                # 远期规划
        ├── DATA-ANALYSIS-REQUIREMENTS.md
        └── RAG-SELF-HOSTED-PLAN.md
```

### 5.2 维护规则

| 文档 | 更新时机 | 负责人 |
|------|---------|--------|
| `PLAN.md` | 每完成一个阶段，更新状态 + 简短总结 | Agent |
| `CURRENT_STATE.md` | 每次代码变更后 | Agent |
| `API.md` | 新增/修改 API 时 | Agent |
| `ARCHITECTURE.md` | 架构变更时 | Agent |

### 5.3 阶段总结规则

每个阶段完成后，在 `PLAN.md` 中：
1. 将状态改为 `✅ 已完成 vX.X.X（完成日期）`
2. 添加简短总结（2-3 行），记录关键决策和实现细节
3. 详细技术细节靠 git tag message + git log（不重复记录）

**示例**：
```markdown
**状态**：✅ 已完成 v2.8.0（2026-06-30）

**总结**：
- 前端使用 Recharts 实现 3 种图表，Dashboard 新增图表区域
- 后端新增 `/api/analytics/*` 3 个接口，复用现有 detections 表
- 关键决策：数据聚合放在前端，减少后端压力
```

### 5.4 链接策略

- 所有文档中的"代码现状"统一指向 `CURRENT_STATE.md`
- 所有 API 变更同步更新 `API.md`
- 每个阶段完成后，在 `PLAN.md` 中标记 `[x]` 并记录版本号

---

## 六、版本规划

| 版本 | 阶段 | 状态 |
|------|------|------|
| v2.7.5 | 基础功能完成 | ✅ 已完成 |
| v2.8.0 | 工作流瘦身 | ✅ 已完成 |
| v2.8.1 | AGENTS.md 精简 | ✅ 已完成 |
| v2.8.2 | 文档更新（RAG/Agent 技术方案确定） | ✅ 已完成 |
| v2.9.0 | 阶段 1：数据分析可视化 | ✅ 已完成 |
| v2.9.1 | mock数据流动效果 + 一键启动脚本 | ✅ 已完成 |
| v3.0.0 | 看板升级 - ECharts + 新布局 | ✅ 已完成 |
| v3.0.1 | 添加归档文档和 PowerShell 启动脚本 | ✅ 已完成 |
| v3.1.0 | 阶段 2：Agent 驱动告警管理 | ✅ 已完成 |
| v3.2.0 | 阶段 3：AI 智能对话重构（角色 + VL + Tool Calling） | ✅ 已完成 |
| v3.3.0 | 阶段 3.5：竞赛改造（P0 完成，P1 RAG+Agent 执行中） | 🔄 进行中 |
| v3.2.5 | 阶段 4：知识库文档管理 + RAG | ⏳ 待开始 |
| v3.4.0 | 阶段 5：巡检任务 + 摄像头监控 | ⏳ 待开始 |

---

## 七、相关文档链接

| 文档 | 说明 |
|------|------|
| [CURRENT_STATE.md](./CURRENT_STATE.md) | 代码实际状态 |
| [API.md](./API.md) | 后端 API 文档 |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | 系统架构文档 |
| [DATA-FLOW.md](./DATA-FLOW.md) | 数据流文档 |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | 部署指南 |
| [DEVELOPMENT.md](./DEVELOPMENT.md) | 开发指南 |
| [archive/future/DATA-ANALYSIS-REQUIREMENTS.md](./archive/future/DATA-ANALYSIS-REQUIREMENTS.md) | 数据分析需求 |
| [archive/future/RAG-SELF-HOSTED-PLAN.md](./archive/future/RAG-SELF-HOSTED-PLAN.md) | RAG 技术方案 |
| [COMPETITION-ANALYSIS.md](./COMPETITION-ANALYSIS.md) | 竞赛问题分析与改造策略 |

---

> 本文档为活文档，随项目演进持续更新。
