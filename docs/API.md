# 后端 API 文档

> FastAPI 后端接口参考，端口 8000
>
> **代码实际状态**以 [CURRENT_STATE.md](./CURRENT_STATE.md) 为准。

---

## 基础信息

| 项目 | 值 |
|------|------|
| 框架 | FastAPI 0.109.0 |
| 入口 | `backend/main.py` |
| 启动命令 | `uvicorn main:app --reload --host 0.0.0.0 --port 8000` |
| Swagger 文档 | http://localhost:8000/docs |
| CORS | 由 `ALLOWED_ORIGINS` env 控制（逗号分隔多源），默认 `http://localhost:3000` |

---

## 接口列表

### GET `/`

系统信息。

**响应示例**：
```json
{
  "message": "铁路轨道异常检测系统 API",
  "status": "running"
}
```

---

### GET `/health`

健康检查 + 运行状态。

**响应示例**：
```json
{
  "status": "healthy",
  "version": "0.1.0",
  "uptime_seconds": 123.45,
  "data_count": 42,
  "sse_clients": 1,
  "counters": {
    "mqtt_msgs_total": 100,
    "ai_calls_total": 5,
    "ai_errors_total": 0,
    "sse_connections_total": 3
  }
}
```

> 增加 `mqtt_connected` 字段，实时反映 MQTT Broker 连接状态。

---

### GET `/api/events/recent`

获取最近 50 条监测数据。

**响应示例**：
```json
[
  {
    "device_id": "rail_cam_01",
    "device_name": "轨道高清智能摄像头",
    "alarm_id": "rail_cam_01_1713340800",
    "alarm_level": "紧急告警",
    "confidence": 0.92,
    "foreign_body_type": "石块",
    "timestamp": 1713340800
  }
]
```

**说明**：
- 返回 SQLite 数据库的最后 50 条记录
- 若无数据返回空数组 `[]`

---

### GET `/api/stream`

SSE 实时数据流。

**协议**：[Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events)

**行为**：
1. 连接建立后，先推送最近 10 条历史数据（`main.py:50-52`，**每条间隔 100ms**）
2. 之后持续推送新收到的 MQTT 数据
3. 30 秒无新数据时发送 keepalive 心跳（`: keepalive\n\n`）

**数据格式**：

SSE 流包含两类消息，通过 `type` 字段区分：

1. **完整检测事件**（无 `type` 字段或 `type` 不存在）：
```
data: {"device_id":"rail_cam_01","alarm_id":"rail_cam_01_1713340800",...}\n\n
```

2. **Agent 流水线中间事件**（增，`type: "agent_pipeline_progress"`）：
```
data: {"type":"agent_pipeline_progress","alarm_id":"rail_cam_01_1713340800","agent_id":"perception","agent_name":"感知Agent","duration_ms":5,"status":"success"}\n\n
```

每条告警在 4-Agent 流水线处理过程中，每个 Agent 完成后会广播一条中间事件，前端可据此实时展示流水线进度。

**响应头**：
```
Content-Type: text/event-stream
Cache-Control: no-cache
Connection: keep-alive
X-Accel-Buffering: no
```

**前端连接方式**：
```typescript
const eventSource = new EventSource('http://localhost:8000/api/stream');
eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  // 处理数据
};
```

---

### GET `/api/inspections`

获取全部巡检任务列表。

**响应示例**：
```json
[
  {
    "id": "INSP-001",
    "title": "下行线 K050-K060 常规巡检",
    "rail_section": "下行线",
    "area": "K050+000 ~ K060+000",
    "planned_start": "2026-06-22 06:00",
    "planned_end": "2026-06-22 10:00",
    "actual_start": "2026-06-22 06:05",
    "actual_end": "2026-06-22 09:48",
    "assignee_type": "人工",
    "assignee_name": "李工",
    "status": "已完成",
    "priority": "中",
    "progress": 100,
    "result": {
      "issues_found": 1,
      "description": "K055+200 处发现小型塑料垃圾，已清理。",
      "images_count": 4
    },
    "created_at": "2026-06-21 16:00"
  }
]
```

**说明**：
- 数据来自 SQLite `inspections` 表
- 后端启动时若表为空，自动从 `backend/data/seed/inspections.json` 导入种子数据

---

### GET `/api/inspections/scheduling`

Agent 智能调度建议。按 `rail_section` 聚合近 7 天告警热度，比对各区段巡检覆盖情况，输出巡检页 KPI 与调度建议列表。纯规则引擎（零 AI 成本）。

**响应示例**：
```json
{
  "kpis": {
    "online_devices": 10,
    "total_devices": 10,
    "agent_monitoring": 3,
    "today_anomalies": 17,
    "pending_inspections": 2
  },
  "recommendations": [
    {
      "rail_section": "下行线",
      "urgency": "high",
      "alert_count": 12,
      "level_breakdown": {"紧急告警": 3, "重要告警": 5, "一般告警": 4},
      "weighted_score": 23,
      "last_alert_at": "07-25 14:30",
      "coverage": "stale",
      "days_since_inspection": 6,
      "related_task_id": null,
      "reason": "近7天 12 起告警（紧急3/重要5/一般4），最近巡检在 6 天前",
      "suggested_action": "建议优先安排巡检",
      "agent_source": "decision_agent"
    }
  ],
  "generated_at": "2026-07-25 14:35:00"
}
```

| 字段 | 说明 |
|------|------|
| `kpis.online_devices` / `total_devices` | 最新事件 `device_status="online"` 的去重设备数 / 总设备数 |
| `kpis.agent_monitoring` | 近 24h 有告警的去重区段数 |
| `kpis.today_anomalies` | 今日检测事件数 |
| `kpis.pending_inspections` | `status="待执行"` 的巡检任务数 |
| `recommendations[].urgency` | `high` / `medium` / `low` |
| `recommendations[].level_breakdown` | 该区段近 7 天各等级告警数 |
| `recommendations[].weighted_score` | 等级加权和（紧急×3 / 重要×2 / 一般×1） |
| `recommendations[].coverage` | `covered`（有在途任务）/ `stale`（>3 天未巡检）/ `ok`（3 天内）/ `none`（无记录） |
| `recommendations[].days_since_inspection` | 距上次完成巡检天数（无记录为 `null`） |
| `recommendations[].related_task_id` | 该区段在途巡检任务 ID（无则 `null`），前端用于联动高亮 |
| `recommendations[].agent_source` | 叙事标记：`"decision_agent"`（增，表明此建议由决策 Agent 输出） |

**评分规则**：覆盖缺口（stale/none）+5、在途任务 -3、24h 内 ≥2 起紧急 +6；总分 ≥15 为 high，≥7 为 medium，否则 low。列表按 urgency → weighted_score 降序排列。

**实现细节**：
- 数据源：`detection_repo.get_all()` + `inspection_repo.get_all()`，内存聚合
- 关联键：告警与巡检任务共享 `rail_section` 字段
- 业务逻辑：`backend/domain/inspection_scheduling.py`

---

## 巡检调度（Dispatch）

巡检页仪表盘数据域。读端点从 `inspections` 表实时映射；写端点（v4.7.0 新增）落库到 `inspections` / `equipment_overrides` 表。映射逻辑见 `backend/domain/dispatch_mapper.py`。

### GET `/api/dispatch/tasks`

调度队列。将每个 Inspection 映射为 DispatchTask（含线向/状态/里程/驾驶员/遥测）。

**响应示例**：
```json
[
  {
    "id": "RL-DN-001",
    "truck_id": "W-01",
    "subject_type": "Worker",
    "line_direction": "Downbound",
    "status": "Completed",
    "origin": "K050+000",
    "destination": "K060+000",
    "time_left": "0m",
    "distance_km": 10,
    "driver": {"name": "李工", "code": "W-01", "avatar_url": "", "phone": "138-0011-0001", "type": "Worker"},
    "progress_percent": 100,
    "speed_kmh": 4.0,
    "temperature_c": 26.0,
    "fuel_percent": 92,
    "signal_quality": "Line Radio",
    "next_stop": "K060+000",
    "last_updated": "—",
    "related_inspection_id": "INSP-001"
  }
]
```

| 字段 | 说明 |
|------|------|
| `id` | 派生 id：`RL-{UP\|DN}-{INSP编号}` |
| `subject_type` | `Worker` / `Drone`（由 `assignee_type` 人工/无人机 映射） |
| `line_direction` | `Upbound` / `Downbound`（由 `rail_section` 上行线/下行线 映射） |
| `status` | `OnPatrol` / `Inspecting`（执行中按进度 ≥80 分流）/ `Waiting`（待执行）/ `Completed`（已完成/已取消） |
| `related_inspection_id` | 源 Inspection id，写端点与前端联动用 |

---

### GET `/api/dispatch/specs/{subject_id}`

单元规格（装备重量/覆盖里程/今日里程/利用率/资质）。`subject_id` 形如 `DR-01` / `W-01`，未命中返回空 Worker 规格。

---

### GET `/api/dispatch/equipment`

传感器装备列表（4 项），状态读时合并 `equipment_overrides` 覆盖。

**响应示例**：
```json
[
  {"id": "EQ-01", "code": "LiDAR-RP", "label": "LiDAR 轨道扫描仪", "type": "Laser", "status": "Loaded"}
]
```

`status`：`Loaded` / `Scanning` / `Assigned` / `Pending`。

---

### GET `/api/dispatch/schedule`

排班时间线事件（仅 `planned_start` 落在 now-1d ~ now+2d 窗口、非已取消的巡检）。

**响应示例**：
```json
[
  {
    "id": "sched-INSP-002",
    "subject_id": "PAT-01",
    "title": "下行线 K075+000 无人机-01",
    "start_time": "14:00",
    "end_time": "15:30",
    "color": "orange",
    "rail_section": "下行线",
    "area": "K075+000 ~ K085+000",
    "assignee_name": "无人机-01",
    "assignee_type": "Drone",
    "status": "Waiting",
    "priority": "高"
  }
]
```

---

### POST `/api/dispatch/tasks`（v4.7.0）

新建巡检任务。生成自增 `INSP-xxx` id，`planned_start=now`、`planned_end=now+2h`（格式 `YYYY-MM-DD HH:MM`），status=待执行，progress=0。

**请求体**：
```json
{
  "lineType": "上行线",
  "assigneeName": "无人机-01",
  "roleType": "DRONE",
  "mileageRange": "K100+000 ~ K110+000",
  "priority": "高"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `lineType` | string | 是 | `上行线` / `下行线` |
| `assigneeName` | string | 是 | 人员/无人机名（见 dispatch_config `worker_codes`） |
| `roleType` | string | 是 | `WORKER` / `DRONE`（决定 assignee_type 人工/无人机） |
| `mileageRange` | string | 是 | 里程区间，按 `~` 拆 origin/destination，按 `K(\d+)` 算距离 |
| `priority` | string | 否 | `高`/`中`/`低`，默认 `中` |

**响应**：`201` + 新建任务的 DispatchTask（同 `GET /api/dispatch/tasks` 单项）。

---

### PUT `/api/dispatch/equipment/{id}`（v4.7.0）

循环切换装备状态：`Loaded → Scanning → Assigned → Pending → Loaded`，覆盖写入 `equipment_overrides` 表。

**响应**：`200` + 更新后的 EquipmentItem；`id` 不存在 → `404`。

---

### PUT `/api/dispatch/schedule/{id}`（v4.7.0）

更新某巡检的排班时间窗。`id` 形如 `sched-INSP-xxx`（去前缀定位 Inspection），保留原日期仅替换 `HH:MM`。

**请求体**：
```json
{"start_time": "09:30", "end_time": "11:00"}
```

**响应**：`200` + 更新后的 ScheduleEvent；Inspection 不存在 → `404`；时间格式非法 → `400`；更新后超出显示窗口 → `404`。

---

### POST `/api/dispatch/schedule/replan`（v4.7.0）

对窗口内未完成任务（待执行/执行中）错峰重排：按序交替 ±偏移并 clamp 到当天 06:00–22:00，逐个落库。

**响应**：`200` + 重排后的完整 `ScheduleEvent[]`。

---

### POST `/api/dispatch/suggestions/apply`（v4.7.0）

由 Agent 调度建议创建并派发巡检任务（默认无人机-01 / DRONE / `K100~K110`，title 含建议动作）。

**请求体**：
```json
{
  "rail_section": "上行线",
  "suggested_action": "建议优先安排巡检",
  "priority": "高"
}
```

**响应**：`201` + 新建任务的 DispatchTask。

---

### GET `/api/knowledge`

获取知识库全部分类数据。

**响应示例**：
```json
{
  "devices": [...],
  "repairs": [...],
  "regulations": [...],
  "cases": [...]
}
```

**说明**：
- 数据来自 SQLite `knowledge_items` 表，按 `category` 列分组返回
- 后端启动时若表为空，自动从 `backend/data/seed/knowledge.json` 导入种子数据
- 每个条目的业务分类标签保留在 `category` 字段中（如"轨道设备"），存储桶 key 为 JSON 顶层 key（如 `devices`）
- 每个条目附带 `reference_count` 字段（Agent/Chat 引用计数）

---

### GET `/api/knowledge/search`

语义搜索知识库，向量搜索优先，降级关键词匹配。

**查询参数**：

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `q` | string | 是 | 搜索关键词 |
| `category` | string | 否 | 分类过滤：`devices` / `repairs` / `regulations` / `cases` |
| `top_k` | int | 否 | 返回条数（默认 10） |

**响应示例**：
```json
{
  "source": "vector",
  "items": [
    {"text": "K100+200 落石事件...", "score": 0.87, "source": "CASE-001", "category": "cases", "title": "K100+200 落石侵入限界"}
  ]
}
```

| 字段 | 说明 |
|------|------|
| `source` | 搜索来源：`vector`（ChromaDB 语义）或 `keyword`（降级） |
| `items[].score` | 相关度分数（0~1） |
| `items[].source` | 知识条目 ID |

---

### GET `/api/knowledge/stats`

知识库聚合统计。

**响应示例**：
```json
{
  "total": 27,
  "total_references": 42,
  "covered_categories": 3,
  "total_categories": 4,
  "today_agent_refs": 5
}
```

| 字段 | 说明 |
|------|------|
| `total` | 知识条目总数 |
| `total_references` | 累计被引用次数 |
| `covered_categories` | 有引用的分类数 |
| `total_categories` | 总分类数 |
| `today_agent_refs` | 今日 Agent 决策中调用 search_knowledge 的次数 |

---

### GET `/api/analytics`

数据分析聚合接口，Dashboard 图表数据源。

**响应结构**：
```json
{
  "trend": [
    {"time": "07-22 00:00", "total": 12, "紧急告警": 2, "重要告警": 4, "一般告警": 6}
  ],
  "distribution": [
    {"type": "金属碎片", "count": 45, "percentage": 28.1}
  ],
  "levelStats": [
    {"level": "一般告警", "count": 60, "percentage": 37.5}
  ],
  "topDevices": [
    {"name": "高清网络球机-01", "count": 28}
  ],
  "environment": [
    {"time": "15:33:20", "temperature": 25.3, "humidity": 62, "light": 820}
  ],
  "summary": {
    "totalAlerts": 160,
    "avgPerHour": 6.7,
    "peakHour": "07-22 12:00",
    "topType": "金属碎片",
    "criticalRate": 26.3,
    "todayDetections": 49,
    "todayAlerts": 17,
    "onlineDevices": 10,
    "totalDevices": 10,
    "onlineRate": 100.0,
    "avgConfidence": 0.547
  },
  "trends": {
    "totalAlerts": 160,
    "todayDetections": 49,
    "onlineDevices": 10,
    "onlineRate": 100.0,
    "avgConfidence": 0.547
  }
}
```

**字段说明**：

| 顶层 key | 说明 |
|----------|------|
| `trend` | 4 小时桶聚合趋势（最近 12 桶，不足时回填模拟数据） |
| `distribution` | 异物类型分布（按数量降序） |
| `levelStats` | 告警等级统计 |
| `topDevices` | Top 10 告警设备排名 |
| `environment` | 最近 20 条事件的温湿度/光照 |
| `summary` | KPI 卡片数据 |
| `trends` | 趋势变化量（KPI 卡片箭头） |

**实现细节**：
- 数据源：SQLite `detections` 表全量读取后内存聚合
- 无分页，数据量增长后需优化
- 前端 `useAnalytics` hook 每 8 秒轮询一次

---

### GET `/api/knowledge/{knowledge_id}/neighbors`

返回与指定知识条目直接关联的 Top-N 邻居节点（同分类 +0.3 / 共享标签 +0.2/个 / 同位置 +0.3 / 同异物 +0.3，weight ≥ 0.3）。

**查询参数**：

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `top_k` | int | 否 | 返回邻居数（默认 8） |

**响应示例**：
```json
{
  "nodes": [
    {"id": "CASE-001", "title": "K100+200 落石侵入限界", "category": "cases", "refs": 3, "weight": 0.7}
  ],
  "edges": [
    {"source": "DEV-001", "target": "CASE-001", "weight": 0.7}
  ]
}
```

---

### GET `/api/knowledge/{knowledge_id}/citations`

返回引用了指定知识条目的 Agent/Chat 决策记录。

**响应示例**：
```json
{
  "total": 5,
  "citations": [
    {
      "knowledge_id": "CASE-001",
      "source_type": "agent_decision",
      "source_id": "uuid-xxx",
      "alarm_id": "DEV-015_1721635200",
      "action": "confirm",
      "confidence": 0.91,
      "decision_source": "ai",
      "created_at": "2026-07-22T14:30:00"
    }
  ]
}
```

| 字段 | 说明 |
|------|------|
| `source_type` | `"agent_decision"` 或 `"chat_message"` |
| `source_id` | 决策 ID 或消息 ID |
| `alarm_id` | 关联告警 ID（仅 agent_decision 时有值） |
| `action` / `confidence` / `decision_source` | 从 `agent_decisions` 表 JOIN 获取（仅 agent_decision 时） |

---

### GET `/api/knowledge/{knowledge_id}/related-alerts`

返回经由 Agent 决策引用了指定知识条目的关联告警列表。

**响应示例**：
```json
{
  "items": [
    {
      "alarm_id": "DEV-015_1721635200",
      "alarm_level": "紧急告警",
      "device_name": "DEV-015",
      "install_position": "K120+500",
      "foreign_body_type": "落石",
      "action": "confirm",
      "confidence": 0.91,
      "created_at": "2026-07-22 14:30:00"
    }
  ]
}
```

**说明**：
- 从 `knowledge_references` 反查引用过该条目的 `alarm_id`，再聚合对应告警事件
- 无关联告警时返回 `{"items": []}`

---

### POST `/api/knowledge`

创建知识条目。ID 由后端按分类前缀自动生成（`DEV-` / `RPR-` / `REG-` / `CASE-` + 8 位短码）。创建后同步重建向量索引（向量库不可用时静默跳过）。

**请求体**：
```json
{
  "category": "devices",
  "item": {
    "title": "轨旁摄像头",
    "location": "K100+200",
    "model": "TC-2000",
    "tags": ["摄像头", "轨旁"],
    "description": "…"
  }
}
```

| 字段 | 必填 | 说明 |
|------|------|------|
| `category` | ✅ | `devices` / `repairs` / `regulations` / `cases` |
| `item.title` | ✅ | 条目名称 |
| `item.description` | 否 | 默认 `""` |
| `item.tags` | 否 | 默认 `[]` |
| 分类专属字段 | 否 | 如 devices: location/model/manufacturer；cases: foreign_body/alarm_level 等 |

**响应**：`201` 返回完整条目（含生成的 `id`）。错误：`422` 分类非法或 title 缺失。

---

### PUT `/api/knowledge/{knowledge_id}`

更新知识条目（整体替换），同步重建向量索引。请求体同 POST。**响应**：`200` 返回更新后的条目；`404` ID 不存在。

---

### DELETE `/api/knowledge/{knowledge_id}`

删除知识条目，同时清除其向量索引和 `knowledge_references` 引用日志。**响应**：`204`；`404` ID 不存在。

---

### POST `/api/knowledge/upload`

上传文档（multipart/form-data），解析全文后创建知识条目：全文存入 `description`，文件名存入 `source_file`，自动切块进入向量索引。

**表单字段**：

| 字段 | 必填 | 说明 |
|------|------|------|
| `file` | ✅ | TXT / MD / DOCX，最大 5 MB |
| `category` | ✅ | 目标分类 |
| `title` | 否 | 默认取文件名（去扩展名） |

**响应**：`201` 返回创建的条目。错误：`422` 格式不支持 / 内容为空 / 分类非法。

---

### PUT `/api/alerts/{alarm_id}/status`

更新指定告警的人工确认状态。

**请求体**：
```json
{
  "status": "已确认"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `status` | string | 是 | 仅允许 `"未确认"` 或 `"已确认"` |

**成功响应**（200）：
返回 merge 后的完整事件对象：
```json
{
  "alarm_id": "rail_cam_01_1713340800",
  "alarm_status": "已确认",
  "alarm_level": "紧急告警",
  "device_id": "rail_cam_01",
  "...": "..."
}
```

**错误响应**：
- `404`：`alarm_id` 不存在
- `422`：`status` 不是 `"未确认"` / `"已确认"`

**说明**：
- 原始 MQTT 事件流保持不可变；状态覆盖写入 `alert_overrides` 表
- 成功后会向所有 SSE 客户端广播该 merge 后的事件，前端实时同步

---

### GET `/api/alerts`

获取告警列表，包含 Agent 分析建议。

**查询参数**：
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `status` | string | 否 | 过滤状态：`pending_review` / `approved` / `overridden` / `dismissed` |

**响应示例**：
```json
[
  {
    "alarm_id": "rail_cam_01_1713340800",
    "alarm_level": "紧急告警",
    "alarm_status": "未确认",
    "device_id": "rail_cam_01",
    "foreign_body_type": "石块",
    "confidence": 0.92,
    "timestamp": 1713340800,
    "agent_action": "escalate",
    "agent_confidence": 0.55,
    "agent_reasoning": "石块异物30cm位于轨道中心，置信度中等，建议人工复核",
    "agent_source": "orchestrator",
    "decided_by": "agent",
    "review_status": "pending_review"
  }
]
```

> `review_status` 派生规则：人工已审批 → `approved` / `overridden` / `dismissed`；Agent 建议为 `escalate` 且未审批 → `pending_review`；`confirm` / `ignore` 视为自动处理，字段为 `null`。

---

### GET `/api/alerts/{alarm_id}/decisions`

获取单条告警的决策历史时间线。

**响应示例**：
```json
[
  {
    "id": "decision-001",
    "alarm_id": "rail_cam_01_1713340800",
    "source": "ai",
    "action": "confirm",
    "confidence": 0.85,
    "reasoning": "石块异物30cm位于轨道中心，建议确认",
    "human_action": null,
    "human_notes": null,
    "created_at": "2026-07-16T15:32:00"
  },
  {
    "id": "decision-001",
    "alarm_id": "rail_cam_01_1713340800",
    "source": "ai",
    "action": "confirm",
    "confidence": 0.85,
    "reasoning": "石块异物30cm位于轨道中心，建议确认",
    "human_action": "approve",
    "human_notes": "同意处置",
    "created_at": "2026-07-16T15:33:00"
  }
]
```

---

### GET `/api/alerts/{alarm_id}/similar-cases`

查找与指定告警最相似的 Top-3 历史案例（向量搜索 `cases` 分类）。

**响应示例**：
```json
{
  "items": [
    {"text": "K100+200 落石侵入限界", "score": 0.85, "source": "CASE-001", "category": "cases", "title": "K100+200 落石侵入限界"}
  ]
}
```

**说明**：
- 从告警数据提取 `foreign_body_type` + `alarm_level` + `install_position` 拼接查询
- 向量搜索不可用、异常或返回空时降级为关键词匹配（加权字符重叠评分）
- 命中结果同时增加对应知识条目的 `reference_count`

**错误响应**：
- `404`：`alarm_id` 不存在

---

### GET `/api/alerts/{alarm_id}/cited-knowledge`

返回该告警的 Agent 决策实际引用过的知识条目。

**响应示例**：
```json
{
  "items": [
    {
      "id": "CASE-001",
      "title": "K100+200 落石侵入限界",
      "category": "cases",
      "reference_count": 12
    }
  ]
}
```

**说明**：
- 基于 `knowledge_references` 中该 `alarm_id` 的引用记录去重后返回条目摘要
- 无引用时返回 `{"items": []}`

**错误响应**：
- `404`：`alarm_id` 不存在

---

### POST `/api/alerts/{alarm_id}/review`

人工审批 Agent 建议。

**请求体**：
```json
{
  "action": "approve",
  "notes": "同意处置"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `action` | string | 是 | `approve`（同意）/ `override`（驳回）/ `dismiss`（忽略） |
| `notes` | string | 否 | 人工备注 |

**成功响应**（200）：
```json
{
  "alarm_id": "rail_cam_01_1713340800",
  "review_status": "approved",
  "human_action": "approve",
  "human_notes": "同意处置",
  "updated_at": "2026-07-16T15:33:00"
}
```

**错误响应**：
- `404`：`alarm_id` 不存在
- `422`：`action` 不是 `approve` / `override` / `dismiss`

**说明**：
- 审批结果写入 `alert_overrides`（`decided_by='human'` + 状态/备注）与 `agent_decisions`（更新 `human_action` 字段）
- 人工决定持久化后不会被后续 Agent 重分析覆盖（`set_agent_suggestion` 为非破坏性 upsert）
- 成功后向所有 SSE 客户端广播更新，前端实时同步

---

### GET `/api/agent/stats`

获取 Agent 统计数据。

**响应示例**：
```json
{
  "today_total": 47,
  "pending_review": 5,
  "approved": 30,
  "overridden": 8,
  "dismissed": 4,
  "rule_count": 18,
  "ai_count": 29,
  "avg_confidence": 0.81,
  "by_agent": {
    "orchestrator": 29,
    "rule": 18
  }
}
```

| 字段 | 说明 |
|------|------|
| `today_total` | 今日 Agent 分析总数 |
| `pending_review` | 待审批数量（仅 `agent_action='escalate'` 且人工未处理） |
| `approved` | 已同意数量 |
| `overridden` | 已驳回数量 |
| `dismissed` | 已忽略数量 |
| `rule_count` | 规则引擎处理数 |
| `ai_count` | AI 分析处理数 |
| `avg_confidence` | 平均置信度 |
| `by_agent` | 按 `agent_id` 分组的今日决策计数 |

---

### GET `/api/agents`

返回多 Agent 协同系统的 Agent 注册表，包含 4 个 Agent 的元信息。

**响应示例**：
```json
{
  "agents": [
    {
      "id": "perception",
      "name": "感知Agent",
      "color": "#06b6d4",
      "description": "数据校验、置信度评分、环境异常检测",
      "uses_llm": false
    },
    {
      "id": "knowledge",
      "name": "知识Agent",
      "color": "#a78bfa",
      "description": "RAG检索规范、案例匹配、设备档案查询",
      "uses_llm": false
    },
    {
      "id": "risk",
      "name": "风险Agent",
      "color": "#f59e0b",
      "description": "多维度风险评估、趋势分析、影响范围判定",
      "uses_llm": true
    },
    {
      "id": "decision",
      "name": "决策Agent",
      "color": "#10b981",
      "description": "处置方案生成、巡检调度建议",
      "uses_llm": true
    }
  ]
}
```

| 字段 | 说明 |
|------|------|
| `id` | Agent 唯一标识：`perception` / `knowledge` / `risk` / `decision` |
| `name` | Agent 中文名 |
| `color` | Agent 标识色（前端可视化用） |
| `description` | Agent 功能描述 |
| `uses_llm` | 是否调用 LLM（感知/知识 Agent 为 `false`，风险/决策 Agent 为 `true`） |

---

### GET `/api/agents/metrics`

返回 4 个 Agent 的丰富指标数据，供前端 AgentHeaderCards 使用。包含静态配置（role_title / quick_action / metrics）与动态运行时数据（今日调用计数 / 状态）。

**响应示例**：
```json
{
  "metrics": [
    {
      "id": "perception",
      "name": "感知Agent",
      "color": "#06b6d4",
      "description": "数据校验、置信度评分、环境异常检测",
      "role_title": "数据安全守卫",
      "quick_action_label": "检查线路现状",
      "quick_prompt": "请帮我检查当前线路设备的运行现状，包括传感器在线率和最近异常。",
      "metrics": { "accuracy": "99.8%", "latency": "8ms", "model": "规则引擎" },
      "count": 12,
      "status": "active"
    }
  ]
}
```

| 字段 | 说明 |
|------|------|
| `id` | Agent 唯一标识 |
| `name` | Agent 中文名 |
| `color` | Agent 标识色 |
| `description` | Agent 功能描述 |
| `role_title` | Agent 角色头衔（如"数据安全守卫"） |
| `quick_action_label` | 快捷指令按钮文字 |
| `quick_prompt` | 点击快捷指令后发送的预设 prompt |
| `metrics.accuracy` | 准确率（静态配置） |
| `metrics.latency` | 响应延迟（静态配置） |
| `metrics.model` | 基座模型名 |
| `count` | 今日调用次数（`agent_decisions` 按 `agent_id` + 今日日期统计） |
| `status` | 运行状态：`active`（有调用）/ `idle`（无调用） |

---

### POST `/api/admin/cleanup`

手动触发数据保留清理，删除过期记录并执行 `VACUUM` 回收磁盘空间。

**Query 参数**：

| 参数 | 类型 | 默认 | 说明 |
|------|------|------|------|
| `detection_retention_days` | int | 7 | detections / alert_overrides / agent_decisions 保留天数（≥1） |
| `conversation_retention_days` | int | 30 | conversations / messages 保留天数（≥1） |

**请求示例**：
```
POST /api/admin/cleanup?detection_retention_days=7&conversation_retention_days=30
```

**响应示例**：
```json
{
  "deleted_detections": 120,
  "deleted_overrides": 85,
  "deleted_decisions": 60,
  "cutoff": "2026-07-15T21:50:20.383355",
  "deleted_conversations": 0,
  "deleted_messages": 0,
  "vacuum": true
}
```

| 字段 | 说明 |
|------|------|
| `deleted_detections` | 删除的过期检测记录数 |
| `deleted_overrides` | 删除的孤儿告警覆盖数（alarm_id 已无任何 detection） |
| `deleted_decisions` | 删除的过期 Agent 决策数 |
| `deleted_conversations` | 删除的过期对话数 |
| `deleted_messages` | 删除的过期消息数 |
| `vacuum` | 是否执行了 VACUUM |

**错误响应**：
- `422`：`retention_days < 1`

> 后台另有定时任务每 6 小时自动执行一次完整清理（默认 7 天 / 30 天保留期）。

---

### AI 智能对话

#### GET `/api/chat/roles`

获取 AI 对话角色列表。

**响应示例**：
```json
[
  {"key": "safety_expert", "name": "安全分析专家", "description": "异物识别、风险评估、处置建议", "icon": "Shield"},
  {"key": "maintenance_eng", "name": "设备维修工程师", "description": "设备故障诊断、维修方案", "icon": "Wrench"},
  {"key": "dispatch_cmd", "name": "调度指挥官", "description": "全局调度、资源协调、应急响应", "icon": "Radio"}
]
```

#### GET `/api/chat/conversations`

获取对话列表。可选 `role` 参数过滤。

**查询参数**：
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `role` | string | 否 | 角色过滤 |

#### POST `/api/chat/conversations`

新建对话。

**请求体**：
```json
{"role": "safety_expert", "title": "可选标题"}
```

#### DELETE `/api/chat/conversations/{id}`

删除对话及其所有消息。

#### GET `/api/chat/conversations/{id}/messages`

获取指定对话的消息列表。

#### POST `/api/chat/conversations/{id}/messages`

发送消息（支持 Tool Calling + 图片）。**限流：30/minute（每 IP）**。

**请求体**：
```json
{"content": "分析这张图片", "image_base64": "可选 base64 图片"}
```

**响应**：
```json
{
  "id": "msg-id",
  "role": "assistant",
  "content": "AI 回复内容",
  "cited_knowledge": [{"text": "...", "score": 0.85, "source": "...", "category": "cases"}],
  "tool_calls": [{"name": "search_knowledge", "args": {"query": "..."}, "result": {...}}]
}
```

#### POST `/api/chat/export`

对话汇总导出。AI 读取所选对话，生成结构化分析报告。**限流：10/minute（每 IP）**。

**请求体**：
```json
{"conversation_ids": ["conv-1", "conv-2"]}
```

**响应**：
```json
{"content": "# 分析报告\n...", "conversation_count": 2, "filename": "分析报告_20260716_153000.md"}
```

---

### 语音数字人交互

#### POST `/api/voice/chat`

语音对话（完整交互，有状态）。接收文字输入，经语音 Agent 生成口语化回复后调用 TTS 合成语音，返回文本 + 音频。v4.10.0 起语音 Agent 支持工具调用（按角色白名单调用 `get_trend_data`/`get_device_status`/`get_inspection_tasks`/`search_knowledge` 等获取实时数据），并自动注入最近告警/巡检上下文。**限流：30/minute（每 IP）**。

**请求体**：
```json
{
  "text": "上行线现在什么情况？",
  "role": "safety_expert",
  "conversation_id": "conv-xxx"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `text` | string | 是 | 用户输入文本（STT 识别结果） |
| `role` | string | 是 | 角色 key（`safety_expert` / `maintenance_eng` / `dispatch_cmd`） |
| `conversation_id` | string | 是 | 对话 ID |

**响应**：
```json
{
  "id": "msg-xxx",
  "content": "上行线目前有 3 条告警，请注意安全。",
  "audio_base64": "SUQz...",
  "audio_format": "mp3",
  "cited_knowledge": [],
  "created_at": "2026-07-29T10:00:00"
}
```

| 字段 | 说明 |
|------|------|
| `content` | AI 文本回复（口语化短句，≤150字） |
| `audio_base64` | TTS 合成音频 Base64 编码（`null` 表示 TTS 降级） |
| `audio_format` | 音频格式（`mp3`） |
| `cited_knowledge` | 引用的知识库条目（语音模式暂为空） |

**降级策略**：`TTS_PROVIDER=none` 或 API 异常时 `audio_base64` 返回 `null`，前端显示纯文字。

---

#### POST `/api/voice/quick`

语音快捷问答（无状态）。巡检页 FAB 快捷入口使用，使用调度指挥官角色，不保存对话历史。**限流：20/minute（每 IP）**。

**请求体**：
```json
{
  "text": "这里什么情况？",
  "rail_section": "下行线",
  "task_id": "INSP-001"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `text` | string | 是 | 用户语音转写内容 |
| `rail_section` | string \| null | 否 | 当前选中区段（用于聚合告警摘要） |
| `task_id` | string \| null | 否 | 当前选中巡检任务 ID（用于注入任务详情） |

**上下文注入**：当 `rail_section` / `task_id` 任意非空时，路由端预聚合任务详情 + 该区段告警统计（总数、紧急/重要/一般分布、最近告警类型与时间）拼接为中文段落追加到系统提示词的 `[当前上下文]` 段。

**响应**：
```json
{
  "content": "当前区段有 1 条紧急告警。",
  "audio_base64": "SUQz...",
  "audio_format": "mp3",
  "detail_url": "/ai"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `content` | string | AI 生成的回答文本 |
| `audio_base64` | string \| null | TTS 合成音频（base64） |
| `audio_format` | string \| null | 音频格式（mp3 等） |
| `detail_url` | string | 跳转 AI 页面深度分析的链接（前端可忽略，自建深链） |

---

#### GET `/api/voice/messages/{message_id}/audio`

获取指定消息的 TTS 合成音频。前端 MessageBubble 点击"播放语音"按钮时调用。

**响应**：
```json
{
  "audio_base64": "SUQz...",
  "audio_format": "mp3"
}
```

**错误响应**：
- `404`：消息不存在或该消息无音频数据

---

> 图片视觉分析：独立端点 `/api/vision/analyze` 已删除（前端无调用方），
> 图片统一走 chat 消息通道 `POST /api/chat/conversations/{id}/messages`（`image_base64` 字段，VL 模型自动切换）。

### 登录鉴权（v4.10.0）

> 演示级鉴权：凭证硬编码（`admire`/`admire`），会话 token 存于后端进程内存（`secrets.token_hex(32)`，24h 过期），**服务重启后会话全部失效**。非生产级方案。

#### POST `/api/auth/login`

登录，签发会话 token。

**请求体**：
```json
{
  "username": "admire",
  "password": "admire"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `username` | string | 是 | 用户名 |
| `password` | string | 是 | 密码 |

**响应**：
```json
{
  "token": "a1b2c3...",
  "user": "admire",
  "role": "admin"
}
```

**错误响应**：
- `401`：用户名或密码错误

---

#### POST `/api/auth/logout`

登出，清除服务端会话。需携带 `Authorization: Bearer <token>` 请求头。

**响应**：
```json
{ "detail": "已登出" }
```

---

#### GET `/api/auth/me`

获取当前会话信息。需携带 `Authorization: Bearer <token>` 请求头。

**响应**：
```json
{
  "user": "admire",
  "role": "admin"
}
```

**错误响应**：
- `401`：未携带 token / 会话不存在 / 令牌已过期

---

## 规划中的接口

> 以下接口为后续版本待实现，低优先级。

### 知识库文档管理（阶段 4 — ✅ 已完成）

> 已在 现，见上方正式接口：`POST/PUT/DELETE /api/knowledge`、`POST /api/knowledge/upload`。
> 语义搜索在 现（`GET /api/knowledge/search`）。原规划的独立 `documents` 子端点被"按条目管理"方案取代，未实现。

### 巡检智能化（阶段 5，简化版）

> 摄像头接入搁置，聚焦 Agent 调度。

```
GET    /api/inspections/scheduling      → ✅ 已实现（见上方正式接口）
GET    /api/inspections/timeline        → 巡检任务时间线（Phase 2 待实现）[{id, title, status, planned_start, agent_notes?}]
```

~~摄像头监控（阶段 5）—— 搁置~~
```
~~GET    /api/cameras                     → [{id, name, location, type, status, stream_url}]~~
~~GET    /api/cameras/{id}/stream         → 视频流~~
~~GET    /api/cameras/{id}/snapshot       → 截图~~
~~POST   /api/cameras                     → 注册摄像头~~
~~DELETE /api/cameras/{id}~~
```

### 已取消/已删除的接口

> 以下接口在 2026-07-16 方案重构中已取消：
> - ~~`POST /api/inspections`~~ / ~~`PUT /api/inspections/{id}`~~ / ~~`DELETE /api/inspections/{id}`~~ — 巡检 CRUD 已取消
>   （v4.7.0 起巡检任务的创建/排班/装备交互改由 `/api/dispatch/*` 写端点承担，见上方「巡检调度」章节，与此处取消的 `/api/inspections` CRUD 无关）
> - ~~`GET /api/knowledge/devices`~~ 等分类独立端点 — 改为统一的 `/api/knowledge/search` 向量搜索
> - ~~`POST /api/ai-analyze/enhanced`~~ / ~~`GET /api/ai/suggestions`~~ — 已由 `/api/chat/conversations/{id}/messages` 统一替代
>
> 以下接口在 重构中已删除（前端无调用方的死代码）：
> - ~~`POST /api/ai-analyze`~~ — 功能被 Agent 引擎完全覆盖
> - ~~`POST /api/vision/analyze`~~ — 图片走 chat 消息通道
> - ~~`GET /latest`~~ / ~~`GET /history`~~ — 由 `/api/events/recent` 统一替代
> - ~~`GET /api/knowledge/graph`~~ — 由 `/api/knowledge/{id}/neighbors` 微图谱替代

### 演示数据说明

> 前端 mock 体系（`src/mocks/` + `VITE_USE_MOCK`）已整体删除。
> 无硬件演示统一使用后端 `DEMO_MODE=true`（模拟数据流走完整 Agent 管线），
> 种子数据（巡检/知识库）位于 `backend/data/seed/`，随后端自包含部署。

---

## 数据模型

> 📖 RailwayEvent 完整字段表（20 字段）+ 完整 JSON 示例，详见 [CURRENT_STATE.md §三、API 实际暴露](./CURRENT_STATE.md#三-api-实际暴露)。
>
> 后端 Pydantic 模型 `DetectionData`（20 字段，定义于 `backend/models.py`）在 MQTT 入口做强校验。
>
> 增 `AlertStatusUpdate` 模型（`backend/models.py`），用于 `PUT /api/alerts/{alarm_id}/status` 入参校验。
>
> 增 `AlertReviewRequest` 模型（`backend/models.py`），用于 `POST /api/alerts/{alarm_id}/review` 入参校验。

### Agent 决策字段

告警事件在 Agent 分析后会附加以下字段：

| 字段 | 类型 | 说明 |
|------|------|------|
| `agent_action` | string | Agent 建议：`confirm` / `ignore` / `escalate` |
| `agent_confidence` | float | Agent 置信度：0.0~1.0 |
| `agent_reasoning` | string | Agent 分析理由 |
| `agent_source` | string | 决策来源：`rule` / `ai` / `system` / `orchestrator` |
| `decided_by` | string | 最终决策者：`agent` / `human` |
| `review_status` | string | 审批状态：`pending_review`（仅 escalate）/ `approved` / `overridden` / `dismissed`；自动处理时为 null |
| `notes` | string | 人工备注 |
| `resolved_at` | string | 处置完成时间 |

## 告警等级说明

> 紧急 / 重要 / 一般 三级与对应配色（`#EF4444` / `#F59E0B` / `#06B6D4`），详见 [CURRENT_STATE.md §2.7 视觉风格](./CURRENT_STATE.md#27-视觉风格) 与 `frontend/src/types/railway.ts:LEVEL_COLORS`。

## 依赖清单

> 详见 [CURRENT_STATE.md §1.2 依赖（`requirements.txt` 实际内容）](./CURRENT_STATE.md#12-依赖requirementstxt-实际内容)。
