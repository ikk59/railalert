import { useState, useRef, useEffect } from "react";
import {
  Search,
  ZoomIn,
  ZoomOut,
  Filter,
  Mic,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  Zap,
  GripHorizontal,
  ChevronUp,
  ChevronDown,
  Maximize2,
  Minimize2,
  Clock,
  Calendar,
  AlertTriangle,
  CheckSquare,
  Target,
  UserCheck,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { GanttScheduleItem } from "../types";
import { percentToTimeStr } from "../scheduleTime";

interface GanttSchedulePanelProps {
  scheduleItems: GanttScheduleItem[];
  onOpenVoiceModal: () => void;
  onSelectItem?: (item: GanttScheduleItem) => void;
  isReplanning?: boolean;
  onTriggerReplan?: () => void;
  onUpdateScheduleItems?: (items: GanttScheduleItem[], updatedItem?: GanttScheduleItem) => void;
}

export type TimeRangeView = "day" | "week";

const TEAMS_CONFIG = [
  { id: "alpha", name: "Alpha Team", role: "机巡无人机组", dotColor: "bg-cyan-400 shadow-[0_0_8px_#22d3ee]" },
  { id: "bravo", name: "Bravo Team", role: "天窗作业班", dotColor: "bg-pink-500 shadow-[0_0_8px_#ec4899]" },
  { id: "charlie", name: "Charlie Team", role: "超声波探伤车", dotColor: "bg-blue-500 shadow-[0_0_8px_#3b82f6]" },
  { id: "special", name: "Special Forces", role: "接触网维保特勤", dotColor: "bg-purple-500 shadow-[0_0_8px_#a855f7]" },
  { id: "delta", name: "Delta Team", role: "轨温与人工巡查", dotColor: "bg-amber-500 shadow-[0_0_8px_#f59e0b]" },
];

const WEEK_ACTIVITY_POOL = [
  "K052 隧道段接触网精调",
  "K065 全线热成像异常复扫",
  "K071 道岔 3# 密贴检查",
  "K083 排水沟淤积清理",
  "K095 跨江桥索力检测",
  "K102 钢轨波磨超声波复探",
  "K058 5G 中继站固件升级",
  "K110 步行道床板开裂排查",
  "K067 接触网绝缘子清扫",
  "K088 轨温传感器标定",
  "K076 高铁护栏网完整性巡查",
  "K093 路基边坡位移监测",
  "K104 信号机灯光显示校验",
  "K060 无人机 LiDAR 精测复飞",
  "K098 扣件扭矩抽检复紧",
  "K084 电缆槽盖板缺失排查",
  "K072 站台限界激光扫描",
  "K107 焊缝平直度复检",
  "K055 防爬设备状态核查",
  "K090 红外轴温探测复核",
  "K063 声屏障连接件紧固",
  "K101 道床脏污清筛作业",
  "K079 接触网拉出值调整",
  "K096 桥梁支座锈蚀巡检",
  "K069 轨道电路分路测试",
];

export const GanttSchedulePanel: React.FC<GanttSchedulePanelProps> = ({
  scheduleItems,
  onOpenVoiceModal,
  onSelectItem,
  isReplanning = false,
  onTriggerReplan,
  onUpdateScheduleItems,
}) => {
  const [activeTab, setActiveTab] = useState<"unit" | "workorder">("unit");
  const [timeRange, setTimeRange] = useState<TimeRangeView>("day");

  const [panelHeight, setPanelHeight] = useState<number>(270);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [isDraggingDrawer, setIsDraggingDrawer] = useState<boolean>(false);

  const [isAnchorFocused, setIsAnchorFocused] = useState<boolean>(false);

  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const [dragMode, setDragMode] = useState<"move" | "resize-left" | "resize-right" | null>(null);
  const [dragStartX, setDragStartX] = useState<number>(0);
  const [initialStartPct, setInitialStartPct] = useState<number>(0);
  const [initialWidthPct, setInitialWidthPct] = useState<number>(0);

  const [liveDragState, setLiveDragState] = useState<{
    itemId: string;
    startPercent: number;
    widthPercent: number;
    startTime: string;
    endTime: string;
  } | null>(null);

  const dayHours = [
    "6:00am", "7:00am", "8:00am", "9:00am", "10:00am", "11:00am",
    "12:00pm", "1:00pm", "2:00pm", "3:00pm", "4:00pm", "5:00pm", "6:00pm", "7:00pm", "8:00pm",
  ];

  const weekDays = [
    { label: "周五 07/25", date: "07/25" },
    { label: "周六 07/26", date: "07/26" },
    { label: "周日 07/27", date: "07/27" },
    { label: "周一 07/28", date: "07/28" },
    { label: "周二 07/29 [今日]", date: "07/29", isToday: true },
    { label: "周三 07/30", date: "07/30" },
    { label: "周四 07/31", date: "07/31" },
  ];

  const panelRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  let anchorPct = 16.07;
  let anchorLabel = "8:15am";
  let anchorBadgeText = "8:15am";

  if (timeRange === "day") {
    anchorPct = 16.07;
    anchorLabel = "08:15";
    anchorBadgeText = "8:15am";
  } else if (timeRange === "week") {
    anchorPct = 61.9;
    anchorLabel = "07/29 今日 08:15";
    anchorBadgeText = "07/29 今日";
  }

  const handleLocateAnchor = () => {
    setIsAnchorFocused(true);
    setTimeout(() => setIsAnchorFocused(false), 2000);
  };

  const handleDrawerMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingDrawer(true);
    const startY = e.clientY;
    const startHeight = panelHeight;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaY = startY - moveEvent.clientY;
      const newHeight = Math.max(48, Math.min(520, startHeight + deltaY));
      setIsCollapsed(newHeight <= 60);
      setPanelHeight(newHeight);
    };

    const handleMouseUp = () => {
      setIsDraggingDrawer(false);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  const toggleCollapse = () => {
    if (isCollapsed) {
      setIsCollapsed(false);
      setPanelHeight(270);
    } else {
      setIsCollapsed(true);
      setPanelHeight(48);
    }
  };

  const toggleExpandFull = () => {
    if (panelHeight >= 420) {
      setPanelHeight(270);
      setIsCollapsed(false);
    } else {
      setPanelHeight(450);
      setIsCollapsed(false);
    }
  };

  const handleBlockMouseDown = (
    e: React.MouseEvent,
    item: GanttScheduleItem,
    mode: "move" | "resize-left" | "resize-right",
  ) => {
    e.stopPropagation();
    e.preventDefault();

    setDraggingItemId(item.id);
    setDragMode(mode);
    setDragStartX(e.clientX);
    setInitialStartPct(item.startPercent);
    setInitialWidthPct(item.widthPercent);

    setLiveDragState({
      itemId: item.id,
      startPercent: item.startPercent,
      widthPercent: item.widthPercent,
      startTime: item.startTime,
      endTime: item.endTime,
    });
  };

  useEffect(() => {
    if (!draggingItemId || !dragMode) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!trackRef.current) return;
      const rect = trackRef.current.getBoundingClientRect();
      const trackWidth = rect.width || 1000;

      const deltaX = e.clientX - dragStartX;
      const deltaPct = (deltaX / trackWidth) * 100;

      let newStartPct = initialStartPct;
      let newWidthPct = initialWidthPct;

      if (dragMode === "move") {
        newStartPct = Math.max(0, Math.min(100 - initialWidthPct, initialStartPct + deltaPct));
      } else if (dragMode === "resize-left") {
        newStartPct = Math.max(
          0,
          Math.min(initialStartPct + initialWidthPct - 2.5, initialStartPct + deltaPct),
        );
        newWidthPct = initialWidthPct + (initialStartPct - newStartPct);
      } else if (dragMode === "resize-right") {
        newWidthPct = Math.max(2.5, Math.min(100 - initialStartPct, initialWidthPct + deltaPct));
      }

      const newStartStr = percentToTimeStr(newStartPct);
      const newEndStr = percentToTimeStr(newStartPct + newWidthPct);

      setLiveDragState({
        itemId: draggingItemId,
        startPercent: newStartPct,
        widthPercent: newWidthPct,
        startTime: newStartStr,
        endTime: newEndStr,
      });
    };

    const handleMouseUp = () => {
      if (liveDragState && draggingItemId) {
        const updatedList = scheduleItems.map((item) => {
          if (item.id === draggingItemId) {
            return {
              ...item,
              startPercent: Math.round(liveDragState.startPercent * 10) / 10,
              widthPercent: Math.round(liveDragState.widthPercent * 10) / 10,
              startTime: liveDragState.startTime,
              endTime: liveDragState.endTime,
            };
          }
          return item;
        });

        const changedItem = updatedList.find((i) => i.id === draggingItemId);
        if (onUpdateScheduleItems) {
          onUpdateScheduleItems(updatedList, changedItem);
        }
      }

      setDraggingItemId(null);
      setDragMode(null);
      setLiveDragState(null);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [draggingItemId, dragMode, dragStartX, initialStartPct, initialWidthPct, liveDragState, scheduleItems, onUpdateScheduleItems]);

  const renderScheduleRows = () => {
    if (timeRange === "day") {
      return scheduleItems.map((item, idx) => {
        const team = TEAMS_CONFIG[idx % TEAMS_CONFIG.length];
        const isBeingDragged = draggingItemId === item.id;
        const currentStartPct = isBeingDragged && liveDragState ? liveDragState.startPercent : item.startPercent;
        const currentWidthPct = isBeingDragged && liveDragState ? liveDragState.widthPercent : item.widthPercent;
        const currentStartStr = isBeingDragged && liveDragState ? liveDragState.startTime : item.startTime;
        const currentEndStr = isBeingDragged && liveDragState ? liveDragState.endTime : item.endTime;

        const isWarningCard = item.isAlert === true;

        return (
          <div
            key={item.id}
            onClick={() => onSelectItem && onSelectItem(item)}
            className={`flex items-center hover:bg-slate-50/90 transition-colors ${
              isBeingDragged ? "bg-blue-50/60" : ""
            }`}
          >
            <div className="w-36 px-3 py-2 shrink-0 border-r border-slate-100 flex items-center space-x-2">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${team.dotColor}`} />
              <div className="truncate">
                <span className="font-extrabold text-[12px] text-slate-800 tracking-tight block truncate">
                  {team.name}
                </span>
                <span className="text-[10px] font-mono text-slate-600 block truncate">
                  {item.workerName || team.role}
                </span>
              </div>
            </div>

            <div className="flex-1 relative h-12 px-1">
              <div className="absolute inset-0 grid grid-cols-[repeat(15,1fr)] divide-x divide-slate-100 pointer-events-none">
                {dayHours.map((_, i) => (
                  <div key={i} className="h-full" />
                ))}
              </div>

              {isBeingDragged && (
                <div
                  style={{ left: `${Math.max(0, Math.min(80, currentStartPct))}%` }}
                  className="absolute -top-7 z-40 bg-slate-900 text-white text-[10px] font-mono px-2 py-0.5 rounded shadow-lg border border-blue-400 flex items-center space-x-1.5"
                >
                  <Clock className="w-3 h-3 text-cyan-400" />
                  <span className="font-bold text-cyan-300">
                    {currentStartStr} ➔ {currentEndStr}
                  </span>
                </div>
              )}

              <div
                style={{
                  left: `${currentStartPct}%`,
                  width: `${Math.max(12, currentWidthPct)}%`,
                }}
                onMouseDown={(e) => handleBlockMouseDown(e, item, "move")}
                className={`absolute top-1 bottom-1 rounded-xl border flex items-center justify-between text-[11px] px-2.5 shadow-2xs group cursor-grab active:cursor-grabbing transition-all ${
                  isWarningCard
                    ? "bg-red-50/95 border-red-300 text-red-950 shadow-xs hover:border-red-500"
                    : "bg-white border-slate-200 text-slate-800 hover:border-blue-400 hover:shadow-md"
                } ${
                  isBeingDragged ? "ring-2 ring-blue-600 ring-offset-1 z-30 shadow-md scale-[1.01]" : ""
                } ${isReplanning ? "ring-2 ring-cyan-400 ring-offset-1" : ""}`}
              >
                <div
                  onMouseDown={(e) => handleBlockMouseDown(e, item, "resize-left")}
                  className="absolute left-0 top-0 bottom-0 w-2 hover:w-3 bg-slate-300/40 hover:bg-blue-600/40 rounded-l-xl cursor-ew-resize opacity-0 group-hover:opacity-100 transition-all z-10"
                  title="调整开始时间"
                />

                <div className="truncate flex items-center space-x-2 flex-1 min-w-0 py-0.5">
                  {isWarningCard && (
                    <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0 animate-bounce" />
                  )}
                  <div className="truncate">
                    <div className="flex items-center space-x-1">
                      <span className="font-extrabold text-[11px] truncate">{item.workerName}</span>
                      <span className="text-[10px] font-mono text-slate-600 truncate">
                        ({item.trackLabel})
                      </span>
                    </div>
                    <p className="text-[9.5px] text-slate-600 truncate font-mono">
                      {item.lineName} · {currentStartStr}-{currentEndStr}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 pl-1">
                  <div
                    className={`w-4 h-4 rounded border flex items-center justify-center ${
                      isWarningCard
                        ? "border-red-400 bg-red-100 text-red-600"
                        : "border-slate-300 bg-slate-50 text-slate-600 group-hover:border-blue-500"
                    }`}
                  >
                    <CheckSquare className="w-3 h-3" />
                  </div>
                </div>

                <div
                  onMouseDown={(e) => handleBlockMouseDown(e, item, "resize-right")}
                  className="absolute right-0 top-0 bottom-0 w-2 hover:w-3 bg-slate-300/40 hover:bg-blue-600/40 rounded-r-xl cursor-ew-resize opacity-0 group-hover:opacity-100 transition-all z-10"
                  title="调整结束时间"
                />
              </div>
            </div>
          </div>
        );
      });
    }

    if (timeRange === "week") {
      return scheduleItems.map((item, idx) => {
        const team = TEAMS_CONFIG[idx % TEAMS_CONFIG.length];
        const isBeingDragged = draggingItemId === item.id;
        const currentStartStr = isBeingDragged && liveDragState ? liveDragState.startTime : item.startTime;
        const currentEndStr = isBeingDragged && liveDragState ? liveDragState.endTime : item.endTime;
        const isWarningCard = item.isAlert === true;

        const idHash = item.id.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
        const pickDesc = (dayIdx: number) =>
          WEEK_ACTIVITY_POOL[(idx * 7 + dayIdx * 13 + idHash) % WEEK_ACTIVITY_POOL.length];

        const weekCards = [
          { dayIdx: 0, title: item.workerName, desc: pickDesc(0), pct: 1.5, width: 11.2, isToday: false, isAlert: false },
          { dayIdx: 1, title: item.workerName, desc: pickDesc(1), pct: 15.8, width: 11.2, isToday: false, isAlert: false },
          { dayIdx: 2, title: item.workerName, desc: isWarningCard ? "⚠️ K090 轨温过高 (38°C) 紧急探伤" : pickDesc(2), pct: 30.1, width: 11.2, isToday: false, isAlert: isWarningCard },
          { dayIdx: 3, title: item.workerName, desc: pickDesc(3), pct: 44.4, width: 11.2, isToday: false, isAlert: false },
          {
            dayIdx: 4,
            title: item.workerName,
            desc: `${item.lineName} (${currentStartStr}-${currentEndStr})`,
            pct: 58.7,
            width: 11.8,
            isToday: true,
            isAlert: isWarningCard,
            item: item,
          },
          { dayIdx: 5, title: item.workerName, desc: pickDesc(5), pct: 73.0, width: 11.2, isToday: false, isAlert: false },
          { dayIdx: 6, title: item.workerName, desc: pickDesc(6), pct: 87.3, width: 11.2, isToday: false, isAlert: false },
        ];

        return (
          <div key={item.id} className="flex items-center hover:bg-slate-50/90 transition-colors border-b border-slate-100">
            <div className="w-36 px-3 py-2 shrink-0 border-r border-slate-100 flex items-center space-x-2">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${team.dotColor}`} />
              <div className="truncate">
                <span className="font-extrabold text-[12px] text-slate-800 block truncate">{team.name}</span>
                <span className="text-[10px] font-mono text-slate-600 block truncate">
                  {item.workerName || team.role}
                </span>
              </div>
            </div>

            <div className="flex-1 relative h-12 px-1">
              <div className="absolute inset-0 grid grid-cols-7 divide-x divide-slate-100 pointer-events-none">
                {weekDays.map((d, i) => (
                  <div key={i} className={`h-full ${d.isToday ? "bg-red-50/20" : ""}`} />
                ))}
              </div>

              {weekCards.map((card, cIdx) => (
                <div
                  key={cIdx}
                  onClick={() => card.item && onSelectItem && onSelectItem(card.item)}
                  style={{ left: `${card.pct}%`, width: `${card.width}%` }}
                  className={`absolute top-1 bottom-1 rounded-xl border flex items-center justify-between text-[11px] px-2 shadow-2xs transition-all cursor-pointer ${
                    card.isToday
                      ? card.isAlert
                        ? "bg-red-50 border-red-400 text-red-950 ring-2 ring-red-400 shadow-md"
                        : "bg-blue-50/90 border-blue-400 text-blue-950 ring-2 ring-blue-500/80 shadow-md"
                      : card.isAlert
                        ? "bg-red-50/80 border-red-300 text-red-900 hover:border-red-400"
                        : "bg-white border-slate-200 text-slate-800 hover:border-blue-400 hover:shadow-md"
                  }`}
                  title={`${card.title}: ${card.desc}`}
                >
                  <div className="truncate pr-1">
                    <span className="font-extrabold text-[10.5px] block truncate">{card.title}</span>
                    <span className="text-[9px] text-slate-600 block truncate font-mono">{card.desc}</span>
                  </div>
                  {card.isAlert ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                  ) : (
                    <CheckSquare className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      });
    }

    return null;
  };

  return (
    <div
      ref={panelRef}
      style={{ height: `${panelHeight}px` }}
      className={`bg-white border-t border-slate-200 select-none font-sans shrink-0 relative z-20 transition-all ${
        isDraggingDrawer ? "transition-none" : "duration-200 ease-out"
      }`}
    >
      <div
        onMouseDown={handleDrawerMouseDown}
        className="w-full h-3.5 bg-slate-100 hover:bg-slate-200/80 cursor-ns-resize flex items-center justify-center border-b border-slate-200/80 group transition-colors relative"
        title="按住上下拖拽拉高抽屉 / 双击切换全屏展开"
        onDoubleClick={toggleExpandFull}
      >
        <div className="flex items-center space-x-1 opacity-60 group-hover:opacity-100 transition-opacity">
          <GripHorizontal className="w-4 h-3.5 text-slate-500" />
          <span className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest hidden sm:inline">
            {panelHeight > 350 ? "可向下拖拽收起排班面板" : "可向上拉起展开完整排班面板"}
          </span>
        </div>

        <div className="absolute right-3 flex items-center space-x-1" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={toggleCollapse}
            className="p-0.5 hover:bg-white rounded text-slate-500 hover:text-slate-800 transition-colors"
            title={isCollapsed ? "展开排班表" : "折叠排班表"}
          >
            {isCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={toggleExpandFull}
            className="p-0.5 hover:bg-white rounded text-slate-500 hover:text-slate-800 transition-colors"
            title={panelHeight >= 420 ? "恢复默认高度" : "高度极大化"}
          >
            {panelHeight >= 420 ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isReplanning && (
          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 400, damping: 28 }}
            className="absolute top-2 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 text-white px-5 py-2 rounded-2xl shadow-2xl border border-blue-500/60 backdrop-blur-md flex items-center space-x-3 pointer-events-none"
          >
            <div className="relative flex items-center justify-center">
              <span className="w-8 h-8 rounded-full bg-blue-500/30 border border-blue-400/60 animate-ping absolute" />
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-blue-600 to-cyan-400 flex items-center justify-center text-white shadow-md">
                <Sparkles className="w-4 h-4 animate-spin" />
              </div>
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-black text-xs text-cyan-300 tracking-wide uppercase">
                  Multi-Agent 智算对齐中
                </span>
                <span className="px-1.5 py-0.2 bg-emerald-500/20 text-emerald-300 text-[9px] font-mono font-bold rounded border border-emerald-500/40 flex items-center space-x-1">
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  <span>天窗无缝避让</span>
                </span>
              </div>
              <p className="text-xs font-black text-white mt-0.5 tracking-tight flex items-center space-x-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                <span>任务与天窗排班已自动重规划</span>
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {isReplanning && (
        <motion.div
          initial={{ left: "0%" }}
          animate={{ left: "100%" }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          className="absolute top-0 bottom-0 w-1.5 bg-gradient-to-b from-transparent via-cyan-400 to-transparent shadow-[0_0_20px_#38bdf8] z-40 pointer-events-none"
        />
      )}

      <div className="px-3 py-1.5 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center space-x-2.5">
          <span className="font-extrabold text-xs text-slate-800 flex items-center space-x-1.5">
            <Calendar className="w-3.5 h-3.5 text-blue-600" />
            <span>干线天窗与巡检排班</span>
          </span>

          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
            <button
              onClick={() => setTimeRange("day")}
              className={`px-2.5 py-0.5 rounded-md font-bold text-xs transition-all ${
                timeRange === "day"
                  ? "bg-white text-blue-600 shadow-2xs border border-slate-200/80"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              今日 (24h)
            </button>
            <button
              onClick={() => setTimeRange("week")}
              className={`px-2.5 py-0.5 rounded-md font-bold text-xs transition-all ${
                timeRange === "week"
                  ? "bg-white text-blue-600 shadow-2xs border border-slate-200/80"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              最近一周
            </button>
          </div>

          <button
            onClick={handleLocateAnchor}
            className={`px-2 py-0.5 rounded-lg text-xs font-extrabold flex items-center space-x-1 border transition-all ${
              isAnchorFocused
                ? "bg-red-500 text-white border-red-600 shadow-md animate-bounce"
                : "bg-red-50 text-red-600 border-red-200 hover:bg-red-100 hover:border-red-300"
            }`}
            title="以当前时间为描点快速定位"
          >
            <Target className="w-3 h-3 text-red-500" />
            <span>定位当前锚点 ({anchorLabel})</span>
          </button>

          {onTriggerReplan && (
            <button
              onClick={onTriggerReplan}
              disabled={isReplanning}
              className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold flex items-center space-x-1 shadow-2xs transition-all active:scale-95 disabled:opacity-50 ${
                isReplanning
                  ? "bg-cyan-500 text-white animate-pulse"
                  : "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white"
              }`}
            >
              <RefreshCw className={`w-3 h-3 ${isReplanning ? "animate-spin" : ""}`} />
              <span>{isReplanning ? "智算优化中..." : "AI 智能重规划"}</span>
            </button>
          )}
        </div>

        <div className="flex items-center space-x-2">
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
            <button
              onClick={() => setActiveTab("unit")}
              className={`px-2.5 py-0.5 rounded-md font-bold text-xs transition-all ${
                activeTab === "unit" ? "bg-blue-600 text-white shadow-2xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              巡检单元
            </button>
            <button
              onClick={() => setActiveTab("workorder")}
              className={`px-2.5 py-0.5 rounded-md font-bold text-xs transition-all ${
                activeTab === "workorder" ? "bg-blue-600 text-white shadow-2xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              工单列表
            </button>
          </div>

          <div className="h-4 w-px bg-slate-200" />

          <div className="flex items-center space-x-1 text-slate-500">
            <button className="p-1 hover:bg-slate-100 rounded text-slate-600 transition-colors" title="搜索">
              <Search className="w-3.5 h-3.5" />
            </button>
            <button className="p-1 hover:bg-slate-100 rounded text-slate-600 transition-colors" title="放大">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button className="p-1 hover:bg-slate-100 rounded text-slate-600 transition-colors" title="缩小">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button className="p-1 hover:bg-slate-100 rounded text-slate-600 transition-colors" title="筛选">
              <Filter className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {!isCollapsed && activeTab === "unit" && (
        <>
          <div className="flex border-b border-slate-100 bg-slate-50/80 text-[10px] font-mono text-slate-500 font-bold relative">
            <div className="w-36 px-3 py-1.5 shrink-0 border-r border-slate-100">班组 / 单元 ID</div>

            <div className="flex-1 relative h-7">
              {timeRange === "day" && (
                <div className="grid grid-cols-[repeat(15,1fr)] divide-x divide-slate-100 text-center h-full items-center">
                  {dayHours.map((hr) => (
                    <div key={hr} className="truncate">
                      {hr}
                    </div>
                  ))}
                </div>
              )}

              {timeRange === "week" && (
                <div className="grid grid-cols-7 divide-x divide-slate-100 text-center h-full items-center">
                  {weekDays.map((d) => (
                    <div
                      key={d.label}
                      className={`truncate px-1 ${d.isToday ? "text-red-600 font-black bg-red-50/50" : ""}`}
                    >
                      {d.label}
                    </div>
                  ))}
                </div>
              )}

              <div
                style={{ left: `${anchorPct}%` }}
                className="absolute top-0 bottom-0 -translate-x-1/2 z-40 flex flex-col items-center pointer-events-none"
              >
                <div
                  className={`bg-red-500 text-white text-[10px] font-mono font-black px-2 py-0.5 rounded-full shadow-md flex items-center space-x-1 border border-red-400 ${
                    isAnchorFocused ? "animate-bounce ring-4 ring-red-300" : "animate-pulse"
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                  <span>{anchorBadgeText}</span>
                </div>
              </div>
            </div>
          </div>

          <div
            ref={trackRef}
            style={{ maxHeight: `${Math.max(80, panelHeight - 95)}px` }}
            className="overflow-y-auto divide-y divide-slate-100 text-xs relative"
          >
            <div
              style={{ left: `calc(9rem + (100% - 9rem) * ${anchorPct / 100})` }}
              className={`absolute top-0 bottom-0 w-[2px] bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.9)] z-30 pointer-events-none ${
                isAnchorFocused ? "w-[3px] bg-red-600 shadow-[0_0_16px_rgba(239,68,68,1)]" : ""
              }`}
            />

            {renderScheduleRows()}
          </div>
        </>
      )}

      {!isCollapsed && activeTab === "workorder" && (
        <div
          style={{ maxHeight: `${Math.max(80, panelHeight - 60)}px` }}
          className="overflow-y-auto p-3 text-xs"
        >
          <div className="bg-slate-50 rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left border-collapse font-sans">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 font-mono text-[10px] uppercase">
                  <th className="p-2.5">工单 ID</th>
                  <th className="p-2.5">责任班组 / 巡检员</th>
                  <th className="p-2.5">铁路线路与里程区间</th>
                  <th className="p-2.5">天窗计划时段</th>
                  <th className="p-2.5">工单状态</th>
                  <th className="p-2.5 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 bg-white text-slate-800">
                {scheduleItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-2.5 font-mono font-bold text-blue-600">{item.id}</td>
                    <td className="p-2.5 font-extrabold flex items-center space-x-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-slate-500" />
                      <span>{item.workerName}</span>
                    </td>
                    <td className="p-2.5 font-mono">{item.lineName}</td>
                    <td className="p-2.5 font-mono font-bold text-slate-700">
                      {item.startTime} - {item.endTime}
                    </td>
                    <td className="p-2.5">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        排班生效中
                      </span>
                    </td>
                    <td className="p-2.5 text-right">
                      <button
                        onClick={() => onSelectItem && onSelectItem(item)}
                        className="px-2 py-1 bg-slate-100 hover:bg-blue-50 hover:text-blue-600 rounded text-[11px] font-bold text-slate-700 transition-colors"
                      >
                        地图定位
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <button
        onClick={onOpenVoiceModal}
        title="打开 AI 语音巡检助手"
        className="absolute right-6 bottom-4 z-40 w-11 h-11 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg shadow-blue-600/30 flex items-center justify-center transition-all hover:scale-105 active:scale-95"
      >
        <Mic className="w-5 h-5" />
      </button>
    </div>
  );
};
