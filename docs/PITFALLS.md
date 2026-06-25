# 踩坑记录

> 开发过程中踩过的坑，记录下来避免再犯。
>
> **代码实际状态**以 [CURRENT_STATE.md](./CURRENT_STATE.md) 为准。

**格式**：日期 | 现象 | 根因 | 解决方法 | 如何避免

---

## 已记录的坑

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

- **现象**：v2.3 切到纯 Vite + proxy、删除 `ai_service.py`、删除 `server.ts`、删除 `start`/`clean` 脚本后，AGENTS.md / ARCHITECTURE.md / DEPLOYMENT.md / DEVELOPMENT.md 仍然描述旧的 Express + Vite 混合架构、`router.tsx`、`stores/`、`BACKEND_URL` 死代码等
- **根因**：项目代码快进，文档没同步；多份文档分散描述"代码实际状态"导致没人维护
- **教训**：v2.4 起新建 [CURRENT_STATE.md](./CURRENT_STATE.md) 作为**单一事实基准**，其他文档涉及"代码现状"统一引用它；每次代码改动先问"是否要同步 CURRENT_STATE"

---

## 后续踩坑请继续追加

格式示例：

```
### 7. [标题]

- **现象**：[你看到了什么异常]
- **根因**：[为什么会这样]
- **教训**：[下次怎么避免]
```
