# Phase 4: Functionality Increments (Day 4-5)

## Context
Per the restructured `docs/MULTI-AGENT-PLAN.md`, Phase 4 focuses on completing all functional increments while keeping the current dark SCADA theme. Theme migration is deferred to Phase 4.5. Tasks: page renaming + narrative, RailwayMap, DashboardPage upgrade, AIPage Agent overview, Knowledge category differentiation.

## Execution Order (7 tasks)

### Task 1: Page Renaming + Narrative (~15min, 5 files)

**SideNav.tsx** — Update `items` array labels:
- "实时监控" → "智能驾驶舱"
- "告警管理" → "智能事件中心"
- "AI 分析" → "智能体协同中心"
- "知识库" → "铁路知识大脑"

**TopBar.tsx** (L27) — Subtitle:
- `RAILWAY · TRACK · MONITORING · SCADA · v1.0` → `MULTI-AGENT · RAILWAY · INTELLIGENT · MONITORING · v4.1`

**PageHeader updates:**
| File | code | title |
|------|------|-------|
| DashboardPage.tsx (L44-46) | `01 · DASHBOARD` → `01 · COCKPIT` | 实时监控大屏 → 铁路智能体驾驶舱 |
| AlertsPage.tsx (L117-118) | `02 · ALERTS` → `02 · EVENTS` | 告警管理 → 智能事件中心 |
| AIPage.tsx (L121-122) | `04 · AI ANALYSIS` → `04 · ORCHESTRATOR` | AI 智能对话 → 智能体协同中心 |
| KnowledgePage.tsx (L263-264) | unchanged | 知识库管理 → 铁路知识大脑 |

**InspectionsPage.tsx** (L143-144):
- Panel title: "Agent 智能调度建议" → "决策Agent · 巡检调度建议"
- Add "决策Agent" badge (TrafficCone icon + `#10b981`) to each suggestion card header

### Task 2: Knowledge Types + Seed Data (~30min, 2 files)

**types/railway.ts** — Add optional fields:
```typescript
// DeviceItem: specs? {key,value}[], maintenance_log? {date,action,result}[]
// RepairItem: timeline? {stage,description,time?}[]
// RegulationItem: scope?, articles? {number,title,content}[]
// CaseItem: cause?, process?, result?, detection_metrics? {metric,value}[]
```

**backend/data/seed/knowledge.json** — Enrich all 27 items:
- 8 devices: add `specs` (2-3 params) + `maintenance_log` (1-2 entries)
- 6 repairs: add `timeline` (3-4 stages: 发现→响应→处置→完成)
- 5 regulations: add `scope` + `articles` (2-3 clauses)
- 8 cases: add `cause/process/result/detection_metrics`

### Task 3: RailwayMap.tsx (~30min, new file)

Create `frontend/src/components/ui/RailwayMap.tsx`:
- ECharts horizontal dual-line diagram (上行线 top, 下行线 bottom)
- 5 section nodes: K100, K101, K105, K110, K125
- Node colors by alert level: red/yellow/green based on `events` prop
- Node label shows device count
- Click → `useNavigate('/alerts?section=K100')`
- Dark theme: `#152238` bg, `#06b6d4` highlight, `#2e4470` lines
- Props: `{ events: RailwayEvent[] }`

### Task 4: DashboardPage Upgrade (~20min, 1 file)

**DashboardPage.tsx** modifications:
- Insert `<RailwayMap events={events} />` at top of middle col-span-6 (before alert feed Panel)
- Reduce alert feed Panel height: `h-64` → `h-48`
- Reduce env trend Panel height: `h-64` → `h-48`
- Alert feed rows: add 4 mini agent status dots at row end (use `sub_decisions` or `agent_source` data)

### Task 5: AIPage Agent Overview (~25min, 1 file)

**AIPage.tsx** — Add collapsible panel between PageHeader and grid:
- `useState(false)` for collapsed (default expanded)
- 4 Agent cards horizontal: icon + name + color + today count
- Data: `getAgents()` + `getAgentStats()` (existing APIs)
- Recent 3 alerts processing summary: alarm_id + 4-Agent duration chain
- ChevronUp/Down toggle icon
- Chat area unchanged

### Task 6: KnowledgeDetail + KnowledgeForm (~40min, 2 files)

**KnowledgeDetail.tsx** — Rewrite per category:
- **cases**: 3-column event reconstruction (cause → process → result) + detection metrics table
- **regulations**: doc overview + scope section + articles list (numbered)
- **devices**: existing fields + specs table (key-value) + maintenance_log vertical timeline
- **repairs**: existing fields + timeline vertical stepper (发现→响应→处置→完成)

**KnowledgeForm.tsx** — Add optional structured fields:
- cases: cause/process/result textareas
- regulations: scope input field
- devices: specs dynamic key-value list
- repairs: timeline dynamic stage list
- All new fields marked optional, description stays as free text

### Task 7: Verification (~15min)

```bash
cd frontend && npm run lint && npx tsc -b
cd backend && pytest tests/ -v
```

## Files Modified/Created
| File | Action |
|------|--------|
| `frontend/src/components/SideNav.tsx` | Modify labels |
| `frontend/src/components/TopBar.tsx` | Modify subtitle |
| `frontend/src/pages/DashboardPage.tsx` | Modify header + add RailwayMap + Agent icons |
| `frontend/src/pages/AlertsPage.tsx` | Modify header |
| `frontend/src/pages/InspectionsPage.tsx` | Modify scheduling panel title + badge |
| `frontend/src/pages/AIPage.tsx` | Modify header + add Agent overview panel |
| `frontend/src/pages/KnowledgePage.tsx` | Modify header |
| `frontend/src/components/ui/RailwayMap.tsx` | **New** |
| `frontend/src/types/railway.ts` | Add optional fields |
| `frontend/src/features/knowledge/KnowledgeDetail.tsx` | Rewrite per category |
| `frontend/src/components/KnowledgeForm.tsx` | Add structured field forms |
| `backend/data/seed/knowledge.json` | Enrich with structured data |

## Verification
1. `npm run lint` passes
2. `npx tsc -b` passes
3. `pytest tests/ -v` passes
4. Visual check: all page titles/names match plan
5. Visual check: RailwayMap renders in Dashboard
6. Visual check: AIPage Agent overview panel expands/collapses
7. Visual check: KnowledgeDetail shows category-specific layouts
