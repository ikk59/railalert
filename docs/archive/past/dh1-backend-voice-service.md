# Phase DH-1: 后端语音服务 — 实施计划

## Context

数字人交互模块计划（v4.4.0）的第一步：搭建后端语音服务基础设施。目标是实现文字→语音合成链路，为 AI 页面和巡检页提供语音交互能力。

当前代码版本 v4.3.2，已有 `chat_engine.py` 对话管线和 DashScope API 集成（LLM）。DH-1 在此基础上增加 TTS 服务，复用现有架构。

---

## 任务清单（6 个文件 + 1 次验证）

| # | 任务 | 文件 | 依赖 |
|---|------|------|------|
| 1 | TTS 服务抽象层 | `backend/domain/tts_service.py` | 无 |
| 2 | 语音 Agent 提示词 | `backend/domain/voice_agent.py` | 无 |
| 3 | 语音 API 路由 | `backend/routers/voice.py` | 1, 2 |
| 4 | 注册路由 | `backend/main.py` (修改) | 3 |
| 5 | 环境变量 | `backend/.env` (新建) | — |
| 6 | 单元测试 | `backend/tests/test_voice.py` | 3 |
| 7 | 启动验证 | — | 4, 5, 6 |

---

## 任务 1: `backend/domain/tts_service.py`

### 技术选型
- **SDK**: `dashscope.audio.tts_v2.SpeechSynthesizer`（项目已有 `dashscope>=1.23.1` 依赖）
- **模型**: `cosyvoice-v3.5-flash`（低成本、高质量、支持指令控制）
- **音色**: `longanxiang`（中文男声，适合调度场景）
- **格式**: `mp3`, 22050Hz
- **API Key**: 复用现有 `DASHSCOPE_API_KEY`

### 代码结构
```python
# 核心函数
async def synthesize_speech(text: str) -> Optional[tuple[bytes, str]]:
    """
    合成语音，返回 (audio_bytes, format) 或 None（降级）
    
    实现：
    - 读取 TTS_PROVIDER 环境变量，非 dashscope 则返回 None
    - 使用 asyncio.to_thread 包装同步 SDK 调用
    - try/except 捕获所有异常，失败返回 None
    """

# 配置常量（从环境变量读取）
TTS_PROVIDER = os.getenv("TTS_PROVIDER", "dashscope")
TTS_MODEL = os.getenv("TTS_MODEL", "cosyvoice-v3.5-flash")
TTS_VOICE = os.getenv("TTS_VOICE", "longanxiang")
```

### 降级策略
- `TTS_PROVIDER` 为空/none/"" → 返回 `None`
- SDK 调用异常 → 日志记录 + 返回 `None`
- 前端收到 `audio_base64: null` 时显示纯文字

---

## 任务 2: `backend/domain/voice_agent.py`

### 设计思路
- **复用** `chat_engine.chat()` 方法（不新建 Engine 类）
- **追加** 语音响应约束到角色 system prompt 末尾
- **不启用工具调用**（语音场景追求速度，跳过 tool calling loop）

### 代码结构
```python
# 语音响应约束（追加到角色 prompt）
VOICE_RESPONSE_CONSTRAINT = """
回复格式约束（语音朗读场景）：
- 口语化短句，每句不超过 20 字
- 总字数严格控制在 150 字以内
- 禁止使用编号列表、Markdown 格式、特殊符号
- 使用自然停顿，句号代替分号
- 适合语音朗读的节奏和语气
"""

async def voice_chat(
    role_key: str,
    history: List[Dict],
    user_content: str,
    conversation_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    语音对话入口
    
    流程：
    1. 从 ROLES_BY_KEY 获取角色 system_prompt
    2. 追加 VOICE_RESPONSE_CONSTRAINT
    3. 构造 messages（不含工具定义）
    4. 调用 run_tool_calling_loop（tools=None，即纯文本生成）
    5. 返回 { content, cited_knowledge: [] }
    """
```

### 关键决策
- 不复用 `ChatEngine.chat()` 的完整流程（它会走工具调用）
- 直接使用 `run_tool_calling_loop` + `tools=None`，只做纯文本生成
- 这样语音响应不含工具调用，延迟可控

---

## 任务 3: `backend/routers/voice.py`

### 端点 1: `POST /api/voice/chat`

**请求体**:
```json
{
  "text": "上行线现在什么情况？",
  "role": "safety_expert",
  "conversation_id": "conv-xxx"
}
```

**流程**:
1. 校验 conversation_id 存在
2. 获取对话历史 `db.get_messages()`
3. 调用 `voice_agent.voice_chat(role, history, text)`
4. 调用 `tts_service.synthesize_speech(result.content)`
5. 保存 assistant 消息到 DB（含 audio 标记）
6. 返回完整响应

**响应体**:
```json
{
  "id": "msg-xxx",
  "content": "上行线目前有3条告警...",
  "audio_base64": "SUQz...",
  "audio_format": "mp3",
  "cited_knowledge": [],
  "created_at": "2026-07-29T10:00:00"
}
```

### 端点 2: `POST /api/voice/quick`

**请求体**:
```json
{
  "text": "这里什么情况？",
  "context": {}
}
```

**流程**:
1. 不依赖 conversation_id（无状态）
2. 使用固定角色 `dispatch_cmd`（调度指挥官，最适合全局问答）
3. 调用 `voice_agent.voice_chat()`
4. TTS 合成
5. 返回简短响应（不保存历史）

**响应体**:
```json
{
  "content": "当前区段有1条紧急告警...",
  "audio_base64": "SUQz...",
  "audio_format": "mp3"
}
```

### 限流
- `/api/voice/chat`: `30/minute`（与现有 chat 端点一致）
- `/api/voice/quick`: `20/minute`（快捷问答频率更高）

---

## 任务 4: `backend/main.py` 修改

### 修改点
1. **导入**: 第 44 行区域添加 `from routers import voice`
2. **注册**: 第 265 行后添加 `app.include_router(voice.router)`

---

## 任务 5: `backend/.env` 新建

```env
# 现有（已在 .env.example 中）
DASHSCOPE_API_KEY=sk-xxx

# 新增
TTS_PROVIDER=dashscope
TTS_MODEL=cosyvoice-v3.5-flash
TTS_VOICE=longanxiang
```

---

## 任务 6: `backend/tests/test_voice.py`

### 测试用例

| 用例 | 验证点 |
|------|--------|
| `test_voice_chat_returns_text` | 端点存在，返回 text + audio_base64 字段 |
| `test_voice_chat_tts_none_returns_null_audio` | TTS 降级时 audio_base64 为 null |
| `test_voice_quick_returns_text` | quick 端点正常返回 |
| `test_voice_chat_invalid_conversation` | 无效 conversation_id 返回 404 |
| `test_voice_chat_rate_limit` | 限流生效 |

### Mock 策略
- Mock `tts_service.synthesize_speech` 返回固定 bytes 或 None
- Mock `voice_agent.voice_chat` 返回固定文本
- 不依赖真实 DashScope API

---

## 任务 7: 启动验证

```bash
cd backend && uvicorn main:app --reload --host 0.0.0.0 --port 8000
# 确认：
# 1. 启动无报错
# 2. /api/voice/chat 端点可访问
# 3. /api/voice/quick 端点可访问
```

---

## 验证方案

### 手动测试
```bash
# chat 端点
curl -X POST http://localhost:8000/api/voice/chat \
  -H "Content-Type: application/json" \
  -d '{"text":"你好","role":"safety_expert","conversation_id":"test"}'

# quick 端点
curl -X POST http://localhost:8000/api/voice/quick \
  -H "Content-Type: application/json" \
  -d '{"text":"今天有什么告警？"}'
```

### 自动化测试
```bash
pytest backend/tests/test_voice.py -v
```

---

## 实施顺序

```
Step 1: tts_service.py (独立，无依赖)
         ↓
Step 2: voice_agent.py (独立，可与 Step 1 并行)
         ↓
Step 3: routers/voice.py (依赖 1, 2)
         ↓
Step 4: main.py 注册 + .env (依赖 3)
         ↓
Step 5: tests/test_voice.py (依赖 3)
         ↓
Step 6: 启动验证 + 运行测试
```

---

## 注意事项

1. **不修改现有 chat_engine.py** — voice_agent.py 直接使用底层 `run_tool_calling_loop`
2. **不修改现有 chat router** — voice router 独立存在
3. **TTS 降级是核心** — 确保 API Key 无效或网络异常时不崩溃
4. **测试用 mock** — 不依赖真实 DashScope API
5. **限流独立** — voice 端点有自己的限流配置
