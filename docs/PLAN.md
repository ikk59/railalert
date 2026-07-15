# 铁路轨道智能监测系统 — 功能演进计划

> 状态：规划中（2026-06-25）
>
> 本文档是功能演进的路线图，记录从 v2.8.1 到后续版本的功能规划。
>
> **代码实际状态**以 [CURRENT_STATE.md](./CURRENT_STATE.md) 为准。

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

**已完成功能**（v2.9.0）：
- ✅ 实时监控大屏（Dashboard）
- ✅ 数据分析可视化（告警趋势/异物分布/等级占比）
- ✅ 告警列表展示（Alerts）
- ✅ 巡检任务展示（只读）
- ✅ AI 对话分析（单条告警）
- ✅ 知识库展示（只读）
- ✅ SSE 实时推送
- ✅ 告警状态变更（确认/未确认）
- ✅ 工作流瘦身（v2.8.0）
- ✅ AGENTS.md 精简（v2.8.1）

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

### 阶段 3：巡检任务 CRUD

**目标**：支持巡检任务的完整生命周期管理。

**前端任务**（mock 数据先行）：
- [ ] InspectionsPage 新增：新建任务按钮 + 表单
- [ ] InspectionsPage 新增：编辑任务功能
- [ ] InspectionsPage 新增：删除任务确认
- [ ] 任务状态流转 UI（待执行 → 执行中 → 已完成）
- [ ] 任务关联告警（选择关联的告警 ID）
- [ ] Mock 数据扩展：`mocks/static/inspections.json`

**后端任务**：
- [ ] 数据库扩展 `inspections` 表：
  ```sql
  ALTER TABLE inspections ADD COLUMN related_alarms TEXT;  -- 关联告警 ID（JSON 数组）
  ```
- [ ] 新增 API：`POST /api/inspections` — 创建任务
- [ ] 新增 API：`PUT /api/inspections/{id}` — 更新任务
- [ ] 新增 API：`DELETE /api/inspections/{id}` — 删除任务
- [ ] 修改 API：`GET /api/inspections` — 返回关联告警

**联调验证**：
- [ ] 创建任务后数据库正确写入
- [ ] 关联告警能正确查询

**预估工作量**：前端 2-3 天，后端 1-2 天

**状态**：⏳ 待开始

---

### 阶段 4：知识库可视化 + RAG 基础

**目标**：知识库支持增删改查，引入向量检索。

> 📖 **RAG技术方案**：详见 [archive/future/RAG-SELF-HOSTED-PLAN.md](./archive/future/RAG-SELF-HOSTED-PLAN.md)

**架构决策**：
- **向量数据库**：ChromaDB（纯Python，本地运行，零部署）
- **不用 LangChain**：手写 RAG，~150 行代码，完全可控
- **Embedding**：复用现有 DashScope API（`text-embedding-v3`）
- **新增依赖**：仅 `chromadb`

**前端任务**（mock 数据先行）：
- [ ] KnowledgePage 重构：左侧分类树 + 右侧列表
- [ ] 知识条目搜索 + 筛选
- [ ] 知识条目 CRUD 表单
- [ ] 知识条目详情：关联告警（"类似案例"）
- [ ] 知识关联可视化（树形结构 or 简单图谱）
- [ ] Mock 数据扩展：`mocks/static/knowledge.json`

**后端任务**：
- [ ] 安装 `chromadb`，创建 `backend/data/chroma_db/` 存储目录
- [ ] 数据库扩展 `knowledge_items` 表：
  ```sql
  ALTER TABLE knowledge_items ADD COLUMN embedding_id TEXT;   -- 关联 ChromaDB
  ALTER TABLE knowledge_items ADD COLUMN related_items TEXT;  -- 关联知识 ID（JSON 数组）
  ALTER TABLE knowledge_items ADD COLUMN confidence REAL;     -- 可靠性评分
  ```
- [ ] 实现知识条目切分 + Embedding + ChromaDB 存储
- [ ] 新增 API：`POST /api/knowledge` — 创建条目（自动向量化）
- [ ] 新增 API：`PUT /api/knowledge/{id}` — 更新条目
- [ ] 新增 API：`DELETE /api/knowledge/{id}` — 删除条目
- [ ] 新增 API：`GET /api/knowledge/search?q=xxx` — 向量搜索

**联调验证**：
- [ ] 知识条目 CRUD 正确持久化（SQLite + ChromaDB）
- [ ] 向量搜索返回相关知识切片
- [ ] 搜索功能返回正确结果

**预估工作量**：前端 3-4 天，后端 3-4 天

**状态**：⏳ 待开始

---

### 阶段 5：AI 与数据联动

**目标**：AI 能查询知识库、结合趋势分析，提供智能建议。

> 📖 **AI联动技术方案**：详见 [archive/future/RAG-SELF-HOSTED-PLAN.md](./archive/future/RAG-SELF-HOSTED-PLAN.md)

**架构决策**：
- **演进路径**：先做固定Pipeline（快速出效果） → 后升级Tool Calling（AI自主调用工具）
- **不用 LangChain/LangGraph**：DashScope 原生支持 function calling，手写 ~150 行
- **代码结构**：`domain/agent.py` + `domain/tools/`（knowledge.py / analytics.py / device.py）

**前端任务**：
- [ ] AIPage 新增：AI 思考过程展示（调用了什么工具、看了什么数据）
- [ ] AIPage 新增：知识库引用列表（AI 分析时参考了哪些案例）
- [ ] AIPage 新增：规则触发开关（紧急告警自动分析）
- [ ] Dashboard 新增：AI 主动推送的预警卡片

**后端任务**：
- [ ] **Phase A（固定Pipeline）**：
  - [ ] 修改 `AIAnalyzer.analyze()`：分析前自动检索知识库 + 趋势数据注入 Prompt
  - [ ] 新增 API：`POST /api/ai-analyze/enhanced` — 返回分析结果 + 引用知识
- [ ] **Phase B（Tool Calling）**：
  - [ ] 创建 `domain/agent.py`：手写 Agent 逻辑
  - [ ] 创建 `domain/tools/knowledge.py`：工具 — 查知识库
  - [ ] 创建 `domain/tools/analytics.py`：工具 — 查趋势数据
  - [ ] 创建 `domain/tools/device.py`：工具 — 查设备状态
  - [ ] 用 DashScope function calling 注册工具，AI 自主决定调用
- [ ] 规则触发：紧急告警自动调 AI 分析并推送结果
- [ ] 新增 API：`GET /api/ai/suggestions` — 获取 AI 主动推送的建议

**联调验证**：
- [ ] AI 分析结果引用了知识库案例
- [ ] Tool Calling 模式下 AI 能自主调用多个工具
- [ ] 紧急告警自动触发 AI 分析
- [ ] 思考过程正确展示

**预估工作量**：前端 3-4 天，后端 5-7 天

**状态**：⏳ 待开始

---

## 四、待讨论问题

> 以下问题需要在实施前确定。

### 4.1 数据分析可视化（已随阶段 1 完成解决）

- [x] 图表展示位置：Dashboard 内嵌
- [x] 时间粒度：4 小时桶
- [x] 数据范围：全部数据，取最近 12 个桶

### 4.2 告警管理（已随阶段 2 Agent 方案解决）

- [x] 处置人员：Agent 给建议，人工审批（无需独立用户系统）
- [x] 处置流程：Agent 建议 + 人工审批（无独立审批环节）
- [x] 历史记录：Agent 自动生成处置时间线

### 4.3 巡检任务

- [ ] 任务模板：是否需要预设模板（常规巡检、应急巡检等）？
- [ ] 任务分配：是否需要关联具体人员？
- [ ] 任务提醒：是否需要到期提醒？

### 4.4 知识库

- [ ] 展示形式：树形结构 or 图谱形式？
- [ ] 知识关联：如何定义"关联"？手动标记 or 自动推荐？
- [ ] 知识来源：是否需要从外部导入（PDF、Word 文档）？

### 4.5 AI 联动

- [ ] 触发条件：紧急告警自动分析，还是所有告警？
- [ ] 成本预算：每天最多调多少次 AI？
- [ ] 结果存储：AI 分析结果是否存入知识库？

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
| v3.2.0 | 阶段 3：巡检任务 CRUD | ⏳ 待开始 |
| v3.3.0 | 阶段 4：知识库 + RAG | ⏳ 待开始 |
| v3.4.0 | 阶段 5：AI 联动 | ⏳ 待开始 |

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

---

> 本文档为活文档，随项目演进持续更新。
