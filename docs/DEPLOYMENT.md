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
> ⚠️ Broker 地址默认 `10.183.234.253:1883`，可通过环境变量 `MQTT_BROKER` / `MQTT_PORT` / `MQTT_TOPIC` 覆盖（v3.3.0）。若 Broker 不可达，后端仍可正常提供 API 服务，但不会接收 MQTT 数据（`/health` 的 `mqtt_connected` 字段反映连接状态）。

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

## Demo Mode（无需硬件，v3.3.0）

无 MQTT Broker / 边缘设备时，启用 Demo Mode 自动生成模拟检测事件（10 台设备，4 秒/条，走同一处理管线）：

```bash
# 一键脚本
start-demo.bat

# 或命令行
cd backend
set DEMO_MODE=true
conda activate rail_ai
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

> 连接真实硬件时设 `DEMO_MODE=false`（默认）。

## 容器化部署（一键演示，v3.3.0）

```bash
docker-compose up --build
```

编排 mqtt + backend + frontend 三服务（`Dockerfile.backend` / `Dockerfile.frontend` / `docker-compose.yml`）。默认 `DEMO_MODE=true`，打开 `http://localhost:3000` 即有实时数据；连真实硬件时把 `docker-compose.yml` 中 `DEMO_MODE` 改为 `false`。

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

| 变量 | 必填 | 默认值 | 说明 |
|------|------|--------|------|
| `DASHSCOPE_API_KEY` | 是 | — | 阿里云百炼 API Key，用于 AI 分析 / 对话 / 视觉 / Embedding（备选）|
| `MQTT_BROKER` | 否 | `10.183.234.253` | MQTT Broker 地址（v3.3.0） |
| `MQTT_PORT` | 否 | `1883` | MQTT Broker 端口（v3.3.0） |
| `MQTT_TOPIC` | 否 | `railway/foreign_body/detect` | 订阅主题（v3.3.0） |
| `DEMO_MODE` | 否 | `false` | 启用后自动生成模拟检测事件，无需 MQTT Broker（v3.3.0） |
| `ALLOWED_ORIGINS` | 否 | `http://localhost:3000` | CORS 允许来源（逗号分隔多源） |
| `EMBEDDING_PROVIDER` | 否 | `ollama` | RAG Embedding 提供方：`ollama` / `dashscope`（v3.3.0） |
| `OLLAMA_URL` / `OLLAMA_EMBEDDING_MODEL` | 否 | — | Ollama 地址与嵌入模型（`EMBEDDING_PROVIDER=ollama` 时） |

### 前端

| 变量 | 用途 | 默认值 |
|------|------|--------|
| `VITE_USE_MOCK` | 数据源开关（`services/api.ts` + `hooks/useSSE.ts`） | `false`（设 `true` 走静态 mock JSON，纯前端开发用） |
| `BACKEND_URL` | Vite proxy 目标地址（`vite.config.ts`） | `http://localhost:8000` |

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
2. 访问 `/health` 查看 `mqtt_connected` 字段确认连接状态
3. 后端日志中是否有 `[MQTT] 连接 Broker 失败` 错误
4. 修改 Broker 地址：设置环境变量 `MQTT_BROKER` / `MQTT_PORT`（v3.3.0，无需改代码）
5. 无 Broker 环境可改用 Demo Mode（`DEMO_MODE=true`）演示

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
