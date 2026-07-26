# v4.1.0 多Agent协同决策系统升级计划

> 目标：从"单Agent全包"升级为"多智能体协同决策系统"，突出自主感知、自主分析、自主调用工具、自主决策能力
>
> 周期：~1 周 | 起始：2026-07-26 | 目标：竞赛提交前完成
>
> 代码现状基准：[CURRENT_STATE.md](./CURRENT_STATE.md)（v4.0.0）

---

## 一、架构总览

### 1.1 新架构：4 Agent 流水线

```
告警到达
    │
    ▼
┌─────────────────────────────────────────────────────────┐
│              Agent Orchestrator（编排器）                  │
│                                                         │
│  ① 感知Agent    ② 知识Agent    ③ 风险Agent    ④ 决策Agent │
│   (规则/工具)    (工具调用)      (LLM)          (LLM)     │
│   数据校验       知识检索        风险评估       方案生成    │
│   置信度评分     规范/案例匹配   多因素分析     处置建议    │
│   环境检测       设备档案查询    趋势对比      巡检建议    │
│                                                         │
│   ~0ms          ~300ms         ~1-2s          ~1-2s     │
└─────────────────────────────────────────────────────────┘
    │
    ▼
聚合决策 → 持久化 → SSE广播 → 前端展示
```

### 1.2 角色体系（竞赛叙事）

```
自主智能体（自动运行，无需人干预）
├── 感知Agent (perception) — 数据校验、置信度评分、环境异常检测
├── 知识Agent (knowledge)  — RAG检索规范/案例/设备档案
├── 风险Agent (risk)       — 多维度风险评估
└── 决策Agent (decision)   — 处置方案 + 巡检调度建议

咨询专家（人工按需调用，AI页面Chat）
├── 安全分析专家 (safety_expert)   — 风险分析、法规解读
├── 设备维修工程师 (maintenance_eng) — 故障诊断、维修方案
└── 调度指挥官 (dispatch_cmd)      — 资源协调、应急响应
```

### 1.3 关键设计决策

| 决策 | 说明 |
|------|------|
| 感知/知识Agent 不调LLM | 纯规则+工具，毫秒级完成，节省 token 成本 |
| 风险/决策Agent 各1次LLM | 每条告警最多2次LLM调用，成本可控 |
| 规则引擎保留 | 明确场景（极低置信度/极高一般告警）短路跳过全部Agent |
| 中间SSE广播 | 每个Agent完成后广播进度，前端实时展示流水线状态 |
| Chat保留 | AI页面 = Agent编排概览 + 专家咨询区（Chat不动） |
| 巡检页叙事重定位 | 调度建议改标为"决策Agent输出"，算法不变 |

---

## 二、Phase 1：后端多Agent框架（Day 1-2）

### 2.1 任务清单

- [x] 1.1 新建 `backend/domain/orchestrator.py`
  - `AGENT_REGISTRY`：4个Agent定义（id/name/icon/color/prompt/tools/max_iterations）
  - `SpecialistAgent` 类：封装单Agent的LLM调用/工具调用逻辑
  - `AgentOrchestrator` 类：编排4个Agent按序执行，收集子决策，聚合最终结果
  - `SubDecision` 数据类：每个Agent的输出（agent_id, agent_name, output, tool_calls, timestamp, duration_ms）
- [x] 1.2 更新 `backend/domain/agent.py`
  - `AgentDecision` 新增 `sub_decisions: List[Dict]` 字段
  - `reasoning_steps` 每个step新增 `agent_id`、`agent_name` 字段
  - `analyze()` 改为调用 `orchestrator.run(data)`（规则短路路径不变）
- [x] 1.3 DB迁移
  - `agent_decisions` 表新增 `agent_id TEXT` 列（编排器ID）
  - `agent_decisions` 表新增 `sub_decisions TEXT`（JSON，4个子决策）
  - `db.py` 新增迁移函数 `_migrate_agent_decisions_v2()`
- [x] 1.4 更新 `backend/storage/decision_repository.py`
  - `save()` 接受 `agent_id`、`sub_decisions` 参数
- [x] 1.5 更新 `backend/db.py`
  - `save_agent_decision()` 写入新字段
  - `get_agent_stats()` 扩展：新增 `by_agent` 分组统计

### 2.2 文件变更表

| 操作 | 文件 | 说明 |
|------|------|------|
| 新建 | `backend/domain/orchestrator.py` | ✅ 核心：编排器 + 4个Agent定义 |
| 修改 | `backend/domain/agent.py` | ✅ AgentDecision增强 + analyze()路由 |
| 修改 | `backend/db.py` | ✅ 迁移 + save/stats扩展 |
| 修改 | `backend/storage/decision_repository.py` | ✅ save()参数扩展 |

### 2.3 验收标准

- [x] Demo模式启动后，告警经过4个Agent依次处理
- [x] `agent_decisions` 表包含 `sub_decisions` JSON（4个子决策）
- [x] `reasoning_steps` 每步带 `agent_id`
- [x] 规则短路路径仍正常工作（低置信度直接ignore）
- [x] `pytest tests/test_agent.py -v` 通过（32/32）

---

## 三、Phase 2：管线贯通（Day 2-3）

### 3.1 任务清单

- [x] 2.1 更新 `backend/main.py`
  - `_process_agent_analysis()` 改用 `AgentOrchestrator`
  - 每个Agent完成后广播中间事件（`agent_pipeline_progress` 字段）
  - `lifespan()` 初始化 Orchestrator（替代原 AgentEngine 单例）
- [x] 2.2 更新 `backend/routers/alerts.py`
  - `GET /api/agent/stats` 返回 `by_agent` 分组
- [x] 2.3 新建 `backend/routers/agents.py`
  - `GET /api/agents` — 返回Agent注册表（4个Agent的元信息）
  - 注册到 `main.py` 的 router includes
- [x] 2.4 更新 `backend/domain/inspection_scheduling.py`
  - 调度建议输出新增 `agent_source: "decision_agent"` 字段（叙事标记）

### 3.2 文件变更表

| 操作 | 文件 | 说明 |
|------|------|------|
| 修改 | `backend/main.py` | 编排器接入 + 中间广播 + lifespan |
| 修改 | `backend/domain/agent.py` | `analyze()` 加 `on_progress` 参数 |
| 新建 | `backend/routers/agents.py` | Agent注册表API |
| 修改 | `backend/domain/inspection_scheduling.py` | 叙事标记 |

### 3.3 验收标准

- [x] SSE流中可观察到 `agent_pipeline_progress` 中间事件
- [x] `GET /api/agents` 返回4个Agent定义
- [x] `GET /api/agent/stats` 包含 `by_agent` 字段
- [x] `pytest tests/test_api.py -v` 通过（27 passed）

---

## 四、Phase 3：前端多Agent可视化（Day 3-4）

### 4.1 任务清单

- [x] 3.1 更新 `frontend/src/types/railway.ts`
  - 新增：`AgentInfo`、`SubDecision` 接口
  - 增强：`ReasoningStep` 加 `agent_id?`/`agent_name?`
  - 增强：`RailwayEvent` 加 `sub_decisions?`、`agent_pipeline_progress?`
  - 增强：`AgentStats` 加 `by_agent?`
- [x] 3.2 更新 `frontend/src/services/api.ts`
  - 新增 `getAgents()` → `GET /api/agents`
- [x] 3.3 新建 `frontend/src/features/agents/AgentPipelineTimeline.tsx`
  - 核心组件：4个Agent横向时间线（图标+名称+状态+耗时）
  - 每个Agent可展开查看详细输出
  - 支持实时进度（SSE中间事件驱动）
- [x] 3.4 新建 `frontend/src/features/agents/AgentStatusBar.tsx`
  - 替代原 `features/alerts/AgentStatusBar.tsx`
  - 展示4个Agent各自的处理次数（替代"规则N/AI N"）
- [x] 3.5 更新 `frontend/src/features/alerts/AlertDetail.tsx`
  - Agent分析区块：用 `AgentPipelineTimeline` 替代扁平推理链
  - 工具调用按Agent分组展示
- [x] 3.6 更新 `frontend/src/features/alerts/DecisionTimeline.tsx`
  - 每条记录前显示Agent图标
- [x] 3.7 更新 `frontend/src/hooks/useSSE.ts`
  - 识别 `agent_pipeline_progress` 中间事件，暴露 pipeline 状态

### 4.2 文件变更表

| 操作 | 文件 | 说明 |
|------|------|------|
| 修改 | `frontend/src/types/railway.ts` | 类型增强 |
| 修改 | `frontend/src/services/api.ts` | 新增getAgents |
| 新建 | `frontend/src/features/agents/AgentPipelineTimeline.tsx` | 核心可视化 |
| 新建 | `frontend/src/features/agents/AgentStatusBar.tsx` | 多Agent状态条 |
| 修改 | `frontend/src/features/alerts/AlertDetail.tsx` | 接入Pipeline |
| 修改 | `frontend/src/features/alerts/DecisionTimeline.tsx` | Agent标识 |
| 修改 | `frontend/src/hooks/useSSE.ts` | 中间事件处理 |
| 已有 | `frontend/src/features/agents/constants.tsx` | Agent元信息（Phase 0已创建） |

### 4.3 验收标准

- [x] AlertsPage 详情面板展示4-Agent流水线时间线
- [x] AgentStatusBar 显示4个Agent各自统计
- [x] `npm run lint` 通过
- [x] `npx tsc -b` 通过

---

## 五、Phase 4：功能增量（Day 4-5）

> 在深色 SCADA 主题上完成功能增量，主题切换推迟到 Phase 4.5

### 5.1 任务清单

- [x] 4.1 页面重命名 + 叙事更新
  - SideNav：实时监控→智能驾驶舱 / 告警管理→智能事件中心 / AI分析→智能体协同中心 / 知识库→铁路知识大脑
  - TopBar：副标题更新为 `MULTI-AGENT · RAILWAY · INTELLIGENT · MONITORING · v4.1`
  - 各页面 PageHeader code + title 更新
  - InspectionsPage 调度面板标题改为"决策Agent · 巡检调度建议"，建议卡片增加"决策Agent"标识

- [x] 4.2 新建 `frontend/src/components/ui/RailwayMap.tsx`
  - ECharts 铁路线路简化示意图（横向双线：上行线/下行线）
  - 5个区段节点（K100~K104），按告警等级着色（红/黄/绿）
  - 节点旁标注设备数量，点击区段 → 跳转Alerts页
  - 明亮主题适配（`#f0f4f8` 背景、`#0066ff` 高亮）
  - 最终部署于 InspectionsPage（巡检任务管理）

- [x] 4.3 DashboardPage 升级
  - 标题改为"铁路智能体驾驶舱"
  - 中间区域（col-span-6）：实时告警流 + 环境参数趋势
  - 实时告警流每行增加Agent处理状态图标

- [x] 4.4 AIPage 增加Agent编排概览
  - PageHeader 标题改为"智能体协同中心"
  - 顶部可折叠面板（默认展开）：4个Agent卡片（icon + 状态 + 今日次数）
  - 最近协作记录（最新3条告警的处理摘要）
  - Chat区域保持不变

- [x] 4.5 知识库分类差异化
  - 丰富种子数据：cases 新增 `cause/process/result`，regulations 新增 `scope/articles`，devices 新增 `specs/maintenance_log`，repairs 新增 `timeline`
  - 更新 TypeScript 类型定义（`types/railway.ts`）
  - KnowledgeDetail 各分类专属展示布局：
    - cases: 三栏式事件还原（起因→经过→结果）+ 检测指标
    - regulations: 文档概览 + 适用范围 + 条款列表
    - devices: 技术参数表 + 维护时间线
    - repairs: 处置时间线（发现→响应→处置→完成）
  - KnowledgeForm 支持结构化字段填写，上传文档保持自由文本
  - 演示文档已备（桌面/知识库测试文档，6个文件覆盖4分类），上传后永久保存不受数据清理影响

### 5.2 文件变更表

| 操作 | 文件 | 说明 |
|------|------|------|
| 修改 | `frontend/src/components/SideNav.tsx` | ✅ 导航标签重命名 |
| 修改 | `frontend/src/components/TopBar.tsx` | ✅ 副标题 |
| 修改 | 各页面 PageHeader | ✅ 标题更新 |
| 修改 | `frontend/src/pages/DashboardPage.tsx` | ✅ 驾驶舱升级（RailwayMap 后移至 Phase 4.5 迁出） |
| 新建 | `frontend/src/components/ui/RailwayMap.tsx` | ✅ 铁路示意图（最终部署于 InspectionsPage） |
| 修改 | `frontend/src/pages/AIPage.tsx` | ✅ 编排概览面板 |
| 修改 | `frontend/src/pages/InspectionsPage.tsx` | ✅ 叙事更新 + RailwayMap |
| 修改 | `frontend/src/types/railway.ts` | ✅ 知识条目新增可选字段 |
| 修改 | `backend/data/seed/knowledge.json` | ✅ 丰富种子数据 |
| 修改 | `frontend/src/features/knowledge/KnowledgeDetail.tsx` | ✅ 分类专属展示 |
| 修改 | `frontend/src/components/KnowledgeForm.tsx` | ✅ 结构化字段表单 |

### 5.3 验收标准

- [x] 所有页面标题/导航已更新
- [x] Dashboard 展示铁路示意图 + 告警流Agent图标
- [x] AI页面顶部有Agent编排概览
- [x] 知识库4个分类各有专属展示布局
- [x] `npm run lint` + `npx tsc -b` 通过
- [x] `pytest tests/ -v` 通过

---

## 六、Phase 4.5：明亮主题迁移 + 字体清晰度（Day 5-6）

> 在 Phase 4 功能增量完成后，将整体视觉从深色 SCADA 迁移到半亮混合主题（方案C）
> ✅ 已完成 2026-07-26

### 6.1 最终主题色值

| 区域 | 色值 | 说明 |
|------|------|------|
| 页面背景 | `#f0f4f8` | 浅蓝灰 |
| 面板/卡片 | `#FFFFFF` + border `#e2e8f0` | 白卡 + 轻灰边框 |
| 侧边栏 | `#0b1221`（保持深色） | 保留工控叙事感 |
| 顶栏 | `#FFFFFF` + border-bottom `#e2e8f0` | 白色，与内容区融合 |
| 主色 | `#0066ff` | 纯蓝（用户确认） |
| 成功/警告/危险 | `#059669` / `#d97706` / `#dc2626` | 亮底适配 |
| 主文字 | `#0f172a` | 高对比 |
| 次文字 | `#475569` | 中深灰 |
| 标签/弱文字 | `#64748b` | 中灰 |
| 圆角 | `8px`（Panel/Card） | 柔和圆角 |

### 6.2 主题迁移任务

- [x] 4.5.1 CSS 主题变量更新（`index.css`）
  - `@theme` 变量全量替换（深色→半亮）
  - 全局样式：去掉 `-webkit-font-smoothing: antialiased`，恢复 ClearType 子像素渲染
  - 滚动条、`::selection`、`#root` grid 背景、`prose-content` 适配亮色
  - 最小字号提升：`text-[8px/9px]`→`text-[10px]`，`text-[10px]` label→`text-[11px]`
  - 透明度修复：`hover:bg-white/[0.03]` → `hover:bg-[#f1f5f9]`

- [x] 4.5.2 UI 组件迁移（7文件）
  - Panel、PageHeader、KpiCard、Field、Modal、StatusLight、Layout
  - SideNav 保留深色方案（`#0b1221`）
  - TopBar 改为亮色

- [x] 4.5.3 图表组件迁移（6文件）
  - AreaTrendChart、EnvTrendChart、PyramidChart、RoseChart、TopDeviceChart、MicroGraph
  - ECharts tooltip `rgba(15,23,42,0.92)` / axisLine `#94a3b8` / splitLine `#e2e8f0` dashed

- [x] 4.5.4 页面 + Feature 组件迁移（~25文件）
  - 5 个页面 + agents/* + alerts/* + knowledge/* + KnowledgeForm
  - 共涉及 ~40 个 .tsx 文件的硬编码颜色替换

### 6.3 主题迁移后修复（Post-Theme Polish）

基于截图反馈，修复以下 5 个问题：

- [x] **RailwayMap 位置调整**：从 DashboardPage 中间列移至 InspectionsPage（KPI 卡片后）
- [x] **告警频率趋势图修复**：`demo_mode.py` 启动时回填 15 条回溯事件（0-72h），确保多时间桶
- [x] **"决策历史"标题修正**：`DecisionTimeline.tsx` → "Agent 决策分析"
- [x] **SimilarCases 百分比修复**：`alerts.py` fallback 评分改为按关键词匹配数差异化（0.45-0.92）
- [x] **SimilarCases 旧缓存清理**：删除旧 chroma_db 强制重建索引
- [x] **知识库分类差异化增强**：`KnowledgeDetail.tsx` 添加分类色带 + 内联分类/状态标签

### 6.4 文件变更表

| 操作 | 文件 | 说明 |
|------|------|------|
| 修改 | `frontend/src/index.css` | ✅ 主题变量全量替换 |
| 修改 | `frontend/index.html` | ✅ 字体引入（Inter + Syne + Noto Sans SC） |
| 修改 | `frontend/src/components/ui/*.tsx` | ✅ 7 个基础组件迁移 |
| 修改 | `frontend/src/components/SideNav.tsx` | ✅ 保留深色 |
| 修改 | `frontend/src/components/TopBar.tsx` | ✅ 改为亮色 |
| 修改 | `frontend/src/components/ui/*Chart.tsx` | ✅ 6 个图表 ECharts 亮色适配 |
| 修改 | `frontend/src/pages/*.tsx` | ✅ 5 个页面迁移 |
| 修改 | `frontend/src/features/**/*.tsx` | ✅ ~20 个 feature 组件迁移 |
| 修改 | `frontend/src/pages/DashboardPage.tsx` | ✅ 移除 RailwayMap |
| 修改 | `frontend/src/pages/InspectionsPage.tsx` | ✅ 新增 RailwayMap |
| 修改 | `frontend/src/features/alerts/DecisionTimeline.tsx` | ✅ 标题改为"Agent 决策分析" |
| 修改 | `frontend/src/features/knowledge/KnowledgeDetail.tsx` | ✅ 分类色带 + 内联标签 |
| 修改 | `backend/domain/demo_mode.py` | ✅ 启动时回填 15 条历史事件 |
| 修改 | `backend/routers/alerts.py` | ✅ SimilarCases fallback 评分差异化 |
| 删除 | `backend/data/chroma_db/` | ✅ 删除旧缓存，启动时重建 |

### 6.5 验收标准

- [x] 内容区全部明亮，SideNav 保持深色
- [x] 所有文字清晰可读（最小字号 10px+，对比度达标）
- [x] ECharts 图表配色协调
- [x] RailwayMap 位于巡检任务管理页
- [x] 告警频率趋势图正常显示分层曲线
- [x] SimilarCases 百分比有区分度
- [x] 知识库 4 类详情有视觉区分（色带 + 标签）
- [x] `npm run lint` + `npx tsc -b` 通过
- [x] `pytest tests/test_api.py -v` 通过（27/27）

---

## 七、Phase 5：打磨测试（Day 6-7）

> ✅ 已完成 2026-07-26

### 7.1 任务清单

- [x] 5.1 后端全量测试：`pytest tests/ -v`（102/102 passed）
- [x] 5.2 前端验证：`npm run lint` + `npx tsc -b`（均通过）
- [x] 5.3 Demo模式全链路走查：告警到达→4Agent处理→推理链可视化→人工审批 ✓
- [x] 5.4 SSE中间事件时序验证：pipeline_progress广播→前端状态更新 ✓
- [x] 5.5 边界情况：Agent异常/超时/无客户端均escalate+置信度0.3 ✓
- [x] 5.6 更新 `docs/CURRENT_STATE.md`（v4.1.0 定稿） ✓

### 7.2 验收标准

- [x] 全量测试通过（102/102）
- [x] Demo模式完整走查无报错
- [x] 文档同步完成

## 八、进度追踪

| Phase | 内容 | 状态 | 完成日期 | 备注 |
|-------|------|------|----------|------|
| Phase 0 | 计划文档 + 代码准备 | ✅ 完成 | 2026-07-26 | 本文档 + constants.tsx |
| Phase 1 | 后端多Agent框架 | ✅ 完成 | 2026-07-26 | orchestrator.py + 32 tests pass |
| Phase 2 | 管线贯通 | ✅ 完成 | 2026-07-26 | SSE中间事件 + agents API + 27 tests pass |
| Phase 3 | 前端可视化 | ✅ 完成 | 2026-07-26 | PipelineTimeline + AgentStatusBar + lint/tsc pass |
| Phase 4 | 功能增量 | ✅ 完成 | 2026-07-26 | RailwayMap + Agent概览 + 知识库差异化 + lint/tsc/tests pass |
| Phase 4.5 | 明亮主题迁移 | ✅ 完成 | 2026-07-26 | ~40文件迁移 + 5项Post-Theme修复 + lint/tsc/tests pass |
| Phase 5 | 打磨测试 | ✅ 完成 | 2026-07-26 | 102 tests pass + lint/tsc + 全链路走查 + CURRENT_STATE.md v4.1.0 |

---

## 九、明确排除项

| 项目 | 理由 |
|------|------|
| 铁路GIS真实地图 | 工作量大，用ECharts示意图替代（后续可加） |
| 智能任务模式（Agent自主规划多步任务） | 复杂度高，1周内不现实 |
| 知识图谱完整重构 | 现有MicroGraph已满足展示 |
| Chat功能改造 | 保留现有Chat，仅增加Agent概览面板 |
| 巡检算法改动 | 规则引擎保留，仅叙事重定位 |
| 认证/权限 | 竞赛不要求 |

---

## 十、依赖与风险

| 风险 | 影响 | 缓解 |
|------|------|------|
| LLM调用延迟（风险+决策Agent各~1-2s） | 告警分析总耗时3-4s | 感知/知识Agent不调LLM；Demo模式可接受 |
| SSE中间事件增加带宽 | 前端刷新频率增加 | 每条告警最多4条中间事件，可控 |
| 旧数据无agent_id字段 | 历史决策无Agent标识 | 前端兼容：无agent_id时显示通用图标 |
| 4个Agent prompt调试 | 输出质量不稳定 | 感知/知识Agent不走LLM，风险/决策Agent prompt迭代 |
| 主题迁移涉及32个文件 | 遗漏硬编码颜色 | 系统性替换 + 走查清单 |
