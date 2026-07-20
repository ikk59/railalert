# 铁路轨道智能监测系统 — RAG + AI Agent 技术方案

> ⏸ **状态：技术方案已确认，待实施**
> - 对应 [PLAN.md](../PLAN.md) 阶段 3.5 P2（知识库 RAG）和原阶段 4
> - 技术选型（ChromaDB / DashScope Embedding / 手写 RAG）已纳入阶段 3.5 执行清单
> - 本文档作为实施蓝图保留
>
> **代码实际状态**以 [CURRENT_STATE.md](../CURRENT_STATE.md) 为准。

---

## 一、架构决策

### 1.1 已确定的技术选型

| 组件 | 选型 | 理由 |
|------|------|------|
| **向量数据库** | ChromaDB | 纯 Python，本地运行，零部署，竞赛项目足够 |
| **Embedding** | DashScope `text-embedding-v3` | 复用现有 API Key，无需额外开通 |
| **元数据存储** | SQLite `knowledge_items` 表 | 复用现有表，新增 `embedding_id` 关联 ChromaDB |
| **RAG 框架** | **不用 LangChain** | 手写 ~150 行代码，完全可控，竞赛项目不需要抽象层 |
| **Agent 框架** | **不用 LangGraph** | DashScope 原生支持 function calling，手写即可 |

### 1.2 排除的方案

| 方案 | 排除理由 |
|------|---------|
| 百炼一站式 RAG | 数据上传云端，无法私有化；黑盒无法展示知识图谱 |
| LangChain | 抽象层过重，API 变动频繁，debug 困难，我们只需要 3 个函数 |
| LangGraph | 同上，手写 Agent 更可控 |
| FAISS | 需手动管 metadata，ChromaDB 更省心 |
| Milvus/Qdrant | 需额外部署服务，竞赛项目过重 |
| PostgreSQL | SQLite 足够，不需要升级 |

---

## 二、技术架构

### 2.1 数据库架构

```
现有 SQLite (data.db)          ChromaDB (data/chroma_db/)
┌─────────────────────┐       ┌─────────────────────────┐
│ knowledge_items     │       │ railway_knowledge       │
│ - id, title, ...    │──────│ - embedding vectors     │
│ - embedding_id ─────│── ─ ─│ - metadata (knowledge_id)│
└─────────────────────┘       └─────────────────────────┘
     元数据（可查询）              向量数据（相似度检索）
```

### 2.2 数据流

```
知识入库：知识条目 → 文本切分 → DashScope Embedding → 向量 → ChromaDB
知识检索：用户提问 → 向量化 → ChromaDB 检索 Top-K → 注入 Prompt
```

### 2.3 新增依赖

```
chromadb          # 向量数据库（唯一新增）
```

---

## 三、RAG 实现（阶段 4）

### 3.1 知识条目切分

- 按段落切分（优先），保持语义完整性
- 按固定长度切分（兜底），300-500 字符，重叠 50 字符
- 保留元数据（标题、分类、标签）用于过滤和展示

### 3.2 Embedding 向量化

- 复用现有 DashScope 客户端（`openai.AsyncOpenAI` 兼容模式）
- 模型：`text-embedding-v3`（512 维）
- 费用：约 0.0007 元/千token，1000 条知识入库约 0.35 元

### 3.3 ChromaDB 存储

- Collection：`railway_knowledge`
- Document：切分后的文本切片
- Metadata：`knowledge_id`、`title`、`category`、`tags`
- 存储路径：`backend/data/chroma_db/`
- 启动时自动加载，无需额外初始化

### 3.4 检索策略

- 相似度计算：余弦相似度
- Top-K：默认返回 5 条最相关的知识切片
- 可选过滤：按 `category`、`tags` 过滤

### 3.5 代码结构

```
domain/
  ai.py              # 现有 AIAnalyzer，扩展 RAG 检索
  knowledge/
    chunker.py       # 文本切分
    embedding.py     # Embedding 调用
    vector_store.py  # ChromaDB 存取
```

---

## 四、AI Agent 演进（阶段 5）

### 4.1 Phase A：固定 Pipeline（先做）

**目标**：快速出效果，竞赛够用。

**流程**：检索知识 + 查趋势数据 → 拼 Prompt → 调 AI

```python
async def analyze_enhanced(event_data, user_message):
    # 1. 检索相关知识
    knowledge = await vector_store.search(user_message, top_k=5)
    
    # 2. 查询趋势数据
    trend = await get_trend_data(event_data)
    
    # 3. 拼 Prompt
    prompt = build_prompt(event_data, user_message, knowledge, trend)
    
    # 4. 调 AI
    result = await client.chat.completions.create(...)
    return result, knowledge  # 返回结果 + 引用的知识
```

### 4.2 Phase B：Tool Calling（后升级）

**目标**：AI 自主决定调什么工具，更灵活。

**流程**：注册工具 → AI 自主调用 → 汇总结果

```python
# 工具定义（DashScope function calling 格式）
tools = [
    {
        "type": "function",
        "function": {
            "name": "search_knowledge",
            "description": "搜索知识库，获取相关知识条目",
            "parameters": { "query": str, "top_k": int }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_trend_data",
            "description": "查询告警趋势数据",
            "parameters": { "time_range": str, "granularity": str }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_device_status",
            "description": "查询设备状态",
            "parameters": { "device_id": str }
        }
    }
]
```

### 4.3 代码结构

```
domain/
  agent.py              # 手写 Agent 逻辑（Phase B）
  tools/
    knowledge.py        # 工具：查知识库
    analytics.py        # 工具：查趋势数据
    device.py           # 工具：查设备状态
```

---

## 五、前端可视化

### 5.1 知识图谱展示

- 树形图：展示知识分类层级
- 网络图：展示知识条目之间的关联（Recharts）

### 5.2 AI 分析引用展示

- AI 分析结果下方展示"参考知识"列表
- 每条知识显示：标题、相似度（进度条 0-100%）、分类标签
- 颜色编码：高相似度（绿色）、中（黄色）、低（红色）

---

## 六、私有化部署

### 6.1 数据本地化

- SQLite：知识条目元数据
- ChromaDB：向量数据（`backend/data/chroma_db/`）
- 所有数据在本地，不上传云端

### 6.2 唯一云端调用

- Embedding API：文本向量化时调用 DashScope API
- 仅传输文本内容，不传输敏感元数据

### 6.3 离线模式（可选）

- 本地 Embedding：`sentence-transformers` + `all-MiniLM-L6-v2`（~80MB）
- 环境变量 `EMBEDDING_PROVIDER=local` 切换
- 默认 `EMBEDDING_PROVIDER=dashscope` 使用云端 API

---

## 七、成本估算

| 指标 | 数值 |
|------|------|
| Embedding 单价 | 0.0007 元/千 token |
| 1000 条知识入库 | 约 0.35 元 |
| 每次检索 | 约 0.001 元 |
| 每月检索 1000 次 | 约 1 元 |
| ChromaDB 内存 | 1000 条知识约 50MB |
| ChromaDB 磁盘 | 1000 条知识约 100MB |

**结论**：成本极低，可忽略不计。

---

## 八、相关文档

| 文档 | 说明 |
|------|------|
| [CURRENT_STATE.md](../CURRENT_STATE.md) | 代码实际状态 |
| [PLAN.md](../PLAN.md) | 功能演进计划 |
| [DATA-ANALYSIS-REQUIREMENTS.md](./DATA-ANALYSIS-REQUIREMENTS.md) | 数据分析需求 |
