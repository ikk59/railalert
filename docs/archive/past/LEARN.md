# 知识点说明

> 用白话解释项目涉及的技术概念，适合快速理解业务逻辑。
> 涵盖：后端（MQTT / SSE / FastAPI / AI）、前端（mock / fetch / React）、全栈协同（类型 / 契约 / API）。
>
> **代码实际状态**以 [CURRENT_STATE.md](./CURRENT_STATE.md) 为准。

---

## 1. MQTT 是什么

**比喻**：就像微信群聊。

- **发布者**（鲁班猫板卡）→ 在群里发消息："检测到异物！"
- **Broker**（Mosquitto 服务器）→ 群服务器，负责转发消息
- **订阅者**（后端 FastAPI）→ 加入群聊，收到消息后处理

**为什么用 MQTT 而不是 HTTP？**

HTTP 是"你问我答"——客户端必须主动请求才能拿到数据。MQTT 是"主动推送"——板卡一检测到异常就发消息，后端被动接收。物联网设备用 MQTT 更省流量、更实时。

**本项目中的 MQTT**：
- Broker 地址：`localhost:1883`（默认值，可用环境变量 `MQTT_BROKER` 覆盖）
- 主题（Topic）：`railway/foreign_body/detect`（相当于群聊名称）
- 数据格式：JSON（板卡拍到的异物信息）

---

## 2. SSE 是什么

**比喻**：就像收音机频道。

- 普通 HTTP 请求：你打电话问"今天天气怎样？" → 对方回答 → 挂电话。下次想知道天气，再打。
- SSE（Server-Sent Events）：你打开收音机调到某个频道 → 电台持续播报 → 你一直听着。

**为什么不用 WebSocket？**

WebSocket 是双向通道（两端都能发消息），适合聊天室。SSE 是单向通道（只有服务端推给客户端），适合本项目——后端推送告警数据，前端只负责展示。SSE 更简单、更省资源。

**本项目中的 SSE**：
- 前端建立连接后，后端每收到一条 MQTT 数据，就通过 SSE 推给前端
- 30 秒没新数据时发一个 "keepalive" 心跳包，保持连接不断
- 新连接建立时，后端先回放最近 10 条历史数据（每条间隔 100ms）
- 前端 EventSource 出错后 3s 自动重连

---

## 3. FastAPI 请求流程

**通俗理解**：FastAPI 就像一个餐厅。

1. **顾客点单** → 浏览器发 HTTP 请求（如 `GET /api/events/recent`）
2. **服务员接单** → FastAPI 匹配路由（`@app.get("/api/events/recent")`）
3. **厨房做菜** → 处理函数执行（从 SQLite 数据库取数据）
4. **上菜** → 返回 JSON 响应给浏览器

**async/await 是什么？**

比喻：你去餐厅点了一碗面，服务员不会站在厨房门口干等面做好（同步阻塞），而是去服务其他桌客人，面好了再端过来（异步非阻塞）。这样一台服务器能同时处理更多请求。

**本项目中的 FastAPI**：
- 入口：`backend/main.py`
- 路由：`@app.get(...)` 和 `@app.post(...)` 装饰器定义
- 启动命令：`uvicorn main:app --reload`（`--reload` 表示代码改了自动重启）

---

## 4. AI 分析是怎么工作的

**OpenAI SDK 兼容模式**：

阿里云百炼（DashScope）的 Qwen 模型，提供了和 OpenAI 一样的 API 接口。代码里用 `openai.AsyncOpenAI` 这个库，但把 `base_url` 改成阿里云的地址，就能直接调用 Qwen 模型。相当于用 iPhone 的充电器给安卓手机充电——只要接口一样就行。

**System Prompt / User Prompt**：

- **System Prompt**（系统提示词）→ 告诉 AI "你是谁、你要做什么"。本项目中设定 AI 是一个"针对铁路监控系统的高级助手"。
- **User Prompt**（用户提示词）→ 实际要 AI 处理的内容。本项目中是传感器 JSON 数据 + 用户指令。

**阿里云百炼和 Qwen 模型的关系**：

- 阿里云百炼 = 平台（类似应用商店）
- Qwen-Turbo = 模型（商店里的一个 App）
- DashScope API Key = 你的账号密码

---

## 5. 数据流全链路

### 告警数据流

```
板卡摄像头拍到异物
    ↓ 边缘算法识别
板卡发送 JSON → MQTT Broker（手机热点 IP）
    ↓ 后端订阅该主题
FastAPI 收到消息 → 存入 SQLite 数据库
    ↓ 同时推送到 SSE 队列
前端 EventSource 收到 → 更新 React 状态 → 页面显示新告警
```

### AI 分析流

```
用户在前端点"AI 分析"
    ↓ 前端发 POST 请求
Vite proxy（vite.config.ts）→ FastAPI /api/ai-analyze
    ↓ 后端组装 Prompt
调用阿里云百炼 Qwen-Turbo
    ↓ 返回 Markdown 格式分析结果
前端用 react-markdown 渲染 → 用户看到 AI 回复
```

---

## 6. 关键概念速查

### .env 文件

把配置值（如 API Key、数据库地址）放在一个单独文件里，不写进代码。好处：
- 换环境只需改 .env，不用改代码
- 敏感信息（Key）不会出现在代码仓库里

### CORS 跨域

浏览器出于安全考虑，不允许网页从 A 网站请求 B 网站的接口。CORS 就是 B 网站告诉浏览器"我允许 A 网站来请求我"。本项目后端设了 `allow_origins=["*"]`，即允许所有网站——开发方便，但不安全。（v2.5 已改 `ALLOWED_ORIGINS` env，默认只允许 `http://localhost:3000`）

### Pydantic 校验

定义一个"数据模板"，规定每个字段的类型和规则。请求进来时自动检查是否符合模板，不符合就拒绝。相当于快递站拒收没贴标签的包裹。

### 环境变量 vs 硬编码

- **硬编码**：把值写死在代码里，改一次要改代码、重新部署
- **环境变量**：值放在 .env 文件或系统变量里，改完重启就生效

**原则**：凡是可能变的值（IP、端口、Key），一律走环境变量。

---

## 7. 数据与契约

> 后端用 Pydantic 校验、前端用 TypeScript 提示、大家用 mock 数据沟通——这一章讲"数据长啥样、怎么约定、怎么防止不一致"。

### 7.1 Mock 是什么

**比喻**：Mock 就是"假数据"——餐厅开业前先摆塑料样品菜，不用真做也能拍菜单照片。

**你的项目**：
- `frontend/src/services/api.ts:4` 有一行 `USE_MOCK = ...` 控制开关（读 `import.meta.env.VITE_USE_MOCK`，默认 true）
- `USE_MOCK = true`（默认） → 前端读 `src/mocks/static/*.json`（假数据）
- `USE_MOCK = false` → 前端真去 `fetch` 后端

看 `api.ts:6-13`：

```typescript
export async function getRecentEvents(): Promise<RailwayEvent[]> {
  if (USE_MOCK) {
    return mockEvents as RailwayEvent[];        // ← 走这里：返回假数据
  }
  const res = await fetch("/api/events/recent"); // ← 走这里：真请求
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
```

假数据长这样（`src/mocks/static/events.json:1-22`）：

```json
{
  "device_id": "rail_cam_01",
  "foreign_body_type": "石块",
  "confidence": 0.952,
  "alarm_level": "紧急告警",
  ...
}
```

**为啥要 mock？**

| 阶段 | 后端 | 前端 | 用 mock？ |
|---|---|---|---|
| 还没后端 | 没写 | 想做页面 | ✅ |
| 后端写完了 | 上线 | 调真 API | ❌ |
| 只想调 UI | 不想被打扰 | 改样式 | ✅ 临时 |

**一句话**：mock 让你不依赖后端就能推进前端。

---

### 7.2 Pydantic 与 TypeScript 类型

**类型 = 一张"数据长啥样"的清单**（餐厅行李寄存单：姓名/重量/类型）。

#### 后端 Pydantic：收件检查员

`backend/models.py:6-25`：

```python
class DetectionData(BaseModel):
    device_id: str
    confidence: float
    timestamp: int
    ...
```

Pydantic 收到 JSON 时**自动逐项核对**：
- 字段不对 → 拒绝
- 类型不对 → 拒绝

#### 前端 TypeScript 类型：出件检查员

`frontend/src/types/railway.ts:2-22`：

```typescript
export interface RailwayEvent {
  device_id: string;
  confidence: number;
  alarm_level: "紧急告警" | "重要告警" | "一般告警" | string;
  ...
}
```

TS 类型的作用：
- **编辑器智能提示**：写 `event.confid...` 自动补全
- **编译时检查**：写错立刻红波浪线

#### 关键：为啥前后端各写一份？

Python 和 TypeScript 是两种语言，没法共享代码。**同一份数据，两边各"翻译"一次**：

```
设备 → MQTT → 后端 Python（Pydantic 翻译） → JSON
                                          ↓
            前端 TypeScript（TS 类型翻译） ← JSON
```

**两份翻译的字段必须对得上**——这就是下一节的"接口契约"。

#### 你的项目里已经存在漂移

| 字段 | 后端 Pydantic | 前端 TS | 一致？ |
|---|---|---|---|
| `device_id` | `str` 必填 | `string` 必填 | ✅ |
| `confidence` | `float` 必填 | `number` 必填 | ✅ |
| `foreign_body_type` | `str` 必填 | `string?` 可选 | ⚠️ 不一致 |
| `alarm_level` | `str` 任意 | 枚举 + 兜底 | ⚠️ 前端更严 |

---

### 7.3 接口契约

**接口契约 = 前后端"关于数据长啥样"的书面协议**（餐厅菜单 + 上菜流程）。

一份契约约 3 件事：
1. **接口地址**（门牌号）：`POST /api/ai-analyze`
2. **输入数据**（带啥来）：`{ eventData, userMessage }`
3. **输出数据**（端啥出去）：`{ result: string }`

#### 你的项目里完整的契约实例

**后端定义**（`backend/models.py:40-42`）：

```python
class AIAnalyzeRequest(BaseModel):
    eventData: DetectionData
    userMessage: str = "请帮我评估..."
```

**前端调用**（`api.ts:35-50`）：

```typescript
const res = await fetch("/api/ai-analyze", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ eventData, userMessage }),
});
return data.result;
```

**契约 = URL + 方法 + 入参 + 出参**，缺一不可。

#### 契约漂移 = 前后端认知不一致

后端改了字段忘了同步前端 → bug。常见场景：
- 后端 2 月改字段
- 前端 3 月改字段（双方各改各的）
- 4 月联调时：前端的代码假设了旧字段 → 报错

#### 你项目里更深层的漂移

`AGENTS.md` 写过：

> `models.py` Pydantic models are defined but **NOT used** in route handlers — handlers work with raw dicts

意味着：
- 契约写在纸上（`models.py`）
- 执行时不用（`main.py` 用 `dict` 收，不校验）
- 设备发乱数据也能存进库

**建议**：在 `main.py` 路由里把 `event: dict` 改成 `event: DetectionData`，让 Pydantic 真正起作用。

#### 怎么防漂移？

| 方法 | 难度 | 说明 |
|---|---|---|
| 手动保持 | 低 | 已经在用，但易错（你已经翻车了） |
| 真正用 Pydantic 校验 | 中 | ⭐ **先做这个** |
| OpenAPI 自动生成前端类型 | 中 | FastAPI 自动出 `/openapi.json` |
| Schema-first 单源真理 | 高 | 一份 JSON Schema → 生成两端 |

---

### 7.4 速查表

| 概念 | 谁用 | 在哪 | 干啥 |
|---|---|---|---|
| Mock 假数据 | 前端 | `src/mocks/static/*.json` | 不依赖后端推进前端 |
| Pydantic | 后端 | `backend/models.py` | 收数据时自动校验 |
| TypeScript 类型 | 前端 | `src/types/*.ts` | 编辑器提示 + 编译检查 |
| 接口契约 | 双方 | 路由 + 模型 + TS 类型 | 字段名 + 类型必须对得上 |

---

## 8. API 通信

> 数据定好了，怎么在前后端之间传？这一章讲"开门、敲门、进门"。

### 8.1 什么是 API（路径/方法/路由）

**API = 后端对外开的一扇"门"**。前端敲门，后端开门返数据。

你项目里 7 扇门（`backend/main.py:188-273`）：

| 路径 | 方法 | 干啥 | 行号 |
|---|---|---|---|
| `/` | GET | 公司在营业吗 | 188 |
| `/api/events/recent` | GET | 最近 50 条告警 | 193 |
| `/api/stream` | GET | 实时订阅（SSE）| 199 |
| `/api/ai-analyze` | POST | AI 分析 | 212 |
| `/latest` | GET | 最新一条 | 255 |
| `/history` | GET | 全部历史 | 260 |
| `/health` | GET | 系统心跳 | 265 |

#### 路径 vs 方法

- **路径** = 门牌号（唯一）
- **方法** = 敲门方式

| 方法 | 含义 | 项目例子 |
|---|---|---|
| GET | "我看东西，不改" | `GET /api/events/recent` |
| POST | "我交东西给你" | `POST /api/ai-analyze` |

#### 看个最简单的接口

`backend/main.py:193-196`：

```python
@app.get("/api/events/recent")         # 装饰器：把函数贴到门上
def get_recent_events():                # 处理函数
    all_data = detection_repo.get_all()
    return all_data[-50:] if all_data else []
```

**`@app.get(...)` = 装饰器**，告诉 FastAPI："凡是这个路径的 GET 请求，都交给我下面这个函数"。

#### 看个最复杂的接口

`backend/main.py:212-214`：

```python
@app.post("/api/ai-analyze")
@limiter.limit("5/minute")             # 限流：每分钟 5 次
async def ai_analyze(request: Request, payload: AIAnalyzeRequest):  # 自动校验入参
    ...
```

三件事藏在里面：
1. `payload: AIAnalyzeRequest` → Pydantic 自动校验
2. `@limiter.limit("5/minute")` → 限流
3. `request: Request` → 拿请求本身（IP、请求头等）

#### 状态码

| 码 | 含义 | 啥时候 |
|---|---|---|
| 200 | OK | 成功 |
| 422 | 数据不符合契约 | Pydantic 校验失败 |
| 429 | 限流了 | 超过 5 次/分钟 |
| 500 | 后端崩了 | 服务端异常 |

---

### 8.2 前端怎么调 API（fetch + proxy）

**`fetch()` 是浏览器自带发 HTTP 请求的函数**。你不用装任何库。

#### 3 种典型调用

**① GET 拿数据**（`api.ts:6-13`）：

```typescript
const res = await fetch("/api/events/recent");
if (!res.ok) throw new Error(`HTTP ${res.status}`);
return res.json();
```

**② POST 交数据**（`api.ts:35-50`）：

```typescript
const res = await fetch("/api/ai-analyze", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ eventData, userMessage }),
});
```

**③ 实时推送 EventSource**（`useSSE.ts:28-46`）：

```typescript
const es = new EventSource("/api/stream");
es.onmessage = (e) => {
  const data: RailwayEvent = JSON.parse(e.data);
  // ... 更新 state
};
```

| 特性 | fetch | EventSource |
|---|---|---|
| 方向 | 前端→后端（一次） | 后端→前端（持续） |
| 用法 | `fetch(url, options)` | `new EventSource(url)` |
| 触发 | 一次性 await | 多次 onmessage |
| 关闭 | 自动 | `es.close()` |

#### 为什么要有 Vite proxy？

`vite.config.ts:6, 18-23`：

```typescript
const BACKEND_URL = 'http://localhost:8000';
proxy: {
  '/api': { target: BACKEND_URL, changeOrigin: true },
  // ...
}
```

**问题**：前端 3000 端口，后端 8000 端口。**不同端口 = 浏览器认为是"两个网站"** → 浏览器**直接拒绝**请求（CORS 规则）。

**proxy 是中间人**：

```
浏览器(3000)  →  Vite(3000 看到 /api/...)  →  转发到后端(8000)
```

对浏览器来说，URL 仍是 `localhost:3000/api/...`（**同源**），不会触发 CORS。

#### async/await 是什么？

`fetch()` 是异步的，要"等"。`async/await` 让代码"看起来同步、实际异步"：

```typescript
// ❌ 错的
const res = fetch("/api/...");   // res 是 Promise，不是数据
res.json();                       // 报错

// ✅ 对的
const res = await fetch("/api/...");  // 等到响应
res.json();                            // 现在是 Response
```

**生活类比**：
- 同步 = 站柜台前死等
- 异步 = 点完餐去玩手机，做好服务员叫你

#### 错误处理两种"失败"

| 失败 | 触发 | 抓法 |
|---|---|---|
| 网络错 | 请求没到（后端没起、断网） | try/catch |
| HTTP 错 | 到了但失败（422/500） | 检查 `res.ok` |

`api.ts:44-47` 示范：

```typescript
if (!res.ok) {
  const err = await res.json();
  throw new Error(err.error || `HTTP ${res.status}`);
}
```

---

### 8.3 速查表

| 概念 | 一句话 |
|---|---|
| 路径 | 门牌号，唯一标识 |
| 方法 | 敲门方式（GET 看 / POST 交） |
| 装饰器 | `@app.get/post(...)` 把函数贴到门上 |
| 入参校验 | 路由函数里写 `payload: XxxRequest` |
| 限流 | `@limiter.limit("5/minute")` |
| fetch | 浏览器自带发请求函数 |
| EventSource | 持续接收后端推送（SSE） |
| Vite proxy | 解决 CORS，让前端能调后端 |
| async/await | "看起来同步"的异步写法 |

---

## 9. React 渲染原理

> 数据变了，UI 怎么自动跟着变？这一章讲 `useState` 和 `useEffect`——前端 80% 的代码都在和它们打交道。

### 9.1 useState

**`useState` = 给你一个"改了会自动触发 UI 更新的变量"**。

```typescript
const [value, setValue] = useState(初始值);
//      ↑       ↑
//      当前值  改它的函数（改完 UI 自动重渲染）
```

#### 两种更新方式

**① 直接赋值**（不依赖旧值）：

```typescript
setIsLoading(true);
setIsLoading(false);
```

**② 函数式更新**（依赖旧值）：

```typescript
setMessages((prev) => [...prev, newMsg]);
```

**为什么需要函数式？** 连点 3 次发送，3 次 `setMessages` 几乎同时发生：
- 直接赋值：3 次都拿 `[]`，只剩最后一条 ❌
- 函数式：每次拿"最新版本"，3 条都在 ✅

你的 `useAI.ts:35, 42` 和 `useSSE.ts:38-41` 都用了函数式更新，**正确做法**。

#### 项目里 4 个真实例子

| 位置 | 状态 | 用途 |
|---|---|---|
| `useSSE.ts:15` | `status` | SSE 连接状态 |
| `useSSE.ts:16` | `events` | 收到的告警列表 |
| `useEvents.ts:16` | `isLoading` | 页面加载中 |
| `useAI.ts:23` | `messages` | AI 对话历史 |

---

### 9.2 useEffect

**`useEffect` = "组件渲染完之后，做点事"**。

**典型场景**（"事" = 副作用）：
- 发 API 请求
- 订阅 SSE / WebSocket
- 启动定时器
- 监听浏览器事件

`fetch` 必须在 effect 里调，**不能直接写在组件函数体里**（会无限循环）。

#### 3 个最常用模式

**① 只跑一次（页面加载时）**

`useEvents.ts:23-41`：

```typescript
useEffect(() => {
  let cancelled = false;
  async function load() {
    const data = await getRecentEvents();
    if (!cancelled) setEvents(data);
  }
  load();
  return () => { cancelled = true; };
}, []);  // 空数组 = 只跑一次
```

**② 某个值变了就重跑**

`useEvents.ts:43-49`：

```typescript
useEffect(() => {
  if (!initialLoaded.current || sseEvents.length === 0) return;
  const newOnes = sseEvents.filter((e) => !processedIds.current.has(e.alarm_id));
  setEvents((prev) => [...newOnes, ...prev].slice(0, 200));
}, [sseEvents]);  // sseEvents 变了才重跑
```

**③ 必须清理（不然内存泄漏）**

`useSSE.ts:21-63`：

```typescript
useEffect(() => {
  const es = new EventSource(SSE_URL);   // 开连接
  // ...
  return () => {
    esRef.current?.close();              // 组件卸载时关连接
  };
}, []);
```

**不清理会怎样？**
- 切走页面再回来 → 连接/定时器翻倍
- 推数据给"已经不存在的组件" → 内存泄漏

**清理函数 = "组件走之前，把屁股擦干净"**。

#### 防 race condition

`useEvents.ts:24, 28, 34, 40` 的 `cancelled` 标记：

```typescript
let cancelled = false;
async function load() {
  const data = await getRecentEvents();  // 等 5 秒
  if (!cancelled) setEvents(data);       // 检查组件还在不在
                                          // 不在就跳过（否则 React 警告）
}
```

#### 依赖数组速记

| 写法 | 行为 |
|---|---|
| `useEffect(fn)` | 每次渲染都跑（几乎不写） |
| `useEffect(fn, [])` | 只跑一次（页面加载） |
| `useEffect(fn, [a, b])` | a 或 b 变才重跑 |
| effect 里用到 b 但 deps 没写 | ⚠️ 闭包陷阱，bug |

---

### 9.3 其他常用 hook

| Hook | 用途 | 项目位置 |
|---|---|---|
| `useRef` | 改 `.current` **不触发重渲染**的盒子 | `useEvents.ts:18-19` |
| `useCallback` | 缓存函数，避免子组件不必要重渲染 | `useAI.ts:27, 52, 60, 65` |
| `useMemo` | 缓存计算结果 | （项目未用） |

`useRef` 关键：改了 `.current` 不重渲染。**适合存"工具性数据"（定时器 ID、Set），不适合存"用户能看到的数据"**——那种必须用 useState。

---

### 9.4 速查表

| 概念 | 写法 | 用途 |
|---|---|---|
| 状态声明 | `const [v, setV] = useState(初值)` | 改 V → UI 自动重渲染 |
| 副作用 | `useEffect(fn, [...])` | 渲染后做点事（fetch/订阅/定时器） |
| 依赖数组 | `[]` / `[a, b]` | 决定何时重跑 |
| 清理函数 | `return () => {...}` | 组件卸载时收尾 |

**避坑清单**：

| 坑 | 修法 |
|---|---|
| 在函数体里直接 `fetch` | 包进 useEffect |
| 忘了清理 | 写 `return () => {...}` |
| 依赖数组写漏 | 用 ESLint `react-hooks/exhaustive-deps`（项目已配 `package.json:30`） |
| useRef 改 .current 想看 UI 变化 | 改用 useState |

---

> 至此，**9 章** LEARN.md 覆盖：MQTT、SSE、FastAPI、AI、数据流、关键概念（后端）+ 数据与契约、API 通信、React 渲染（前端/全栈）。后续可继续按"小白入门"顺序扩展。
