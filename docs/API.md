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

> ⚠️ 不反映 MQTT 连接状态（设备不便测试，7.2 留 v2.6+ 设备可达时再做）。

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

### POST `/api/ai-analyze`

AI 分析对话接口，调用阿里云百炼 Qwen-Plus 模型。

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
- 模型：`qwen-plus`
- `base_url`: `https://dashscope.aliyuncs.com/compatible-mode/v1`
- API Key 从环境变量 `DASHSCOPE_API_KEY` 读取

---

## 规划中的接口

> 以下接口为后续刀待实现。前端将使用 Mock 数据。开发路线查询：`git log --oneline --grep v2.7.x`。

### 告警管理

- ✅ `PUT /api/alerts/:id/status` — 已实现（v2.7.0），请求/响应见上节

### 巡检任务（只读已实现，写操作待后续刀）

```
GET    /api/inspections       ✅ 已实现（v2.6.5）
POST   /api/inspections       — 创建任务（待实现）
GET    /api/inspections/:id   — 获取任务详情（待实现）
PUT    /api/inspections/:id   — 更新任务（待实现）
DELETE /api/inspections/:id   — 删除任务（待实现）
```

### 知识库（只读已实现，按分类独立端点待后续刀）

```
GET /api/knowledge            ✅ 已实现（v2.6.5），返回全部 4 类
GET /api/knowledge/devices      — 待实现
GET /api/knowledge/repairs      — 待实现
GET /api/knowledge/regulations  — 待实现
GET /api/knowledge/cases        — 待实现
```

### Mock 数据结构（前端先行）

| 模块 | 关键字段（TypeScript 类型） |
|------|---------------------------|
| Inspection | `id, name, status, region, scheduledAt, assignee, events[]` |
| KnowledgeItem | `id, category, title, content, createdAt` |
| AlertRecord | `id, level, status, confirmedAt, resolvedAt, handler` |

> 字段名需与未来后端接口保持一致，避免后续对接时改字段。

> 类型定义策略：建议未来使用 `openapi-typescript` 从 FastAPI OpenAPI schema 自动生成 `src/types/api-generated.ts`，替代手写 `src/types/railway.ts`（v2.7.0 已取消 `mocks/dynamic/` 目录计划）。

### 静态数据文件（前端演示用）

> 数据分离策略：前端通过静态 JSON 文件提供初始演示数据，后端接口就绪后切换到动态 API。详见 [ARCHITECTURE.md](./ARCHITECTURE.md#数据分离策略)。

**文件位置**：`frontend/src/mocks/static/`

| 文件 | 用途 | 数据量级 |
|------|------|----------|
| `events.json` | 演示用事件数据 | 实际存在 |
| `inspections.json` | 巡检任务演示数据 | 实际存在 |
| `knowledge.json` | 知识库演示数据 | 实际存在 |

> ⚠️ 旧文档提及的 `devices.json`、`alerts-history.json` **未创建**，已从计划中移除。
> ⚠️ `mocks/dynamic/` 目录已取消（v2.7.1 任务砍）；类型生成改走 `openapi-typescript`（v2.7.0 规划，未启动）。

**数据结构示例**（inspections.json）：
```json
[
  {
    "id": "INS-2024-001",
    "name": "上海-苏州区间K125+300日常巡检",
    "status": "pending",
    "region": "上海-苏州区间",
    "scheduledAt": "2024-04-20 09:00:00",
    "assignee": "张工",
    "events": []
  }
]
```

**切换策略**：
1. **开发阶段**：使用静态数据快速搭建 UI（`VITE_USE_MOCK` 默认 `true`）
2. **后端就绪后**：设 `VITE_USE_MOCK=false`，`services/api.ts` 切换到真实 API
3. **字段对齐**：静态数据字段与 API 响应保持一致

> ✅ `VITE_USE_MOCK` 已统一通过环境变量控制（`src/services/api.ts:4`，v2.6.5 完成）。

---

## 数据模型

> 📖 RailwayEvent 完整字段表（20 字段）+ 完整 JSON 示例，详见 [CURRENT_STATE.md §三、API 实际暴露](./CURRENT_STATE.md#三-api-实际暴露)。
>
> 后端 Pydantic 模型 `DetectionData`（19 字段，定义于 `backend/models.py:6-25`）由 `AIAnalyzeRequest` 引用做入参强校验；MQTT 上行仍走 raw dict。
>
> v2.7.0 新增 `AlertStatusUpdate` 模型（`backend/models.py`），用于 `PUT /api/alerts/{alarm_id}/status` 入参校验。

## 告警等级说明

> 紧急 / 重要 / 一般 三级与对应配色（`#EF4444` / `#F59E0B` / `#06B6D4`），详见 [CURRENT_STATE.md §2.7 视觉风格](./CURRENT_STATE.md#27-视觉风格) 与 `frontend/src/types/railway.ts:LEVEL_COLORS`。

## 依赖清单

> 详见 [CURRENT_STATE.md §1.2 依赖（`requirements.txt` 实际内容）](./CURRENT_STATE.md#12-依赖requirementstxt-实际内容)。
