> **已归档** | 归档日期：2026-07-29 | 完成版本：v4.4.0

# 数字人交互模块计划 v4.4.0

> 快照日期：2026-07-29  
> 前置依赖：✅ v4.2.0 演示验收 + v4.3.0 巡检页重构均已完成（当前 v4.3.2）  
> 定位：AI 数字人作为智能体协同中心的可视化形象，巡检页设快捷入口  
> 核心约束：语音交互链路稳定 > 语音合成质量

---

## 一、技术选型

| 组件 | 选型 | 备选 | 理由 |
|------|------|------|------|
| TTS | 阿里 DashScope CosyVoice API | 本地 MOSS-TTS 1.7B | 已有 API Key，延迟低，稳定性高 |
| STT | 浏览器 Web Speech API | — | 零后端成本，Chrome/Edge 原生支持 |
| 数字人形象 | CSS 动画"思考云" | — | 4种状态视觉反馈，无额外资源依赖 |
| 对话引擎 | 复用现有 chat_engine.py | — | 已有工具调用 + RAG，无需重复建设 |

**TTS 配置**：`.env` 新增 `TTS_PROVIDER=dashscope`、`TTS_MODEL=cosyvoice-v1`，降级链为 DashScope 不可用时纯文字输出。

---

## 二、功能定义

### 2.1 核心架构

数字人后端共享 chat_engine.py 的对话管线，前端分为两个入口：
- **AI 页面**：完整数字人交互（文字/语音双模态 + 角色/历史/RAG）
- **巡检页**：FAB 快捷问答（轻量输入 + 简要回答 + 跳转深度分析）

### 2.2 数字人状态机

| 状态 | 视觉 | 触发 |
|------|------|------|
| idle | 思考云温和脉冲呼吸 | 无交互时 |
| listening | 多条竖线随音量起伏的波形 | 麦克风激活录音中 |
| thinking | 旋转点阵或脉冲扩散波纹 | 文字已发送等待响应 |
| speaking | 音频波形 + 文字逐字出现 | 收到响应播放语音中 |

### 2.3 典型演示对话

| 调度员说 | 期望回答要点 |
|----------|-------------|
| "上行线现在什么情况？" | 该区段告警数量、最近告警类型、巡检覆盖状态 |
| "K125+300 摄像头为什么离线？" | 设备状态、最近维护记录、关联告警 |
| "今天有什么紧急告警？" | 今日紧急告警列表 + Agent 处置建议 |
| "帮我安排下行线巡检" | 当前下行线巡检任务状态 + 调度建议 |
| "落石事件一般怎么处理？" | 知识库类似历史案例 + 规章依据 |

---

## 三、阶段规划

### Phase DH-1: 后端语音服务 ✅ 已完成

> 预计耗时：1 天 | 实际完成：2026-07-29

| # | 任务 | 新建/修改文件 | 验收标准 |
|---|------|-------------|----------|
| 1 | TTS 服务抽象层 | 新建 `backend/domain/tts_service.py` | synthesize 接口返回音频 bytes，阿里 API 实现，支持降级返回 None |
| 2 | 语音 Agent 提示词 | 新建 `backend/domain/voice_agent.py` | 复用 chat_engine 架构，prompt 优化为口语化短句、≤150字适合朗读 |
| 3 | 语音 API 路由 | 新建 `backend/routers/voice.py` | 两个端点：chat（完整交互返回 text+audio+cited）和 quick（快捷问答附带上下文返回简短 text+audio） |
| 4 | 注册路由 | 修改 `backend/main.py` | include_router 后服务启动无报错 |
| 5 | 环境变量 | 修改 `backend/.env` | 新增 TTS_PROVIDER、TTS_MODEL |

**依赖**：任务 1 完成后 → 任务 3；任务 2 可与任务 1 并行；任务 4、5 在 1-3 完成后执行。

---

### Phase DH-2: AI 页面数字人集成 ✅ 已完成

> 预计耗时：1.5 天 | 实际完成：2026-07-29

**当前 AI 页面布局**（PageHeader → AgentOverviewPanel 可折叠概览 → 左 260px 对话列表 + 角色选择 | 右 1fr 消息区 + 输入栏）。

| # | 任务 | 新建/修改文件 | 验收标准 |
|---|------|-------------|----------|
| 1 | 语音输入 hook | 新建 `frontend/src/hooks/useVoice.ts` | 封装 Web Speech API，状态机 idle/listening/thinking/speaking，STT→text 回调 |
| 2 | 数字人思考云组件 | 新建 `frontend/src/features/voice/DigitalHuman.tsx` | 4 种状态 CSS 动画，思考云造型 |
| 3 | 语音输入栏组件 | 新建 `frontend/src/features/voice/VoiceInputBar.tsx` | 替代现有文字输入框，麦克风按钮 + 录音状态 + 波形 |
| 4 | 消息气泡音频播放 | 修改 `frontend/src/features/ai/MessageBubble.tsx` | 助理消息在 cited_knowledge 与 created_at 之间增加音频播放按钮 |
| 5 | 前端 API 封装 | 修改 `frontend/src/services/api.ts` | 新增 sendVoiceChat 和 sendQuickVoice 函数 |
| 6 | 类型定义 | 修改 `frontend/src/types/railway.ts` | 新增 VoiceMessage、VoiceState 类型 |
| 7 | 集成到 AI 页面 | 修改 `frontend/src/pages/AIPage.tsx` | 右侧消息面板空状态位置替换为数字人思考云（有对话后缩小到消息区顶部，位于 AgentOverviewPanel 下方）；输入栏增加文字/语音模式切换按钮（在图片上传按钮旁） |

**依赖**：任务 5、6 可独立执行 → 任务 1 → 任务 2、3 → 任务 4 → 任务 7。

---

### Phase DH-3: 巡检页快捷入口 ✅ 已完成

> 预计耗时：0.5 天 | 实际完成：2026-07-29

**当前巡检页布局**（PageHeader → Agent决策日志通知条 → KPI → 甘特图(左) + TaskDetailPanel(右,条件渲染) → 调度建议卡片）。

| # | 任务 | 新建/修改文件 | 验收标准 |
|---|------|-------------|----------|
| 1 | FAB 麦克风按钮 | 新建 `frontend/src/features/voice/VoiceFAB.tsx` | 页面右下角 fixed 定位浮动按钮，不占布局空间，点击展开/收起快速问答条 |
| 2 | 快速问答条组件 | 新建 `frontend/src/features/voice/QuickAnswerBar.tsx` | 底部 fixed 弹出输入条，语音输入→简要回答→"详细分析"跳转链接，覆盖在调度建议卡片上方但不遮挡 |
| 3 | 集成到巡检页 | 修改 `frontend/src/pages/InspectionsPage.tsx` | 引入 VoiceFAB + QuickAnswerBar，上下文从甘特图 selectedId 获取当前选中任务/区段，与 TaskDetailPanel（条件渲染）不冲突 |

**依赖**：依赖 Phase DH-2 的 useVoice hook 和 API 封装。任务 1、2 可并行 → 任务 3。

---

### Phase DH-4: 上下文联动 + 联调 ✅ 已完成

> 预计耗时：0.5-1 天 | 实际完成：2026-07-29

| # | 任务 | 新建/修改文件 | 验收标准 |
|---|------|-------------|----------|
| 1 | 快捷问答上下文注入 | 修改 `backend/routers/voice.py` | /quick 端点接收 rail_section + task_id，自动查询该区段告警和巡检数据注入 prompt |
| 2 | 工具调用增强 | 修改 `backend/domain/tool_executor.py` | 新增 get_inspection_detail 工具（查询单个巡检任务详情及关联告警，区别于现有 get_inspection_tasks 列表查询） |
| 3 | 演示对话调优 | 无代码 | 验证 5 个典型问题回答质量，确保简短、结构化、适合朗读 |
| 4 | 全链路测试 | 全栈 | STT→后端→TTS→播放，端到端延迟 < 3s（不含 AI 推理） |
| 5 | 预录降级音频 | 无代码 | 为 5 个典型问题预录 TTS 音频，演示时实时 TTS 失败则播放预录音 |
| 6 | 运行测试 | — | pytest test_api + npm run lint + tsc |

---

## 四、文件影响清单

### 新增文件（8个）

| 文件 | 阶段 | 说明 |
|------|------|------|
| `backend/domain/tts_service.py` | DH-1 | TTS 服务抽象层 |
| `backend/domain/voice_agent.py` | DH-1 | 语音 Agent 提示词 + 上下文注入 |
| `backend/routers/voice.py` | DH-1 | 语音 API 路由（chat + quick） |
| `frontend/src/hooks/useVoice.ts` | DH-2 | 语音输入 hook |
| `frontend/src/features/voice/DigitalHuman.tsx` | DH-2 | 数字人思考云组件 |
| `frontend/src/features/voice/VoiceInputBar.tsx` | DH-2 | AI 页面语音输入栏 |
| `frontend/src/features/voice/VoiceFAB.tsx` | DH-3 | 巡检页 FAB 按钮 |
| `frontend/src/features/voice/QuickAnswerBar.tsx` | DH-3 | 巡检页快速问答条 |

### 修改文件（7个）

| 文件 | 阶段 | 改动说明 |
|------|------|----------|
| `backend/main.py` | DH-1 | 注册 voice.router |
| `backend/.env` | DH-1 | 新增 TTS 环境变量 |
| `backend/domain/tool_executor.py` | DH-4 | 新增巡检任务详情查询工具（get_inspection_detail） |
| `frontend/src/pages/AIPage.tsx` | DH-2 | 数字人思考云 + 语音模式切换 |
| `frontend/src/features/ai/MessageBubble.tsx` | DH-2 | 助理消息增加音频播放按钮 |
| `frontend/src/pages/InspectionsPage.tsx` | DH-3 | 集成 FAB + 快速问答条 |
| `frontend/src/services/api.ts` | DH-2 | 新增语音 API 函数 |
| `frontend/src/types/railway.ts` | DH-2 | 新增语音相关类型 |

---

## 五、API 设计

**POST /api/voice/chat**（AI 页面完整交互）：接收 text + role + conversation_id，返回 text + audio_base64 + audio_format + cited_knowledge 列表。

**POST /api/voice/quick**（巡检页快捷问答）：接收 text + context（rail_section、task_id），返回 text + audio_base64 + detail_url（跳转 AI 页面的链接）。

---

## 六、前端布局方案

### AI 页面（智能体协同中心）

- **整体布局**：PageHeader → AgentOverviewPanel（4-Agent 统计 + 最近协作记录，可折叠） → 左 260px 对话列表 + 右 1fr 消息区
- **数字人思考云**：初始位于右侧消息面板空状态位置（替代角色提示文字），开始对话后缩小固定在消息区顶部（AgentOverviewPanel 下方）
- **输入栏模式切换**：在现有图片上传按钮右侧增加 `[文字] [语音]` 切换按钮
- **语音模式**：点击后文字 input 隐藏，显示麦克风按钮 + 录音波形
- **消息气泡**：助理消息在 cited_knowledge 引用区与时间戳之间增加音频播放按钮

### 巡检页

- **FAB 按钮**：fixed 定位右下角，不占用 grid 布局空间
- **快速问答条**：fixed 定位底部弹出，覆盖在调度建议卡片上方
- **与 TaskDetailPanel 关系**：FAB 和问答条是 fixed 定位，与条件渲染的 TaskDetailPanel 不互斥、不冲突
- **上下文来源**：从甘特图 selectedId 获取当前选中任务/区段信息

---

## 七、风险控制

### 降级方案

| 风险 | 降级方案 |
|------|----------|
| 阿里 TTS API 不可用 | 纯文字输出，数字人显示"文字模式" |
| Web Speech API 浏览器不支持 | 降级为文字输入框，保留聊天功能 |
| TTS 延迟过高 | 预录 5 段关键回答音频，演示时播放预录音 |
| 数字人动画性能差 | 简化为静态图标 + 状态文字 |
| 上下文注入导致回答过长 | prompt 限制 ≤150字 |

### 不做的事

| 项目 | 原因 |
|------|------|
| 3D 数字人/视频形象 | 资源成本高，CSS 思考云足够 |
| 多轮语音记忆 | 单轮问答即可 |
| 语音唤醒词 | 演示环境噪音不可控 |
| 方言/多语言 | 演示用普通话 |
| 独立语音对话历史 | 复用现有 conversation 表 |

---

## 八、版本标记

完成所有任务后：

```bash
git add . && git commit -m "v4.4.0: 数字人交互模块 — AI页面语音问答/TTS/思考云/巡检快捷入口"
git tag -a v4.4.0 -m "v4.4.0: 数字人交互模块"
```

同步文档：
- 更新 `docs/CURRENT_STATE.md` 版本号 + 新增数字人章节
- 更新 `docs/API.md` 新增 `/api/voice/chat`、`/api/voice/quick` 端点
