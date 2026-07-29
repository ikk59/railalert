# DashScope CosyVoice TTS API 调研报告

> 调研日期: 2026-07-29 | 数据来源: 阿里云百炼官方文档  
> 项目现状: `backend/.env` 已配置 `DASHSCOPE_API_KEY`（用于 Qwen LLM），可直接复用

---

## 摘要

阿里云百炼平台的 CosyVoice 系列模型通过 DashScope 提供 TTS 服务，支持 **WebSocket（实时流式）** 和 **HTTP（非实时）** 两种接入方式。官方推荐使用 **Python SDK**（`dashscope` 包），它封装了 WebSocket 协议细节，代码量最少、最稳定。HTTP API 适合一次性合成场景（如有声阅读），WebSocket 适合低延迟实时场景（如语音助手）。项目已有 `DASHSCOPE_API_KEY`，无需额外申请。

---

## 1. 可用模型一览

| 模型 ID | 系列 | API | 声音复刻 | 声音设计 | 指令控制 |
|---------|------|-----|----------|----------|----------|
| `cosyvoice-v3.5-plus` | CosyVoice | WebSocket / HTTP | ✅ | ✅ | ✅ |
| `cosyvoice-v3.5-flash` | CosyVoice | WebSocket / HTTP | ✅ | ✅ | ✅ |
| `cosyvoice-v3-plus` | CosyVoice | WebSocket / HTTP | ✅ | ✅ | ❌ |
| `cosyvoice-v3-flash` | CosyVoice | WebSocket / HTTP | ✅ | ✅ | ✅ |
| `cosyvoice-v2` | CosyVoice | WebSocket / HTTP | ✅ | ❌ | ❌ |
| `cosyvoice-v1` | CosyVoice | WebSocket only | ✅ | ❌ | ❌ |
| `qwen-audio-3.0-tts-plus` | Qwen-Audio-TTS | WebSocket / HTTP | ✅ | ❌ | ✅ |
| `qwen-audio-3.0-tts-flash` | Qwen-Audio-TTS | WebSocket / HTTP | ✅ | ❌ | ✅ |

**推荐**: `cosyvoice-v3.5-flash`（低成本、高质量、支持指令控制）或 `qwen-audio-3.0-tts-flash`

---

## 2. 两种调用方式对比

| 维度 | WebSocket (实时流式) | HTTP (非实时) |
|------|----------------------|---------------|
| **延迟** | ⭐⭐⭐ 最低，边合成边返回 | ⭐⭐ 较高，需等待完整合成 |
| **适用场景** | 语音助手、智能客服、实时对话 | 有声阅读、音频内容制作、离线合成 |
| **复杂度** | 较高（多步骤协议交互） | 较低（单次请求/响应） |
| **音频输出** | 二进制流（binary frames） | HTTP Response body / SSE 流式 |
| **SDK 支持** | Python / Java / Android / iOS | Python / Java / curl |
| **文本限制** | 单次 ≤20000字符，累计 ≤200000字符 | 根据模型不同，一般 ≤2000字符 |

### 2.1 推荐: DashScope Python SDK（WebSocket 封装）

**理由**:
1. **封装了 WebSocket 协议复杂性** — 无需手动管理连接、task_id、事件交互
2. **支持流式回调** — 通过 callback 逐段获取音频二进制数据
3. **与现有代码一致** — 项目已使用 `dashscope` 包调用 Qwen LLM
4. **官方主推** — 文档完善，示例丰富

### 2.2 备选: HTTP API

适合只需要"输入文本 → 输出完整音频文件"的场景，代码更简单但延迟高。

---

## 3. Python SDK 调用方式

### 3.1 安装

```bash
pip install dashscope
```

### 3.2 WebSocket 流式合成（推荐）

```python
import dashscope
from dashscope.audio.tts_v2 import SpeechSynthesizer

# 方式1: 通过环境变量 DASHSCOPE_API_KEY 自动读取
# 方式2: 直接指定
# dashscope.api_key = "sk-xxx"

class Callback:
    def on_open(self):
        print("连接已建立")
    
    def on_complete(self):
        print("合成完成")
    
    def on_error(self, message):
        print(f"合成出错: {message}")
    
    def on_close(self):
        print("连接已关闭")
    
    def on_event(self, result):
        # result 包含合成结果信息
        pass
    
    def on_data(self, data: bytes) -> None:
        # data 为音频二进制数据（mp3/wav/pcm）
        with open("output.mp3", "ab") as f:
            f.write(data)

callback = Callback()
synthesizer = SpeechSynthesizer(
    model="cosyvoice-v3.5-flash",    # 模型名称
    voice="longanxiang",              # 音色 ID
    format=dashscope.audio.tts_v2.AudioFormat.MP3,  # 音频格式
    sample_rate=22050,                # 采样率 (Hz)
    volume=50,                        # 音量 [0, 100]，默认 50
    rate=1.0,                         # 语速 [0.5, 2.0]，默认 1.0
    pitch=1.0,                        # 音调 [0.5, 2.0]，默认 1.0
    callback=callback,
)

# 合成文本（支持流式多次调用）
synthesizer.call("你好，这是一段测试语音合成。")

# 或者流式分段发送
# synthesizer.call("第一段文本")
# synthesizer.call("第二段文本")
```

### 3.3 非流式合成（HTTP，返回完整音频）

```python
import dashscope
from dashscope.audio.tts_v2 import SpeechSynthesizer

# 同步调用，返回完整音频数据
synthesizer = SpeechSynthesizer(
    model="cosyvoice-v3.5-flash",
    voice="longanxiang",
)

audio_data = synthesizer.call("你好，这是完整合成。")
# audio_data 为 bytes，即完整的音频文件内容

with open("output.mp3", "wb") as f:
    f.write(audio_data)
```

---

## 4. WebSocket 原始协议（HTTP 不可用时备用）

### 4.1 连接端点

```
# 华北2（北京）
wss://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/api-ws/v1/inference

# 旧域名（仍可用）
wss://dashscope.aliyuncs.com/api-ws/v1/inference
```

### 4.2 请求头

```
Authorization: Bearer <DASHSCOPE_API_KEY>
```

### 4.3 交互流程

```
客户端 → run-task       (设置 model/voice/format 等参数)
服务端 ← task-started   (确认任务已启动)
客户端 → continue-task  (发送待合成文本，可多次)
服务端 ← result-generated + binary audio (音频数据流)
客户端 → finish-task    (通知文本发送完毕)
服务端 ← task-finished  (任务结束)
```

### 4.4 run-task 消息示例

```json
{
    "header": {
        "action": "run-task",
        "task_id": "2bf83b9a-baeb-4fda-8d9a-xxxxxxxxxxxx",
        "streaming": "duplex"
    },
    "payload": {
        "task_group": "audio",
        "task": "tts",
        "function": "SpeechSynthesizer",
        "model": "cosyvoice-v3.5-flash",
        "parameters": {
            "text_type": "PlainText",
            "voice": "longanxiang",
            "format": "mp3",
            "sample_rate": 22050,
            "volume": 50,
            "rate": 1.0,
            "pitch": 1.0
        },
        "input": {}
    }
}
```

### 4.5 continue-task 消息示例

```json
{
    "header": {
        "action": "continue-task",
        "task_id": "2bf83b9a-baeb-4fda-8d9a-xxxxxxxxxxxx",
        "streaming": "duplex"
    },
    "payload": {
        "input": {
            "text": "床前明月光，疑是地上霜"
        }
    }
}
```

---

## 5. 音频输出格式

| 格式 | 说明 | 适用场景 |
|------|------|----------|
| `mp3` | **默认格式**，压缩比高，体积小 | 通用播放、Web 前端 `<audio>` |
| `wav` | 无损 PCM 封装，体积大 | 后续音频处理、编辑 |
| `pcm` | 原始 PCM 数据，无封装 | 底层音频流处理 |
| `opus` | 高压缩比，低延迟（cosyvoice-v1 不支持） | 实时通信、带宽受限场景 |

**采样率选项**: 8000 / 16000 / **22050 (默认)** / 24000 / 44100 / 48000

---

## 6. 关键参数汇总

| 参数 | 类型 | 必填 | 默认值 | 说明 |
|------|------|------|--------|------|
| `model` | string | ✅ | — | 模型名称，如 `cosyvoice-v3.5-flash` |
| `voice` | string | ✅ | — | 音色 ID，如 `longanxiang` |
| `text` | string | ✅ | — | 待合成文本 |
| `format` | string | ❌ | `mp3` | 音频格式: mp3/wav/pcm/opus |
| `sample_rate` | int | ❌ | 22050 | 采样率 (Hz) |
| `volume` | int | ❌ | 50 | 音量 [0, 100] |
| `rate` | float | ❌ | 1.0 | 语速 [0.5, 2.0] |
| `pitch` | float | ❌ | 1.0 | 音调 [0.5, 2.0] |
| `text_type` | string | ❌ | `PlainText` | `PlainText` 或 `SSML` |
| `instruction` | string | ❌ | — | 指令控制（方言/情感/风格） |
| `language_hints` | array | ❌ | — | 目标语言提示，如 `["zh"]`、`["en"]` |

---

## 7. 集成建议（rail_ai 项目）

### 7.1 最小集成方案

```python
# backend/services/tts_service.py
import os
import dashscope
from dashscope.audio.tts_v2 import SpeechSynthesizer

DASHSCOPE_API_KEY = os.getenv("DASHSCOPE_API_KEY")

def synthesize_speech(text: str, voice: str = "longanxiang", 
                      model: str = "cosyvoice-v3.5-flash") -> bytes:
    """同步合成，返回完整 mp3 音频字节"""
    synthesizer = SpeechSynthesizer(model=model, voice=voice)
    return synthesizer.call(text)
```

### 7.2 配置

- 复用现有 `DASHSCOPE_API_KEY`，无需新增环境变量
- 可选新增 `TTS_MODEL` 和 `TTS_VOICE` 用于配置音色

### 7.3 音色选择

- 中文男声: `longanxiang`（龙安翔）
- 中文女声: `longxiaochun`（龙小淳）、`longxiaoxia`（龙小夏）
- 更多音色列表: https://help.aliyun.com/zh/model-studio/cosyvoice-voice-list

---

## 8. 参考资料

| 来源 | URL |
|------|-----|
| 语音合成模型选型 | https://help.aliyun.com/zh/model-studio/tts-model/ |
| WebSocket API 参考 | https://help.aliyun.com/zh/model-studio/cosyvoice-websocket-api |
| 客户端事件 | https://help.aliyun.com/zh/model-studio/cosyvoice-client-events |
| Python SDK | https://help.aliyun.com/zh/model-studio/cosyvoice-python-sdk |
| CosyVoice 音色列表 | https://help.aliyun.com/zh/model-studio/cosyvoice-voice-list |
| Qwen-Audio-TTS 音色列表 | https://help.aliyun.com/zh/model-studio/qwen-audio-tts-voice-list |
