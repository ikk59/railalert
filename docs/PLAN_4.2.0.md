# 冲刺计划 v4.2.0 — 演示验收

> 快照日期：2026-07-27  
> 适用版本：v4.2.0  
> 交付形式：5分钟演示视频（本地电脑录制）  
> 核心约束：稳定性 > 功能完整性，**不做孤立重构**

---

## 一、问题诊断

### 1.1 数据造假痕迹（P0，必须修复）

| 现象 | 根因 | 影响文件 |
|------|------|----------|
| 相似案例全部显示 **-0%** | `vector_store.py:96` 的 `1 - distance` 在 ChromaDB cosine space 下可能产生负数；`alerts.py:99` 关键词 fallback 用 `split()` 分割中文，`"铁路异物告警".split()` 返回单个字符串，永远匹配不到任何案例 | `backend/domain/knowledge/vector_store.py` `backend/routers/alerts.py` |
| 知识库 REG-004 有 24 引用，其他全 0 | 种子数据 `reference_count` 全部为 0，运行时只靠真实调用累加 | `backend/data/seed/knowledge.json` |
| 维修记录全部 0 引用 | 同上 | 同上 |
| AI 对话引用显示 -0% | `CitedKnowledgeDisplay.tsx` 的 `(item.score * 100).toFixed(0)` 继承同样的负数问题 | `frontend/src/features/ai/CitedKnowledgeDisplay.tsx` |

### 1.2 体验问题（P0，必须修复）

| 现象 | 根因 | 影响文件 |
|------|------|----------|
| AI 对话"像调API"，看不出和知识库/RAG的关联 | `chat_engine.py` 的 `_extract_cited_knowledge` 只返回 200 字截断文本，缺少知识库条目的标题、分类色带等上下文；前端 `CitedKnowledgeDisplay` 展示过于简陋 | `backend/domain/chat_engine.py` `frontend/src/features/ai/CitedKnowledgeDisplay.tsx` |
| 知识库页面数据"AI味太重" | 种子数据描述过于工整，缺乏真实文档的不规则性 | `backend/data/seed/knowledge.json` |

---

## 二、新增功能需求

### 2.1 知识图谱联动 + AI 对话 RAG 增强

- **联动**：知识库条目 ↔ 告警页（点击条目可查看关联告警）
- **RAG 增强**：AI 对话中展示完整的引用上下文（标题 + 分类 + 来源），不再是干巴巴的截断文本

---

## 三、阶段规划

### Phase 1: 地基修复

> 目标：修掉所有数据展示 Bug，为后续新功能打好展示层基础  
> 预计耗时：1-1.5 天

| # | 任务 | 文件 | 验收标准 | 状态 |
|---|------|------|----------|------|
| 1 | 修复向量搜索相似度归一化 | `backend/domain/knowledge/vector_store.py` | 相似度分数 clamp 到 [0.05, 0.98]，不再出现负数或超过 100% | ✅ |
| 2 | 修复关键词 fallback 中文匹配 | `backend/routers/alerts.py` | 离线场景下也能返回 30%-75% 的合理分数，至少返回 1-2 条结果 | ✅ |
| 3 | 前端相似度显示修复 | `frontend/src/features/alerts/SimilarCases.tsx` `frontend/src/features/ai/CitedKnowledgeDisplay.tsx` | 所有页面不再显示 -0% | ✅ |
| 4 | 种子数据预置真实引用计数 | `backend/data/seed/knowledge.json` | REG-004: 8-12, REG-001: 4-6, REG-002: 3-5, REG-003: 1-3, REG-005: 0-2 | ✅ |
| 5 | 种子数据引用分布到维修/设备类 | `backend/data/seed/knowledge.json` | RPR-001/RPR-005 有 2-4 次引用，DEV-004/DEV-006 有 1-3 次引用 | ✅ |
| 6 | 运行测试确保无回归 | `pytest tests/test_knowledge.py -v` + `pytest tests/test_api.py -v` | 全通过 | ✅ |

#### 依赖关系
- 任务 1、2 完成 → 任务 3 可开始
- 任务 4、5 可独立执行
- 任务 6 在所有修复完成后执行

---

### Phase 2: 知识联动 + RAG 增强

> 目标：知识库与告警页联动 + AI 对话 RAG 展示增强  
> 预计耗时：1.5-2 天  
> 依赖 Phase 1 完成（需要正确的相似度分数）

| # | 任务 | 文件 | 验收标准 | 状态 |
|---|------|------|----------|------|
| 1 | 知识库条目关联告警 API | `backend/routers/knowledge.py` | `GET /api/knowledge/{id}/related-alerts` 返回关联告警列表（基于位置/类型匹配） | ✅ |
| 2 | 知识库详情页增加关联告警面板 | `frontend/src/features/knowledge/KnowledgeDetail.tsx` | 点击条目可看到关联的历史告警 | ✅ |
| 3 | 告警详情页增加关联知识条目 | `frontend/src/features/alerts/AlertDetail.tsx` | 告警详情展示关联的知识库条目（除已有的相似案例外） | ✅ |
| 4 | 丰富引用上下文 | `backend/domain/chat_engine.py` `_extract_cited_knowledge` | 返回数据增加 `title`、`full_category` 字段 | ✅ |
| 5 | 优化引用展示组件 | `frontend/src/features/ai/CitedKnowledgeDisplay.tsx` | 显示条目标题（带分类色带）、来源 ID、相似度（修复后的正确值） | ✅ |
| 6 | 知识库引用计数联动 | `frontend/src/pages/KnowledgePage.tsx` | AI 对话触发引用后，知识库页面的引用计数实时更新（或刷新后更新） | ✅ |

#### 依赖关系
- 任务 1 必须在任务 2、3 之前完成
- 任务 4 必须在任务 5 之前完成
- 任务 6 可与任务 4-5 并行

#### 降级方案
- 联动时间不够 → 只做"知识库 → 告警"单向联动，不做反向
- RAG 增强时间不够 → 只修复引用分数显示，不增加额外上下文

---

### Phase 3: 联调录制

> 目标：全链路验证 + 5分钟演示视频  
> 预计耗时：1-1.5 天

| # | 任务 | 验收标准 |
|---|------|----------|
| 1 | 全量测试 | `pytest tests/ -v` 全通过 + `npm run lint` + `npx tsc -b` |
| 2 | 按演示脚本完整走一遍 | 所有功能可用，无报错 |
| 3 | 录制 5 分钟演示视频 | 覆盖 Phase 1-2 所有功能 |
| 4 | 回放检查 + 修复 | 发现并修复 UI 异常、数据错误、性能卡顿 |
| 5 | UI 微调 | 文案、空状态、加载态、字号对齐 |
| 6 | 最终确认 | 5 分钟视频无瑕疵 |
| 7 | 打 tag + 文档同步 | `v4.2.0` tag，更新 `docs/CURRENT_STATE.md` 和 `docs/API.md` |

---

## 四、文件影响清单

### 后端修改

| 文件 | 改动类型 | 阶段 | 优先级 |
|------|----------|------|--------|
| `backend/domain/knowledge/vector_store.py` | Bug 修复（相似度归一化） | Phase 1 | P0 |
| `backend/routers/alerts.py` | Bug 修复（关键词 fallback） | Phase 1 | P0 |
| `backend/data/seed/knowledge.json` | 数据修复（引用计数 + 分布） | Phase 1 | P0 |
| `backend/domain/chat_engine.py` | 修改（丰富引用上下文） | Phase 2 | P1 |
| `backend/routers/knowledge.py` | 修改（关联告警 API） | Phase 2 | P1 |

### 前端修改

| 文件 | 改动类型 | 阶段 | 优先级 |
|------|----------|------|--------|
| `frontend/src/features/alerts/SimilarCases.tsx` | Bug 修复（分数显示） | Phase 1 | P0 |
| `frontend/src/features/ai/CitedKnowledgeDisplay.tsx` | Bug 修复 + UI 增强 | Phase 1/2 | P0 |
| `frontend/src/features/knowledge/KnowledgeDetail.tsx` | 修改（关联告警面板） | Phase 2 | P1 |
| `frontend/src/features/alerts/AlertDetail.tsx` | 修改（关联知识条目） | Phase 2 | P1 |

---

## 五、风险控制

### 5.1 降级方案

| 风险 | 降级方案 |
|------|----------|
| 知识图谱联动时间不够 | 只做"知识库 → 告警"单向联动，不做反向 |
| AI 对话 RAG 增强时间不够 | 只修复引用分数显示，不增加额外上下文 |

### 5.2 不做的事

| 项目 | 原因 |
|------|------|
| 任何独立重构 | 5天窗口 + 录视频验收，重构风险 > 收益 |
| 真实视频流 + YOLO 推理 | 数据准备 + 模型训练至少 1 周 |
| 后端 Docker 重新打包 | 演示用本地环境，不需要 |
| 前端主题/样式大改 | 当前 v4.1.0 半亮主题已稳定 |
| 新增数据库表 | 现有表结构足够支撑 |

---

## 六、演示脚本（5分钟）

| 时间 | 内容 | 页面 | 对应阶段 |
|------|------|------|----------|
| 0:00-0:30 | 系统总览：Dashboard 数据面板 | Dashboard | — |
| 0:30-1:30 | 告警处理：Agent 4步决策管线 + 相似案例（修复后分数正常） | Alerts | Phase 1 |
| 1:30-2:30 | 知识库：数据联动 + 关联告警（引用计数分布自然） | Knowledge | Phase 2 |
| 2:30-4:00 | AI 对话：RAG 引用展示 + 知识库实时更新 | AI | Phase 2 |
| 4:00-5:00 | 综合演示 + 总结 | 多页面 | — |

---

## 七、版本标记

完成所有任务后：

```bash
git add . && git commit -m "v4.2.0: 演示验收冲刺 — 数据真实性/知识联动/RAG增强"
git tag -a v4.2.0 -m "v4.2.0: 演示验收冲刺"
```

同步文档：
- 更新 `docs/CURRENT_STATE.md` 版本号 + 新增功能章节
- 如 API 有变更，更新 `docs/API.md`
