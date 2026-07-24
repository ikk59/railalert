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
| CORS | 由 `ALLOWED_ORIGINS` env 控制（逗号分隔多源），默认 `http://localhost:3000`（v2.5.0 收紧） |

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

健康检查 + 运行状态（v2.5.1 增强）。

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

> v3.3.0 已增加 `mqtt_connected` 字段，实时反映 MQTT Broker 连接状态。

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
```
data: {"device_id":"rail_cam_01","alarm_id":"rail_cam_01_1713340800",...}\n\n
```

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

### GET `/latest`

获取最新一条检测数据。

**响应示例**：
```json
{
  "device_id": "rail_cam_01",
  "alarm_id": "rail_cam_01_1713340800",
  "alarm_level": "紧急告警",
  "confidence": 0.92,
  "timestamp": 1713340800
}
```

**说明**：
- 若无数据返回 `null`（v2.5.0 起标准化，REST 风格）

---

### GET `/history`

获取所有历史数据。

**响应示例**：
```json
[
  { "alarm_id": "rail_cam_01_1713340800", ... },
  { "alarm_id": "rail_cam_01_1713340900", ... }
]
```

**说明**：
- 返回 SQLite 数据库中的全部记录
- 数据量可能很大，生产环境慎用

---

### GET `/api/inspections`

获取全部巡检任务列表（v2.6.5 实现）。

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
- 后端启动时若表为空，自动从 `frontend/src/mocks/static/inspections.json` 导入种子数据
- 前端通过 `VITE_USE_MOCK=false` 切换为真实 API

---

### GET `/api/inspections/scheduling`（v3.9.0）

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
      "suggested_action": "建议优先安排巡检"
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

**评分规则**：覆盖缺口（stale/none）+5、在途任务 -3、24h 内 ≥2 起紧急 +6；总分 ≥15 为 high，≥7 为 medium，否则 low。列表按 urgency → weighted_score 降序排列。

**实现细节**：
- 数据源：`detection_repo.get_all()` + `inspection_repo.get_all()`，内存聚合
- 关联键：告警与巡检任务共享 `rail_section` 字段
- 业务逻辑：`backend/domain/inspection_scheduling.py`

---

### GET `/api/knowledge`

获取知识库全部分类数据（v2.6.5 实现）。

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
- 后端启动时若表为空，自动从 `frontend/src/mocks/static/knowledge.json` 导入种子数据
- 每个条目的业务分类标签保留在 `category` 字段中（如"轨道设备"），存储桶 key 为 JSON 顶层 key（如 `devices`）
- v3.6.0 起每个条目附带 `reference_count` 字段（Agent/Chat 引用计数）

---

### GET `/api/knowledge/search`（v3.6.0）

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

### GET `/api/knowledge/stats`（v3.6.0）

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

### GET `/api/knowledge/graph`（v3.6.0）

知识图谱数据：节点 + 关联边。

**关联权重计算**：同分类 +0.3，共享标签 +0.2/个，同位置 +0.3，同异物类型 +0.3。weight ≥ 0.3 才生成边。

**响应示例**：
```json
{
  "nodes": [
    {"id": "DEV-001", "title": "K100+200 上行线 P60 钢轨", "category": "devices", "refs": 3, "tags": ["钢轨", "P60"], "location": "K100+200 上行线", "foreign_body": ""}
  ],
  "edges": [
    {"source": "DEV-001", "target": "RPR-002", "weight": 0.5}
  ]
}
```

---

### GET `/api/analytics`（v2.9.0，v3.3.0 扩展）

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

### GET `/api/knowledge/{knowledge_id}/neighbors`（v3.7.0）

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

### GET `/api/knowledge/{knowledge_id}/citations`（v3.7.0）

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

### POST `/api/knowledge`（v3.8.0）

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

### PUT `/api/knowledge/{knowledge_id}`（v3.8.0）

更新知识条目（整体替换），同步重建向量索引。请求体同 POST。**响应**：`200` 返回更新后的条目；`404` ID 不存在。

---

### DELETE `/api/knowledge/{knowledge_id}`（v3.8.0）

删除知识条目，同时清除其向量索引和 `knowledge_references` 引用日志。**响应**：`204`；`404` ID 不存在。

---

### POST `/api/knowledge/upload`（v3.8.0）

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

更新指定告警的人工确认状态（v2.7.0 实现）。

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

### GET `/api/alerts`（v3.1.0）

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
    "agent_action": "confirm",
    "agent_confidence": 0.85,
    "agent_reasoning": "石块异物30cm位于轨道中心，24h内同设备第3次告警，建议确认",
    "agent_source": "ai",
    "decided_by": "agent",
    "review_status": "pending_review"
  }
]
```

---

### GET `/api/alerts/{alarm_id}/decisions`（v3.1.0）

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

### GET `/api/alerts/{alarm_id}/similar-cases`（v3.6.0）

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
- 从告警数据提取 `foreign_body_type` + `device_name` + `install_position` 拼接查询
- 向量搜索不可用时降级为关键词匹配
- 命中结果同时增加对应知识条目的 `reference_count`

**错误响应**：
- `404`：`alarm_id` 不存在

---

### POST `/api/alerts/{alarm_id}/review`（v3.1.0）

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
- 审批结果写入 `agent_decisions` 表（更新 `human_action` 字段）
- 成功后向所有 SSE 客户端广播更新，前端实时同步

---

### GET `/api/agent/stats`（v3.1.0）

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
  "avg_confidence": 0.81
}
```

| 字段 | 说明 |
|------|------|
| `today_total` | 今日 Agent 分析总数 |
| `pending_review` | 待审批数量 |
| `approved` | 已同意数量 |
| `overridden` | 已驳回数量 |
| `dismissed` | 已忽略数量 |
| `rule_count` | 规则引擎处理数 |
| `ai_count` | AI 分析处理数 |
| `avg_confidence` | 平均置信度 |

---

### POST `/api/admin/cleanup`（v3.5.0）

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

### POST `/api/ai-analyze`

AI 分析对话接口，调用阿里云百炼 Qwen-Turbo 模型。

**请求体**：
```json
{
  "eventData": {
    "device_id": "rail_cam_01",
    "alarm_id": "rail_cam_01_1713340800",
    "alarm_level": "紧急告警",
    "confidence": 0.92,
    "foreign_body_type": "石块",
    "foreign_body_size": "30cm×20cm×10cm",
    "foreign_body_position": "轨道中心区域"
  },
  "userMessage": "请评估当前告警详情，并预测后续可能发生的影响，给出排障建议。"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `eventData` | object | 是 | 传感器事件数据（JSON 对象） |
| `userMessage` | string | 否 | 用户指令，默认值为"请帮我评估当前的告警详情..." |

**成功响应**（200）：
```json
{
  "result": "1. 风险分析：检测到石块位于轨道中心区域...\n2. 建议措施：立即通知调度中心..."
}
```

**错误响应**（500，v2.5.0 起不再泄露堆栈）：
```json
{
  "error": "AI分析服务暂时不可用，请稍后重试"
}
```

**实现细节**：
- 使用 `openai.AsyncOpenAI` 调用阿里云百炼 API
- 模型：`qwen-turbo`
- `base_url`: `https://dashscope.aliyuncs.com/compatible-mode/v1`
- API Key 从环境变量 `DASHSCOPE_API_KEY` 读取

---

### AI 智能对话（v3.2.0）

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

发送消息（支持 Tool Calling + 图片）。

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

对话汇总导出。AI 读取所选对话，生成结构化分析报告。

**请求体**：
```json
{"conversation_ids": ["conv-1", "conv-2"]}
```

**响应**：
```json
{"content": "# 分析报告\n...", "conversation_count": 2, "filename": "分析报告_20260716_153000.md"}
```

---

### 图片视觉分析（v3.2.0）

#### POST `/api/vision/analyze`

使用 DashScope `qwen-vl-plus` 分析铁路轨道图片。限流 10/min。

**请求体**：
```json
{"image_base64": "base64 编码的图片"}
```

**响应**：
```json
{"status": "ok", "content": "分析结果...", "model": "qwen-vl-plus"}
```

---

## 规划中的接口

> 以下接口为后续版本待实现，低优先级。

### 知识库文档管理（阶段 4 — ✅ 已完成 v3.8.0）

> 已在 v3.8.0 实现，见上方正式接口：`POST/PUT/DELETE /api/knowledge`、`POST /api/knowledge/upload`。
> 语义搜索在 v3.6.0 实现（`GET /api/knowledge/search`）。原规划的独立 `documents` 子端点被"按条目管理"方案取代，未实现。

### 巡检智能化（阶段 5，简化版）

> 摄像头接入搁置，聚焦 Agent 调度。

```
GET    /api/inspections/scheduling      → ✅ 已实现 v3.9.0（见上方正式接口）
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

### 已取消的原规划接口

> 以下接口在 2026-07-16 方案重构中已取消：
> - ~~`POST /api/inspections`~~ / ~~`PUT /api/inspections/{id}`~~ / ~~`DELETE /api/inspections/{id}`~~ — 巡检 CRUD 已取消，改为摄像头监控
> - ~~`GET /api/knowledge/devices`~~ 等分类独立端点 — 改为统一的 `/api/knowledge/search` 向量搜索
> - ~~`POST /api/ai-analyze/enhanced`~~ / ~~`GET /api/ai/suggestions`~~ — 已由 `/api/chat/conversations/{id}/messages` 统一替代

### Mock 数据结构（前端先行）

| 模块 | 关键字段（TypeScript 类型） |
|------|---------------------------|
| Conversation | `id, role, title, created_at, updated_at` |
| ChatMessage | `id, conversation_id, role, content, image_url?, cited_knowledge?, tool_calls?` |
| ChatRole | `key, name, description, icon` |
| Document | `id, filename, size_bytes, chunk_count, status, created_at` |
| KnowledgeSearchResult | `text, score, source_id, source_type, category` |
| Camera | `id, name, location, type, status, stream_url` |

> 字段名需与未来后端接口保持一致，避免后续对接时改字段。

### 静态数据文件（前端演示用）

> 数据分离策略：前端通过静态 JSON 文件提供初始演示数据，后端接口就绪后切换到动态 API。详见 [ARCHITECTURE.md](./ARCHITECTURE.md#数据分离策略)。

**文件位置**：`frontend/src/mocks/static/`

| 文件 | 用途 | 数据量级 |
|------|------|----------|
| `events.json` | 演示用事件数据 | 实际存在 |
| `inspections.json` | 巡检任务演示数据 | 实际存在 |
| `knowledge.json` | 知识库演示数据 | 实际存在 |

**切换策略**：
1. **开发阶段**：使用静态数据快速搭建 UI（`VITE_USE_MOCK` 可切换）
2. **后端就绪后**：设 `VITE_USE_MOCK=false`，`services/api.ts` 切换到真实 API
3. **字段对齐**：静态数据字段与 API 响应保持一致

> ✅ `VITE_USE_MOCK` 已统一通过环境变量控制（`src/services/api.ts:4`，v2.6.5 完成）。
> Demo Mode 下默认 `VITE_USE_MOCK=false`，走真实 API。

---

## 数据模型

> 📖 RailwayEvent 完整字段表（20 字段）+ 完整 JSON 示例，详见 [CURRENT_STATE.md §三、API 实际暴露](./CURRENT_STATE.md#三-api-实际暴露)。
>
> 后端 Pydantic 模型 `DetectionData`（19 字段，定义于 `backend/models.py:6-25`）由 `AIAnalyzeRequest` 引用做入参强校验；MQTT 上行仍走 raw dict。
>
> v2.7.0 新增 `AlertStatusUpdate` 模型（`backend/models.py`），用于 `PUT /api/alerts/{alarm_id}/status` 入参校验。
>
> v3.1.0 新增 `AgentDecision` 模型（`backend/models.py`），用于 Agent 决策数据结构。
>
> v3.1.0 新增 `AlertReviewRequest` 模型（`backend/models.py`），用于 `POST /api/alerts/{alarm_id}/review` 入参校验。

### Agent 决策字段（v3.1.0）

告警事件在 Agent 分析后会附加以下字段：

| 字段 | 类型 | 说明 |
|------|------|------|
| `agent_action` | string | Agent 建议：`confirm` / `ignore` / `escalate` |
| `agent_confidence` | float | Agent 置信度：0.0~1.0 |
| `agent_reasoning` | string | Agent 分析理由 |
| `agent_source` | string | 决策来源：`rule` / `ai` |
| `decided_by` | string | 最终决策者：`agent` / `human` |
| `review_status` | string | 审批状态：`pending_review` / `approved` / `overridden` / `dismissed` |
| `notes` | string | 人工备注 |
| `resolved_at` | string | 处置完成时间 |

## 告警等级说明

> 紧急 / 重要 / 一般 三级与对应配色（`#EF4444` / `#F59E0B` / `#06B6D4`），详见 [CURRENT_STATE.md §2.7 视觉风格](./CURRENT_STATE.md#27-视觉风格) 与 `frontend/src/types/railway.ts:LEVEL_COLORS`。

## 依赖清单

> 详见 [CURRENT_STATE.md §1.2 依赖（`requirements.txt` 实际内容）](./CURRENT_STATE.md#12-依赖requirementstxt-实际内容)。
