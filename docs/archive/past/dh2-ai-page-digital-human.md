# Phase DH-2: AI 页面数字人集成 — 实施计划

## Context

DH-1（后端语音服务）已完成。DH-2 将语音交互集成到 AI 页面：数字人思考云 + 语音输入 + 音频播放。

**当前 AI 页面布局**：PageHeader → AgentOverviewPanel → 左 260px 对话列表 | 右 1fr 消息区 + 输入栏

---

## 任务清单（7 个文件 + 1 次验证）

| # | 任务 | 文件 | 依赖 |
|---|------|------|------|
| 1 | 类型定义 | `frontend/src/types/railway.ts` (修改) | 无 |
| 2 | API 封装 | `frontend/src/services/api.ts` (修改) | 1 |
| 3 | 语音 hook | `frontend/src/hooks/useVoice.ts` (新建) | 无 |
| 4 | 思考云组件 | `frontend/src/features/voice/DigitalHuman.tsx` (新建) | 无 |
| 5 | 语音输入栏 | `frontend/src/features/voice/VoiceInputBar.tsx` (新建) | 3 |
| 6 | 音频播放按钮 | `frontend/src/features/ai/MessageBubble.tsx` (修改) | 2 |
| 7 | AI 页面集成 | `frontend/src/pages/AIPage.tsx` (修改) | 4, 5, 6 |
| 8 | 验证 | `npm run lint` + `npx tsc -b` | 7 |

---

## 任务 1: `types/railway.ts`

新增类型：
```typescript
export type VoiceState = "idle" | "listening" | "thinking" | "speaking";

export interface VoiceChatResponse {
  id?: string;
  content: string;
  audio_base64: string | null;
  audio_format: string | null;
  cited_knowledge: CitedKnowledge[];
  created_at?: string;
}

export interface QuickVoiceResponse {
  content: string;
  audio_base64: string | null;
  audio_format: string | null;
}

export interface ChatMessage {
  // ... 现有字段
  audio_format?: string | null;  // 新增：音频格式标记
}
```

---

## 任务 2: `services/api.ts`

新增函数：
```typescript
export async function sendVoiceChat(
  conversationId: string,
  text: string,
  role: string,
): Promise<VoiceChatResponse> {
  return request("/api/voice/chat", {
    method: "POST",
    ...json({ text, role, conversation_id: conversationId }),
  });
}

export async function sendQuickVoice(text: string): Promise<QuickVoiceResponse> {
  return request("/api/voice/quick", {
    method: "POST",
    ...json({ text }),
  });
}
```

---

## 任务 3: `hooks/useVoice.ts`

```typescript
// 状态机: idle → listening → thinking → speaking → idle
// 封装 webkitSpeechRecognition
// 返回: { state, transcript, startListening, stopListening, reset }

interface UseVoiceOptions {
  onResult?: (text: string) => void;
  lang?: string;
}

interface UseVoiceReturn {
  state: VoiceState;
  transcript: string;
  interimTranscript: string;
  startListening: () => void;
  stopListening: () => void;
  reset: () => void;
}
```

关键实现：
- `SpeechRecognition` API 封装
- `onresult` 回调收集 `transcript`
- `onend` 触发 `onResult`
- 错误处理：不支持时降级

---

## 任务 4: `features/voice/DigitalHuman.tsx`

```typescript
interface Props {
  state: VoiceState;
  compact?: boolean;  // 缩小模式（有对话后）
}
```

4 种状态 CSS 动画：
- `idle`: 圆形轮廓 + 脉冲呼吸（opacity 0.4-0.8 循环）
- `listening`: 3-5 条竖线随音量起伏（音量从 useVoice 获取）
- `thinking`: 旋转点阵（3 个点依次闪烁）
- `speaking`: 音频波形条（固定高度，随机起伏模拟）

样式约束：
- 主色 `#0066ff`（项目主题色）
- 圆角矩形/云造型
- 紧凑模式尺寸缩小 50%

---

## 任务 5: `features/voice/VoiceInputBar.tsx`

```typescript
interface Props {
  onSend: (text: string) => void;
  disabled?: boolean;
}
```

组件结构：
```
[麦克风按钮] [状态文字] [波形可视化] [发送按钮(可选)]
```

行为：
1. 点击麦克风 → `startListening()`
2. 识别中 → 显示波形 + 实时文字
3. 识别完成 → 自动发送到 `onSend(text)`
4. 手动点击发送按钮（如果启用）

---

## 任务 6: `features/ai/MessageBubble.tsx` 修改

在 `cited_knowledge` 和 `created_at` 之间插入音频播放按钮：

```tsx
{/* 现有 */}
{message.cited_knowledge && message.cited_knowledge.length > 0 && (
  <CitedKnowledgeDisplay items={message.cited_knowledge} />
)}

{/* 新增 */}
{!isUser && message.audio_format && (
  <AudioPlayButton messageId={message.id} />
)}

{/* 现有 */}
{message.created_at && (
  <div className="...">{message.created_at.slice(11, 16)}</div>
)}
```

`AudioPlayButton` 内联实现：
- 播放图标（lucide `Volume2`）
- 点击播放 base64 音频（从消息关联数据或 API 获取）
- 播放中显示暂停图标

**注意**：`ChatMessage` 本身不存储 `audio_base64`（太大了），需要：
- 方案 A：播放时从后端 API 重新获取
- 方案 B：存入 IndexedDB
- 方案 C：暂存于内存 Map

推荐方案 A（简单，音频不大）：新增 `GET /api/voice/chat/{message_id}/audio` 端点

---

## 任务 7: `pages/AIPage.tsx` 集成

修改点：

1. **状态新增**：
```typescript
const [inputMode, setInputMode] = useState<"text" | "voice">("text");
const [voiceState, setVoiceState] = useState<VoiceState>("idle");
```

2. **空状态替换**：
```tsx
{messages.length === 0 && !isLoading && (
  inputMode === "voice" ? (
    <DigitalHuman state={voiceState} />
  ) : (
    <div className="...">选择一个角色开始对话</div>
  )
)}
```

3. **输入栏模式切换**：
```tsx
<div className="mt-3 flex items-center gap-2 border-t border-[#e2e8f0] pt-3">
  <button onClick={() => fileInputRef.current?.click()}>...</button>
  
  {/* 新增：模式切换 */}
  <div className="flex border border-[#e2e8f0]">
    <button onClick={() => setInputMode("text")} className={inputMode === "text" ? "active" : ""}>文字</button>
    <button onClick={() => setInputMode("voice")} className={inputMode === "voice" ? "active" : ""}>语音</button>
  </div>
  
  {inputMode === "voice" ? (
    <VoiceInputBar onSend={handleVoiceSend} disabled={isLoading} />
  ) : (
    <>
      <input ... />
      <button onClick={handleSubmit}>发送</button>
    </>
  )}
</div>
```

4. **语音发送处理**：
```typescript
const handleVoiceSend = async (text: string) => {
  if (!activeConvId || isLoading) return;
  setVoiceState("thinking");
  const result = await sendVoiceChat(activeConvId, text, activeRole);
  // 保存消息 + 切换到 speaking 状态播放音频
  setVoiceState("speaking");
  // 播放完成后回到 idle
};
```

---

## 任务 8: 验证

```bash
npm run lint
npx tsc -b
```

确保：
- 无 TypeScript 错误
- 无 ESLint 警告
- 构建成功

---

## 注意事项

1. **音频存储**：`ChatMessage` 不存 `audio_base64`，播放时从后端获取（需后端新增端点）
2. **浏览器兼容**：`webkitSpeechRecognition` 仅 Chrome/Edge 支持，需降级处理
3. **状态同步**：`voiceState` 需要与 `DigitalHuman` 和 `VoiceInputBar` 同步
4. **空状态文案**：保持原有三分支逻辑（角色/新对话/选择角色）

---

## 待确认

1. **音频播放**：是否需要后端新增 `GET /api/voice/chat/{message_id}/audio` 端点？还是前端暂存？
2. **思考云位置**：空状态时居中显示，有对话后缩小到消息区顶部（AgentOverviewPanel 下方），是否正确？
