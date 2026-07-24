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
    ┌────┴────┬────────────┬──────────┐
    ↓         ↓            ↓          ↓
  存SQLite  推 SSE       调 AI     Agent 分析
  (db.py)  (队列)     (按需)     (自动)
               ↓                    ↓
          前端 React          存 agent_decisions
          (EventSource)       (审计轨迹)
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
# main.py:27 (v2.6.2 起通过 sse_broker 广播, 跨线程安全; v3.1.0 起接入 Agent 分析)
def on_mqtt_message(client, userdata, msg):
    data = json.loads(msg.payload.decode())
    detection_repo.save(data)  # v2.6.1 起: storage/repository.py 包装 db.py
    
    # v3.1.0: Agent 自动分析（异步）
    decision = await agent_engine.analyze(data)
    decision_repo.save(decision)
    detection_repo.set_agent_suggestion(data["alarm_id"], decision)
    
    sse_broker.broadcast(merged_event) # v2.6.2 起: ingestion/sse_handler.py 单例, call_soon_threadsafe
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
调用阿里云百炼 Qwen-Turbo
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
    model=self._model,   # "qwen-turbo"，由 main.py lifespan 注入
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

## Agent 分析流（v3.1.0）（MQTT → Agent → 人工审批）

```
新告警到达（MQTT）
    ↓
Agent 引擎（domain/agent.py）
    ↓
规则引擎快速分流（30-40%）
    ├── confidence < 0.2 → 建议忽略
    ├── 同设备 5 分钟内重复 → 建议合并
    └── 一般告警 + confidence > 0.95 → 建议确认
    ↓ (规则未命中)
AI 结构化分析（60-70%）
    ↓ 调用 Qwen-Turbo
返回 JSON 建议
    ↓
存入 agent_decisions 表（审计轨迹）
    ↓
更新 alert_overrides 表（Agent 建议字段）
    ↓
SSE 广播（含 Agent 建议）
    ↓
前端展示 Agent 分析卡片
    ↓
人工审批（同意 / 驳回 / 覆写）
    ↓
POST /api/alerts/{alarm_id}/review
    ↓
更新 agent_decisions（human_action 字段）
    ↓
SSE 广播（含人工决策）
    ↓
前端更新告警状态
```

### 详细步骤

1. **Agent 引擎分析**

```python
# domain/agent.py — AgentEngine.analyze
async def analyze(self, event_data: Dict[str, Any]) -> AgentDecision:
    # 1. 规则引擎快速分流
    rule_result = self.rules_analyze(event_data)
    if rule_result:
        return rule_result  # 规则命中，直接返回
    
    # 2. AI 结构化分析
    return await self.ai_analyze(event_data)
```

2. **规则引擎（快速、免费）**

```python
def rules_analyze(self, data: Dict[str, Any]) -> Optional[AgentDecision]:
    confidence = data.get("confidence", 0)
    
    # 低置信度 → 建议忽略
    if confidence < 0.2:
        return AgentDecision(
            source="rule",
            action="ignore",
            confidence=0.9,
            reasoning=f"置信度 {confidence:.2f} < 0.2，误报可能性极高"
        )
    
    # 一般告警 + 高置信度 → 建议确认
    if data.get("alarm_level") == "一般告警" and confidence > 0.95:
        return AgentDecision(
            source="rule",
            action="confirm",
            confidence=0.85,
            reasoning=f"一般告警，置信度 {confidence:.2f} > 0.95"
        )
    
    return None  # 规则未命中，交给 AI
```

3. **AI 结构化分析**

```python
async def ai_analyze(self, data: Dict[str, Any]) -> AgentDecision:
    prompt = f"""你是铁路轨道监测系统的智能告警分析 Agent。
根据以下告警数据，给出你的处置建议。

告警数据：{json.dumps(data, ensure_ascii=False)}

请以 JSON 格式返回：
{{
  "suggested_action": "confirm" | "ignore" | "escalate",
  "confidence": 0.0~1.0,
  "reasoning": "你的分析理由",
  "risk_level": "high" | "medium" | "low"
}}"""
    
    # 调用 Qwen-Turbo，解析 JSON 响应
    result = await self._client.chat.completions.create(
        model=self._model,
        messages=[{"role": "user", "content": prompt}],
        response_format={"type": "json_object"}
    )
    return parse_agent_response(result.choices[0].message.content)
```

4. **人工审批**

前端展示 Agent 分析卡片后，操作员可以：
- **同意**：`POST /api/alerts/{alarm_id}/review` with `{"action": "approve"}`
- **驳回**：`POST /api/alerts/{alarm_id}/review` with `{"action": "override", "notes": "理由"}`
- **忽略**：`POST /api/alerts/{alarm_id}/review` with `{"action": "dismiss"}`

5. **审计轨迹**

每次 Agent 决策和人工审批都记录在 `agent_decisions` 表：

```sql
INSERT INTO agent_decisions (id, alarm_id, source, action, confidence, reasoning, created_at)
VALUES ('uuid', 'alarm_123', 'ai', 'confirm', 0.85, '石块异物...', '2026-07-16T15:32:00');

-- 人工审批后更新
UPDATE agent_decisions SET human_action = 'approve', human_notes = '同意' WHERE alarm_id = 'alarm_123';
```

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

## 巡检调度数据流（v3.9.0）

```
前端 InspectionsPage 加载
    ↓ GET /api/inspections/scheduling
后端 compute_scheduling(detection_repo.get_all(), inspection_repo.get_all())
    ↓
按 rail_section 聚合近 7 天告警（等级加权）
    ↓
比对各区段巡检覆盖（covered / stale / ok / none）
    ↓
评分 → urgency（high / medium / low）+ reason + suggested_action
    ↓
返回 {kpis, recommendations[], generated_at}
    ↓
前端渲染 Agent KPI 行 + 调度建议面板（点击联动高亮看板任务）
```

> 纯规则引擎（零 AI 成本），关联键为告警与巡检任务共享的 `rail_section` 字段。业务逻辑见 `backend/domain/inspection_scheduling.py`。

---

## MQTT 数据格式

> 📖 RailwayEvent 完整 19 字段 + 完整 JSON 示例，详见 [CURRENT_STATE.md §三、API 实际暴露](./CURRENT_STATE.md#三-api-实际暴露) 与 [API.md §数据模型](./API.md#数据模型)。

## 告警等级

> 紧急 / 重要 / 一般 三级 + 对应配色（`#EF4444` / `#F59E0B` / `#06B6D4`），详见 [CURRENT_STATE.md §2.7 视觉风格](./CURRENT_STATE.md#27-视觉风格) 与 `frontend/src/types/railway.ts:LEVEL_COLORS`。

---

## 关键配置

| 配置项 | 值 | 位置 | 说明 |
|--------|-----|------|------|
| MQTT Broker | `10.183.234.253:1883`（默认） | `mqtt_client.py` | 环境变量 `MQTT_BROKER` / `MQTT_PORT` 可配置（v3.3.0） |
| MQTT Topic | `railway/foreign_body/detect`（默认） | `mqtt_client.py` | 环境变量 `MQTT_TOPIC` 可配置（v3.3.0） |
| SSE keepalive | 30 秒 | `main.py:56-59` | 超时发送心跳 |
| SSE 历史数据 | 最近 10 条 | `main.py:50-52` | 新连接时推送，**每条间隔 100ms** |
| SSE 历史间隔 | 100ms | `main.py:52` | `await asyncio.sleep(0.1)` |
| 最近事件 | 50 条 | `main.py:93-96` | `/api/events/recent` 返回数量 |
| 前端 SSE 重连 | 3s 延迟 | `hooks/useSSE.ts:5` | EventSource 出错后自动重连 |
| Agent 规则阈值 | confidence < 0.2 | `domain/agent.py` | 低于此值建议忽略 |
| Agent 规则阈值 | confidence > 0.95 | `domain/agent.py` | 一般告警高于此值建议确认 |
| Agent 去重窗口 | 5 分钟 | `domain/agent.py` | 同设备重复告警建议合并 |
