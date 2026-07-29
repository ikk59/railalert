# PLAN: Maestro Railway Supervision 迁移到巡检页面

> 将 `C:\Users\tangc\Desktop\maestro-railway-supervision` 前端仪表盘，移植到 rail_ai 的 `03 · INSPECTIONS 巡检任务管理` 页面，替换原有巡检页面，并适配现有页面体系。

---

## 决策摘要

| 维度 | 决策 |
|------|------|
| **数据来源** | 直接接后端 API（新建 dispatch 模块，从现有 inspections/events 数据映射） |
| **布局策略** | 压缩为单页仪表盘（5 区域按比例缩放） |
| **依赖处理** | 安装 `motion` 包，保留动画效果 |
| **主题适配** | 适配浅色主题（#f0f4f8 背景 + cyan 强调色），与其他页面统一 |

---

## 整体架构

### 新巡检页面布局

```
+--------------------------------------------------------------------+
| 03 · INSPECTIONS  巡检任务仪表盘                    11 TASKS       |
|                                                    [VoiceFAB]      |
+--------+----------------------------------------------------------+
|DISPATCH|                                                          |
| QUEUE  |           RAILWAY MAP VIEW (SVG)                         |
|(w-72)  |           (flex-1, min-h-64)                             |
|        |                                                          |
|筛选 pills|                                                         |
|任务卡片  +---------------------------+-----------------------------+
| 列表    |     SUBJECT SPECS         |     EQUIPMENT PANEL         |
|        |     (w-1/2)               |     (w-1/2)                 |
+--------+----------------------------------------------------------+
|              PATROL SCHEDULE (Gantt Timeline, h-52)               |
+--------------------------------------------------------------------+
```

### 数据流

```
Backend                          Frontend
---------                        --------
inspections.json --+
                   +--> dispatch_mapper.py --> GET /api/dispatch/tasks     --> DispatchQueue
events (SSE) ------+                      --> GET /api/dispatch/specs     --> SubjectSpecs
                   |                      --> GET /api/dispatch/equipment --> EquipmentPanel
dispatch_config ---+                      --> GET /api/dispatch/schedule  --> PatrolSchedule

                           install_position --> (内嵌在 tasks 中)          --> RailwayMap
```

---

## Phase 1: 后端 — dispatch 数据层 + API

### 1.1 新增 Pydantic Models (`backend/models.py`)

```python
class Driver(BaseModel):
    name: str
    code: str
    avatar_url: str
    phone: str
    type: str  # "Worker" | "Drone"

class DispatchTask(BaseModel):
    id: str
    truck_id: str
    subject_type: str         # "Worker" | "Drone"
    line_direction: str       # "Upbound" | "Downbound"
    status: str               # "OnPatrol"|"Inspecting"|"Waiting"|"Alert"|"Completed"
    origin: str               # K里程 如 "K030+000"
    destination: str          # K里程 如 "K055+200"
    time_left: str            # 如 "2h 15m"
    distance_km: float
    driver: Driver
    progress_percent: int     # 0~100
    speed_kmh: float
    temperature_c: float
    fuel_percent: int
    signal_quality: str
    next_stop: str
    last_updated: str
    related_inspection_id: str  # 关联原 inspection id

class SubjectSpecs(BaseModel):
    subject_id: str
    unit_type: str            # "Worker" | "Drone"
    payload_kg: float
    coverage_km: float
    distance_today_km: float
    utilization_percent: int
    documents: dict           # {"insurance": True, "permit": True, ...}

class EquipmentItem(BaseModel):
    id: str
    code: str
    type: str                 # "Laser"|"Acoustic"|"Infrared"|"Communication"
    status: str               # "Loaded"|"Scanning"|"Assigned"|"Pending"
    label: str                # 中文名

class ScheduleEvent(BaseModel):
    id: str
    subject_id: str
    title: str
    start_time: str           # "HH:MM"
    end_time: str             # "HH:MM"
    color: str                # hex
```

### 1.2 数据映射模块 (`backend/domain/dispatch_mapper.py`)

**职责：** 从现有 `Inspection` 列表 + `dispatch_config.json` 生成 maestro 格式数据。

核心函数：

| 函数 | 输入 | 输出 | 逻辑 |
|------|------|------|------|
| `map_inspections_to_dispatch(inspections)` | `List[Inspection]` | `List[DispatchTask]` | 按 assignee_type 区分 Worker/Drone；rail_section -> lineDirection；area 拆分为 origin/destination；status 映射（待执行->Waiting, 执行中->OnPatrol, 已完成->Completed）；progress 直接复用 |
| `build_subject_specs()` | `dispatch_config.json` | `Dict[str, SubjectSpecs]` | 静态配置，按 subject_id 返回规格 |
| `build_equipment_list()` | `dispatch_config.json` | `List[EquipmentItem]` | 4 个固定装备 |
| `map_inspections_to_schedule(inspections)` | `List[Inspection]` | `List[ScheduleEvent]` | planned_start/end 映射到时间线，color 按 status/assignee_type |

**Status 映射规则：**

| 原 Inspection status | -> DispatchTask status | 说明 |
|---|---|---|
| 待执行 | Waiting | 等待出发 |
| 执行中 + progress < 80 | OnPatrol | 巡检中 |
| 执行中 + progress >= 80 | Inspecting | 接近完成，精细检测 |
| 已完成 | Completed | 任务完成 |
| 已取消 | Completed | 不再显示（或灰色） |

**Driver 生成规则：**
- 人工任务：assignee_name -> Driver(name=李工, code=W-01, type=Worker, phone=138-xxxx, avatarUrl=placeholder)
- 无人机任务：assignee_name -> Driver(name=无人机-01, code=DR-01, type=Drone, phone=N/A, avatarUrl=placeholder)

### 1.3 Seed 配置 (`backend/data/seed/dispatch_config.json`)

```json
{
  "equipment": [
    {"id": "EQ-01", "code": "LiDAR-RP", "label": "LiDAR 轨道扫描仪", "type": "Laser", "status": "Loaded"},
    {"id": "EQ-02", "code": "UT-Scanner", "label": "超声波探伤仪", "type": "Acoustic", "status": "Scanning"},
    {"id": "EQ-03", "code": "IR-Thermal", "label": "接触网热成像仪", "type": "Infrared", "status": "Assigned"},
    {"id": "EQ-04", "code": "5G-Relay", "label": "5G 中继模组", "type": "Communication", "status": "Loaded"}
  ],
  "subject_specs": {
    "W-01": {"unit_type": "Worker", "payload_kg": 12.5, "coverage_km": 8.0, "distance_today_km": 15.2, "utilization_percent": 72, "documents": {"window_permit": true, "flaw_cert": true, "safety_clearance": true}},
    "W-02": {"unit_type": "Worker", "payload_kg": 10.8, "coverage_km": 6.5, "distance_today_km": 12.0, "utilization_percent": 60, "documents": {"window_permit": true, "flaw_cert": true, "safety_clearance": true}},
    "DR-01": {"unit_type": "Drone", "payload_kg": 3.2, "coverage_km": 25.0, "distance_today_km": 42.5, "utilization_percent": 85, "documents": {"window_permit": true, "flaw_cert": true, "safety_clearance": true}},
    "DR-02": {"unit_type": "Drone", "payload_kg": 2.8, "coverage_km": 20.0, "distance_today_km": 35.0, "utilization_percent": 70, "documents": {"window_permit": true, "flaw_cert": false, "safety_clearance": true}}
  }
}
```

### 1.4 新路由 (`backend/routers/dispatch.py`)

```python
router = APIRouter(prefix="/api/dispatch", tags=["dispatch"])

GET /api/dispatch/tasks       -> List[DispatchTask]
GET /api/dispatch/specs/{id}  -> SubjectSpecs
GET /api/dispatch/equipment   -> List[EquipmentItem]
GET /api/dispatch/schedule    -> List[ScheduleEvent]
```

### 1.5 注册路由 (`backend/main.py`)

```python
from routers import dispatch
app.include_router(dispatch.router)
```

---

## Phase 2: 前端 — 基础搭建

### 2.1 安装依赖

```bash
cd frontend && npm install motion
```

### 2.2 类型定义 (`frontend/src/types/railway.ts`)

新增以下类型：

```typescript
export type SubjectType = 'Worker' | 'Drone'
export type LineDirection = 'Upbound' | 'Downbound'
export type DispatchStatus = 'OnPatrol' | 'Inspecting' | 'Waiting' | 'Alert' | 'Completed'
export type EquipmentStatus = 'Loaded' | 'Scanning' | 'Assigned' | 'Pending'
export type StatusFilter = 'All' | 'Upbound Line' | 'Downbound Line' | 'Worker' | 'Drone' | 'Alert'

export interface Driver {
  name: string
  code: string
  avatar_url: string
  phone: string
  type: SubjectType
}

export interface DispatchTask {
  id: string
  truck_id: string
  subject_type: SubjectType
  line_direction: LineDirection
  status: DispatchStatus
  origin: string
  destination: string
  time_left: string
  distance_km: number
  driver: Driver
  progress_percent: number
  speed_kmh: number
  temperature_c: number
  fuel_percent: number
  signal_quality: string
  next_stop: string
  last_updated: string
  related_inspection_id: string
}

export interface SubjectSpecs {
  subject_id: string
  unit_type: SubjectType
  payload_kg: number
  coverage_km: number
  distance_today_km: number
  utilization_percent: number
  documents: Record<string, boolean>
}

export interface EquipmentItem {
  id: string
  code: string
  label: string
  type: string
  status: EquipmentStatus
}

export interface ScheduleEvent {
  id: string
  subject_id: string
  title: string
  start_time: string
  end_time: string
  color: string
}
```

### 2.3 API 函数 (`frontend/src/services/api.ts`)

```typescript
export async function getDispatchTasks(): Promise<DispatchTask[]> {
  return request<DispatchTask[]>('/api/dispatch/tasks')
}

export async function getSubjectSpecs(id: string): Promise<SubjectSpecs> {
  return request<SubjectSpecs>(`/api/dispatch/specs/${id}`)
}

export async function getEquipment(): Promise<EquipmentItem[]> {
  return request<EquipmentItem[]>('/api/dispatch/equipment')
}

export async function getDispatchSchedule(): Promise<ScheduleEvent[]> {
  return request<ScheduleEvent[]>('/api/dispatch/schedule')
}
```

---

## Phase 3: 前端组件迁移

### 组件文件映射

| Maestro 源文件 | -> rail_ai 目标文件 | 关键改动 |
|---|---|---|
| `src/components/DispatchQueue.tsx` | `features/inspections/dashboard/DispatchQueue.tsx` | mock -> API、深色 -> 浅色、联动逻辑改为 props |
| `src/components/MapView.tsx` | `features/inspections/dashboard/RailwayMap.tsx` | 去掉 ECharts 模式、适配浅色、设备位置用 install_position |
| `src/components/VehicleSpecs.tsx` | `features/inspections/dashboard/SubjectSpecs.tsx` | mock -> API、SVG 插图调整线条风格 |
| `src/components/LoadPlanning.tsx` | `features/inspections/dashboard/EquipmentPanel.tsx` | mock -> API |
| `src/components/FreightSchedule.tsx` | `features/inspections/dashboard/PatrolSchedule.tsx` | mock -> API、去掉 ECharts Gantt、只保留 CSS 时间线 |
| (无) | `features/inspections/dashboard/index.ts` | barrel export |

### 主题适配规则（深色 -> 浅色）

| 深色原值 | -> 浅色替换值 | 用途 |
|---|---|---|
| `bg-[#0f172a]` | `bg-white` | 卡片背景 |
| `bg-[#1e293b]` | `bg-[#f8fafc]` | 二级表面 |
| `text-white` | `text-[#0f172a]` | 主文字 |
| `text-slate-400` | `text-[#475569]` | 次文字 |
| `text-slate-500` | `text-[#64748b]` | 弱文字 |
| `border-slate-700` | `border-[#e2e8f0]` | 边框 |
| `bg-blue-500/20` | `bg-[rgba(0,102,255,0.1)]` | 强调色背景 |
| `text-cyan-400` | `text-[#0066ff]` | 强调色文字 |
| `text-emerald-400` | `text-[#059669]` | 成功色 |
| `text-amber-400` | `text-[#d97706]` | 警告色 |
| `text-red-400` | `text-[#dc2626]` | 危险色 |
| SVG 轨道 `stroke=#60a5fa` | `stroke=#0066ff` | 轨道主色 |
| SVG 轨道 `stroke=#a78bfa` | `stroke=#7c3aed` | 下行线色 |
| Map grid `stroke=#1e293b` | `stroke=#e2e8f0` | 网格线 |

### 各组件详细改动

#### 3.1 `DispatchQueue.tsx`

- **Props 接口**：
  ```typescript
  interface DispatchQueueProps {
    tasks: DispatchTask[]
    selectedId: string | null
    onSelect: (taskId: string) => void
    isLoading: boolean
  }
  ```
- **筛选 pills**：保留 6 个（All / 上行线 / 下行线 / 人工 / 无人机 / 告警），纯前端过滤
- **任务卡片**：
  - Mission ID + 方向 badge
  - Status badge（带中文映射：OnPatrol=巡检中, Inspecting=检测中, Waiting=待命, Alert=告警, Completed=已完成）
  - 路线（MapPin icon + origin -> destination）
  - 剩余时间 + 距离
  - Driver 头像 + 名称 + 类型标识
  - 动画条纹进度条（保留 CSS @keyframes，颜色适配浅色主题）
- **样式**：白色卡片 + `#e2e8f0` 边框 + 悬停阴影

#### 3.2 `RailwayMap.tsx`

- **Props 接口**：
  ```typescript
  interface RailwayMapProps {
    tasks: DispatchTask[]
    selectedId: string | null
    devicePositions?: Array<{install_position: string, rail_section: string}>
  }
  ```
- **保留**：SVG 铁路轨道（上行线 + 下行线 + 枕木 + 接触网 + 里程标）
- **保留**：无人机 FOV 扫描锥体（选中无人机时显示）
- **保留**：选中目标脉冲标记
- **保留**：底部遥测 HUD（电池/速度/温度/信号）
- **删除**：ECharts 模式切换按钮和 ECharts 渲染逻辑
- **新增**：设备位置标记点（从 devicePositions 渲染，小圆点 + K里程标签）
- **适配**：浅色背景下的 SVG 颜色调整（见主题适配表）
- **保留**：缩放控制 + 模拟开关

#### 3.3 `SubjectSpecs.tsx`

- **Props 接口**：
  ```typescript
  interface SubjectSpecsProps {
    specs: SubjectSpecs | null
    isLoading: boolean
  }
  ```
- **保留**：SVG 插图（无人机四旋翼 / 工人探伤车）
- **调整**：SVG 线条颜色从白色调改为深色线条（适配浅色背景）
- **保留**：2x2 指标网格
- **保留**：3 个资质徽章（天窗准许 / 探伤合格 / 安全上岗）
- **无数据时**：显示占位提示

#### 3.4 `EquipmentPanel.tsx`

- **Props 接口**：
  ```typescript
  interface EquipmentPanelProps {
    equipment: EquipmentItem[]
    isLoading: boolean
  }
  ```
- **保留**：装备列表 + 状态徽章
- **状态中文映射**：Loaded=已挂载, Scanning=探伤中, Assigned=已指派, Pending=待命中
- **保留**：Add 按钮（可连接后续功能）
- **样式**：白色卡片 + 浅色边框

#### 3.5 `PatrolSchedule.tsx`

- **Props 接口**：
  ```typescript
  interface PatrolScheduleProps {
    events: ScheduleEvent[]
    isLoading: boolean
  }
  ```
- **保留**：CSS 自定义时间线（8:00-20:00 + NOW 红线）
- **删除**：ECharts Gantt 模式和切换按钮
- **保留**：4 行单元时间线（PAT-01, DR-01, PAT-02, DR-02）
- **保留**：搜索 + 缩放控件
- **保留**：双视图切换（巡检单元 / 工单列表）
- **样式**：浅色背景 + 彩色事件块

---

## Phase 3.6: `InspectionsPage.tsx` 重写

核心结构：

- 保留 `PageHeader` 组件（code="03 · INSPECTIONS", title="巡检任务仪表盘"）
- 上半区 3 列：DispatchQueue (w-72) + RailwayMap (flex-1) + 右侧 (w-80, SubjectSpecs + EquipmentPanel)
- 下半区：PatrolSchedule 时间线
- 保留 VoiceFAB + QuickAnswerBar
- 使用 `useDispatchData` hook 管理数据加载
- 去掉了原来的 KPI 卡片、AgentDecisionLog、SchedulingCards、TaskDetailPanel

### 新 Hook: `useDispatchData` (`hooks/useDispatchData.ts`)

- 并行请求 4 个 dispatch API
- 当 selectedId 变化时重新请求 specs
- 返回 `{ tasks, specs, equipment, schedule, isLoading, error }`

---

## Phase 4: 清理 + 验证

### 删除旧文件

```
frontend/src/features/inspections/AgentDecisionLog.tsx
frontend/src/features/inspections/InspectionGantt.tsx
frontend/src/features/inspections/SchedulingCards.tsx
frontend/src/features/inspections/TaskDetailPanel.tsx
```

### 更新引用

- 检查其他文件是否 import 了被删除的组件（预计无）
- 更新 `AGENTS.md` File Impact Map

### 验证清单

```bash
# 后端
cd backend && pytest tests/test_api.py -v

# 前端
cd frontend && npm run lint && npx tsc -b

# 全量
cd backend && pytest tests/ -v
```

---

## 文件变更总览

### 后端新增

| 文件 | 说明 |
|------|------|
| `backend/routers/dispatch.py` | 4 个 dispatch API 端点 |
| `backend/domain/dispatch_mapper.py` | Inspection -> Dispatch 数据映射 |
| `backend/data/seed/dispatch_config.json` | 装备 + 规格静态配置 |

### 后端修改

| 文件 | 改动 |
|------|------|
| `backend/models.py` | +6 个 Pydantic models |
| `backend/main.py` | +1 行 router 注册 |

### 前端新增

| 文件 | 说明 |
|------|------|
| `frontend/src/features/inspections/dashboard/DispatchQueue.tsx` | 调度队列（左侧面板） |
| `frontend/src/features/inspections/dashboard/RailwayMap.tsx` | SVG 铁路地图（中央） |
| `frontend/src/features/inspections/dashboard/SubjectSpecs.tsx` | 单元规格（右上） |
| `frontend/src/features/inspections/dashboard/EquipmentPanel.tsx` | 装备面板（右下） |
| `frontend/src/features/inspections/dashboard/PatrolSchedule.tsx` | 时间线（底部） |
| `frontend/src/features/inspections/dashboard/index.ts` | barrel export |
| `frontend/src/hooks/useDispatchData.ts` | 数据加载 hook |

### 前端修改

| 文件 | 改动 |
|------|------|
| `frontend/src/pages/InspectionsPage.tsx` | 完整重写 |
| `frontend/src/types/railway.ts` | +dispatch 相关类型 |
| `frontend/src/services/api.ts` | +4 个 API 函数 |

### 前端删除

| 文件 |
|------|
| `frontend/src/features/inspections/AgentDecisionLog.tsx` |
| `frontend/src/features/inspections/InspectionGantt.tsx` |
| `frontend/src/features/inspections/SchedulingCards.tsx` |
| `frontend/src/features/inspections/TaskDetailPanel.tsx` |

### 依赖安装

```bash
cd frontend && npm install motion
```

---

## 执行顺序

1. **Phase 1** — 后端（models -> dispatch_config seed -> mapper -> router -> main.py 注册）
2. **Phase 2** — 前端基础（npm install -> types -> api.ts）
3. **Phase 3** — 组件迁移（DispatchQueue -> RailwayMap -> SubjectSpecs -> EquipmentPanel -> PatrolSchedule -> InspectionsPage 重写 -> useDispatchData hook）
4. **Phase 4** — 清理旧组件 + 验证（lint + tsc + pytest）

预计工作量：**约 15-20 个文件操作**，分 4 步执行，每步可独立验证。
