# rail_ai 项目整体改进计划

> 基于 v3.9.0 全量代码体检（2026-07-25），所有问题均已实证（文件:行号 + 运行验证）。
> 本文档是后续重构的唯一执行依据，按阶段推进，每阶段有明确验收标准。
>
> **竞赛导向总原则**：5 分钟演示视频里讲好"Agent 自主研判"一个故事，比堆功能重要 10 倍。
> 一切改动以"演示核心链路更稳、更可信"为最高优先级。

---

## 📍 进度快照（2026-07-25 完成）

**代码变更：85 文件，+3072 / −4870 行（净删 ~1800 行）；后端 82 tests 全绿；前端 lint + tsc + build 全绿。**

| Phase | 状态 | 说明 |
|-------|------|------|
| Phase 0 紧急 Bug（B1/B2/B3/B8） | ✅ 完成 | datetime import、ON CONFLICT 保留 Agent 列、agent_stats SQL 修正、chat_engine 复用共享 `safe_parse_args`（tool_executor.py） |
| Phase 1 业务对齐（B4） | ✅ 完成 | demo 区间 一般(0.05-0.97)/重要(0.40-0.92)/紧急(0.78-0.99)；规则阈值 <0.3 忽略 / 一般>0.9 确认；预期规则分流 ~20% |
| Phase 2.1 种子迁移 | ✅ 完成 | inspections/knowledge JSON → `backend/data/seed/`（已验证 15 巡检 + 27 知识条目）；`.dockerignore` 排除 chroma_db |
| Phase 2.2 后端死代码 | ✅ 完成 | 删 ai.py/vision.py/detection.py + 5 端点 + db 死函数×4 + models 死模型×4 + test_ai.py；`openai_client.py`（单例+模型常量）、`rate_limit.py`；chat 消息 30/min、export 10/min 限流 |
| Phase 2.3 前端 mock 全删 | ✅ 完成 | mocks/ 整目录、useAI.ts、死图表×3、死 api 函数×5、18 个 USE_MOCK 分支、generateFlowingData 85 行、vite proxy 瘦身、.env 清理 |
| Phase 2.4 依赖卸载 | ✅ 完成 | Dashboard 环境图改 echarts（新 EnvTrendChart）；`npm uninstall recharts/motion/typography` 完成 |
| Phase 3.1 main.py 拆分 | ✅ 完成 | 1138 行 → ~280 行 + routers/{events,inspections,analytics,knowledge,alerts,chat}.py；analytics 聚合下沉 `metrics.compute_dashboard_analytics`（删除 random 凑点）；version → 4.0.0 |
| Phase 3.2 storage 纠偏 | ✅ 完成 | docstring 如实化、删死方法×2、get_all_with_agent 去重 |
| Phase 3.3 前端组件拆分 | ✅ 完成 | features/alerts/（AgentStatusBar/AlertDetail/DecisionTimeline/SimilarCases/constants）+ features/knowledge/（MicroGraph/CitationTimeline/KnowledgeTable/KnowledgeDetail/constants）+ features/ai/（ExportDialog/MessageBubble/ToolCallsDisplay/CitedKnowledgeDisplay/LoadingIndicator/constants）+ 共享 Field + utils/format；AlertsPage 720→310 行、Dashboard 272→200 行、KnowledgePage 1006→550 行、AIPage 598→314 行；TopBar/SideNav 假数据装饰清理 |
| Phase 3.4 类型收紧 | ✅ 完成 | `\| string` 联合失效已修复、KnowledgeItem 判别联合、假数据装饰（TopBar/SideNav）已清理、重复类型（KnowledgeNeighbor/KnowledgeCitation）已删除 |
| B5 trend 语义 | ✅ 完成 | KpiCardWithTrend 删除，Dashboard 统一 KpiCard（trend 装饰数字不再显示） |
| B6 断链 | ✅ 完成 | AlertsPage 支持 `?alarm_id=` 深链（lazy useState，lint 合规） |
| B7 乐观更新 | ✅ 完成 | override → "已驳回" |
| Phase 4 测试补强 | ✅ 完成 | test_demo_mode.py（新）+ test_chat.py（新）+ test_api.py 增 /api/knowledge/stats + test_db.py 增 override 保留 + agent_stats 口径 + test_agent.py 增 demo 分布对齐；66→82 tests |
| Phase 5 文档同步 | ✅ 完成 | CURRENT_STATE / PLAN / API / AGENTS / README / COMPETITION-ANALYSIS 全部同步完成 |

**✅ 全部完成**：全量验证通过（pytest 82 passed + tsc 0 errors + lint clean + build successful），准备打 tag v4.0.0。

---

## 〇、已拍板决策记录

| 决策点 | 结论 |
|--------|------|
| 执行范围 | 全做：P0 Bug 修复 + 死代码清除 + 结构拆分 + 测试补强 + 文档同步 |
| 前端 mock 体系 | **全删**（演示走 `DEMO_MODE=true` 真实后端，mock 运行时不可达） |
| 低 ROI 功能（知识库 CRUD / 文档上传 / chat 导出报告） | **全部保留，冻结不再投入**（成本已沉没，不删） |
| Demo 模式 LLM 成本 | **对齐规则即可**：修 demo 数据分布让规则引擎真实分流，不加额外节流机制 |

---

## 一、体检结论摘要

### 1.1 演示核心链路（健康，保持）

```
demo_mode (4s/条) → MQTT 管线 → Agent 引擎(规则→AI+工具调用) → 决策落库
                                      ↓
SSE 推送(含推理链/工具调用) → AlertsPage 研判卡片 → 人工审批 → 统计
```

这条链路是全项目最强资产，是"AI 智能体大赛"的题眼，**只加固，不改架构**。

### 1.2 实证 Bug 清单（8 个）

| # | Bug | 证据 | 演示风险 |
|---|-----|------|----------|
| B1 | `GET /api/knowledge/stats` 必 500 | `main.py:392` 用 `datetime.now()`，main.py 顶层无 datetime import（运行验证：`datetime in dir(main)` = False） | KnowledgePage 顶部 KPI 卡片**每次打开都挂** |
| B2 | `PUT /api/alerts/{id}/status` 抹掉 Agent 数据 | `db.py:303-313` `INSERT OR REPLACE` 只写 3 列，REPLACE 语义删除旧行，`decided_by/agent_action/agent_reasoning` 等 6 列变 NULL | 走此入口更新状态，Agent 研判卡片数据当场消失 |
| B3 | `GET /api/agent/stats` 统计恒错 | `db.py:729` 拿 `confirm/ignore/escalate` 比 `已确认/已驳回/已忽略`，永不相等 → overridden 恒错；`db.py:725` approved 要求 `notes IS NOT NULL` → 不写备注的确认不计入 | Dashboard/AlertsPage 的 Agent 统计数字是编的，评委追问即翻车 |
| B4 | 规则引擎在 Demo 模式下数学不可达 | `agent.py:90/99` 阈值 `confidence<0.2` / `一般告警 && >0.95`；`demo_mode.py:35-39` 生成区间：一般 0.30–0.60、重要 0.55–0.85、紧急 0.85–0.99，两个规则分支永远命中不了 | "规则优先 AI 兜底"核心叙事在演示中 100% 走 AI 路径；且每 4 秒一次 LLM 调用 ≈ 每天 2 万次，烧钱 |
| B5 | 前端 KPI trend 语义错 | `KpiCardWithTrend.tsx:35` 把 trend 当百分比渲染，后端 `/api/analytics` 返回绝对计数（`main.py:934-940`） | 开屏第一屏可能显示 "↑ 160%" 荒谬数字 |
| B6 | 知识库→告警跳转断链 | `KnowledgePage.tsx:766` 跳 `/alerts?alarm_id=...`，AlertsPage 无参数解析 | "RAG 辅助决策"双向跳转只通单向，演示现场点链接翻车 |
| B7 | 审批乐观更新状态错 | 后端 override 写 `"已驳回"`（`main.py:675`），前端乐观更新写 `"已确认"`（`AlertsPage.tsx:148`） | 瞬时 UI 错误，靠 SSE 回播才能纠正 |
| B8 | chat_engine JSON 解析无保护 | `chat_engine.py:135` `json.loads(tc.function.arguments)` 无兜底（agent.py 有 `_safe_parse_args`） | 模型吐非法 JSON → 整轮对话报"AI 分析异常" |

### 1.3 死代码清单（~1500 行，评委永远看不到）

**后端**：

| 对象 | 证据 |
|------|------|
| `POST /api/ai-analyze` + `domain/ai.py` 全文件 | 调用链 `api.ts:297 → useAI.ts:40 → 无任何页面 import`；功能已被 Agent 引擎完全覆盖 |
| `POST /api/vision/analyze` + `domain/vision.py` | 前端零调用；图片分析活路径是 chat 消息通道（chat_engine VL 分支） |
| `GET /latest` / `GET /history` | 只有测试在调，前端对应函数也是死代码 |
| `GET /api/knowledge/graph` | 前端实际用 `/neighbors` 微图谱，全量图谱端点无调用方 |
| db.py 死函数 ×4 | `get_all_overrides`、`get_alert_override`、`update_conversation_title`、`get_knowledge_by_category` |
| `domain/detection.py` | 空壳，`process_incoming` = `return raw` |
| models.py 死模型 ×4 | `AgentDecision/AgentStats/AgentAction/ReviewAction` 零引用 |
| `domain/__init__.py` re-export | main 全部直接 import 子模块 |

**前端**：

| 对象 | 证据 |
|------|------|
| mock 体系整体 | 5 个 static JSON（~1240 行）+ api.ts 18 个 `USE_MOCK` 分支 + useAnalytics 85 行随机数据发生器；`VITE_USE_MOCK=false` 时运行时不可达但全部静态 import 进 bundle；mock 数据缺 `agent_tool_calls` 字段，连演示核心推理链都渲染不出 |
| recharts 旧组件 ×3 | `AlertTrendChart/AlertLevelPieChart/ForeignBodyDistributionChart` — 迁移 echarts 后未删的旧版 |
| `useAI.ts` 全文件 | 无任何 import，v3.2.0 前的旧单轮 AI hook |
| api.ts 死函数 ×5 | `getLatestMessage/getHistory/getKnowledgeGraph/getAlerts/aiAnalyze` |
| 死类型 | `NavItem`、railway.ts 版 `KnowledgeNeighbor/KnowledgeCitation`（与 api.ts 重复定义，实际用 api.ts 版） |
| 死依赖 | `motion`（零 import）、`@tailwindcss/typography`（未启用）、`recharts`（全站仅剩 Dashboard 一个 AreaChart 在用） |
| 假数据装饰 | TopBar 永远显示"NET 连接中"、SideNav 硬编码 "NODES · 1248/1304" |

### 1.4 结构债

| 问题 | 现状 |
|------|------|
| `main.py` 1137 行 | 30+ 端点单文件；`/api/analytics` 单函数 150 行且内含 `import random` 随机凑趋势点 |
| `db.py` 860 行 | 建表+迁移+种子+8 个业务域 CRUD 混杂；`db.py:10` **硬编码 `../frontend/src/mocks/static` 读种子**，后端部署耦合前端目录（删 mock 前必须先迁移种子） |
| storage 层半吊子 | docstring 自称"new code must go through this class"，但 main.py 直接调 `db.*` 约 20 处，chat_engine/tool_executor 全绕过 |
| 重复逻辑 | AsyncOpenAI client 构建 ×3、关键词兜底搜索 ×3、图谱边权重公式 ×2（一字不差抄两遍）、tool-calling 循环 ×2、`"qwen-turbo"` 硬编码 ×7 |
| 前端超大组件 | KnowledgePage 1006 行（11 个组件）、AlertsPage 720 行（6 个）、AIPage 598 行（5 个） |
| 类型失效 | `alarm_level: "紧急告警" \| ... \| string` 尾部 `\| string` 使联合类型失效；`KnowledgeItem` 索引签名导致 24 处 `as` 强转 |
| 测试盲区 | `chat_engine` 全部、`demo_mode`、`/api/knowledge/search|stats`、`/api/alerts` GET/review/decisions **零测试**（B1 就是这么漏网的） |

### 1.5 文档漂移

- PLAN.md 版本表漏 v3.4.0、v3.5.0（从 v3.3.0 直接跳 v3.6.0）
- PLAN.md 第二节"技术债"3 项早已修完未清；4.3/4.5 遗留"待定"项已被后续决策取代
- COMPETITION-ANALYSIS.md 现状快照停在 v3.5.0，"关键缺失"表多项已完成
- `main.py:262` `version="1.0.0"` 与 v3.9.0 叙事不符

---

## 二、改进计划

### Phase 0：紧急 Bug 修复（后端 B1-B4、B8）

**目标**：消灭演示中真实会爆的雷。

| 项 | 修法 | 涉及文件 |
|----|------|----------|
| B1 | main.py 顶层补 `from datetime import datetime` | `main.py` |
| B2 | `set_alert_override` 改为"存在则 UPDATE status/updated_at，不存在则 INSERT"，不再 REPLACE 整行 | `db.py:303-313` |
| B3 | 重写统计 SQL：approved = `decided_by='human' AND status='已确认'`（去掉 notes 条件）；overridden = `decided_by='human' AND status='已驳回'` | `db.py:724-730` |
| B8 | chat_engine 复用 `_safe_parse_args` 同款兜底（抽到公共位置或直接复制小函数） | `domain/chat_engine.py:135` |

**验收**：`pytest tests/ -v` 全绿；新增 B1/B2/B3 回归测试（见 Phase 4）。

---

### Phase 1：业务对齐 — Demo 数据 × 规则引擎（B4）

**目标**：让"规则优先（免费、毫秒级）→ AI 兜底（付费、秒级）"的叙事在演示中真实发生，顺手砍掉大部分 LLM 调用量。

**方案**：
- `demo_mode.py` 置信度区间调整为：一般告警 `(0.05, 0.97)`、重要告警 `(0.40, 0.92)`、紧急告警 `(0.78, 0.99)`
- `agent.py` 规则阈值调整为：`confidence < 0.3` → 建议忽略（误报）；`一般告警 && confidence > 0.90` → 建议确认
- 预期效果：规则分流 ~20%+（一般告警占 60%，其中 ~27% 低置信度命中忽略规则、~7% 高置信度命中确认规则），AI 路径 ~80%，LLM 日调用量从 ~2 万降至 ~1.5 万以下，且规则命中案例成为演示中"毫秒级免费分流"的活证据
- 同步更新 `test_agent.py` 规则分支测试用例的阈值

**验收**：`pytest tests/test_agent.py -v` 全绿；本地跑 demo 10 分钟，日志中可见 `source=rule` 决策。

---

### Phase 2：死代码清除

#### 2.1 种子数据迁移（前置，阻塞项）

删 frontend mock 前必须先解除后端对前端目录的耦合：
- 把 `frontend/src/mocks/static/` 中后端种子实际用到的 JSON（inspections、knowledge）复制到 `backend/data/seed/`
- `db.py:10` 路径改为相对 backend 目录；`backend/data/seed/` 入库（git），`data.db`/`chroma_db/` 保持 gitignore 不变

#### 2.2 后端死代码删除

删除：端点 `/api/ai-analyze`、`/api/vision/analyze`、`/latest`、`/history`、`/api/knowledge/graph`；文件 `domain/ai.py`、`domain/vision.py`、`domain/detection.py`；db.py 死函数 ×4；models.py 死模型 ×4；`domain/__init__.py` re-export 清理。

连带处理：
- `main.py` lifespan 中 `AIAnalyzer` 初始化移除
- metrics 的 `ai_calls_total/ai_errors_total` 计数器找新宿主或删除
- `test_ai.py` 删除（其限流/错误处理测试场景迁移到 `test_middleware.py`，宿主端点改为仍存在的限流端点）
- 前端 `api.ts` 对应死函数、`vite.config.ts` 中 `/latest` `/history` `/health` proxy 同步删除

#### 2.3 前端 mock 体系全删

删除：`src/mocks/` 整目录、`USE_MOCK` 判定及 18 个分支（api.ts / useSSE.ts / useAnalytics.ts）、`generateFlowingData()` 85 行、`useAI.ts`、recharts 旧组件 ×3、死类型、`MOCK_MODE_NO_BACKEND` 字符串哨兵协议（含 AlertsPage 两处字符串匹配）。

连带处理：
- `getInspectionScheduling()` 等"mock 抛错优雅降级"分支一并删除，页面改为直接渲染真实数据
- `frontend/.env` 移除 `VITE_USE_MOCK`；`AGENTS.md` 中 Mock Mode vs Demo Mode 对照表同步删除

#### 2.4 依赖卸载

- `DashboardPage` 环境参数 AreaChart（recharts 唯一活用量）改写为 echarts，风格对齐现有 `AreaTrendChart`
- `npm uninstall recharts motion @tailwindcss/typography`（echarts 顺手改 `echarts/core` 按需引入可选，不做强制）

**验收**：`pytest tests/ -v` 全绿 + `npm run lint` + `npx tsc -b` + `npm run build` 通过；`DEMO_MODE=true` 启动全链路手工冒烟。

---

### Phase 3：结构重构

#### 3.1 main.py 拆分（1137 行 → router 模块）

新建 `backend/routers/`：

| 模块 | 内容（现 main.py 行区间） |
|------|--------------------------|
| `routers/knowledge.py` | 知识库 8 个端点（search/stats/neighbors/citations/CRUD/upload）（~352-577） |
| `routers/chat.py` | chat 6 端点 + export（~944-1137） |
| `routers/alerts.py` | alerts status/review/decisions/similar-cases + agent/stats + admin/cleanup（~580-724） |
| `routers/analytics.py` | `/api/analytics`，聚合逻辑下沉 `domain/metrics.py`；**删除 random 凑点逻辑**，改为如实返回不足 12 点的数据（前端自己处理空态） |
| `routers/events.py` | `/api/events/recent`、`/api/stream`、`/health`、`/` |
| `main.py` 保留 | app 创建、CORS/限流/中间件、MQTT 回调 + Agent 流水线、lifespan |

顺手清理：AsyncOpenAI client 统一为模块级单例工厂（消 3 份重复）；`"qwen-turbo"/"qwen-vl-plus"` 模型名抽常量；`version="1.0.0"` 改为与发布版一致。

#### 3.2 storage 层决策：保留但纠偏

- `DetectionRepository`（read-time merge）和 `DecisionRepository` 是活代码，保留
- 删除 storage 层死方法（`KnowledgeRepository.get_by_category`、`InspectionRepository.save`）
- 修正 docstring 不实宣称："new code must go through this class" 改为如实描述各自职责边界（detections/agent_decisions 走 repository，其余走 db.py），不强行统一——两套并行现状如实记录，避免后续误导

#### 3.3 前端大组件拆分

| 原文件 | 拆出 |
|--------|------|
| `KnowledgePage.tsx` (1006) | `features/knowledge/`：`MicroGraph.tsx`、`CitationTimeline.tsx`、`KnowledgeTable.tsx`（含 getColumns）、`CategoryDetails.tsx`（4 个同构分类详情合并为一个配置驱动组件） |
| `AlertsPage.tsx` (720) | `features/alerts/`：`AlertDetail.tsx`（218 行 DetailContent）、`AgentStatusBar.tsx`、`DecisionTimeline.tsx`、`SimilarCases.tsx` |
| `AIPage.tsx` (598) | `features/ai/`：`ExportDialog.tsx`、`MessageBubble.tsx`、`ToolCallsDisplay.tsx` |

顺手清理：`formatTime` 4 处重复、`Field/DetailField` 3 份克隆、等级颜色 5 处实现，各抽一个公共模块（`utils/format.ts`、`components/ui/Field.tsx`）；`KpiCard`/`KpiCardWithTrend` 合并为带可选 trend prop 的单组件；TopBar/SideNav 假数据装饰改为真实状态或删除。

#### 3.4 类型收紧（轻量版）

- 删 `alarm_level` 等字段尾部的 `| string`（联合类型恢复约束力，连带修复"已忽略渲染成绿色"的颜色语义错）
- `KnowledgeItem` 索引签名改判别联合（`DeviceItem | RepairItem | RegulationItem | CaseItem`），消 24 处 `as` 强转
- 删 api.ts 与 railway.ts 重复定义的 `KnowledgeNeighbor/KnowledgeCitation`，统一收到 railway.ts

**验收**：同 Phase 2 验收 + 全量 `pytest tests/ -v`。

---

### Phase 4：测试补强

| 新增测试 | 覆盖 | 对应漏洞 |
|----------|------|----------|
| `test_api.py` 增 `/api/knowledge/stats` 用例 | KPI 端点 200 + 字段齐全 | B1 漏网教训 |
| `test_db.py` 增 override 保留测试 | `set_alert_override` 后 agent_* 列不变 | B2 |
| `test_db.py` 增 agent_stats 口径测试 | approved/overridden 数字正确 | B3 |
| `test_agent.py` 增 demo 分布对齐测试 | 用 demo 生成器跑 N 条，断言规则命中率 >10% | B4 |
| `test_demo_mode.py`（新） | 生成事件字段齐全、置信度落在区间 | 演示心脏零测试 |
| `test_chat.py`（新）冒烟 | 发消息走 mock client 往返 + 非法 JSON arguments 不崩 | B8 + chat 零测试 |

**验收**：`pytest tests/ -v` 全绿，测试数从 ~55 增至 ~65。

---

### Phase 5：文档同步

| 文档 | 改动 |
|------|------|
| `docs/CURRENT_STATE.md` | 版本号升 v4.0.0；删除已删端点/文件描述；规则阈值、demo 区间按 Phase 1 实际值更新；目录结构增 `routers/` |
| `docs/PLAN.md` | 版本表补 v3.4.0/v3.5.0 + 新增 v4.0.0 行；清掉第二节过时"技术债"3 项；4.3/4.5 待定项标记最终结论；新增"阶段 6：重构与除债"章节简述本次改动 |
| `docs/API.md` | 删 5 个已删端点；其余按 router 拆分后实际路径核对 |
| `AGENTS.md` | File Impact Map 增 `routers/*` 行；删 Mock Mode 对照表行；`domain/ai.py`/`vision.py` 行删除 |
| `docs/COMPETITION-ANALYSIS.md` | 头部加"快照日期 v3.5.0，已完成项见 CURRENT_STATE"提示，防止误读 |
| `README.md` | 启动命令核对（mock 相关描述删除） |

---

## 三、不做清单（明确冻结）

| 事项 | 原因 |
|------|------|
| 知识库 CRUD / 文档上传功能优化 | 已实现保留，演示价值低，冻结 |
| chat 导出报告功能优化 | 已实现保留（叙事收尾可用），不再投入 |
| 摄像头接入 / YOLO 微调 / RTSP | PLAN 已搁置，视频里用预录镜头即可 |
| 认证 / 权限系统 | 竞赛演示无此要求，纯投入无回报 |
| echarts 按需引入（echarts/core） | 优化项非必需，本次不动 |
| MQTT 真实链路加固（reconnect 反模式等） | 演示走 Demo Mode，记录为已知问题即可 |
| chat 图片 base64 存库 / 历史全量重放的 token 成本 | 演示规模无碍，记录为已知问题 |

---

## 四、执行顺序与里程碑

```
Phase 0 紧急 Bug ──→ Phase 1 业务对齐 ──→ Phase 2.1 种子迁移
                                                ↓
Phase 5 文档同步 ←── Phase 4 测试补强 ←── Phase 3 结构重构 ←── Phase 2.2-2.4 死代码清除
                                                ↓
                                        打 tag v4.0.0
```

| 里程碑 | 内容 | 预估工作量 |
|--------|------|-----------|
| M1 | Phase 0 + 1：演示不再爆雷，规则叙事立住 | 0.5 天 |
| M2 | Phase 2：代码库减重 ~1500 行，解除前后端目录耦合 | 0.5-1 天 |
| M3 | Phase 3：main.py / 前端三大页面拆分完成 | 1-1.5 天 |
| M4 | Phase 4 + 5：测试补齐、文档对齐、打 tag v4.0.0 | 0.5 天 |

**每阶段验收闸**（AGENTS.md 测试门槛的并集）：
- 后端：`pytest tests/ -v` 全绿
- 前端：`npm run lint` + `npx tsc -b` + `npm run build` 通过
- 冒烟：`DEMO_MODE=true` 启动，开 Dashboard/Alerts/AI/Knowledge 四页各点一遍

---

## 五、风险与注意

| 风险 | 缓解 |
|------|------|
| 删 mock 后纯前端开发（不起后端）场景失效 | 已拍板接受；演示和开发统一走 `DEMO_MODE=true`，体验反而更好（数据是活的） |
| router 拆分时 SSE 广播函数依赖 main 模块状态 | 把 `sse_handler` / agent pipeline 状态显式注入 router（依赖参数或 app.state），禁止反向 import main |
| 阈值调整改变 test_agent.py 既有断言 | Phase 1 同步改测试，以新阈值为准 |
| 种子迁移后 Docker 镜像内路径变化 | `Dockerfile.backend` 构建上下文核对 `backend/data/seed/` 包含在内；docker-compose 冒烟一次 |
| 前端拆组件引入样式回归 | 拆分只做"剪切+导入"，不改 JSX 结构和 className；逐页目视核对 |
