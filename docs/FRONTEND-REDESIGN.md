# 前端重设计方案（海军蓝工控风格）

> 铁路轨道智能监测系统前端。采用工业控制（SCADA）风格，海军蓝配色，打造专业监控指挥中心级界面。
>
> **代码实际状态**以 [CURRENT_STATE.md](./CURRENT_STATE.md) 为准。本文档描述**设计方向、开发指南、API 契约**三合一的完整前端参考。
>
> **整合历史**：v2.5 文档整合时，原 [FRONTEND-BRIEF.md](./FRONTEND-BRIEF.md)（开发指南）已并入本文档 §六-§八、§十一。

---

## 一、设计方向

### 1.1 风格定义

**工业控制风格（Industrial Control / SCADA Style）**

- 硬核数据密度：多栏分区、高密度信息展示
- 专业监控感：类似 SCADA 系统、工业控制台
- 状态可视化：大量状态指示灯、进度条、实时数值
- 功能优先：减少装饰性元素，强调信息可读性

### 1.2 配色方案（海军蓝）

| 用途 | 颜色 | 说明 |
|------|------|------|
| 主背景 | `#152238` | 海军蓝，深而不黑，适合演示/投影 |
| 次背景 | `#1C2D4A` | 区分层级 |
| 面板 | `#243B5E` / `#1A2F50` | 面板背景 / 深面板（输入框、代码区） |
| 边框 | `#2E4470` / `#3A5585` / `#4A6590` | 硬边框，直角或 4px 小圆角 |
| 主色 | `#06B6D4` (Cyan) | 主要高亮、活跃状态 |
| 成功 | `#10B981` (Emerald) | 正常状态 |
| 警告 | `#F59E0B` (Amber) | 警告状态 |
| 危险 | `#EF4444` (Red) | 告警/异常 |
| 文字 | `#E5E7EB` / `#9CA3AF` / `#64748B` | 主/次/弱文字 |

### 1.3 字体规范

| 类型 | 字体 | 用途 |
|------|------|------|
| 数据/代码 | `JetBrains Mono` | 数值、ID、时间戳 |
| 标题 | `Oxanium` / `Noto Sans SC` | 模块标题、按钮 |
| 正文 | `Noto Sans SC` | 描述文字、标签 |

### 1.4 组件样式

- **面板**：硬边框（1px solid）、4px 小圆角、无阴影或极浅阴影
- **按钮**：直角或微圆角、硬边框、hover 时边框高亮为主色
- **输入框**：直角、深色背景（`#1A2F50`）、focus 时边框变为主色
- **状态指示灯**：圆形指示灯（绿/黄/红）+ 脉冲动画
- **网格线**：背景 72px 网格纹理（`rgba(58,85,133,0.08)`），增强工业感

---

## 二、功能模块

### 模块 1：实时监控大屏（Dashboard）

**路由**：`/dashboard`

**功能**：
- KPI 概览：传感器节点数、系统健康度、未处理告警数、网络延迟
- 环境参数趋势图：温度/湿度/光照双 Y 轴趋势（Recharts）
- AI 视觉分析矩阵：最新事件的异物详情、置信度进度条
- 实时告警流：最新告警列表，按告警等级着色，最新事件闪烁
- 设备状态面板：设备列表 + 在线/离线指示灯

**数据来源**：
- `GET /api/events/recent` — 最近 50 条数据
- `GET /api/stream` — SSE 实时推送
- `GET /latest` — 最新一条数据

> 实际数据源受 `VITE_USE_MOCK` env 控制（`src/services/api.ts:4`，默认 true）：mock 模式走 `mocks/static/events.json`；`VITE_USE_MOCK=false` 走真实后端。

### 模块 2：告警管理（Alerts）

**路由**：`/alerts`

**功能**：
- 分级筛选：紧急/重要/一般
- 状态筛选：未确认/已确认/已处理
- 告警列表：表格形式，时间倒序，点击查看详情
- 告警详情面板：完整事件数据 + AI 分析结果 + 处置记录

**数据来源**：
- `GET /api/events/recent` — 告警列表
- `GET /history` — 全部历史
- Mock 数据 — 处置记录、状态更新

### 模块 3：巡检任务管理（Inspections）

**路由**：`/inspections`

**功能**：
- 任务看板：三栏（待执行/执行中/已完成）
- 任务卡片：ID、区域、时间、执行人/无人机
- 任务详情弹窗：基本信息、执行计划、执行结果、操作按钮

**数据来源**：
- 全部 Mock 数据（`mocks/static/inspections.json`，后端接口待开发）

### 模块 4：AI 对话（AI Chat）

**路由**：`/ai`

**功能**：
- 左侧：当前告警上下文（事件摘要 + 原始 JSON + 快速评估按钮）
- 右侧：AI 对话窗口（用户/AI 气泡 + 输入框 + 发送）
- Markdown 渲染 AI 回复

**数据来源**：
- `POST /api/ai-analyze` — AI 分析接口
- `GET /latest` — 最新事件（作为上下文）

> `aiAnalyze` 函数不受 `USE_MOCK` 控制，始终发真实请求到 `/api/ai-analyze`。

### 模块 5：知识库管理（Knowledge）

**路由**：`/knowledge`

**功能**：
- 左侧分类树：设备档案 / 维修记录 / 规程文档 / 历史案例
- 右侧内容区：列表视图 + 搜索框 + 新增按钮

**数据来源**：
- 全部 Mock 数据（`mocks/static/knowledge.json`，后端接口待开发）

---

## 三、路由表（v2.4 实际）

| 路径 | 组件 | 说明 |
|------|------|------|
| `/` | `<Navigate>` | 重定向到 `/dashboard` |
| `/dashboard` | `DashboardPage` | 实时监控大屏 |
| `/alerts` | `AlertsPage` | 告警管理 |
| `/inspections` | `InspectionsPage` | 巡检任务管理 |
| `/ai` | `AIPage` | AI 对话 |
| `/knowledge` | `KnowledgePage` | 知识库管理 |
| `*` | `<Navigate>` | 任意未匹配路径 → `/dashboard` |

> 外层由 `Layout` 包裹，渲染 TopBar + SideNav + `<Outlet />`。
> 路由配置在 `src/App.tsx` 中（**不是** `src/router.tsx`）。

---

## 四、数据来源说明

### 4.1 现有后端接口

| 接口 | 用途 | 使用页面 |
|------|------|----------|
| `GET /api/events/recent` | 最近 50 条监测数据 | Dashboard, Alerts |
| `GET /api/stream` | SSE 实时数据流 | Dashboard（useSSE） |
| `POST /api/ai-analyze` | AI 分析对话 | AI Chat（aiAnalyze） |
| `GET /latest` | 最新检测数据 | Dashboard, AI Chat |
| `GET /history` | 所有历史数据 | Alerts |

### 4.2 Mock 数据（当前使用 / 后端待开发）

| 模块 | 需要的 Mock 数据 | 实际 mock 文件 | 未来后端接口 |
|------|------------------|----------------|--------------|
| 告警管理 | 处置记录、状态更新 | events.json | `PUT /api/alerts/:id/status` |
| 巡检任务 | 任务列表、任务详情、创建/更新 | inspections.json | `CRUD /api/inspections` |
| 知识库 | 设备档案、维修记录、规程文档 | knowledge.json | `CRUD /api/knowledge` |

> ⚠️ 旧文档提及的 `devices.json`、`alerts-history.json` 实际**未创建**。
> ⚠️ ~~`USE_MOCK = true` 硬编码~~ → ✅ 已改 `VITE_USE_MOCK` env（v2.5 起，`api.ts` + `useSSE.ts` 均读取，默认 true）。

---

## 五、后端接口需求（未来开发）

### 5.1 告警管理接口

```
PUT /api/alerts/:id/status
Request: { status: "confirmed" | "resolved" }
Response: { success: true }
```

### 5.2 巡检任务接口

```
GET    /api/inspections          - 获取任务列表
POST   /api/inspections          - 创建任务
GET    /api/inspections/:id      - 获取任务详情
PUT    /api/inspections/:id      - 更新任务
DELETE /api/inspections/:id      - 删除任务
```

### 5.3 知识库接口

```
GET    /api/knowledge/devices    - 设备档案列表
GET    /api/knowledge/repairs    - 维修记录列表
GET    /api/knowledge/regulations - 规程文档列表
GET    /api/knowledge/cases      - 历史案例列表
```

---

## 六、数据模型

> 本节合并自原 [FRONTEND-BRIEF.md](./FRONTEND-BRIEF.md) §2 数据模型。
>
> **类型即文档**：`RailwayEvent` 完整定义在 `frontend/src/types/railway.ts`（含 20 字段类型 + `LEVEL_COLORS` 配色映射）。本节仅做"前端应如何使用"的概览。

**字段速览**（共 20 字段，分 5 组）：

| 组 | 字段 | 用途 |
|----|------|------|
| 设备 | `device_id` / `device_name` / `install_position` / `rail_section` / `device_status` | 设备身份与状态 |
| 事件 | `detect_event` / `foreign_body_type` / `foreign_body_size` / `foreign_body_position` / `algorithm_version` / `timestamp` / `server_time` / `confidence` | 检测事件详情 |
| 告警 | `alarm_id` / `alarm_level` / `alarm_status` | 告警三件套（level 见第八节） |
| 环境 | `env_temperature` / `env_humidity` / `light_intensity` | 现场环境读数 |

> 📖 后端 Pydantic 19 字段模型 + 完整示例 JSON，详见 [CURRENT_STATE.md §三、API 实际暴露](./CURRENT_STATE.md#三-api-实际暴露) 与 [API.md §数据模型](./API.md#数据模型)。

---

## 七、SSE 实时数据流

> 本节合并自原 [FRONTEND-BRIEF.md](./FRONTEND-BRIEF.md) §4 SSE 协议。
> 后端实现见 [API.md §GET /api/stream](./API.md#get-api-stream)，完整数据流链路见 [DATA-FLOW.md](./DATA-FLOW.md)。

```
GET /api/stream
Accept: text/event-stream
```

使用浏览器原生 `EventSource` 连接。**Vite proxy 已在 `vite.config.ts` 中配置好 `/api` 转发，前端直接请求 `/api/stream` 即可，无需关心后端地址**。

### 7.1 连接行为

1. **连接建立后**：立即推送最近 10 条历史事件（每条间隔 100ms）
2. **持续监听**：新事件到达时实时推送
3. **心跳保活**：每 30 秒发送一次 `: keepalive\n\n` 注释帧，防止连接超时
4. **断线重连**：前端 `useSSE` hook 出错后 3s 自动重连（`useSSE.ts:5,52`）

### 7.2 数据格式

```
data: {"device_id":"rail_cam_01","alarm_level":"紧急告警",...}\n\n
```

每条消息的 `data` 字段为一个完整的 `RailwayEvent` JSON 字符串。

### 7.3 使用示例

```typescript
import { useSSE } from "@/hooks/useSSE";

const { status, events, latestEvent } = useSSE();
// status: 'connecting' | 'connected' | 'disconnected'
// events: RailwayEvent[] (累计)
// latestEvent: RailwayEvent | null (最新)
```

> `useSSE` 内部封装 `EventSource('/api/stream')`，自动重连 3s。
> `USE_MOCK = true`（默认）时 `useSSE` 不会建立真实连接，状态固定为 `connected`；`false` 时走真实 `/api/stream`。

---

## 八、告警分级体系

> 本节合并自原 [FRONTEND-BRIEF.md](./FRONTEND-BRIEF.md) §5。

| 等级 | 对应异物类型 | 风险 | 处置要求 | 建议配色 |
|------|-------------|------|---------|---------|
| 紧急告警 | 石块、金属杂物、小动物 | 高：影响行车安全 | 立即处置 | 红色 `#EF4444` |
| 重要告警 | 施工废料、树枝 | 中 | 尽快处理 | 橙色 `#F59E0B` |
| 一般告警 | 塑料袋等轻飘物 | 低 | 持续观察 | 黄色 `#FBBF24` |

> 当前 `LEVEL_COLORS` 映射实现于 `src/types/railway.ts`，三个等级分别对应 Red / Amber / Yellow。

---

## 九、开发进度

> 本节记录前端各阶段开发状态。最新代码状态以 [CURRENT_STATE.md](./CURRENT_STATE.md) 为准。

### 阶段 1：项目初始化 — ✅ 完成（v2.3 前后）

- [x] Vite + React 19 + TypeScript 项目创建
- [x] 依赖安装（react-router-dom 7, recharts, motion, lucide-react, react-markdown, tailwindcss 4）
- [x] Vite + Tailwind CSS v4 配置（CSS-first，`@tailwindcss/vite` 插件）
- [x] Google Fonts 接入（JetBrains Mono, Oxanium, Noto Sans SC）
- [x] 路径别名 `@/*` → `src/*`
- [x] Vite proxy 配置（`/api`, `/latest`, `/history`, `/health` → `localhost:8000`）

### 阶段 2：基础架构 — ✅ 完成（v2.3 前后）

- [x] `Layout.tsx`：顶部栏（56px）+ 左侧导航（200px）+ 主内容区
- [x] `TopBar.tsx`：系统名称 + 实时时钟 + 连接状态灯（SYS/NET）
- [x] `SideNav.tsx`：5 模块导航（活跃态青色高亮 + 左边框）
- [x] 5 个占位页面组件
- [x] React Router 路由配置（`/` → `/dashboard` 重定向）
- [x] 全局 SCADA 样式（海军蓝 + 72px 网格纹理 + 硬边框 + 状态灯）
- [x] UI 基础组件：`Panel`、`KpiCard`、`StatusLight`、`PageHeader`
- [x] `useClock` hook（每秒刷新时钟）
- [x] `RailwayEvent` 类型定义 + 告警等级配色映射

### 阶段 3：Dashboard 深度开发 — ✅ 基本完成（v2.4）

- [x] KPI 卡片接入真实数据（`/api/events/recent`）
- [x] 环境参数趋势图（Recharts 双 Y 轴面积图 + 柱状图）
- [ ] AI 置信度趋势图（Recharts 折线图）— 延后
- [x] AI 视觉分析矩阵（最新事件详情 + 置信度进度条）
- [x] 实时告警流接入 SSE（`/api/stream`）
- [x] 设备状态面板接入真实数据
- [x] SSE 自动重连机制

### 阶段 4：其他页面开发 — ✅ 完成（v2.4）

- [x] Alerts：告警表格接入 `/api/events/recent`，详情面板，处置状态
- [x] AI Chat：对话逻辑接入 `POST /api/ai-analyze`，Markdown 渲染，加载态
- [x] Inspections：Mock 数据看板，任务详情弹窗
- [x] Knowledge：Mock 数据分类树 + 列表 + 详情

### 阶段 5：视觉优化 — ⬜ 待开发（v2.5+）

- [ ] Recharts 图表样式统一（海军蓝主题）
- [ ] 动画微调（呼吸灯、行闪烁、扫描线）
- [ ] 响应式适配
- [ ] Mock 数据分离到 `mocks/static/`（✅ 已完成）+ `mocks/dynamic/`（待开始）
- [x] 前端环境变量化（`USE_MOCK` / `BACKEND_URL` 走 `.env`）✅ v2.5.0

---

## 十、验收标准

### 10.1 功能验收

- [x] 5 个功能模块均可正常访问
- [x] 实时数据展示正常（SSE 连接）
- [x] AI 对话功能正常
- [x] Mock 数据展示正确

### 10.2 视觉验收

- [x] 工业控制风格统一（海军蓝配色）
- [x] 数据密度高，信息展示清晰
- [x] 状态指示明确（颜色、图标）
- [x] 无明显 UI Bug

### 10.3 性能验收

- [x] 页面加载时间 < 2s（构建 258KB / gzip 82KB）
- [ ] SSE 连接稳定，无频繁断线
- [ ] 无内存泄漏

---

## 十一、技术约束与开发环境

> 本节合并自原 [FRONTEND-BRIEF.md](./FRONTEND-BRIEF.md) §7。

### 11.1 开发服务器

```bash
npm run dev    # 启动 Vite 开发服务器（端口 3000）
```

开发服务器为纯 Vite（**无 Express 中间件**），通过 `vite.config.ts` 中的 `server.proxy` 将 API 请求转发到后端：

```
/api/*    → http://localhost:8000/api/*
/latest   → http://localhost:8000/latest
/history  → http://localhost:8000/history
/health   → http://localhost:8000/health
```

后端服务需先启动（端口 8000），否则 API 请求会失败但前端仍可运行。

> ⚠️ ~~Vite proxy 目标地址硬编码~~ → ✅ 已改 `BACKEND_URL` env（v2.5 起，默认 `http://localhost:8000`）。
> 旧文档提及的 `BACKEND_URL`、`VITE_API_BASE_URL`、`VITE_SSE_URL` 均不再使用。

### 11.2 构建与检查

```bash
npm run build      # tsc -b 类型检查 + Vite 构建到 dist/
npm run lint       # ESLint 代码检查
npx tsc -b         # 仅 TypeScript 类型检查
```

### 11.3 环境变量

| 变量 | 用途 | 默认值 | 状态 |
|------|------|--------|------|
| `VITE_USE_MOCK` | 数据源开关（`api.ts` + `useSSE.ts`） | `true`（设 `false` 走真实后端） | ✅ v2.5.0 |
| `BACKEND_URL` | Vite proxy 目标地址（`vite.config.ts`） | `http://localhost:8000` | ✅ v2.5.0 |

> ⚠️ ~~`USE_MOCK = true` 硬编码~~ → ✅ 已改 `VITE_USE_MOCK` env（v2.5 起）。
> 切换数据源设 `VITE_USE_MOCK=false` 即可（无需改代码）。v2.6.5 起 Inspections/Knowledge 页也接真实 API。

### 11.4 已安装的依赖

> 详见 [CURRENT_STATE.md §2.2 依赖与版本（`package.json`）](./CURRENT_STATE.md#22-依赖与版本packagejson) 与 [`frontend/package.json`](../frontend/package.json)（类型即文档）。

### 11.5 AI 分析调用

```typescript
import { aiAnalyze } from "@/services/api";
const result = await aiAnalyze(eventData, "请分析当前告警");
// result 为 Markdown 格式字符串，用 react-markdown 渲染
```

> 即使 `USE_MOCK = true`，`aiAnalyze` 也会真实发请求到 `/api/ai-analyze`（mock 仅影响历史数据，不影响 AI 调用）。

---

## 十二、更新记录

| 日期 | 版本 | 更新内容 |
|------|------|----------|
| 2026-06-22 | v1.0 | 初始版本，完成方案规划 |
| 2026-06-23 | v2.0 | 配色从纯黑改为海军蓝；项目初始化+基础架构完成；精简文档 |
| 2026-06-23 | v2.1 | 完成 5 个页面深度开发：Dashboard（KPI+趋势图+告警流）、Alerts（筛选+详情）、Inspections（看板+详情面板）、AI Chat（Markdown+快速评估）、Knowledge（分类树+搜索+详情） |
| 2026-06-23 | v2.2 | 文档同步：与 v2.4 实际代码状态对齐；移除 server.ts / router.tsx / stores 等已废弃描述；统一引用 [CURRENT_STATE.md](./CURRENT_STATE.md) 作为事实基准 |
| 2026-06-23 | v2.5 | 文档整合：原 [FRONTEND-BRIEF.md](./FRONTEND-BRIEF.md) 内容并入本文档 §六（数据模型）、§七（SSE 协议）、§八（告警分级）、§十一（技术约束）。修复 3 处冲突（Express 代理 → Vite proxy；VITE_API_BASE_URL → 硬编码 USE_MOCK；删除"待开发"段）。文档从 14 份精简为 9 份核心 |
