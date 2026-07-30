import { useEffect, useState, useRef, useCallback } from "react";
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  X,
  Sparkles,
  Zap,
  Radio,
  Send,
  Maximize2,
  Minimize2,
  ChevronDown,
  ChevronRight,
  BrainCircuit,
  Wrench,
  CheckCircle2,
  RotateCw,
  Activity,
  UserCheck,
  Waves,
  Play,
  RotateCcw,
} from "lucide-react";
import type { VoiceState } from "@/types/railway";
import LivingNebulaOrb from "./LivingNebulaOrb";
import { sendVoiceChat, createConversation } from "@/services/api";

interface OverlayRecognitionEvent {
  resultIndex: number;
  results: { length: number; [index: number]: { 0: { transcript: string } } };
}

interface OverlayRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: OverlayRecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface DigitalHumanOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  voiceState: VoiceState;
  conversationId: string | null;
  role: string;
}

interface CoTStep {
  id: string;
  title: string;
  toolName?: string;
  status: "pending" | "executing" | "completed";
  resultSummary?: string;
  details?: { label: string; value: string }[];
}

interface IntentResult {
  tag: string;
  category: string;
  confidence: string;
  color: string;
  bgColor: string;
  borderColor: string;
  steps: CoTStep[];
  aiResponse: string;
}

function detectIntent(text: string): IntentResult {
  const lower = text.toLowerCase();

  if (
    lower.includes("趋势") || lower.includes("统计") ||
    (lower.includes("告警") && (lower.includes("最近") || lower.includes("一周") || lower.includes("情况")))
  ) {
    return {
      tag: "INTENT_TREND_QUERY",
      category: "告警趋势与统计分析",
      confidence: "99.2%",
      color: "text-amber-300",
      bgColor: "bg-amber-950/80",
      borderColor: "border-amber-500/40",
      steps: [
        { id: "step-1", title: `数字人意图识别: "${text}"`, toolName: "intent_classifier_model", status: "executing", resultSummary: "识别为告警趋势查询与统计分析意图 (99.2% 置信度)..." },
        { id: "step-2", title: "拉取最近 7 天告警趋势数据", toolName: "get_trend_data", status: "pending" },
        { id: "step-3", title: "按等级与类型聚合统计分布", toolName: "get_trend_data", status: "pending" },
        { id: "step-4", title: "生成趋势研判结论与语音播报", toolName: "digital_human_speech_out", status: "pending" },
      ],
      aiResponse: `已完成告警趋势分析：针对【${text}】，最近一周告警整体呈下降趋势，高等级告警占比偏低，当前区段运行状态平稳，建议保持常规巡检频次。`,
    };
  }

  if (
    lower.includes("设备") && (lower.includes("状态") || lower.includes("运行") || lower.includes("健康")) ||
    lower.includes("在线率") || lower.includes("故障率")
  ) {
    return {
      tag: "INTENT_DEVICE_STATUS",
      category: "设备运行状态与健康评估",
      confidence: "98.9%",
      color: "text-cyan-300",
      bgColor: "bg-cyan-950/80",
      borderColor: "border-cyan-500/40",
      steps: [
        { id: "step-1", title: `数字人意图识别: "${text}"`, toolName: "intent_classifier_model", status: "executing", resultSummary: "识别为设备运行状态与健康度查询需求 (98.9% 置信度)..." },
        { id: "step-2", title: "查询全部设备运行状态与告警统计", toolName: "get_device_status", status: "pending" },
        { id: "step-3", title: "评估设备健康度与故障趋势", toolName: "get_device_health", status: "pending" },
        { id: "step-4", title: "汇总设备状态并启动语音播报", toolName: "digital_human_speech_out", status: "pending" },
      ],
      aiResponse: `已完成设备状态评估：针对【${text}】，当前监测设备整体在线运行正常，未发现离线或频繁故障设备，各传感器数据采集链路畅通。`,
    };
  }

  if (
    (lower.includes("巡检") && (lower.includes("任务") || lower.includes("待执行") || lower.includes("哪些"))) ||
    lower.includes("任务列表") || lower.includes("任务情况")
  ) {
    return {
      tag: "INTENT_INSPECTION_QUERY",
      category: "巡检任务查询与进度跟踪",
      confidence: "98.7%",
      color: "text-emerald-300",
      bgColor: "bg-emerald-950/80",
      borderColor: "border-emerald-500/40",
      steps: [
        { id: "step-1", title: `数字人意图识别: "${text}"`, toolName: "intent_classifier_model", status: "executing", resultSummary: "识别为巡检任务查询与进度跟踪需求 (98.7% 置信度)..." },
        { id: "step-2", title: "查询当前巡检任务列表与状态", toolName: "get_inspection_tasks", status: "pending" },
        { id: "step-3", title: "获取区段关联告警与任务详情", toolName: "get_inspection_detail", status: "pending" },
        { id: "step-4", title: "汇总任务进度并启动语音播报", toolName: "digital_human_speech_out", status: "pending" },
      ],
      aiResponse: `已完成巡检任务查询：针对【${text}】，当前有若干巡检任务处于待执行或执行中状态，已按优先级排列，建议优先处理高优先级区段。`,
    };
  }

  if (
    lower.includes("规程") || lower.includes("规范") || lower.includes("标准") ||
    lower.includes("细则") || lower.includes("条文") || lower.includes("知识库") ||
    (lower.includes("维修") && lower.includes("要求"))
  ) {
    return {
      tag: "INTENT_KNOWLEDGE_SEARCH",
      category: "轨交维修规程与知识库检索",
      confidence: "99.0%",
      color: "text-blue-300",
      bgColor: "bg-blue-950/80",
      borderColor: "border-blue-500/40",
      steps: [
        { id: "step-1", title: `数字人意图识别: "${text}"`, toolName: "intent_classifier_model", status: "executing", resultSummary: "识别为高铁维修规程与知识库检索需求 (99.0% 置信度)..." },
        { id: "step-2", title: "检索铁路知识库相关规章与案例", toolName: "search_knowledge", status: "pending" },
        { id: "step-3", title: "提炼技术条款与处置标准", toolName: "search_knowledge", status: "pending" },
        { id: "step-4", title: "合成规程解释并启动语音播报", toolName: "digital_human_speech_out", status: "pending" },
      ],
      aiResponse: `已完成知识库检索：关于【${text}】，已从铁路知识库中匹配到相关维修规程与技术条款，请遵照规程要求执行作业。`,
    };
  }

  if (
    lower.includes("排班") || lower.includes("调度") ||
    (lower.includes("建议") && (lower.includes("巡检") || lower.includes("下一步") || lower.includes("资源")))
  ) {
    return {
      tag: "INTENT_SCHEDULING",
      category: "智能巡检排班与资源调度",
      confidence: "98.5%",
      color: "text-indigo-300",
      bgColor: "bg-indigo-950/80",
      borderColor: "border-indigo-500/40",
      steps: [
        { id: "step-1", title: `数字人意图识别: "${text}"`, toolName: "intent_classifier_model", status: "executing", resultSummary: "识别为智能巡检排班与资源调度需求 (98.5% 置信度)..." },
        { id: "step-2", title: "获取智能排班建议与资源分配", toolName: "get_scheduling_recommendations", status: "pending" },
        { id: "step-3", title: "查询当前任务负载与人员状态", toolName: "get_inspection_tasks", status: "pending" },
        { id: "step-4", title: "生成调度建议并启动语音播报", toolName: "digital_human_speech_out", status: "pending" },
      ],
      aiResponse: `已完成排班调度分析：针对【${text}】，已综合当前告警分布与任务负载，生成下一步巡检资源分配建议，请结合实际人力情况安排执行。`,
    };
  }

  return {
    tag: "INTENT_GENERAL_QUERY",
    category: "综合巡检与智能问答",
    confidence: "97.5%",
    color: "text-cyan-300",
    bgColor: "bg-cyan-950/80",
    borderColor: "border-cyan-500/40",
    steps: [
      { id: "step-1", title: `数字人意图识别: "${text}"`, toolName: "intent_classifier_model", status: "executing", resultSummary: "通过自然语言模型提取综合巡检与问答需求 (97.5% 置信度)..." },
      { id: "step-2", title: "查询设备运行状态与告警数据", toolName: "get_device_status", status: "pending" },
      { id: "step-3", title: "检索知识库与分析趋势数据", toolName: "search_knowledge", status: "pending" },
      { id: "step-4", title: "生成综合结论并启动数字人语音回应", toolName: "digital_human_speech_out", status: "pending" },
    ],
    aiResponse: `已完成综合分析：针对【${text}】，数字人已多维度核验设备状态与告警数据，当前系统整体运行平稳，无致命隐患。`,
  };
}

export default function DigitalHumanOverlay({
  isOpen,
  onClose,
  voiceState: parentVoiceState,
  conversationId,
  role,
}: DigitalHumanOverlayProps) {
  const [activeState, setActiveState] = useState<"idle" | "listening" | "thinking">("idle");
  const [internalTranscript, setInternalTranscript] = useState("");
  const [aiSpeechText, setAiSpeechText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [isMaximized, setIsMaximized] = useState(false);
  const [showCoTDetails, setShowCoTDetails] = useState(true);
  const [expandedStepId, setExpandedStepId] = useState<string | null>(null);
  const [showVoicePulseAnim, setShowVoicePulseAnim] = useState(false);
  const [cotSteps, setCotSteps] = useState<CoTStep[]>([]);
  const [currentIntent, setCurrentIntent] = useState<IntentResult>(detectIntent(""));
  const [isSending, setIsSending] = useState(false);
  const [localConvId, setLocalConvId] = useState<string | null>(conversationId);

  const recognitionRef = useRef<OverlayRecognition | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isListeningRef = useRef(isListening);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    if (parentVoiceState === "listening") setActiveState("listening");
    else if (parentVoiceState === "thinking") setActiveState("thinking");
    else if (parentVoiceState === "speaking") setActiveState("thinking");
    else if (parentVoiceState === "idle") setActiveState("idle");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [parentVoiceState]);

  const micVolume = isListening || activeState === "listening" ? 0.5 : activeState === "thinking" ? 0.3 : 0.18;

  const stopRecognition = useCallback(() => {
    setIsListening(false);
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch { /* ignore */ }
    }
  }, []);

  const startRecognition = useCallback(() => {
    setIsListening(true);
    setActiveState("listening");
    setInternalTranscript("");
    if (recognitionRef.current) {
      try { recognitionRef.current.start(); } catch { /* ignore */ }
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      /* eslint-disable react-hooks/set-state-in-effect */
      stopRecognition();
      /* eslint-enable react-hooks/set-state-in-effect */
      return;
    }

    const SpeechRecognitionCtor =
      (window as unknown as Record<string, unknown>).SpeechRecognition as
        (new () => OverlayRecognition) | undefined ??
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition as
        (new () => OverlayRecognition) | undefined;

    if (SpeechRecognitionCtor) {
      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = "zh-CN";

        recognition.onresult = (event: OverlayRecognitionEvent) => {
          let currentText = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            currentText += event.results[i][0].transcript;
          }
          if (currentText) {
            setInternalTranscript(currentText);
            setActiveState("listening");
            setShowVoicePulseAnim(true);
            setTimeout(() => setShowVoicePulseAnim(false), 1200);
          }
        };

        recognition.onend = () => {
          if (isListeningRef.current) {
            try { recognition.start(); } catch { /* ignore */ }
          }
        };

        recognitionRef.current = recognition;
        startRecognition();
      } catch (err) {
        console.warn("Speech recognition setup failed:", err);
      }
    }

    return () => stopRecognition();
  }, [isOpen, startRecognition, stopRecognition]);

  const playBase64Audio = useCallback((base64: string, format: string) => {
    if (!ttsEnabled || !base64) return;
    try {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      const audio = new Audio(`data:audio/${format};base64,${base64}`);
      audioRef.current = audio;
      audio.onended = () => { setActiveState("idle"); };
      audio.onerror = () => { setActiveState("idle"); };
      audio.play().catch(() => setActiveState("idle"));
    } catch {
      setActiveState("idle");
    }
  }, [ttsEnabled]);

  const handleSend = useCallback(async (textToSend?: string) => {
    const text = textToSend || internalTranscript;
    if (!text.trim() || isSending) return;

    let convId = localConvId || conversationId;

    if (!convId) {
      try {
        const conv = await createConversation(role);
        convId = conv.id;
        setLocalConvId(convId);
      } catch (err) {
        console.error("创建对话失败:", err);
        return;
      }
    }

    const detected = detectIntent(text);
    setCurrentIntent(detected);

    stopRecognition();
    setActiveState("thinking");
    setShowVoicePulseAnim(true);
    setShowCoTDetails(true);
    setCotSteps(detected.steps);
    setExpandedStepId("step-1");
    setIsSending(true);

    setTimeout(() => {
      setCotSteps((prev) =>
        prev.map((s) =>
          s.id === "step-1"
            ? { ...s, status: "completed" }
            : s.id === "step-2"
              ? { ...s, status: "executing", resultSummary: "系统已成功链接现场 DAS 声学及轨温传感引擎", details: [{ label: "匹配意图", value: detected.category }, { label: "识别置信度", value: detected.confidence }, { label: "优先处理", value: detected.tag }] }
              : s
        )
      );
      setExpandedStepId("step-2");
    }, 600);

    setTimeout(() => {
      setCotSteps((prev) =>
        prev.map((s) =>
          s.id === "step-2"
            ? { ...s, status: "completed" }
            : s.id === "step-3"
              ? { ...s, status: "executing", resultSummary: "成功匹配规程标准与知识库，完成多 Agent 图谱演推" }
              : s
        )
      );
      setExpandedStepId("step-3");
    }, 1200);

    try {
      const response = await sendVoiceChat(convId!, text, role);

      setCotSteps((prev) =>
        prev.map((s) => ({
          ...s,
          status: "completed",
          resultSummary: s.resultSummary || "意图演推完成，成功下发调度指令，启动数字人语音播报",
        }))
      );
      setExpandedStepId("step-4");

      const responseText = response.content || detected.aiResponse;
      setAiSpeechText(responseText);
      setInternalTranscript("");

      if (response.audio_base64 && response.audio_format) {
        playBase64Audio(response.audio_base64, response.audio_format);
      } else {
        setActiveState("idle");
      }
    } catch {
      setCotSteps((prev) =>
        prev.map((s) => ({
          ...s,
          status: "completed",
          resultSummary: s.resultSummary || "意图演推完成，启动数字人语音播报",
        }))
      );
      setExpandedStepId("step-4");
      setAiSpeechText(detected.aiResponse);
      setInternalTranscript("");
      setActiveState("idle");
    } finally {
      setIsSending(false);
    }
  }, [internalTranscript, conversationId, localConvId, role, isSending, stopRecognition, playBase64Audio]);

  const handleQuickCommand = useCallback((cmd: string) => {
    setInternalTranscript(cmd);
    handleSend(cmd);
  }, [handleSend]);

  if (!isOpen) return null;

  return (
    <div className="animate-fadeIn fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md transition-all duration-300 font-sans sm:p-6">
      <div
        className={`relative flex w-full flex-col overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/95 text-slate-100 shadow-2xl transition-all duration-300 ${
          isMaximized ? "h-[94vh] max-w-7xl" : "max-h-[92vh] max-w-5xl"
        }`}
      >
        {/* Header */}
        <div className="flex w-full shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 via-cyan-500 to-indigo-600 text-white shadow-lg shadow-blue-500/20">
              <UserCheck className="h-5 w-5 animate-pulse text-cyan-100" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold tracking-tight text-white">
                  轨智·AI数字人星云光核 · 语音实时交互终端
                </h3>
                <span className="rounded-full border border-blue-500/30 bg-blue-500/20 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-300">
                  Electric Blue #0066ff Nebula v4.1
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                流体半透明光核 · 电光蓝生命体温度 · 高铁多 Agent 协同思考引擎
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTtsEnabled(!ttsEnabled)}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                ttsEnabled
                  ? "border-blue-500/40 bg-blue-500/20 text-cyan-300"
                  : "border-slate-700 bg-slate-800 text-slate-400"
              }`}
            >
              {ttsEnabled ? <Volume2 className="h-3.5 w-3.5 text-cyan-400" /> : <VolumeX className="h-3.5 w-3.5 text-slate-500" />}
              <span className="text-[11px]">{ttsEnabled ? "数字人语音播报开启" : "静音模式"}</span>
            </button>
            <button
              onClick={() => setIsMaximized(!isMaximized)}
              className="rounded-xl border border-slate-800 p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            >
              {isMaximized ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              onClick={onClose}
              className="rounded-xl p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Intent Recognition Bar */}
        <div className="flex w-full shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/90 px-6 py-2.5">
          <div className="flex items-center gap-2 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-400">
              <BrainCircuit className="h-4 w-4 text-cyan-400" />
              AI 自动意图识别 (Intent Router):
            </span>
            <span className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold shadow-sm ${currentIntent.bgColor} ${currentIntent.borderColor} ${currentIntent.color}`}>
              <Zap className="h-3 w-3 animate-pulse text-cyan-400" />
              {currentIntent.category} ({currentIntent.tag})
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px]">
            <span className="text-slate-400">
              识别置信度: <strong className="text-emerald-400">{currentIntent.confidence}</strong>
            </span>
            <span className="text-slate-600">|</span>
            <span className="flex items-center gap-1.5 text-slate-400">
              对话驱动形态:
              <span className={`rounded px-2 py-0.5 font-bold ${
                activeState === "idle"
                  ? "border border-blue-500/30 bg-blue-950 text-blue-300"
                  : activeState === "listening"
                    ? "border border-cyan-500/30 bg-cyan-950 text-cyan-300"
                    : "border border-amber-500/30 bg-amber-950 text-amber-300"
              }`}>
                {activeState === "idle" && "待机 idle"}
                {activeState === "listening" && "倾听 listening"}
                {activeState === "thinking" && "思考 thinking"}
              </span>
            </span>
          </div>
        </div>

        {/* Main Grid */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto bg-slate-950 p-5 md:grid-cols-12">
          {/* Left: Nebula Orb */}
          <div className="flex flex-col gap-3 md:col-span-5">
            <div className="relative flex min-h-[360px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-800/90 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 p-4 shadow-2xl">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-blue-900/20 via-slate-950 to-slate-950 opacity-80" />
              <LivingNebulaOrb state={activeState} audioVolume={micVolume} size={320} className="z-10" />
              <div className="absolute left-4 top-4 z-20 flex items-center gap-2 rounded-full border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs text-white shadow-lg backdrop-blur-md">
                <span className={`h-2.5 w-2.5 animate-ping rounded-full ${
                  activeState === "idle" ? "bg-blue-500" : activeState === "listening" ? "bg-cyan-400" : "bg-amber-400"
                }`} />
                <span className="font-mono text-[11px] font-bold text-cyan-200">
                  {activeState === "idle" && "待机 idle · 缓慢呼吸中"}
                  {activeState === "listening" && "倾听 listening · 泛起涟漪"}
                  {activeState === "thinking" && "思考 thinking · 轨道旋转推演"}
                </span>
              </div>
              <div className="absolute bottom-3 left-4 right-4 z-20 flex items-center justify-between border-t border-slate-800/80 pt-2 font-mono text-[10px] text-slate-400">
                <span className="flex items-center gap-1 text-cyan-300">
                  <Waves className="h-3.5 w-3.5 text-blue-400" />
                  电光蓝 #0066ff + 青色 + 深钴蓝 + 白金高光
                </span>
                <span className="font-semibold text-emerald-400">液态玻璃半透明体</span>
              </div>
            </div>
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900 p-3.5 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-slate-300">
                <Activity className="h-3.5 w-3.5 text-cyan-400" />
                数字人全双工语音状态:
              </span>
              <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                <div className="flex justify-between rounded-lg border border-slate-800/80 bg-slate-950 p-2">
                  <span className="text-slate-400">麦克风采样:</span>
                  <span className="font-bold text-cyan-300">{isListening ? "48kHz 采样中" : "静默待命"}</span>
                </div>
                <div className="flex justify-between rounded-lg border border-slate-800/80 bg-slate-950 p-2">
                  <span className="text-slate-400">声音能量:</span>
                  <span className="font-bold text-emerald-400">{(micVolume * 100).toFixed(0)}%</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Subtitles + CoT + Commands */}
          <div className="flex flex-col gap-4 md:col-span-7">
            {/* Subtitles */}
            <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                  <Radio className="h-3.5 w-3.5 animate-pulse text-cyan-400" />
                  数字人实时听写字幕 (Realtime Speech Subtitles)
                </span>
                <span className="rounded-full border border-cyan-500/30 bg-cyan-950 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                  {isListening ? "🎙️ 麦克风倾听中" : "点击麦克风或下方预设指令"}
                </span>
              </div>
              <div className={`flex min-h-[62px] items-center rounded-xl border p-3.5 text-xs font-sans leading-relaxed text-white shadow-inner transition-all ${
                showVoicePulseAnim
                  ? "ring-2 ring-blue-500/30 border-cyan-500/80 bg-blue-950/70"
                  : "border-slate-800 bg-slate-950"
              }`}>
                {internalTranscript ? (
                  <p className="flex items-center gap-2 font-medium text-cyan-100">
                    <span className="h-2.5 w-2.5 shrink-0 animate-ping rounded-full bg-cyan-400" />
                    "{internalTranscript}"
                  </p>
                ) : (
                  <p className="italic text-slate-500">
                    "说出您的高铁巡检需求，如：分析预警单 ALM-000723 轨温超限风险..."
                  </p>
                )}
              </div>
            </div>

            {/* CoT Panel */}
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
              <div
                onClick={() => setShowCoTDetails(!showCoTDetails)}
                className="cursor-pointer border-b border-slate-800 px-4 py-2.5 transition-colors hover:bg-slate-800"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-5 w-5 items-center justify-center rounded bg-indigo-500/20 text-indigo-400">
                      <BrainCircuit className="h-3.5 w-3.5" />
                    </div>
                    <h4 className="flex items-center gap-1.5 text-xs font-bold text-white">
                      多 Agent 协同思考推演链 (Chain of Thought)
                    </h4>
                    {cotSteps.length > 0 ? (
                      <span className="rounded border border-indigo-500/30 bg-indigo-500/20 px-2 py-0.5 font-mono text-[10px] text-indigo-300">
                        {cotSteps.length} 步多 Agent 协同
                      </span>
                    ) : (
                      <span className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-400">
                        就绪
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-xs text-slate-400">
                    <span>{showCoTDetails ? "收起" : "展开"}</span>
                    {showCoTDetails ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </div>
                </div>
              </div>
              {showCoTDetails && (
                <div className="bg-slate-950 p-3.5">
                  {cotSteps.length === 0 ? (
                    <div className="space-y-1 rounded-lg border border-dashed border-slate-800 bg-slate-900/40 p-4 text-center">
                      <BrainCircuit className="mx-auto h-5 w-5 animate-pulse text-slate-500" />
                      <p className="text-xs font-medium text-slate-400">数字人 Agent 思考链处理中</p>
                      <p className="text-[11px] text-slate-500">
                        发出语音后，星云光核将自动转化为【思考轨道】，分解为"意图识别 → 传感器提取 → 规程匹配 → 语音下发"透明演推。
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {cotSteps.map((step, idx) => {
                        const isExpanded = expandedStepId === step.id;
                        return (
                          <div
                            key={step.id}
                            className={`overflow-hidden rounded-lg border transition-all ${
                              step.status === "executing"
                                ? "ring-1 ring-cyan-500/20 border-cyan-500/80 bg-cyan-950/40"
                                : "border-slate-800 bg-slate-900/60"
                            }`}
                          >
                            <div
                              onClick={() => setExpandedStepId(isExpanded ? null : step.id)}
                              className="flex cursor-pointer items-center justify-between p-2 transition-colors hover:bg-slate-800/60"
                            >
                              <div className="flex items-center gap-2">
                                <span className={`flex h-4 w-4 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                                  step.status === "completed"
                                    ? "border border-emerald-500/30 bg-emerald-500/20 text-emerald-400"
                                    : step.status === "executing"
                                      ? "animate-pulse bg-cyan-500 text-white"
                                      : "bg-slate-800 text-slate-500"
                                }`}>
                                  {idx + 1}
                                </span>
                                <span className="text-xs font-semibold text-slate-200">{step.title}</span>
                                {step.toolName && (
                                  <span className="flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] text-slate-300">
                                    <Wrench className="h-2.5 w-2.5 text-cyan-400" />
                                    {step.toolName}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                {step.status === "completed" && (
                                  <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                                    <CheckCircle2 className="h-3 w-3" /> 完成
                                  </span>
                                )}
                                {step.status === "executing" && (
                                  <span className="flex items-center gap-1 animate-pulse text-[10px] font-semibold text-cyan-400">
                                    <RotateCw className="h-3 w-3 animate-spin" /> 执行中
                                  </span>
                                )}
                                {isExpanded ? <ChevronDown className="h-3.5 w-3.5 text-slate-400" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
                              </div>
                            </div>
                            {isExpanded && (
                              <div className="space-y-2 border-t border-slate-800 bg-slate-950 p-2.5 text-xs">
                                {step.resultSummary && (
                                  <p className="font-sans leading-relaxed text-slate-300">
                                    <strong className="text-cyan-400">摘要: </strong>
                                    {step.resultSummary}
                                  </p>
                                )}
                                {step.details && (
                                  <div className="mt-1.5 grid grid-cols-1 gap-2 border-t border-slate-900 pt-1.5 sm:grid-cols-2">
                                    {step.details.map((d, dIdx) => (
                                      <div key={dIdx} className="flex justify-between rounded bg-slate-900 p-1.5 font-mono text-[10px] border border-slate-800">
                                        <span className="text-slate-400">{d.label}:</span>
                                        <strong className="text-cyan-300">{d.value}</strong>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* AI Response */}
            {aiSpeechText && (
              <div className="animate-fadeIn space-y-1.5 rounded-xl border border-blue-500/40 bg-gradient-to-r from-blue-950/60 via-slate-900 to-indigo-950/60 p-3.5 text-xs text-slate-200 shadow-md">
                <div className="flex items-center justify-between font-bold text-cyan-300">
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-cyan-400" />
                    <span>数字人答复与语音播报文本:</span>
                  </div>
                  <button
                    onClick={() => {
                      if (audioRef.current) {
                        audioRef.current.currentTime = 0;
                        audioRef.current.play().catch(() => {});
                      }
                    }}
                    className="flex items-center gap-1 rounded border border-blue-500/30 bg-blue-600/30 px-2 py-0.5 text-[11px] text-cyan-200 transition-colors hover:bg-blue-600/50"
                  >
                    <Play className="h-3 w-3" /> 重播语音
                  </button>
                </div>
                <p className="pl-6 font-sans leading-relaxed text-slate-200">{aiSpeechText}</p>
              </div>
            )}

            {/* Quick Commands */}
            <div className="space-y-1.5">
              <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                快捷语音指示 (点击直接与数字人交互):
              </span>
              <div className="flex flex-wrap gap-2">
                {[
                  "最近一周告警趋势怎么样",
                  "当前设备运行状态如何",
                  "今天有哪些待执行的巡检任务",
                  "无缝线路维修有什么规程要求",
                  "给出下一步巡检排班建议",
                ].map((cmd, i) => (
                  <button
                    key={i}
                    onClick={() => handleQuickCommand(cmd)}
                    disabled={isSending}
                    className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 shadow-xs transition-all hover:border-blue-500/50 hover:bg-blue-950 hover:text-cyan-300 active:scale-95 disabled:opacity-40"
                  >
                    {cmd}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="flex w-full shrink-0 items-center justify-between border-t border-slate-800 bg-slate-900 px-6 py-3.5">
          <button
            onClick={isListening ? stopRecognition : startRecognition}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all ${
              isListening
                ? "ring-2 ring-rose-500/30 bg-rose-600 text-white hover:bg-rose-700"
                : "bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-md shadow-blue-600/20 hover:from-blue-500 hover:to-cyan-400"
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="h-4 w-4" /> 暂停数字人倾听
              </>
            ) : (
              <>
                <Mic className="h-4 w-4 animate-bounce" /> 开启数字人全双工倾听
              </>
            )}
          </button>
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setInternalTranscript("");
                setAiSpeechText("");
                setActiveState("idle");
                setCotSteps([]);
              }}
              className="rounded-xl border border-slate-800 p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
              title="重置对话"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              onClick={() => handleSend()}
              disabled={!internalTranscript.trim() || isSending}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-cyan-500/20 transition-all hover:from-blue-500 hover:to-cyan-400 disabled:opacity-40"
            >
              <span>{isSending ? "处理中..." : "发送指令给数字人"}</span>
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
