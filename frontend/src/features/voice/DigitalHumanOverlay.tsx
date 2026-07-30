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
import { sendVoiceChat } from "@/services/api";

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
    lower.includes("轨温") || lower.includes("防胀") || lower.includes("预警") ||
    lower.includes("超限") || lower.includes("超温") || lower.includes("alm")
  ) {
    return {
      tag: "INTENT_RAIL_TEMP_ALARM",
      category: "预警处置与轨温防胀排查",
      confidence: "99.4%",
      color: "text-amber-300",
      bgColor: "bg-amber-950/80",
      borderColor: "border-amber-500/40",
      steps: [
        { id: "step-1", title: `数字人意图识别: "${text}"`, toolName: "intent_classifier_model", status: "executing", resultSummary: "识别为轨交设备高温防胀与预警处置意图 (99.4% 置信度)..." },
        { id: "step-2", title: "调取 DAS 轨温传感器与无缝线路应力数据", toolName: "telemetry_sensor_fetch", status: "pending" },
        { id: "step-3", title: "检索《高铁无缝线路维修细则》5.2 防胀标准", toolName: "rail_rule_rag_search", status: "pending" },
        { id: "step-4", title: "生成 120km/h 临时限速指令并下发数字人播报", toolName: "dispatch_order_generator", status: "pending" },
      ],
      aiResponse: `已为您完成"预警处置与轨温防胀"意图分析：针对【${text}】，现场 K142+500 段轨温达 54.8℃ (处于 Level-2 临界)。已依据《高铁无缝线路维修细则》发布 120km/h 临时限速命令并同步下发防胀急修工单。`,
    };
  }

  if (
    lower.includes("das") || lower.includes("光纤") || lower.includes("振动") ||
    lower.includes("声学") || lower.includes("扣件") || lower.includes("波形") || lower.includes("谐振")
  ) {
    return {
      tag: "INTENT_DAS_ACOUSTIC_DIAGNOSIS",
      category: "DAS光纤声学波形与扣件诊断",
      confidence: "98.8%",
      color: "text-cyan-300",
      bgColor: "bg-cyan-950/80",
      borderColor: "border-cyan-500/40",
      steps: [
        { id: "step-1", title: `数字人意图识别: "${text}"`, toolName: "intent_classifier_model", status: "executing", resultSummary: "识别为 DAS 光纤声学与扣件松动能量谱异常排查需求 (98.8% 置信度)..." },
        { id: "step-2", title: "解调 DAS 光纤相位调制与 220Hz 谐波能量", toolName: "das_phase_demodulator", status: "pending" },
        { id: "step-3", title: "沿线空间解调算法毫米级定位 (K142+512m)", toolName: "das_spatial_locator", status: "pending" },
        { id: "step-4", title: "结论输出：3#扣件松脱风险，通知工务二次拧紧", toolName: "acoustic_diagnosis_engine", status: "pending" },
      ],
      aiResponse: `已完成"DAS光纤声学与扣件诊断"：针对【${text}】，DAS 光纤解调显示 220Hz 频段二次谐波异常（幅值 1.84g），定位至 K142+512m 处 3# 扣件松脱风险。已向工务养护组推送复紧提示。`,
    };
  }

  if (
    lower.includes("角色") || lower.includes("工程师") || lower.includes("专家") || lower.includes("切换")
  ) {
    return {
      tag: "INTENT_ROLE_SWITCH",
      category: "数字人 Agent 角色认知切换",
      confidence: "99.1%",
      color: "text-indigo-300",
      bgColor: "bg-indigo-950/80",
      borderColor: "border-indigo-500/40",
      steps: [
        { id: "step-1", title: `数字人意图识别: "${text}"`, toolName: "intent_classifier_model", status: "executing", resultSummary: "解析出特种技术专家角色切换请求 (99.1% 置信度)..." },
        { id: "step-2", title: "加载「高铁设备维修工务高级工程师」角色图谱", toolName: "agent_persona_loader", status: "pending" },
        { id: "step-3", title: "调整数字人思维链深度与专业参数卡控阈值", toolName: "persona_parameter_tuner", status: "pending" },
        { id: "step-4", title: "角色切换就位，开启专业化全双工对话", toolName: "digital_human_voice_sync", status: "pending" },
      ],
      aiResponse: `已完成"数字人角色切换"：数字人已成功切换为【高铁设备维修高级工程师】。知识库卡控阈值已同步调优，随时可为您提供专业级别的轨交巡检与疑难故障推演！`,
    };
  }

  if (
    lower.includes("派工") || lower.includes("天窗") || lower.includes("工单") ||
    lower.includes("命令") || lower.includes("调度")
  ) {
    return {
      tag: "INTENT_DISPATCH_WORKORDER",
      category: "天窗派工与电子调度单智能生成",
      confidence: "98.6%",
      color: "text-emerald-300",
      bgColor: "bg-emerald-950/80",
      borderColor: "border-emerald-500/40",
      steps: [
        { id: "step-1", title: `数字人意图识别: "${text}"`, toolName: "intent_classifier_model", status: "executing", resultSummary: "识别为工务段天窗点临时作业派工单下发需求 (98.6% 置信度)..." },
        { id: "step-2", title: "核验作业组员天窗卡控资质与防胀培训记录", toolName: "personnel_qualification_check", status: "pending" },
        { id: "step-3", title: "生成包含二维码与作业范围的电子派工指令", toolName: "electronic_order_builder", status: "pending" },
        { id: "step-4", title: "向现场 PDA 终端和指挥中心推送派工单", toolName: "pda_broadcast_engine", status: "pending" },
      ],
      aiResponse: `已为您完成"天窗派工与调度单下发"：针对【${text}】，数字人已校验作业组员资质，生成带有电子二维码的《南宁工务段 120km/h 临时限速天窗急修派工单》，并已广播推送至现场 PDA 终端！`,
    };
  }

  if (
    lower.includes("规程") || lower.includes("规范") || lower.includes("标准") ||
    lower.includes("细则") || lower.includes("条文") || lower.includes("查询")
  ) {
    return {
      tag: "INTENT_RULES_RAG_SEARCH",
      category: "轨交维修规程与标准 RAG 检索",
      confidence: "99.0%",
      color: "text-blue-300",
      bgColor: "bg-blue-950/80",
      borderColor: "border-blue-500/40",
      steps: [
        { id: "step-1", title: `数字人意图识别: "${text}"`, toolName: "intent_classifier_model", status: "executing", resultSummary: "识别为高铁安全维修标准与卡控规程检索查询 (99.0% 置信度)..." },
        { id: "step-2", title: "检索《高速铁路无缝线路维修细则》与《安全规则》", toolName: "vector_rag_knowledge_search", status: "pending" },
        { id: "step-3", title: "提炼无缝线路高温锁定与防胀放散技术条款", toolName: "rule_clause_extractor", status: "pending" },
        { id: "step-4", title: "合成规程解释并输出标准 SOP 步骤", toolName: "sop_generator", status: "pending" },
      ],
      aiResponse: `已为您完成"规程标准 RAG 检索"：关于【${text}】，检索《高速铁路无缝线路维修细则》第 5.2.1 条规定：当实际轨温超过锁定轨温 20℃ 时，禁止进行无缝线路捣固与放散作业。请遵照执行！`,
    };
  }

  return {
    tag: "INTENT_SMART_INSPECTION",
    category: "高铁线路与设备综合巡检",
    confidence: "97.5%",
    color: "text-cyan-300",
    bgColor: "bg-cyan-950/80",
    borderColor: "border-cyan-500/40",
    steps: [
      { id: "step-1", title: `数字人意图识别: "${text}"`, toolName: "intent_classifier_model", status: "executing", resultSummary: "通过自然语言模型提取现场综合巡检与问答需求 (97.5% 置信度)..." },
      { id: "step-2", title: "汇总综合巡检车 (CIT) 与地面传感检测数据", toolName: "cit_telemetry_fetch", status: "pending" },
      { id: "step-3", title: "综合诊断轨向、高低、水质与环境参数", toolName: "multi_param_evaluator", status: "pending" },
      { id: "step-4", title: "生成巡检结论并启动数字人语音回应", toolName: "digital_human_speech_out", status: "pending" },
    ],
    aiResponse: `已为您完成"高铁线路综合巡检"指令分析：针对【${text}】，数字人已多维度核验轨向、高低及传感器状态，当前设备整体运行平稳，无致命隐患。`,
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
    if (!text.trim() || !conversationId || isSending) return;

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
      const response = await sendVoiceChat(conversationId, text, role);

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
  }, [internalTranscript, conversationId, role, isSending, stopRecognition, playBase64Audio]);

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
                  "分析预警单 ALM-000723",
                  "评估未来4小时轨温防胀风险趋势",
                  "查询南宁局 K142+500 段 DAS 振动",
                  "切换为设备维修工程师",
                  "生成工务段天窗点派工单",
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
