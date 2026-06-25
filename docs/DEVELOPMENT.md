# 开发指南

> 本文档描述项目结构、代码规范、备份管理、目录约定。
>
> **环境搭建 / 启动命令** → 见 [DEPLOYMENT.md](./DEPLOYMENT.md)
> **数据流细节** → 见 [DATA-FLOW.md](./DATA-FLOW.md)
> **代码实际状态** → 见 [CURRENT_STATE.md](./CURRENT_STATE.md)
> **前端代码规范** → 见 [FRONTEND-REDESIGN.md §十一](./FRONTEND-REDESIGN.md#十一技术约束与开发环境)

---

## 一、项目结构

> 📂 完整目录树见 [CURRENT_STATE.md §1.1 后端文件清单](./CURRENT_STATE.md#11-文件清单) 与 [CURRENT_STATE.md §2.1 前端文件清单](./CURRENT_STATE.md#21-文件清单)。本节仅列最常用入口与约定。

| 入口 | 路径 | 用途 |
|------|------|------|
| 后端入口 | `backend/main.py` | FastAPI 路由 + SSE + AI 分析（v2.6.4 起：仅路由 + 中间件 + lifespan；业务逻辑全在 `domain/` + `storage/` + `ingestion/`） |
| 后端 MQ | `backend/mqtt_client.py` | MQTTSubscriber，硬编码 broker IP |
| 后端数据 | `backend/db.py`（v2.6.1 起被 `storage/repository.py` 包装） | SQLite 持久化（`data.db`） |
| 前端入口 | `frontend/src/main.tsx` → `App.tsx` | 5 条路由配置 |
| 前端业务 | `frontend/src/hooks/` | useEvents / useSSE / useClock / useAI |
| 前端数据层 | `frontend/src/services/api.ts` | HTTP + SSE 客户端（`VITE_USE_MOCK` env，默认 true；`VITE_USE_MOCK=false` 走真实后端，v2.6.5 起 Inspections/Knowledge 页已接真实 API） |
| 前端 Mock | `frontend/src/mocks/static/` | events.json / inspections.json / knowledge.json |
| 项目根 | `AGENTS.md` / `README.md` / `backup.py` | AI 引导 / 项目说明 / 版本备份 |

> ⚠️ `frontend/server.ts` 已删除（v2.3）。`backend/ai_service.py` 已删除（v2.3）。`frontend/src/stores/` / `frontend/src/router.tsx` / `frontend/src/mocks/dynamic/` 都不存在。
> ⚠️ `docs/IMPROVEMENTS.md` / `docs/FRONTEND-BRIEF.md` 已并入其他文档（v2.5 整合）；`docs/DATA-ANALYSIS-REQUIREMENTS.md` 已归档至 [archive/future/](./archive/future/)（v2.6.2 文档瘦身）。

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

备份项目（自动递增版本号）：
```bash
python backup.py
```

> 详细启动流程见 [DEPLOYMENT.md](./DEPLOYMENT.md)。

---

## 三、代码规范

### 3.1 后端

- **框架**：FastAPI + async/await
- **类型**：Pydantic 模型已定义在 `backend/models.py`，**但当前路由未使用**（v2.5 §阶段一 §4.1 待接入）
- **日志**：✅ 已迁移到 `logging` 模块（v2.5 §6.1，2026-06-24）；v2.5.1 进一步加请求 ID `ContextVar` + `logging.Filter`、访问日志中间件（每请求一行）、全局异常兜底 handler
- **错误处理**：✅ 已修复（2026-06-24）— `/api/ai-analyze` 出错时返回通用提示，完整堆栈保留在服务器日志；v2.5.1 进一步加 `unhandled_exception_handler` 兜底所有未捕获异常
- **AI 调用**：使用 `openai.AsyncOpenAI`（兼容模式）+ `qwen-plus`，不写自定义 SDK 封装

### 3.2 前端

- **框架**：React 19 + TypeScript 6
- **路由**：react-router-dom 7（多页面架构）
- **样式**：TailwindCSS 4（CSS-first 配置，海军蓝工控风主题）
- **状态管理**：React useState/useEffect + 自定义 hooks（无 Redux/Zustand）
- **业务逻辑**：抽取到 `hooks/` 目录，页面组件只负责渲染
- **图表**：Recharts（统一工控风样式：硬边框、深色背景）
- **动画**：Motion（原 Framer Motion，减少花哨动画，保留状态指示类动效）
- **图标**：Lucide React
- **Markdown**：react-markdown
- **字体**：JetBrains Mono（数据）+ Oxanium（标题）+ Noto Sans SC（中文）

> 视觉规范（配色、字体、组件）见 [FRONTEND-REDESIGN.md §1.2-1.4](./FRONTEND-REDESIGN.md)。

### 3.3 数据文件组织规范

**静态数据**（`mocks/static/`）：
- 用于初始演示、离线展示
- 格式：JSON 文件
- 加载：页面首次渲染时导入
- 字段：与未来 API 响应保持一致
- 当前 3 个：`events.json`、`inspections.json`、`knowledge.json`

**动态数据结构**（`mocks/dynamic/`）：
- 用于定义 API 响应契约
- 格式：TypeScript 类型文件
- 用途：前后端接口对齐
- **目录待创建**（ROADMAP §4.3.2 / §4.3.4）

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

## 四、备份与版本管理

### 4.1 Git 版本控制（主）

v2.6.5 起建立 Git 基线。每个"刀"（一组边界清晰的改动）走"分支 → 改 → 测 → 合并 → tag"流程：

```bash
git checkout -b v{ver}-{name}          # 切分支
# ... 编辑 / 测试 ...
git add . && git commit -m "{ver}: {刀名} ({scope})"
git checkout main
git merge --no-ff v{ver}-{name} -m "Merge ..."
git tag -a v{ver} -m "v{ver}: {刀名}"
```

合并前测试门槛：`pytest tests/ -v` + `npm run lint` + `npx tsc -b` 全绿。完整流程与命名规范详见 **[AGENTS.md § 刀工作流（Git 化）](../AGENTS.md)**。

### 4.2 backup.py 本地快照（辅）

`backup.py` 是**本地不入库快照**（二保），用途：长刀中途本地保护、离线归档、整树回滚。archive/ 已在 `.gitignore`，不污染 Git。

```bash
# 自动递增版本号（v2.6.5 → v2.6.6 ...）
python backup.py

# 指定版本号
python backup.py v3.0
```

脚本将项目文件复制到 `archive/v{version}/`，自动排除 `node_modules`、`__pycache__`、`.env`、`.git`、`archive/` 等。

> 执行长刀中途可打 `python backup.py v{ver}-mid` 快照保护，出错可回退。

---

## 五、安全提醒

- `backend/.env` 含真实 API Key，**绝不提交到代码仓库**
- 根级 `.gitignore` 已保护 `backend/.env`
- 生产环境应限制 CORS 来源（✅ 已修复 v2.5.0 — `ALLOWED_ORIGINS` env，默认 `http://localhost:3000`）
- 生产环境 AI 接口应添加速率限制（✅ 已修复 v2.5.0 — `slowapi` 5/min）
- 生产环境错误响应不应返回完整堆栈（✅ 已修复 2026-06-24）

---

## 六、文档约定

> 本节说明项目文档组织原则，避免文档随代码漂移。

### 6.1 单一事实基准

- **CURRENT_STATE.md** 是代码事实基准
- 其他文档涉及"代码现状"的描述，**统一引用 CURRENT_STATE.md**
- 改代码前先问"是否要同步 CURRENT_STATE"

### 6.2 文档分类

| 类别 | 含义 | 当前文档 |
|------|------|---------|
| 事实类 | 描述代码"现在是什么" | CURRENT_STATE / ARCHITECTURE / API / DATA-FLOW / DEPLOYMENT / DEVELOPMENT / FRONTEND-REDESIGN |
| 规划类 | 描述"应如何做 / 下一步" | ROADMAP（DATA-ANALYSIS-REQUIREMENTS 已归档至 archive/future/） |
| 知识类 | 概念解释、踩坑记录 | LEARN / PITFALLS |
| 过程类 | 记录代码/配置/文档的变更历史 | CHANGELOG |

### 6.3 文档维护规则

1. 每次代码改动**先检查 CURRENT_STATE.md** 是否需要更新
2. 删除/重命名文件 → 同步 DEVELOPMENT.md §一 项目结构
3. 新增/修改 API 端点 → 同步 API.md + DATA-FLOW.md
4. 完成任务 → 同步 ROADMAP.md 勾选
5. 完成一个"刀"（一组改动） → 同步 [CHANGELOG.md](./CHANGELOG.md) 追加一段
6. 发现新坑 → 追加 PITFALLS.md

> 这一约定源于 [PITFALLS.md §7 文档随代码漂移](./PITFALLS.md) 的教训。

### 6.4 文档滚动归档（防膨胀）

> v2.6.8 起规范化。文档随"刀"积累会膨胀，超过阈值时**主动归档**，保持主 AI 上下文轻量。归档目标在 `docs/archive/` 下（已 `.gitignore`，**不入库**，仅本地保留）。

| 文档 | 阈值 | 归档位置 | 归档方式 |
|------|------|----------|----------|
| **CHANGELOG.md** | 超过 4 个版本段 | `docs/archive/changelog/CHANGELOG-v{from}-v{to}.md` | 把最旧段迁出；主 CHANGELOG 顶部保留 `📜 归档历史` 链接 + 滚动规则说明 |
| **ROADMAP.md** | 附录"X 刀 N 实施详情"段超过 3 刀 | `docs/archive/roadmap/ROADMAP-v{from}-v{to}-detail.md` | 把"实施详情"复盘段从附录迁出；主 ROADMAP 保留执行顺序 + 任务勾选表 + "改动方案"段 |
| **LEARN.md** | 单条知识 > 80 行 | 拆为独立 `docs/learn/{topic}.md` | 主 LEARN 留索引 + 1-2 句摘要；详细正文移到独立文件 |
| **CURRENT_STATE.md** | 顶部版本号每次"刀"都会替换 | `docs/archive/snapshots/CURRENT_STATE-v{old_ver}.md` | 旧版完整快照保留；新版只换顶部版本号 + 事实段 |

**执行原则**：
- **每把刀合并前**：检查这 4 项是否超阈值
- **不超阈值**：不动归档；该刀正常合并
- **超阈值**：该刀合并**前**先做归档（归档也算"刀"的一部分工作）
- **归档文件不入库**：`docs/archive/` 已 `.gitignore`；主上下文只读主文档，archive/ 仅本地可读

> 📌 先例：v2.6.2 文档瘦身时把 v2.5.1 / v2.5.2 / v2.5.3 三个补丁段迁到 `archive/changelog/CHANGELOG-v2.5.1-v2.5.3.md`；v2.6.8 起把此动作规范化为 §6.4。

---

## 七、v2.5 文档整合记录

| 操作 | 源 | 目标 |
|------|----|------|
| 合并 | `docs/IMPROVEMENTS.md`（9 个改进项 + 实施代码片段） | 并入 `docs/ROADMAP.md` 附录 |
| 合并 | `docs/FRONTEND-BRIEF.md`（数据模型 + SSE 协议 + 告警分级 + 技术约束） | 并入 `docs/FRONTEND-REDESIGN.md` §六-§八、§十一 |
| 精简 | `docs/DEVELOPMENT.md`（删除与 DEPLOYMENT 重复的环境搭建段） | 当前文档 |
| 修复冲突 | DATA-FLOW.md "Express 代理" 表述 | 改为 "Vite proxy" |
| 修复冲突 | FRONTEND-REDESIGN.md "待开发" 段 | 改为 "已完成" |
| 修复冲突 | FRONTEND-REDESIGN.md `VITE_API_BASE_URL` 描述 | 改为 "硬编码 USE_MOCK" |
| 删除 | `docs/archive/FRONTEND-BRIEF.md.old` / `FRONTEND-REDESIGN.md.old` | 内容已被 archive/v2.4/ 覆盖 |
| 新增 | `docs/START-HERE.md` | 阅读路径指南 |

> 整理后：docs/ 从 14 份核心文档 → 9 份核心 + 1 份阅读路径 + 1 份远期规划。
