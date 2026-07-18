# 部署与运维指南

> **代码实际状态**以 [CURRENT_STATE.md](./CURRENT_STATE.md) 为准。本文档描述部署与启动流程。

---

## 环境要求

| 组件 | 版本 | 说明 |
|------|------|------|
| Python | 3.12.7 | Anaconda 虚拟环境 `rail_ai` |
| Node.js | 18+ | 前端构建 |
| Mosquitto | 最新稳定版 | MQTT Broker |
| 操作系统 | Windows / Linux | 开发环境为 Windows |

---

## 启动流程（必须按顺序）

### 1. 启动 MQTT Broker

```bash
# Windows 启动 Mosquitto 服务
net start mosquitto

# 验证服务状态
sc query mosquitto
```

> 首次使用需下载安装：https://mosquitto.org/download/
>
> ⚠️ Broker 地址硬编码为 `10.183.234.253:1883`（`mqtt_client.py:6-7`），不可通过环境变量配置。若 Broker 不可达，后端仍可正常提供 API 服务，但不会接收 MQTT 数据。

### 2. 启动后端服务

```bash
# 激活 Python 虚拟环境
conda activate rail_ai

# 安装依赖
cd backend
pip install -r requirements.txt

# 配置 AI API Key（编辑 .env 文件）
# DASHSCOPE_API_KEY=sk-your-actual-api-key

# 启动 FastAPI
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

后端启动后自动执行：
- 连接 MQTT Broker 并订阅 `railway/foreign_body/detect` 主题
- 启动 HTTP API（REST + SSE）
- 配置 CORS（`ALLOWED_ORIGINS` env，默认 `http://localhost:3000`）

### 3. 启动前端服务

```bash
cd frontend
npm install
npm run dev
```

> `npm run dev` 运行的是 `vite`（**不是** `tsx server.ts`）。Vite proxy 在 `vite.config.ts` 中配置，把 `/api` / `/latest` / `/history` / `/health` 转发到 `BACKEND_URL` env 指定地址（默认 `http://localhost:8000`）。
> 端口 3000。

---

## 访问地址

| 服务 | 地址 | 说明 |
|------|------|------|
| 前端界面 | http://localhost:3000 | 实时监控仪表盘 + AI 对话 |
| 后端 API 文档 | http://localhost:8000/docs | Swagger 接口文档 |
| 健康检查 | http://localhost:8000/health | 服务状态检测 |

---

## 环境变量配置

### 后端（`backend/.env`）

```env
DASHSCOPE_API_KEY=sk-your-actual-api-key
```

| 变量 | 必填 | 说明 |
|------|------|------|
| `DASHSCOPE_API_KEY` | 是 | 阿里云百炼 API Key，用于 AI 分析功能 |

### 前端

| 变量 | 用途 | 默认值 |
|------|------|--------|
| `VITE_USE_MOCK` | 数据源开关（`services/api.ts:4` + `hooks/useSSE.ts:6`） | `true`（设 `false` 切真实后端） |
| `BACKEND_URL` | Vite proxy 目标地址（`vite.config.ts:6`） | `http://localhost:8000` |

> 旧文档提及的 `VITE_API_BASE_URL`、`VITE_SSE_URL` 均不再使用。

---

## 生产部署

### 后端

```bash
# 不使用 --reload
uvicorn main:app --host 0.0.0.0 --port 8000
```

建议使用 systemd / supervisor / Docker 管理进程。

### 前端

```bash
# 构建静态文件
npm run build

# 本地预览构建产物
npm run preview
```

> ⚠️ `npm run start` 已删除（v2.3 前后）。如需在生产环境 serve `dist/`，自行用 nginx / caddy / Node `serve` 等。
>
> ⚠️ `npm run clean` 已删除（v2.3 前后）。如需清理 `dist/`，自行使用：
> ```powershell
> Remove-Item -Recurse -Force dist
> ```

---

## Python 环境

本项目使用 Anaconda 虚拟环境：

```bash
# 环境路径
D:\Anaconda\envs\rail_ai

# Python 版本
Python 3.12.7

# 激活环境
conda activate rail_ai

# 安装依赖
pip install -r requirements.txt
```

---

## 常见问题

### MQTT 连接失败

**现象**：后端启动正常，但前端始终显示"暂无数据"

**原因**：Broker 地址 `10.183.234.253` 不可达（如手机热点 IP 变化）

**排查**：
1. 检查 Mosquitto 服务是否运行：`sc query mosquitto`
2. 检查 Broker IP 是否正确：`mqtt_client.py:6-7`
3. 后端日志中是否有 `[MQTT] 连接 Broker 失败` 错误
4. 修改 Broker 地址需改 `mqtt_client.py`（硬编码）

### AI 分析失败

**现象**：点击 AI 分析返回 500 错误

**排查**：
1. 检查 `backend/.env` 中 `DASHSCOPE_API_KEY` 是否正确配置
2. 检查阿里云百炼 API 额度是否充足
3. 查看后端日志中的详细错误信息

### 前端无法连接后端

**现象**：前端页面空白或报网络错误

**排查**：
1. 确认后端已启动：访问 http://localhost:8000/health
2. 确认 Vite proxy 正常：查看 `vite.config.ts:16-20` 中的 `localhost:8000`
3. 检查浏览器控制台是否有 CORS 错误
4. `USE_MOCK` 是否为 `true`（`src/services/api.ts:4`）— 设为 `true` 时所有数据走 mock，不会触发后端 API
