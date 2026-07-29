import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceState } from "@/types/railway";

interface UseVoiceOptions {
  onResult?: (text: string) => void;
  lang?: string;
}

interface UseVoiceReturn {
  state: VoiceState;
  transcript: string;
  interimTranscript: string;
  isSupported: boolean;
  startListening: () => void;
  stopListening: () => void;
  reset: () => void;
}

interface SpeechRecognitionEvent {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  }
}

function getSpeechRecognition(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function useVoice(options: UseVoiceOptions = {}): UseVoiceReturn {
  const { onResult, lang = "zh-CN" } = options;
  const [state, setState] = useState<VoiceState>("idle");
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const onResultRef = useRef(onResult);
  const transcriptRef = useRef("");

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  const SpeechRecognition = getSpeechRecognition();
  const isSupported = !!SpeechRecognition;

  useEffect(() => {
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = lang;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let final = "";
      let interim = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          final += result[0].transcript;
        } else {
          interim += result[0].transcript;
        }
      }

      if (final) {
        setTranscript(final);
      }
      setInterimTranscript(interim);
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      console.warn("Speech recognition error:", event.error);
      setState("idle");
    };

    recognition.onend = () => {
      setState((prev) => {
        if (prev === "listening") {
          const text = transcriptRef.current.trim();
          if (text && onResultRef.current) {
            onResultRef.current(text);
          }
          return "idle";
        }
        return prev;
      });
    };

    recognitionRef.current = recognition;

    return () => {
      recognition.abort();
    };
  }, [SpeechRecognition, lang]);

  const startListening = useCallback(() => {
    if (!recognitionRef.current) return;
    let started = false;
    setState((prev) => {
      if (prev !== "idle") return prev;
      started = true;
      return "listening";
    });
    if (!started) return;
    setTranscript("");
    setInterimTranscript("");
    transcriptRef.current = "";
    try {
      recognitionRef.current.start();
    } catch {
      setState("idle");
    }
  }, []);

  const stopListening = useCallback(() => {
    setState((prev) => {
      if (prev !== "listening") return prev;
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore; onend will still fire in most browsers
      }
      return prev;
    });
  }, []);

  const reset = useCallback(() => {
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }
    setTranscript("");
    setInterimTranscript("");
    transcriptRef.current = "";
    setState("idle");
  }, []);

  return {
    state,
    transcript,
    interimTranscript,
    isSupported,
    startListening,
    stopListening,
    reset,
  };
}
