# 铁路轨道智能监测系统 — 功能演进计划

> 状态：规划中（2026-06-25）
>
> 本文档是功能演进的路线图，记录从 v2.7.3 到后续版本的功能规划。
>
> **代码实际状态**以 [CURRENT_STATE.md](../docs/CURRENT_STATE.md) 为准。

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

**已完成功能**（v2.7.3）：
- ✅ 实时监控大屏（Dashboard）
- ✅ 告警列表展示（Alerts）
- ✅ 巡检任务展示（只读）
- ✅ AI 对话分析（单条告警）
- ✅ 知识库展示（只读）
- ✅ SSE 实时推送
- ✅ 告警状态变更（确认/未确认）

**技术债**（待处理）：
- MQTT Broker 地址硬编码
- `/health` 不反映 MQTT 状态
- MQTT 入口不用 Pydantic 模型

详见 [CURRENT_STATE.md](../docs/CURRENT_STATE.md)

---

## 三、实施路线图

> 每个阶段采用 **前端先行** 策略：先用 mock 数据做 UI → 再补后端 API → 联调验证

---

### 阶段 1：数据分析可视化

**目标**：将监测数据转化为直观图表，让用户一眼看懂趋势。

> 📖 **详细图表方案**：详见 [archive/future/DATA-ANALYSIS-REQUIREMENTS.md](./archive/future/DATA-ANALYSIS-REQUIREMENTS.md)（15个分析模型、可视化参考模板）

**前端任务**（mock 数据先行）：
- [ ] Dashboard 新增图表区域
- [ ] 告警频率趋势图（折线图，按小时/天/周聚合）
- [ ] 异物类型分布图（环形图/柱状图）
- [ ] 告警等级占比图（饼图/堆叠图）
- [ ] Mock 数据：`mocks/static/analytics.json`

**后端任务**：
- [ ] 新增 API：`GET /api/analytics/trend` — 告警频率趋势
- [ ] 新增 API：`GET /api/analytics/distribution` — 异物类型分布
- [ ] 新增 API：`GET /api/analytics/level-stats` — 告警等级统计
- [ ] 数据库：复用现有 `detections` 表，前端聚合 or 后端聚合

**联调验证**：
- [ ] 前端切换 `VITE_USE_MOCK=false`，验证数据对接
- [ ] 图表数据与历史告警一致

**预估工作量**：前端 1-2 天，后端 0.5 天

**状态**：⏳ 待开始

---

### 阶段 2：告警管理深化

**目标**：支持告警处置流程，记录处置历史。

**前端任务**（mock 数据先行）：
- [ ] AlertsPage 新增批量操作栏（批量确认、批量忽略）
- [ ] 告警详情抽屉新增：处置表单（分配人员、添加备注）
- [ ] 告警详情抽屉新增：处置历史时间线
- [ ] 新增告警统计面板（处置时长分布、未确认积压量）
- [ ] Mock 数据扩展：`mocks/static/events.json` 增加处置字段

**后端任务**：
- [ ] 数据库扩展 `alert_overrides` 表：
  ```sql
  ALTER TABLE alert_overrides ADD COLUMN assignee TEXT;      -- 处置人员
  ALTER TABLE alert_overrides ADD COLUMN notes TEXT;         -- 处置备注（JSON 数组）
  ALTER TABLE alert_overrides ADD COLUMN resolved_at TEXT;   -- 处置时间
  ```
- [ ] 新增 API：`PUT /api/alerts/{alarm_id}/assign` — 分配人员
- [ ] 新增 API：`POST /api/alerts/{alarm_id}/notes` — 添加备注
- [ ] 新增 API：`PUT /api/alerts/batch` — 批量操作
- [ ] 修改 API：`GET /api/alerts` — 返回处置历史

**联调验证**：
- [ ] 批量操作后数据库正确更新
- [ ] 处置历史 SSE 实时同步到多端

**预估工作量**：前端 2-3 天，后端 2-3 天

**状态**：⏳ 待开始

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

**目标**：知识库支持增删改查，展示知识关联。

> 📖 **RAG技术方案**：详见 [archive/future/RAG-SELF-HOSTED-PLAN.md](./archive/future/RAG-SELF-HOSTED-PLAN.md)（自建RAG，数据本地化）

**前端任务**（mock 数据先行）：
- [ ] KnowledgePage 重构：左侧分类树 + 右侧列表
- [ ] 知识条目搜索 + 筛选
- [ ] 知识条目 CRUD 表单
- [ ] 知识条目详情：关联告警（"类似案例"）
- [ ] 知识关联可视化（树形结构 or 简单图谱）
- [ ] Mock 数据扩展：`mocks/static/knowledge.json`

**后端任务**：
- [ ] 数据库扩展 `knowledge_items` 表：
  ```sql
  ALTER TABLE knowledge_items ADD COLUMN related_items TEXT;  -- 关联知识 ID（JSON 数组）
  ALTER TABLE knowledge_items ADD COLUMN confidence REAL;     -- 可靠性评分
  ```
- [ ] 新增 API：`POST /api/knowledge` — 创建条目
- [ ] 新增 API：`PUT /api/knowledge/{id}` — 更新条目
- [ ] 新增 API：`DELETE /api/knowledge/{id}` — 删除条目
- [ ] 新增 API：`GET /api/knowledge/search?q=xxx` — 搜索

**联调验证**：
- [ ] 知识条目 CRUD 正确持久化
- [ ] 搜索功能返回正确结果

**预估工作量**：前端 3-4 天，后端 2-3 天

**状态**：⏳ 待开始

---

### 阶段 5：AI 与数据联动

**目标**：AI 能查询知识库、结合趋势分析，提供智能建议。

> 📖 **AI联动技术方案**：详见 [archive/future/RAG-SELF-HOSTED-PLAN.md](./archive/future/RAG-SELF-HOSTED-PLAN.md)（Prompt注入、可视化引用）

**前端任务**：
- [ ] AIPage 新增：AI 思考过程展示（调用了什么工具、看了什么数据）
- [ ] AIPage 新增：知识库引用列表（AI 分析时参考了哪些案例）
- [ ] AIPage 新增：规则触发开关（紧急告警自动分析）
- [ ] Dashboard 新增：AI 主动推送的预警卡片

**后端任务**：
- [ ] RAG 实现：AI 分析前从知识库检索相关条目
- [ ] Prompt 增强：将知识库条目 + 趋势数据注入 AI Prompt
- [ ] 新增 API：`POST /api/ai-analyze/enhanced` — 增强版 AI 分析
- [ ] 规则触发：紧急告警自动调 AI 分析并推送结果
- [ ] 新增 API：`GET /api/ai/suggestions` — 获取 AI 主动推送的建议

**联调验证**：
- [ ] AI 分析结果引用了知识库案例
- [ ] 紧急告警自动触发 AI 分析
- [ ] 思考过程正确展示

**预估工作量**：前端 3-4 天，后端 5-7 天

**状态**：⏳ 待开始

---

## 四、待讨论问题

> 以下问题需要在实施前确定。

### 4.1 数据分析可视化

- [ ] 图表展示位置：Dashboard 新增区域 or 独立页面？
- [ ] 时间粒度：小时/天/周/月，默认哪个？
- [ ] 数据范围：最近 7 天/30 天/全部？

### 4.2 告警管理

- [ ] 处置人员：从现有用户列表选择 or 手动输入？
- [ ] 处置流程：是否需要审批环节？
- [ ] 历史记录：处置历史如何展示？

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

| 版本 | 阶段 | 预计时间 | 状态 |
|------|------|---------|------|
| v2.7.3 | 当前版本 | 2026-06-25 | ✅ 已完成 |
| v2.8.0 | 阶段 1：数据分析可视化 | TBD | ⏳ 待开始 |
| v2.9.0 | 阶段 2：告警管理深化 | TBD | ⏳ 待开始 |
| v3.0.0 | 阶段 3：巡检任务 CRUD | TBD | ⏳ 待开始 |
| v3.1.0 | 阶段 4：知识库可视化 | TBD | ⏳ 待开始 |
| v3.2.0 | 阶段 5：AI 联动 | TBD | ⏳ 待开始 |

---

## 七、相关文档链接

| 文档 | 说明 |
|------|------|
| [CURRENT_STATE.md](../docs/CURRENT_STATE.md) | 代码实际状态（v2.7.3） |
| [API.md](../docs/API.md) | 后端 API 文档 |
| [ARCHITECTURE.md](../docs/ARCHITECTURE.md) | 系统架构文档 |
| [DATA-FLOW.md](../docs/DATA-FLOW.md) | 数据流文档 |
| [DEPLOYMENT.md](../docs/DEPLOYMENT.md) | 部署指南 |
| [DEVELOPMENT.md](../docs/DEVELOPMENT.md) | 开发指南 |
| [archive/future/DATA-ANALYSIS-REQUIREMENTS.md](../docs/archive/future/DATA-ANALYSIS-REQUIREMENTS.md) | 数据分析需求（远期规划） |

---

> 本文档为活文档，随项目演进持续更新。
