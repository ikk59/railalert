# 开发路线图

> 记录项目整体进度，读完就知道哪些做完了、哪些待做、下一步干啥。
>
> **代码实际状态**以 [CURRENT_STATE.md](./CURRENT_STATE.md) 为准。

---

## 已完成

- [x] MQTT 数据接收（板卡 → 后端）
- [x] SSE 实时推送（后端 → 前端）
- [x] 前端仪表盘（KPI、趋势图、告警列表）
- [x] AI 对话页面（事件上下文 + 聊天界面）
- [x] AI 分析接口（Qwen-Plus）
- [x] 项目结构整理（v2.3 提升为根，旧版本归档）
- [x] 根级 .gitignore（保护 backend/.env）
- [x] 前端基础架构改造（Router + 导航栏 + 全局样式 + hooks 层）
- [x] 5 个页面深度开发（Dashboard/Alerts/Inspections/AI/Knowledge）
- [x] Mock 数据分离（events.json + inspections.json + knowledge.json）
- [x] 切换为纯 Vite + proxy 模式（删除 `server.ts`）
- [x] 删除 `ai_service.py` 死代码
- [x] 删除前端遗留依赖（@google/genai、openai）
- [x] v2.4 文档同步（新建 [CURRENT_STATE.md](./CURRENT_STATE.md) 作为事实基准）

---

## 进行中

### 阶段一：基础加固（安全 + 校验 + 日志）

| 任务 | 状态 | 说明 |
|------|------|------|
| [x] 2.1 错误不泄露完整堆栈 | ✅ 已完成 2026-06-24 | `backend/main.py:143-150` |
| [x] 2.2 AI 接口速率限制 | ✅ 已完成 2026-06-24 | `slowapi==0.1.10`，`@limiter.limit("5/minute")` |
| [x] 2.3 CORS 限制来源 | ✅ 已完成 2026-06-24 | `ALLOWED_ORIGINS` env，默认 `http://localhost:3000` |
| [x] 4.1 路由接入 Pydantic 校验 | ✅ 已完成 2026-06-24 | AI 入口接 `AIAnalyzeRequest`；MQTT 入口暂不接 |
| [x] 6.1 print → logging | ✅ 已完成 2026-06-24 | `main.py` + `mqtt_client.py` 全量替换 |
| [ ] 修复 SSE 跨线程隐患 | ⏭️ 跳过 | 需 MQTT 实测环境，留 v2.6+；Python 3.9 下当前静默无错 |
| [x] USE_MOCK 环境变量化 | ✅ 已完成 2026-06-24 | `VITE_USE_MOCK` env，默认 true |
| [x] Vite proxy backend URL 可配置 | ✅ 已完成 2026-06-24 | `BACKEND_URL` env，默认 `http://localhost:8000` |

---

## 待开发

### 阶段二：边开发边补

| 任务 | 状态 | 说明 |
|------|------|------|
| [x] 3.1 删除 ai_service.py | 已完成 | v2.3 死代码清理 |
| [x] 3.2 删除前端未使用依赖 | 已完成 | `@google/genai`、`openai` 已不在 package.json |
| [x] 3.3 保留三个空目录 | 已取消 | domain/、ingestion/、storage/ 为后端分层重构预留，保留 |
| [x] 5.1 SQLite 替代内存列表 | ✅ 已完成 2026-06-24 v2.5.2 | `db.py` 全量重写，`data.db` 持久化 |
| [x] 清理 `requests` 死依赖 | ✅ 已完成 2026-06-24 | `requirements.txt:4` 删除 |

### 阶段三：收尾

| 任务 | 状态 | 说明 |
|------|------|------|
| [x] 7.1 `/health` 增强（非 MQTT 版） | ✅ 已完成 2026-06-24 v2.5.1 | `main.py:265-274`；返回 uptime / version / data_count / sse_clients / counters |
| [x] 7.1.x 请求 ID 中间件 | ✅ 已完成 2026-06-24 v2.5.1 | `main.py:160-170`；`ContextVar` + `logging.Filter` 注入所有日志 |
| [x] 7.1.x 访问日志中间件 | ✅ 已完成 2026-06-24 v2.5.1 | `main.py:141-157`；SSE 由 `event_generator.finally` 接管 |
| [x] 7.1.x 全局异常兜底 | ✅ 已完成 2026-06-24 v2.5.1 | `main.py:173-185`；未捕获异常 → 500 JSON + request_id |
| [x] 7.1.x 轻量内存计数器 | ✅ 已完成 2026-06-24 v2.5.1 | `main.py:45-50`；4 项供 `/health` 读取 |
| [ ] 7.2 `/health` 反映 MQTT 状态 + MQTT 断连告警/重连 | ⏭️ 暂不实施 | 设备不便测试，留 v2.6+ 设备可达时再做 |
| [x] 8.1 后端单元测试 | ✅ 已完成 2026-06-24 v2.5.3；v2.6.5 扩到 22 cases | pytest 套件 6 文件 / 22 cases 全绿；详见 [CURRENT_STATE.md § 1.1](./CURRENT_STATE.md#11-文件清单) 与 [CHANGELOG § 2.5.3](./CHANGELOG.md#253---2026-06-24) |
| [ ] 9.1 npm 脚本跨平台 | 已取消 | start/clean 已删除，无此问题 |
| [ ] 后端分层重构（domain/ingestion/storage 填充） | 待开始 | 见 [ARCHITECTURE.md § 后端分层架构](./ARCHITECTURE.md#后端分层架构重构方向-未来) |

### 后续功能规划

| 功能 | 状态 | 说明 |
|------|------|------|
| [ ] 前端 UI 优化 | 进行中 | 工业控制风格重设计，详见 [FRONTEND-REDESIGN.md](./FRONTEND-REDESIGN.md) |
| [ ] 数据分析能力扩展 | 待定 | 详见 [archive/future/DATA-ANALYSIS-REQUIREMENTS.md](./archive/future/DATA-ANALYSIS-REQUIREMENTS.md)（远期需求稿，⏸ 未实施） |
| [ ] 后端新功能 | 部分完成 v2.6.5 | 巡检任务 / 知识库只读 API 已实现；告警状态变更（PUT /api/alerts/:id/status）待做 |

---

## 阶段四：前端重设计（工业控制风格）

> 详细方案见 [FRONTEND-REDESIGN.md](./FRONTEND-REDESIGN.md)

### 4.1 基础架构改造

| 任务 | 状态 | 说明 |
|------|------|------|
| [x] 4.1.1 版本备份 | 已完成 | backup.py 创建当前版本快照（v2.3 → v2.4） |
| [x] 4.1.2 添加 React Router | 已完成 | `react-router-dom@7.18.0` 已安装 |
| [x] 4.1.3 左侧导航栏 | 已完成 | 工控风格固定导航，5 个功能模块入口 |
| [x] 4.1.4 全局样式重构 | 已完成 | 配色、字体、组件样式全面调整为工控风格 |
| [x] 4.1.5 业务逻辑层（hooks） | 已完成 | 创建 `hooks/` 目录，抽取业务逻辑到自定义 hooks（useEvents/useSSE/useClock/useAI） |
| [ ] 4.1.6 状态层（stores） | 已取消 | 状态逻辑合并到 hooks 中，无独立 stores/ 目录 |

### 4.2 页面开发

| 任务 | 状态 | 说明 |
|------|------|------|
| [x] 4.2.1 实时监控大屏（重设计） | 已完成 | KPI、环境趋势图、AI 视觉矩阵、实时告警流、设备面板 |
| [x] 4.2.2 告警管理页面 | 已完成 | 告警列表、分级筛选、处置状态跟踪（接入真实数据） |
| [x] 4.2.3 巡检任务管理 | 已完成 | 任务看板、KPI 汇总、任务详情面板（mock 数据） |
| [x] 4.2.4 AI 对话界面（重设计） | 已完成 | 事件上下文、Markdown 渲染、快速评估（接入 /api/ai-analyze） |
| [x] 4.2.5 知识库管理 | 已完成 | 分类树、搜索过滤、表格列表、详情面板（mock 数据） |

### 4.3 动静分离

| 任务 | 状态 | 说明 |
|------|------|------|
| [x] 4.3.1 创建 `mocks/static/` 目录 | 已完成 | 存放静态演示数据（JSON 文件） |
| [ ] 4.3.2 创建 `mocks/dynamic/` 目录 | 待开始 | 定义动态数据结构（TypeScript 类型） |
| [x] 4.3.3 填充演示数据 | 已完成 | events.json / inspections.json / knowledge.json（3 个） |
| [ ] 4.3.4 定义 API 契约 | 待开始 | 在 `mocks/dynamic/` 中定义 API 响应类型，与未来后端接口对齐 |

> 旧文档提及的 `devices.json`、`alerts-history.json` **未创建**，已从计划中移除。

### 4.4 视觉优化

| 任务 | 状态 | 说明 |
|------|------|------|
| [ ] 4.4.1 参考素材收集 | 待开始 | 等待用户提供参考图/链接 |
| [ ] 4.4.2 数据可视化增强 | 待开始 | 图表样式统一为工控风格 |
| [ ] 4.4.3 动画效果调整 | 待开始 | 减少花哨动画，增加状态指示类动效 |

### 4.5 后端分层重构

| 任务 | 状态 | 说明 |
|------|------|------|
| [x] 4.5.1 填充 `domain/` 目录 | ✅ 已完成 2026-06-25 v2.6.3；`domain/alarm.py` v2.6.5 删除（死代码，0 消费者） | `domain/detection.py` `DetectionService` + `domain/ai.py` `AIAnalyzer` + `domain/metrics.py`（v2.6.2）；`domain/alarm.py` 已删；2 个单例 `detection_service` / `ai_analyzer` |
| [x] 4.5.2 填充 `storage/` 目录 | ✅ 已完成 2026-06-25 v2.6.1 | `storage/repository.py` `DetectionRepository` 包装 `db.py`；`db.py` 保留原位 |
| [x] 4.5.3 填充 `ingestion/` 目录 | ✅ 已完成 2026-06-25 v2.6.2 | `ingestion/sse_handler.py` `SseBroker` + `domain/metrics.py` `Metrics`；`mqtt_client.py` 保留原位 |
| [x] 4.5.4 路由层与业务逻辑解耦 | ✅ 已完成 2026-06-25 v2.6.4 | `main.py` 仅路由 + 中间件 + lifespan；删 `latest_result` 死代码（3 处）+ 删 `client = AsyncOpenAI(...)` 顶层常量（迁到 lifespan）+ 删未用 `typing.List` import（252 → 245 行）；后端分层 4/4 ✅ |

### 4.6 v2.6.5 清理 + 前端真实接入

| 任务 | 状态 | 说明 |
|------|------|------|
| [x] 清理 `domain/alarm.py` 死代码 | ✅ v2.6.5 | `AlarmClassifier` 0 消费者；同步删 `__init__.py` 导出 + conftest reload 列表 |
| [x] SSE 队列设 `maxsize=100` | ✅ v2.6.5 | `ingestion/sse_handler.py`；慢消费者不再无界堆积 |
| [x] `repository.count()` 改 O(1) | ✅ v2.6.5 | `db.count_data()` 用 `SELECT COUNT(*)` |
| [x] `backup.py` 正则支持 3 段版本号 | ✅ v2.6.5 | `get_next_version()` 实测 `v2.6.4` |
| [x] `useSSE.ts` mock 开关 env 化 | ✅ v2.6.5 | 读 `import.meta.env.VITE_USE_MOCK`（与 `api.ts` 统一） |
| [x] 删 `models.py` dead models | ✅ v2.6.5 | `AIAnalysisResult` / `DetectionResult` |
| [x] 巡检/知识库后端只读 API | ✅ v2.6.5 | `GET /api/inspections` + `GET /api/knowledge`；启动自动 seed |
| [x] 前端 InspectionsPage 接真实 API | ✅ v2.6.5 | `useEffect` + loading/error；`VITE_USE_MOCK=false` 走后端 |
| [x] 前端 KnowledgePage 接真实 API | ✅ v2.6.5 | 同上 |
| [x] Git 基线建立 | ✅ v2.6.5 | initial commit + tag v2.6.5；archive/ + backup.py 降为二保 |
| [ ] 告警状态变更 API | 待做 | `PUT /api/alerts/:id/status` + AlertsPage 按钮；独立刀 |
| [ ] 巡检/知识库 CRUD | 待做 | UI 有"+新增"按钮但无表单；独立刀 |
| [ ] ErrorBoundary / 全局 fetch 拦截 | 待做 | 完整版范围；独立刀 |

---

## 阶段五：v2.4 文档同步（已完成）

| 任务 | 状态 | 说明 |
|------|------|------|
| [x] 新建 [CURRENT_STATE.md](./CURRENT_STATE.md) | 已完成 | v2.4 事实基准 |
| [x] 重写 [AGENTS.md](../AGENTS.md) | 已完成 | 顶部版本号 v2.4 |
| [x] 大改 ARCHITECTURE / DEPLOYMENT / DEVELOPMENT | 已完成 | 删 server.ts / router.tsx / stores 描述 |
| [x] 大改 FRONTEND-REDESIGN / ROADMAP | 已完成 | 文件清单与代码同步 |
| [x] 小改 API / DATA-FLOW / IMPROVEMENTS / LEARN / PITFALLS | 已完成 | 细节同步 |
| [x] 更新 docs/README.md 索引 | 已完成 | 加入 FRONTEND-BRIEF、CURRENT_STATE、DATA-ANALYSIS |
| [x] DATA-ANALYSIS-REQUIREMENTS 顶部加版本注 | 已完成 | 标注 v1.0 需求稿 |

---

## 执行顺序

```
v2.4（已完成）：文档同步，新建 CURRENT_STATE.md 作为事实基准
  ↓
v2.5（已完成）：基础加固（错误堆栈/速率限制/CORS/Pydantic/logging）
  ↓
v2.5.1（已完成）：基础可观测性（请求 ID / 访问日志 / 全局异常 / 计数器 / 增强 /health）
  ↓
v2.5.2（已完成）：数据持久化（db.py 内存列表 → SQLite）
  ↓
v2.5.3（已完成）：后端单元测试（pytest 套件 6 文件 / 22 cases，v2.6.5 扩）
  ↓
v2.6.1（已完成）：分层重构 刀 1（`storage/repository.py` 数据层包装）
  ↓
v2.6.2（已完成）：分层重构 刀 2（`ingestion/sse_handler.py` + `domain/metrics.py` SSE 接入层 + 业务指标）
  ↓
v2.6.3（已完成）：分层重构 刀 3（`domain/detection.py` + `domain/alarm.py` + `domain/ai.py` 领域层填充）
  ↓
v2.6.4（已完成）：分层重构 刀 4（main.py 全面瘦身：删 `latest_result` + 删 `client` 顶层常量 + 删未用 import）
  ↓
**v2.6.4 起后端分层重构 4/4 全部完成** — 后续可转入新功能开发或质量门禁建设
  ↓
v2.6.5（已完成）：清理刀（删 `domain/alarm.py` 死代码 / SSE 队列限界 / `repository.count()` O(1) / `backup.py` 正则修复 / `useSSE` env 化）+ 前端真实接入·标准版（巡检/知识库 2 端点 + 启动 seed + 前端 2 页接入真实 API，mock/real 切换零风险）+ **Git 基线建立**（initial commit + tag v2.6.5）
  ↓
v2.7+：告警状态变更 API（PUT /api/alerts/:id/status）/ 巡检/知识库 CRUD / 数据分析 API / 测试覆盖率门禁 / MQTT 可观测性
  ↓
新功能开发：数据分析（DATA-ANALYSIS-REQUIREMENTS）
```

每个阶段完成后更新此文档，勾选对应任务。

---

## 附录：改动方案与验证方法

> 阶段一/二/三每项任务的具体代码改动与验证手段。
> 内容来源：原 `docs/IMPROVEMENTS.md`（v2.5 文档整合后已并入本文档）。
> 优先级：**高** > 中 > 低

### 1. 配置外提（优先级：高）

#### 1.1 MQTT Broker 地址硬编码

**当前问题**: `backend/mqtt_client.py:6-8` 硬编码 `10.183.234.253:1883`，手机热点换网络就要改代码

**改动方案**:
```python
# mqtt_client.py
import os
MQTT_BROKER = os.getenv("MQTT_BROKER_HOST", "10.183.234.253")
MQTT_PORT = int(os.getenv("MQTT_BROKER_PORT", "1883"))
MQTT_TOPIC = os.getenv("MQTT_TOPIC", "railway/foreign_body/detect")
```

**验证**: `MQTT_BROKER_HOST=192.168.1.100 uvicorn main:app` 能连新地址

#### 1.2 Vite proxy 目标地址硬编码

**当前问题**: `frontend/vite.config.ts:16-20` 硬编码 `localhost:8000`。`server.ts`（含 `BACKEND_URL`）已删除，proxy 始终走硬编码

**改动方案**:
```typescript
// vite.config.ts
const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:8000";
const backend = new URL(BACKEND_URL);
// proxy 使用 backend.hostname, backend.port
```

**验证**: `BACKEND_URL=http://192.168.1.50:8000 npm run dev` 能代理到新后端

#### 1.3 创建 `.env.example` 模板

**当前问题**: 新人不知道需要哪些环境变量

**改动方案**:
```
# backend/.env.example
DASHSCOPE_API_KEY=sk-your-key-here
MQTT_BROKER_HOST=10.183.234.253
MQTT_BROKER_PORT=1883
MQTT_TOPIC=railway/foreign_body/detect
```

```
# frontend/.env.example
VITE_API_BASE_URL=http://localhost:8000/api
VITE_SSE_URL=http://localhost:8000/api/stream
BACKEND_URL=http://localhost:8000
```

---

### 2. 安全加固（优先级：高）

#### 2.1 API 错误不再泄露完整堆栈

> ✅ **已完成**（2026-06-24）— `main.py:143-150` 已改为返回通用提示 `"AI分析服务暂时不可用，请稍后重试"`，完整堆栈仍 `print()` 到服务器日志。

**当前问题**: `backend/main.py:147-149` 返回 `{"error": str(e), "detail": error_detail}`，攻击者可看到内部路径

**改动方案**:
```python
return JSONResponse(
    status_code=500,
    content={"error": "AI分析服务暂时不可用，请稍后重试"}
)
# 详细堆栈只 print() 到服务器日志
```

**验证**: 触发 AI 错误，响应中不应出现 traceback 或文件路径

#### 2.2 AI 接口添加速率限制

**当前问题**: `/api/ai-analyze` 无限制，可被刷爆 API 额度

**改动方案**: 使用 `slowapi` 库
```python
from slowapi import Limiter
from slowapi.util import get_remote_address
limiter = Limiter(key_func=get_remote_address)

@app.post("/api/ai-analyze")
@limiter.limit("5/minute")
async def ai_analyze(request: Request):
    ...
```

**验证**: 1 分钟内发第 6 个请求，返回 429

#### 2.3 CORS 限制允许的来源

**当前问题**: `allow_origins=["*"]`，任意网站都能调 API

**改动方案**:
```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],  # 或从环境变量读取
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

---

### 3. 死代码清理（优先级：中）

#### 3.1 删除 `ai_service.py`

**当前问题**: 文件存在但无任何代码引用，AI 逻辑内联在 `main.py:112-150`

**改动方案**: 直接删除 `backend/ai_service.py`

**验证**: `uvicorn main:app` 启动正常，AI 分析功能正常

> ✅ v2.3 已完成

#### 3.2 删除前端未使用依赖

**当前问题**: `package.json` 中有 `@google/genai`、`openai` 但实际没用到

**改动方案**:
```bash
cd frontend
npm uninstall @google/genai openai
```

**验证**: `npm run dev` 正常，`npm run build` 正常

> ✅ v2.3 已完成

#### 3.3 删除三个空目录

**当前问题**: `backend/domain/`、`backend/ingestion/`、`backend/storage/` 为空，占着不用

**改动方案**: 直接删除这三个目录

> ❌ 已取消 — 保留作为后端分层重构占位

---

### 4. 数据校验（优先级：中）

#### 4.1 路由中使用 Pydantic 模型

**当前问题**: `models.py` 定义了 `DetectionData`、`AIAnalysisResult`、`DetectionResult`，但路由全用 raw dict

**改动方案**:
```python
# main.py
from models import AIAnalysisRequest

@app.post("/api/ai-analyze")
async def ai_analyze(request: AIAnalysisRequest):
    event_data = request.eventData
    user_message = request.userMessage
    ...
```

**验证**: 发请求不带 `eventData` 字段，返回 422 而不是 500

---

### 5. 数据持久化（优先级：中）

#### 5.1 SQLite 替代内存列表

> ✅ **已完成**（2026-06-24 v2.5.2）— `db.py` 全量重写为 `sqlite3`，表 `detections`（`id` / `data` TEXT / `created_at` TEXT）；`save_data` / `get_all_data` / `get_latest_data` 三函数签名不变；`/latest` 端点改读 SQLite。重启后端历史数据仍在。

**当前问题**: ~~`db.py` 用纯 Python list，重启数据全丢~~ ✅ 已修复

**改动方案**: 使用 SQLite + sqlite3（Python 内置，无需额外依赖）
```python
# db.py
import sqlite3
conn = sqlite3.connect("data.db")
# INSERT, SELECT 替代 append, list[-1]
```

**验证**: 重启后端，历史数据仍在

---

### 6. 日志规范化（优先级：中）

#### 6.1 print() → logging 模块

**当前问题**: 全项目用 `print()` 打日志，无级别、无时间戳、无轮转

**改动方案**:
```python
import logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s"
)
logger = logging.getLogger(__name__)

# 替换所有 print()
logger.info(f"收到MQTT数据: {data.get('alarm_id')}")
logger.error(f"AI分析失败: {e}")
```

**验证**: 日志输出带时间戳和级别

---

### 7. 可观测性（优先级：低）

#### 7.1 `/health` 增强

> ✅ **已完成**（2026-06-24 v2.5.1）— `main.py:265-274` 已扩展为返回 `{status, version, uptime_seconds, data_count, sse_clients, counters: {...}}`；**不**反映 MQTT 状态（设备不便测试）。
>
> 配套同刀完成：请求 ID 中间件（B）、访问日志中间件（A）、全局异常兜底（D）、轻量内存计数器（E），均见 `backend/main.py`。

**当前问题**: `/health` 只返回 `{"status": "healthy"}`，不反映运行状态

**改动方案**:
```python
START_TIME = time.monotonic()
_metrics = {"mqtt_msgs_total": 0, "ai_calls_total": 0, "ai_errors_total": 0, "sse_connections_total": 0}

@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "version": app.version,
        "uptime_seconds": round(time.monotonic() - START_TIME, 2),
        "data_count": len(get_all_data()),
        "sse_clients": len(sse_queues),
        "counters": dict(_metrics),
    }
```

#### 7.2 `/health` 反映 MQTT 状态 + MQTT 断连告警/重连

> ⏭️ **暂不实施**（2026-06-24）— 设备不便测试；留 v2.6+ 设备可达时再做。

**当前问题**: Broker 不可达时只 `print()` 一行，后端继续运行但不报错；`/health` 也不反映 MQTT 状态

**改动方案**:
- 在 `MQTTSubscriber` 加 `is_connected()` 状态标记
- 添加重连逻辑 + 日志告警
- `/health` 返回 `"mqtt": "connected" | "disconnected"`

---

### 8. 测试（优先级：低）

#### 8.1 后端单元测试

> ✅ **已完成**（2026-06-24 v2.5.3；v2.6.5 扩到 22 cases）— pytest 套件 6 文件 / 22 cases 全绿。详见 [CHANGELOG § 2.5.3](./CHANGELOG.md#253---2026-06-24)。
>
> 实施详情：
> - 新建 `backend/requirements-dev.txt`（pytest / pytest-asyncio / httpx）
> - 新建 `backend/tests/`（`__init__.py` / `conftest.py` / `test_db.py` / `test_health.py` / `test_middleware.py` / `test_api.py` / `test_ai.py`）
> - `conftest.py` 4 个 fixture：每测试独立 SQLite 文件（`tmp_path` + `monkeypatch.setenv("DB_PATH", ...)`）、MQTT 跳过（`FakeMQTTSubscriber`）、全局状态重置
> - `client` fixture 用 `TestClient(..., raise_server_exceptions=False)`，让全局异常处理器把未捕获异常转为 500 JSON（与生产一致）
> - 5 项测试已为后续 v2.5.3+ 改动提供回归保护
>
> **未做**（留 v2.6+）：覆盖率门禁（`pytest-cov`）、CI 集成、集成测试、前端 Vitest

**改动方案**: 使用 pytest
```python
# tests/test_db.py
from db import save_data, get_all_data

def test_save_and_get():
    save_data({"alarm_id": "test_001"})
    assert get_all_data()[-1]["alarm_id"] == "test_001"
```

---

### 9. 跨平台兼容（优先级：低）

#### 9.1 npm run clean 改为 Windows 兼容

**当前问题**: `package.json:11` 使用 `rm -rf dist`，Windows PowerShell 报错

**改动方案**:
```json
"clean": "node -e \"require('fs').rmSync('dist', {recursive:true,force:true})\""
```

> ❌ 已取消 — `clean` 脚本已在 v2.3 前后删除，无此问题

---

### 阶段四额外任务（与附录并行的实施细节）

#### 配置外提 — SSE 跨线程隐患修复

**当前问题**: `main.py:37-38` MQTT 回调线程调用 `asyncio.Queue.put_nowait()`，跨线程操作

**改动方案**:
- 引入 `asyncio.run_coroutine_threadsafe` 把消息投递到主事件循环
- 或在 MQTT 客户端使用 `loop_start()` 配合 `loop.call_soon_threadsafe()`

**验证**: Python 3.13 启动后端，无 `RuntimeError: Queue.put_nowait from wrong thread`

#### 前端可配置化

**USE_MOCK 环境变量化**:
- 当前: `src/services/api.ts:4` 硬编码 `USE_MOCK = true`
- 改: `const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false"`（默认 true，`VITE_USE_MOCK=false` 切换到真实 API）

**Vite proxy backend URL 可配置**:
- 当前: `vite.config.ts:16-20` 硬编码 `localhost:8000`
- 改: 读 `process.env.BACKEND_URL`，fallback 到默认

#### 后端分层重构

将 `main.py` 中 4 类职责拆出：
- **路由层** (`main.py`)：只保留 FastAPI 路由和参数校验
- **领域层** (`domain/`)：告警等级判定、AI 触发条件、数据加工
- **数据层** (`storage/`)：`db.py` 已用 SQLite（v2.5.2），重构为 repository 模式
- **接入层** (`ingestion/`)：MQTT 订阅 + SSE 队列管理

**v2.6.3 刀 3 实施详情**（领域层填充）：

- **新增** `backend/domain/detection.py`：`DetectionService`（`process_incoming` / `summarize_recent`）+ 单例 `detection_service`
- **新增** `backend/domain/alarm.py`：`AlarmClassifier`（`classify`）+ `AlarmLevel` 类型别名 + 单例 `alarm_classifier`（**v2.6.5 已删除**：grep 确认 0 消费者，CHANGELOG [2.6.5] § 清理刀）
- **新增** `backend/domain/ai.py`：`AIAnalyzer`（`__init__(client, model)` / `async analyze`）+ `_SYSTEM_PROMPT` 常量 + 单例 `ai_analyzer=None`（lifespan 时赋值）
- **新增** `backend/domain/__init__.py`：聚合导出 3 个类 + 3 个单例
- **改** `backend/main.py`：
  - import 加 `from domain import ai as domain_ai` + `from domain.detection import detection_service` + `from domain.ai import AIAnalyzer`
  - `on_mqtt_message`：`data = detection_service.process_incoming(data)` 接入数据加工
  - `lifespan` 启动时 `domain_ai.ai_analyzer = AIAnalyzer(client, "qwen-plus")`
  - `ai_analyze` 函数体从 ~40 行缩到 ~10 行：删 prompt 构建 + `client.chat.completions.create()` 内联，改为 `await domain_ai.ai_analyzer.analyze(...)`
  - `ai_analyze` 异常分支（`traceback.format_exc()` + 500 通用返回）保留
- **改** `backend/tests/conftest.py`：`main_module` fixture reload 范围从 7 模块扩到 10 模块
- **改** `backend/tests/test_ai.py`：4 个 case 的 patch 目标从 `main_module.client` 改为 `main_module.domain_ai.ai_analyzer._client`

**验证**：`python -m pytest tests/ -v` → 20/20 通过；`from main import app` 正常加载 11 路由；AI 接口契约不变（422/429/500 语义保持）。

**v2.6.4 刀 4 实施详情**（main.py 全面瘦身）：

- **删** `backend/main.py::latest_result` 全局变量（3 处：定义 / `global` 声明 / 赋值）— 死代码，grep 确认无任何读取
- **删** `backend/main.py::client = AsyncOpenAI(...)` 顶层常量（4 行）— 迁到 lifespan 内构造 `openai_client`，再传给 `AIAnalyzer(openai_client, "qwen-plus")`
- **删** `backend/main.py::from typing import List`（1 行）— 已不再使用
- **改** `backend/tests/test_middleware.py::test_ai_rate_limit_returns_429_on_sixth_call` — patch 目标 `main_module.client` → `main_module.domain_ai.ai_analyzer._client`（与 test_ai.py 4 个 case 对齐）
- **改** `main.py` 行数：252 → **245 行**（-7 行，-2.8%）

**决策**：
- **不抽 `infra/openai_client.py`** — `AsyncOpenAI(...)` 配置仅 4 行（api_key + base_url + 2 个 kwarg），不值得单独建层；放 lifespan 内已经足够隔离副作用
- **不重构 `/api/latest`** — `detection_repo.get_latest()`（SQLite 排序）与 `detection_service.summarize_recent(limit=1)`（内存统计）路径不同，强行统一会引入性能差异
- **test_middleware.py 改 patch 而非删除用例** — 该 case 测限流（429），保留只调 mock 注入位置，最小化 diff
- **顺手修 CHANGELOG 段顺序** — v2.6.3 段之前误插在底部，按"倒序登记"规则上移；v2.6.4 段加在顶部

**备份**：本次先 `python backup.py v2.6.3` 显式版本号（auto 检测因 `backup.py::get_next_version()` 正则 bug 会落到 `v2.6`，bug 留 v2.6+ 修）

**验证**：`python -m pytest tests/ -v` → 20/20 通过（1.99s）；`from main import app` 正常，11 路由全；`lifespan` 启动正常；grep 确认仓库已无 `latest_result` 引用

**后端分层 4/4 完成**：路由层（main.py 245 行）/ 领域层（domain/ 4 文件）/ 数据层（storage/ 2 文件）/ 接入层（ingestion/ 2 文件）
