# 数据流文档

> 从边缘设备到前端展示的完整数据链路
>
> **代码实际状态**以 [CURRENT_STATE.md](./CURRENT_STATE.md) 为准。

---

## 整体数据流

```
边缘设备（鲁班猫/摄像头）
         ↓ MQTT publish
    MQTT Broker (Mosquitto)
         ↓ MQTT subscribe
    后端 FastAPI (main.py)
         ↓
    ┌────┴────┬────────────┐
    ↓         ↓            ↓
  存SQLite  推 SSE       调 AI
  (db.py)  (队列)     (按需)
              ↓
         前端 React
         (EventSource)
```

---

## 告警数据流（MQTT → 前端）

### 1. 边缘设备发送数据

鲁班猫板卡上的摄像头检测到轨道异物后，通过边缘算法识别，将结果以 JSON 格式发布到 MQTT 主题。

```
Topic: railway/foreign_body/detect
Payload: JSON（见下方数据格式）
```

### 2. 后端接收 MQTT 消息

`mqtt_client.py` 中的 `MQTTSubscriber` 类订阅该主题，收到消息后触发回调：

```python
# main.py:27 (v2.6.2 起通过 sse_broker 广播, 跨线程安全)
def on_mqtt_message(client, userdata, msg):
    data = json.loads(msg.payload.decode())
    detection_repo.save(data)  # v2.6.1 起: storage/repository.py 包装 db.py
    sse_broker.broadcast(data) # v2.6.2 起: ingestion/sse_handler.py 单例, call_soon_threadsafe
```

### 3. SSE 推送给前端

`main.py:event_generator()` 为每个 SSE 连接维护独立队列，订阅由 `sse_broker` 统一管理（v2.6.2 起）：

```python
# 简化示意, 实际见 main.py + ingestion/sse_handler.py
async def event_generator():
    queue = sse_broker.register()
    try:
        # 先推送最近 10 条历史数据（每条间隔 100ms）
        for item in detection_repo.get_all()[-10:]:
            yield f"data: {json.dumps(item, ensure_ascii=False)}\n\n"
            await asyncio.sleep(0.1)
        # 持续等待新数据
        while True:
            data = await asyncio.wait_for(queue.get(), timeout=30)
            yield f"data: {json.dumps(data, ensure_ascii=False)}\n\n"
    except asyncio.TimeoutError:
        yield ": keepalive\n\n"
    finally:
        sse_broker.unregister(queue)
```

> v2.6.2 修复：MQTT 回调线程通过 `SseBroker.broadcast()` 的 `loop.call_soon_threadsafe` 调度投递，规避 Python 3.10+ `Queue.put_nowait` 跨线程弃用警告。详见 `git log --grep v2.6.2`。

### 4. 前端接收并展示

`services/api.ts` 中的 `MonitorService` 使用 `EventSource` 连接 SSE：

```typescript
const eventSource = new EventSource(SSE_BASE_URL);
eventSource.onmessage = (event) => {
  const data: RailwayEvent = JSON.parse(event.data);
  onMessage(data);  // 回调更新 React state
};
```

React 组件接收到新数据后更新状态，触发 UI 重新渲染：
- KPI 卡片更新
- 趋势图表追加新数据点
- 告警列表追加新告警
- 检测矩阵刷新

---

## AI 分析流（前端 → AI → 前端）

```
用户在前端点击"AI 分析"
    ↓ POST /api/ai-analyze
Vite proxy（vite.config.ts）→ FastAPI
    ↓ 组装 Prompt
调用阿里云百炼 Qwen-Plus
    ↓ 返回 Markdown 格式结果
前端用 react-markdown 渲染
    ↓
用户看到 AI 回复
```

### 详细步骤

1. **前端发起请求**

```typescript
const response = await fetch('/api/ai-analyze', {
  method: 'POST',
  body: JSON.stringify({
    eventData: currentEvent,
    userMessage: '请评估当前告警详情'
  })
});
```

2. **后端组装 Prompt 并调用 AI**

> v2.6.3 起 AI 逻辑已抽到 `backend/domain/ai.py`（`AIAnalyzer.analyze`），路由入口 `main.py:204-223` 仅做参数解析 + 限流 + 异常兜底。

```python
# domain/ai.py — AIAnalyzer.analyze
messages = [
    {"role": "system", "content": _SYSTEM_PROMPT},
    {"role": "user", "content": f"这是传入的最新传感器事件数据段：\n{json.dumps(event_data, ensure_ascii=False, indent=2)}\n\n人员指令：{user_message}"},
]
completion = await self._client.chat.completions.create(
    model=self._model,   # "qwen-plus"，由 main.py lifespan 注入
    messages=messages,
)
result = completion.choices[0].message.content
```

3. **返回结果**

```json
{ "result": "1. 风险分析：...\n2. 建议措施：..." }
```

4. **前端渲染**

使用 `react-markdown` 将 Markdown 格式的 AI 回复渲染为 HTML。

---

## 历史数据流

```
前端请求 GET /api/events/recent
    ↓
FastAPI 返回 all_data[-50:]
    ↓
前端渲染历史告警列表
```

---

## MQTT 数据格式

> 📖 RailwayEvent 完整 19 字段 + 完整 JSON 示例，详见 [CURRENT_STATE.md §三、API 实际暴露](./CURRENT_STATE.md#三-api-实际暴露) 与 [API.md §数据模型](./API.md#数据模型)。

## 告警等级

> 紧急 / 重要 / 一般 三级 + 对应配色（`#EF4444` / `#F59E0B` / `#06B6D4`），详见 [CURRENT_STATE.md §2.7 视觉风格](./CURRENT_STATE.md#27-视觉风格) 与 `frontend/src/types/railway.ts:LEVEL_COLORS`。

---

## 关键配置

| 配置项 | 值 | 位置 | 说明 |
|--------|-----|------|------|
| MQTT Broker | `10.183.234.253:1883` | `mqtt_client.py:6-7` | 硬编码，不可配置 |
| MQTT Topic | `railway/foreign_body/detect` | `mqtt_client.py:8` | 硬编码 |
| SSE keepalive | 30 秒 | `main.py:56-59` | 超时发送心跳 |
| SSE 历史数据 | 最近 10 条 | `main.py:50-52` | 新连接时推送，**每条间隔 100ms** |
| SSE 历史间隔 | 100ms | `main.py:52` | `await asyncio.sleep(0.1)` |
| 最近事件 | 50 条 | `main.py:93-96` | `/api/events/recent` 返回数量 |
| 前端 SSE 重连 | 3s 延迟 | `hooks/useSSE.ts:5` | EventSource 出错后自动重连 |
