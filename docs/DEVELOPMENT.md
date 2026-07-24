# 开发指南

> 本文档描述项目结构、代码规范、踩过的坑。
>
> **环境搭建 / 启动命令** → 见 [DEPLOYMENT.md](./DEPLOYMENT.md)
> **数据流细节** → 见 [DATA-FLOW.md](./DATA-FLOW.md)
> **代码实际状态** → 见 [CURRENT_STATE.md](./CURRENT_STATE.md)
> **架构 / 模块拆解** → 见 [ARCHITECTURE.md](./ARCHITECTURE.md)

---

## 一、项目结构

> 📂 完整目录树见 [CURRENT_STATE.md §1.1 后端文件清单](./CURRENT_STATE.md#11-文件清单) 与 [CURRENT_STATE.md §2.1 前端文件清单](./CURRENT_STATE.md#21-文件清单)。本节仅列最常用入口与约定。

| 入口 | 路径 | 用途 |
|------|------|------|
| 后端入口 | `backend/main.py` | FastAPI 路由 + SSE + AI 分析（v2.6.4 起：仅路由 + 中间件 + lifespan；业务逻辑全在 `domain/` + `storage/` + `ingestion/`） |
| 后端 MQ | `backend/mqtt_client.py` | MQTTSubscriber，Broker IP 环境变量可配置（`MQTT_BROKER`/`MQTT_PORT`/`MQTT_TOPIC`，v3.3.0） |
| 后端数据 | `backend/db.py`（v2.6.1 起被 `storage/repository.py` 包装） | SQLite 持久化（`data.db`） |
| 前端入口 | `frontend/src/main.tsx` → `App.tsx` | 5 条路由配置 |
| 前端业务 | `frontend/src/hooks/` | useEvents / useSSE / useClock / useAI |
| 前端数据层 | `frontend/src/services/api.ts` | HTTP + SSE 客户端（`VITE_USE_MOCK` env，默认 false 走真实后端；设 `true` 走静态 mock，v2.6.5 起 Inspections/Knowledge 页已接真实 API） |
| 前端 Mock | `frontend/src/mocks/static/` | events.json / inspections.json / knowledge.json |
| 项目根 | `AGENTS.md` / `README.md` | AI 引导 / 项目说明 |

> ⚠️ `frontend/server.ts` 已删除（v2.3）。`backend/ai_service.py` 已删除（v2.3）。`frontend/src/stores/` / `frontend/src/router.tsx` / `frontend/src/mocks/dynamic/` 都不存在。
> ⚠️ `backup.py` 已删除（v2.7.1），版本控制走 Git 全权负责。

---

## 二、常用命令

| 命令 | 说明 |
|------|------|
| `npm run dev` | 启动 Vite 开发服务器（端口 3000） |
| `npm run build` | 类型检查 + 生产构建（`tsc -b && vite build`） |
| `npm run lint` | ESLint 代码检查 |
| `npm run preview` | 本地预览构建产物 |

> ⚠️ `npm run start`、`npm run clean` 已删除（v2.3 前后）。
> ⚠️ `npm run dev` 是 `vite`（**不是** `tsx server.ts`）。

清理构建产物（Windows）：

```powershell
Remove-Item -Recurse -Force dist
```

> 详细启动流程见 [DEPLOYMENT.md](./DEPLOYMENT.md)。

---

## 三、代码规范

### 3.1 后端

- **框架**：FastAPI + async/await
- **类型**：Pydantic 模型已定义在 `backend/models.py`
- **日志**：已迁移到 `logging` 模块（v2.5.1）；请求 ID `ContextVar` + `logging.Filter`、访问日志中间件、全局异常兜底 handler
- **错误处理**：`/api/ai-analyze` 出错时返回通用提示，完整堆栈保留在服务器日志
- **AI 调用**：使用 `openai.AsyncOpenAI`（兼容模式）+ `qwen-turbo`，不写自定义 SDK 封装

### 3.2 前端

- **框架**：React 19 + TypeScript 6
- **路由**：react-router-dom 7（多页面架构）
- **样式**：TailwindCSS 4（CSS-first 配置，海军蓝工控风主题）
- **状态管理**：React useState/useEffect + 自定义 hooks（无 Redux/Zustand）
- **业务逻辑**：抽取到 `hooks/` 目录，页面组件只负责渲染
- **图表**：Recharts（统一工控风样式：硬边框、深色背景）
- **动画**：Motion（原 Framer Motion）
- **图标**：Lucide React
- **Markdown**：react-markdown
- **字体**：JetBrains Mono（数据）+ Oxanium（标题）+ Noto Sans SC（中文）

### 3.3 数据文件组织规范

**静态数据**（`mocks/static/`）：
- 用于初始演示、离线展示
- 格式：JSON 文件
- 加载：页面首次渲染时导入
- 字段：与未来 API 响应保持一致
- 当前 3 个：`events.json`、`inspections.json`、`knowledge.json`

**数据流**：

```
静态数据 (mocks/static/) → 初始渲染
    ↓
页面组件 (pages/)
    ↓
动态数据 API (services/api.ts)
    ↓
状态层 (hooks/useEvents + useSSE)
```

---

## 四、安全提醒

- `backend/.env` 含真实 API Key，**绝不提交到代码仓库**
- 根级 `.gitignore` 已保护 `backend/.env`
- 生产环境应限制 CORS 来源（✅ v2.5.0 — `ALLOWED_ORIGINS` env，默认 `http://localhost:3000`）
- 生产环境 AI 接口应添加速率限制（✅ v2.5.0 — `slowapi` 5/min）
- 生产环境错误响应不应返回完整堆栈（✅ 2026-06-24）

---

## 五、踩过的坑

> 格式：日期 | 现象 | 根因 | 教训

### 1. MQTT 断连静默失败

- **现象**：Broker 没启动或 IP 变了，后端照样启动不报错，前端始终显示"暂无数据"
- **根因**：`mqtt_client.py` 用 daemon 线程连接，连接异常被 `try/except` 吞掉，只 `print()` 一行
- **教训**：关键连接状态要在健康检查里反映，不能只靠 print

### 2. 项目初始无 .gitignore

- **现象**：`backend/.env` 含真实 API Key，初始项目没有任何 .gitignore 保护
- **根因**：项目从模板搭建时只创建了 `frontend/.gitignore`，忘了根级
- **教训**：项目启动第一件事就是建 `.gitignore` + `.env.example`，且绝不把真 Key 写进文档

### 3. 死代码分散导致改错文件

- **现象**：`ai_service.py` 和 `main.py` 各自有一套 AI 调用逻辑（不同模型、不同 SDK 用法）
- **根因**：早期写了 `ai_service.py`，后来改成内联在 `main.py`，但没删旧文件
- **教训**：一个功能一个文件负责，旧逻辑迁移完立刻删旧文件

### 4. 硬编码导致换环境崩溃

- **现象**：MQTT Broker IP（`10.183.234.253`）、Express 代理地址（`localhost:8000`）全写死在代码里
- **根因**：开发时图方便直接写死，没考虑换网络场景
- **教训**：凡是可能变的值（IP、端口、Key），一律走环境变量

### 5. Windows 兼容陷阱

- **现象**：`npm run clean` 用 `rm -rf dist`，在 Windows PowerShell 直接报错
- **根因**：模板是 Unix 环境创建的，没考虑 Windows 用户
- **教训**：跨平台命令用 Node.js 自带 API 代替 Shell 命令

### 6. 文档与实际代码不一致

- **现象**：`models.py` 定义了 Pydantic 模型但路由不用，AGENTS.md 写"稍后改"但实际一直没改
- **根因**：写了 TODO 但没执行，文档成了摆设
- **教训**：写完文档立刻执行，或标注 TODO 并限期

### 7. 文档随代码漂移（v2.4 教训）

- **现象**：v2.3 切到纯 Vite + proxy、删除 `ai_service.py`、删除 `server.ts`、删除 `start`/`clean` 脚本后，AGENTS.md / ARCHITECTURE.md / DEPLOYMENT.md / DEVELOPMENT.md 仍然描述旧的 Express + Vite 混合架构
- **根因**：项目代码快进，文档没同步；多份文档分散描述"代码实际状态"导致没人维护
- **教训**：v2.4 起新建 [CURRENT_STATE.md](./CURRENT_STATE.md) 作为**单一事实基准**，其他文档涉及"代码现状"统一引用它

### 8. 流程膨胀吃掉功能开发时间（v2.7.1 教训）

- **现象**：v2.6.6-9 四把纯文档刀（漂移修复 / 工作流规范 / 归档 / 同步），零功能开发
- **根因**：文档维护规则越来越重，每把刀必更 5 份文档；agent 越俎代庖写流程规范
- **教训**：文档够用即止，业务逻辑由用户主写，agent 副驾（写测试 / debug / 查 API）；CHANGELOG/ROADMAP 用 git tag 替代

### 9. PowerShell 重定向破坏 UTF-8 文件（v2.7.3 教训）

- **现象**：v2.7.2 commit 的 `docs/LEARN.md` blob 损坏（31522 字节），中文显示乱码，git 标记为 `Binary files differ`
- **根因**：PowerShell 5.1 的 `>` 重定向用 ANSI 编码处理 stdout 字节流，把 `git show` 输出的 UTF-8 中文（0xE4 0xB8 ...）破坏成 ANSI 不可映射字节（0x3F 等），git 收到乱码字节无法识别为文本差异
- **教训**：
  - 恢复文件用 `git checkout <ref> -- <file>`，不经过 shell 重定向
  - 写 UTF-8 文件用 `[System.IO.File]::WriteAllBytes($path, $bytes)` 显式控制编码
  - 验证文件健康度：`[System.IO.File]::ReadAllBytes($path).Length` vs `git cat-file -s <ref>:<file>`，字节级一致才算成功
  - 仓库级 `core.autocrlf = false` 避免 LF→CRLF 转换污染

### 10. 流程瘦身后反转（v2.7.5 教训）

- **现象**：v2.7.1 砍文档后，v2.7.2-2.7.4 三把刀全在做"漂移修复"，零功能开发
- **根因**："git tag 代替文档维护"走极端；事实类文档不在过程类范围内
- **教训**：事实类文档（CURRENT_STATE/API/README）由 agent 必写；
  过程类（CHANGELOG/ROADMAP）继续用 git tag 代替
