"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Keyboard,
  Mic,
  MicOff,
  PhoneCall,
  RotateCcw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  Waves,
  X,
} from "lucide-react";
import liveZonesRaw from "@/data/liveZones.json";
import {
  NOISY_TRANSCRIPTS,
  PRESET_WORKERS,
  SAMPLE_QUERIES,
} from "@/data/workers";
import { DemoPanel } from "@/components/DemoPanel";
import { ParametricStatusCard } from "@/components/ParametricStatusCard";
import {
  getLocaleForLang,
  getNativeLabel,
  getUiStrings,
  LANGUAGES,
} from "@/lib/i18n";
import { runLocalNlu, stripWakeWord } from "@/lib/nluEngine";
import { resolveConversationTurn } from "@/lib/parametricEngine";
import {
  isSpeechRecognitionSupported,
  speakUtterance,
  startSpeechRecognition,
  stopSpeaking,
  type SpeechRecognitionLike,
} from "@/lib/speech";
import type {
  ClaimRecord,
  IntentType,
  LanguageCode,
  LiveZonesData,
  NluResult,
  PendingAction,
  TurnMessage,
  WorkerProfile,
  ZoneCondition,
} from "@/types/kavach";

const initialZonesData = liveZonesRaw as LiveZonesData;

const LANG_STORAGE_KEY = "kavachgo_selected_language";

function cloneZones(): ZoneCondition[] {
  return initialZonesData.zones.map((z) => ({ ...z }));
}

export function KavachGoApp() {
  const [language, setLanguage] = useState<LanguageCode>("en");
  const [autoSwitchedNotice, setAutoSwitchedNotice] = useState<string | null>(
    null
  );
  const [zones, setZones] = useState<ZoneCondition[]>(() => cloneZones());
  const [worker, setWorker] = useState<WorkerProfile>(PRESET_WORKERS[0]);
  const [selectedDemoZoneId, setSelectedDemoZoneId] = useState<string>(
    PRESET_WORKERS[0].zoneId
  );
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null
  );

  // Voice & UI states
  const [isListening, setIsListening] = useState(false);
  const [wakeMode, setWakeMode] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [slowSpeech, setSlowSpeech] = useState(false);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [consecutiveFailures, setConsecutiveFailures] = useState(0);
  const [likelyIntents, setLikelyIntents] = useState<IntentType[]>([
    "check_eligibility",
    "buy_plan",
    "track_claim",
  ]);
  const [simulateNoise, setSimulateNoise] = useState(false);
  const [callbackScheduled, setCallbackScheduled] = useState<string | null>(
    null
  );
  const [speechSupported, setSpeechSupported] = useState(true);
  const [micStatusNote, setMicStatusNote] = useState<string | null>(null);
  const [showMobileDemo, setShowMobileDemo] = useState(false);
  const [customApiKey, setCustomApiKey] = useState("");
  const [lastNlu, setLastNlu] = useState<NluResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const [messages, setMessages] = useState<TurnMessage[]>([
    {
      id: "welcome",
      role: "kavach",
      text: getUiStrings("en").welcomeReply,
      language: "en",
      timestamp: "now",
    },
  ]);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const noiseIndexRef = useRef(0);
  const claimTimersRef = useRef<number[]>([]);

  // Restore persisted language choice on mount & detect Web Speech support
  useEffect(() => {
    setSpeechSupported(isSpeechRecognitionSupported());
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (
        saved === "hi" ||
        saved === "en" ||
        saved === "ta" ||
        saved === "kn" ||
        saved === "mr"
      ) {
        setLanguage(saved);
        setMessages([
          {
            id: "welcome",
            role: "kavach",
            text: getUiStrings(saved).welcomeReply,
            language: saved,
            timestamp: "now",
          },
        ]);
      }
    } catch {
      // ignore storage errors
    }
    return () => {
      stopSpeaking();
      recognitionRef.current?.abort();
      wakeRecognitionRef.current?.abort();
      claimTimersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const copy = useMemo(() => getUiStrings(language), [language]);

  const activeZone = useMemo(() => {
    return (
      zones.find((z) => z.id === selectedDemoZoneId) ??
      zones.find((z) => z.id === worker.zoneId) ??
      zones[0]
    );
  }, [zones, selectedDemoZoneId, worker.zoneId]);

  const lastKavachReply = useMemo(() => {
    const rev = [...messages].reverse().find((m) => m.role === "kavach");
    return rev?.text ?? copy.welcomeReply;
  }, [messages, copy.welcomeReply]);

  const speakReply = useCallback(
    (text: string, langCode: LanguageCode) => {
      speakUtterance({
        text,
        locale: getLocaleForLang(langCode),
        slow: slowSpeech,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    },
    [slowSpeech]
  );

  const handleLanguagePick = (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    setAutoSwitchedNotice(null);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, nextLang);
    } catch {
      // ignore
    }
    const nextCopy = getUiStrings(nextLang);
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === "welcome") {
        return [{ ...prev[0], text: nextCopy.welcomeReply, language: nextLang }];
      }
      return prev;
    });
  };

  const advanceClaimStages = useCallback((claimId: string) => {
    const t1 = window.setTimeout(() => {
      setClaims((prev) =>
        prev.map((c) => (c.id === claimId ? { ...c, stage: "Verified" } : c))
      );
    }, 650);
    const t2 = window.setTimeout(() => {
      setClaims((prev) =>
        prev.map((c) => (c.id === claimId ? { ...c, stage: "Paid" } : c))
      );
    }, 1500);
    claimTimersRef.current.push(t1, t2);
  }, []);

  const applyTurnOutcome = useCallback(
    (
      rawText: string,
      nlu: NluResult,
      overridePendingAction?: PendingAction | null
    ) => {
      setLastNlu(nlu);
      setLiveTranscript(rawText);
      setConfidence(nlu.confidence);

      // Follow the worker if they switched languages mid-conversation
      if (nlu.dominantLanguage !== language && nlu.confidence >= 0.45) {
        setLanguage(nlu.dominantLanguage);
        setAutoSwitchedNotice(
          `Followed switch → ${getNativeLabel(nlu.dominantLanguage)}`
        );
      }

      const activePending =
        overridePendingAction !== undefined
          ? overridePendingAction
          : pendingAction;

      const resolution = resolveConversationTurn({
        nlu,
        worker,
        zones,
        pendingAction: activePending,
        claims,
        consecutiveFailures,
      });

      if (resolution.isLowConfidenceFailure) {
        setConsecutiveFailures((c) => c + 1);
      } else {
        setConsecutiveFailures(0);
      }

      setLikelyIntents(resolution.likelyIntents);
      setPendingAction(resolution.pendingAction);
      setSelectedDemoZoneId(resolution.activeZone.id);

      if (resolution.createdClaim) {
        const created = resolution.createdClaim;
        setClaims((prev) => [created, ...prev]);
        advanceClaimStages(created.id);
      }

      if (resolution.activatedPolicy) {
        setWorker((prev) => ({
          ...prev,
          hasActivePolicy: true,
          policyValidUntil: "Sun, 6 Dec",
        }));
      }

      const timeLabel = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });

      setMessages((prev) => [
        ...prev.slice(-6),
        {
          id: `w-${Date.now()}`,
          role: "worker",
          text: rawText || "(inaudible)",
          normalizedText:
            nlu.normalizedTranscript &&
            nlu.normalizedTranscript.toLowerCase() !== rawText.toLowerCase()
              ? nlu.normalizedTranscript
              : undefined,
          language: nlu.dominantLanguage,
          intent: nlu.intent,
          confidence: nlu.confidence,
          timestamp: timeLabel,
        },
        {
          id: `k-${Date.now() + 1}`,
          role: "kavach",
          text: resolution.replyText,
          language: resolution.language,
          timestamp: timeLabel,
        },
      ]);

      setIsProcessing(false);
      speakReply(resolution.replyText, resolution.language);
    },
    [
      language,
      pendingAction,
      worker,
      zones,
      claims,
      consecutiveFailures,
      advanceClaimStages,
      speakReply,
    ]
  );

  const processUtterance = useCallback(
    async (rawText: string, speechConfidence = 0.92) => {
      setIsProcessing(true);
      setCallbackScheduled(null);
      setMicStatusNote(null);
      setLiveTranscript(rawText);
      setConfidence(speechConfidence);

      let nlu: NluResult;
      try {
        const res = await fetch("/api/nlu", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: rawText,
            confidence: speechConfidence,
            currentLanguage: language,
            pendingAction,
            zones,
            customApiKey: customApiKey.trim() || undefined,
          }),
        });
        if (!res.ok) throw new Error("NLU API error");
        nlu = (await res.json()) as NluResult;
      } catch {
        nlu = runLocalNlu({
          transcript: rawText,
          confidence: speechConfidence,
          currentLanguage: language,
          pendingAction,
          zones,
        });
      }

      applyTurnOutcome(rawText, nlu);
    },
    [language, pendingAction, zones, customApiKey, applyTurnOutcome]
  );

  const triggerNoisyUtterance = useCallback(() => {
    const sample =
      NOISY_TRANSCRIPTS[noiseIndexRef.current % NOISY_TRANSCRIPTS.length];
    noiseIndexRef.current += 1;
    setIsListening(true);
    setLiveTranscript(sample.text);
    window.setTimeout(() => {
      setIsListening(false);
      void processUtterance(sample.text, sample.confidence);
    }, 650);
  }, [processUtterance]);

  const handleMicTap = () => {
    stopSpeaking();

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    if (simulateNoise) {
      triggerNoisyUtterance();
      return;
    }

    if (!isSpeechRecognitionSupported()) {
      setSpeechSupported(false);
      setShowTextFallback(true);
      setMicStatusNote(
        "Live browser mic recognition is unavailable here. Use Type or sample voice queries below."
      );
      return;
    }

    // Pause passive wake listener while actively recording
    wakeRecognitionRef.current?.abort();
    setLiveTranscript("");
    setMicStatusNote(null);
    setIsListening(true);

    let capturedFinal = false;

    const rec = startSpeechRecognition({
      locale: getLocaleForLang(language),
      continuous: false,
      onInterim: (interim) => {
        setLiveTranscript(interim);
      },
      onFinal: (finalText, conf) => {
        capturedFinal = true;
        setIsListening(false);
        void processUtterance(finalText, conf);
      },
      onError: (errCode) => {
        setIsListening(false);
        if (errCode === "not-allowed" || errCode === "service-not-allowed") {
          setShowTextFallback(true);
          setMicStatusNote(
            "Mic permission blocked. Allow microphone or type below."
          );
        } else if (errCode === "no-speech") {
          void processUtterance("", 0.2);
        } else {
          setShowTextFallback(true);
          setMicStatusNote(`Speech check (${errCode}). You can also type below.`);
        }
      },
      onEnd: () => {
        setIsListening(false);
        if (!capturedFinal) {
          // If stopped without final result and no error fired, don't duplicate
        }
      },
    });

    recognitionRef.current = rec;
  };

  // Optional continuous "Hey Kavach" wake-word listener
  useEffect(() => {
    if (!wakeMode || isListening || !isSpeechRecognitionSupported()) {
      wakeRecognitionRef.current?.abort();
      wakeRecognitionRef.current = null;
      return;
    }

    const rec = startSpeechRecognition({
      locale: getLocaleForLang(language),
      continuous: true,
      onInterim: (txt) => {
        if (/hey\s+kavach|हे\s*कवच|ஹே\s*கவசம்|ಹೇ\s*ಕವಚ್/i.test(txt)) {
          setLiveTranscript(txt);
        }
      },
      onFinal: (txt, conf) => {
        const hasWake =
          /hey\s+kavach|ok\s+kavach|हे\s*कवच|ஹே\s*கவசம்|ಹೇ\s*ಕವಚ್/i.test(
            txt
          );
        if (!hasWake) return;
        const remainder = stripWakeWord(txt);
        if (remainder.length >= 3) {
          void processUtterance(remainder, conf);
        } else {
          rec?.stop();
          handleMicTap();
        }
      },
      onError: () => {
        setWakeMode(false);
      },
      onEnd: () => {
        // stopped
      },
    });

    wakeRecognitionRef.current = rec;
    return () => {
      rec?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wakeMode, isListening, language]);

  const handleClarifyTap = (opt: {
    label: string;
    cityId: string;
    zoneId?: string;
  }) => {
    const resolvedZone =
      zones.find((z) => z.id === opt.zoneId) ??
      zones.find((z) => z.cityId === opt.cityId);
    const prevIntent =
      pendingAction?.type === "clarify_entity"
        ? pendingAction.originalIntent
        : "check_eligibility";
    const prevDisruption =
      pendingAction?.type === "clarify_entity"
        ? pendingAction.disruptionType
        : null;

    if (resolvedZone) {
      const syntheticNlu: NluResult = {
        rawTranscript: opt.label,
        normalizedTranscript: `${prevIntent} in ${opt.label}`,
        dominantLanguage: language,
        intent: prevIntent,
        entities: {
          cityId: resolvedZone.cityId,
          cityName: resolvedZone.cityName,
          zoneId: resolvedZone.id,
          zoneName: resolvedZone.name,
          date: "today",
          disruptionType: prevDisruption,
          platform: worker.platform,
          ambiguousLabel: null,
          clarificationOptions: [],
        },
        confidence: 0.99,
        engine: "local-multilingual-nlu",
        likelyIntents: ["check_eligibility", "track_claim", "explain_coverage"],
      };
      applyTurnOutcome(opt.label, syntheticNlu, null);
      return;
    }

    setPendingAction(null);
    void processUtterance(opt.label, 0.98);
  };

  const handleQuickIntentTap = (intent: IntentType) => {
    const localizedLabel = copy.intentChips[intent];
    const syntheticNlu: NluResult = {
      rawTranscript: localizedLabel,
      normalizedTranscript: localizedLabel,
      dominantLanguage: language,
      intent,
      entities: {
        cityId: null,
        cityName: null,
        zoneId: null,
        zoneName: null,
        date: "today",
        disruptionType: intent === "report_disruption" ? "rain" : null,
        platform: worker.platform,
        ambiguousLabel: null,
        clarificationOptions: [],
      },
      confidence: 0.99,
      engine: "local-multilingual-nlu",
      likelyIntents: ["check_eligibility", "track_claim", "buy_plan"],
    };
    applyTurnOutcome(localizedLabel, syntheticNlu);
  };

  const handleRequestCallback = () => {
    const msg = copy.callbackConfirmed(worker.phoneMasked);
    setCallbackScheduled(msg);
    setConsecutiveFailures(0);
    setMessages((prev) => [
      ...prev.slice(-6),
      {
        id: `k-cb-${Date.now()}`,
        role: "kavach",
        text: msg,
        language,
        timestamp: "now",
      },
    ]);
    speakReply(msg, language);
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = textInput.trim();
    if (!q) return;
    setTextInput("");
    void processUtterance(q, 0.98);
  };

  const handleWorkerSwitch = (nextWorker: WorkerProfile) => {
    setWorker(nextWorker);
    setSelectedDemoZoneId(nextWorker.zoneId);
    setPendingAction(null);
    setConsecutiveFailures(0);
    handleLanguagePick(nextWorker.defaultLanguage);
  };

  const confidenceBadge = (() => {
    if (confidence === null) return null;
    const pct = Math.round(confidence * 100);
    if (confidence >= 0.72) {
      return {
        label: `Confidence ${pct}% High`,
        cls: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
      };
    }
    if (confidence >= 0.45) {
      return {
        label: `Confidence ${pct}% Medium`,
        cls: "bg-amber-500/20 text-amber-300 border-amber-500/40",
      };
    }
    return {
      label: `Confidence ${pct}% Low — Noise`,
      cls: "bg-rose-500/20 text-rose-300 border-rose-500/40",
    };
  })();

  const recentWorkerTurn = [...messages]
    .reverse()
    .find((m) => m.role === "worker");

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-2 py-2 sm:px-4 sm:py-5 lg:grid lg:grid-cols-[420px_1fr] lg:items-start">
        {/* PRIMARY MOBILE-FIRST ONE-HANDED PHONE VIEWPORT */}
        <main className="mx-auto flex min-h-[calc(100dvh-1rem)] w-full max-w-[420px] flex-col justify-between overflow-hidden rounded-[28px] border border-slate-800 bg-[#0B1220] shadow-2xl lg:min-h-[820px] lg:max-h-[92dvh]">
          {/* TOP HEADER + LANGUAGE PICKER */}
          <header className="border-b border-slate-800/90 bg-slate-900/95 px-4 pt-3.5 pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-950 shadow">
                  <ShieldCheck className="h-5 w-5 stroke-[2.5]" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h1 className="text-base font-extrabold tracking-tight text-white">
                      KavachGo
                    </h1>
                    <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                      {worker.platform}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-400">
                    {activeZone.name}, {activeZone.cityName}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowMobileDemo(true)}
                  className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-amber-300 lg:hidden"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Demo
                </button>
                <span
                  className={`hidden rounded-full px-2.5 py-1 text-[11px] font-bold sm:inline-flex ${
                    worker.hasActivePolicy
                      ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                      : "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
                  }`}
                >
                  {worker.hasActivePolicy ? "₹29/wk Cover" : "No Plan"}
                </span>
              </div>
            </div>

            {/* Native-Script Language Picker */}
            <nav
              aria-label="Language Selector"
              className="mt-3 grid grid-cols-5 gap-1.5"
            >
              {LANGUAGES.map((langOpt) => {
                const active = language === langOpt.code;
                return (
                  <button
                    key={langOpt.code}
                    type="button"
                    onClick={() => handleLanguagePick(langOpt.code)}
                    className={`min-h-11 rounded-xl px-1 py-1.5 text-center text-xs font-bold transition ${
                      active
                        ? "bg-amber-400 text-slate-950 shadow-sm ring-2 ring-amber-200"
                        : "bg-slate-800/90 text-slate-200 hover:bg-slate-700"
                    }`}
                  >
                    {langOpt.nativeLabel}
                  </button>
                );
              })}
            </nav>

            {autoSwitchedNotice && (
              <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
                <Sparkles className="h-3 w-3" />
                {autoSwitchedNotice}
              </p>
            )}
          </header>

          {/* MIDDLE SCROLLABLE RESPONSE + STATUS AREA */}
          <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
            {/* Confidence + Wake Word Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {confidenceBadge ? (
                  <span
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${confidenceBadge.cls}`}
                  >
                    {confidenceBadge.label}
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-800/90 px-2.5 py-1 text-[11px] font-semibold text-slate-300">
                    Voice Ready • {getLocaleForLang(language)}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setWakeMode((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                  wakeMode
                    ? "bg-emerald-500 text-slate-950"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                <Waves className="h-3 w-3" />
                &ldquo;Hey Kavach&rdquo; {wakeMode ? "ON" : "OFF"}
              </button>
            </div>

            {/* Live Transcript Bubble */}
            {(isListening || liveTranscript) && (
              <div className="rounded-2xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                  <span>
                    {isListening ? "Live transcript..." : "You said:"}
                  </span>
                  {isProcessing && (
                    <span className="text-amber-300">Checking rules...</span>
                  )}
                </div>
                <p className="mt-1 text-base font-semibold text-white">
                  &ldquo;{liveTranscript || "..."}&rdquo;
                </p>
                {recentWorkerTurn?.normalizedText && !isListening && (
                  <p className="mt-1 text-xs text-sky-300">
                    Understood: {recentWorkerTurn.normalizedText}
                  </p>
                )}
              </div>
            )}

            {/* High-Contrast Mirrored Voice Reply (Large Text) */}
            <div
              aria-live="polite"
              className={`rounded-2xl border-2 p-4 shadow-md transition ${
                isSpeaking
                  ? "border-amber-400 bg-white text-slate-950"
                  : "border-slate-200 bg-white text-slate-950"
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-slate-600 uppercase">
                  <Volume2
                    className={`h-4 w-4 ${
                      isSpeaking
                        ? "animate-pulse text-amber-600"
                        : "text-emerald-700"
                    }`}
                  />
                  KavachGo Reply
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                  {getNativeLabel(language)}
                </span>
              </div>
              <p className="text-lg font-extrabold leading-snug text-slate-950 sm:text-xl">
                {lastKavachReply}
              </p>
            </div>

            {/* Money Confirmation Card (Requires Explicit Spoken or Tapped Confirm with Amount) */}
            {pendingAction?.type === "confirm_payout" && (
              <div className="rounded-2xl border-2 border-amber-400 bg-amber-500/15 p-3.5">
                <p className="text-xs font-bold tracking-wider text-amber-300 uppercase">
                  Confirm UPI Payout
                </p>
                <p className="mt-1 text-base font-bold text-white">
                  {pendingAction.zoneName} • {pendingAction.triggerLabel} →{" "}
                  <span className="text-emerald-300">
                    ₹{pendingAction.amountInr}
                  </span>
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void processUtterance("yes", 0.99)}
                    className="flex min-h-13 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-3 text-sm font-extrabold text-slate-950 shadow hover:bg-emerald-400 active:scale-[0.99]"
                  >
                    <Check className="h-5 w-5 stroke-[2.5]" />
                    Yes, ₹{pendingAction.amountInr}
                  </button>
                  <button
                    type="button"
                    onClick={() => void processUtterance("no", 0.99)}
                    className="flex min-h-13 items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-3 py-3 text-sm font-bold text-white hover:bg-slate-700"
                  >
                    <X className="h-5 w-5" />
                    {copy.cancelNo}
                  </button>
                </div>
              </div>
            )}

            {pendingAction?.type === "confirm_plan" && (
              <div className="rounded-2xl border-2 border-amber-400 bg-amber-500/15 p-3.5">
                <p className="text-xs font-bold tracking-wider text-amber-300 uppercase">
                  Confirm Weekly Plan
                </p>
                <p className="mt-1 text-base font-bold text-white">
                  ₹{pendingAction.weeklyPriceInr}/week → ₹
                  {pendingAction.dailyPayoutInr} per disrupted day
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void processUtterance("yes", 0.99)}
                    className="flex min-h-13 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-3 text-sm font-extrabold text-slate-950 shadow hover:bg-emerald-400"
                  >
                    <Check className="h-5 w-5 stroke-[2.5]" />
                    Yes, ₹{pendingAction.weeklyPriceInr}/wk
                  </button>
                  <button
                    type="button"
                    onClick={() => void processUtterance("no", 0.99)}
                    className="flex min-h-13 items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-3 py-3 text-sm font-bold text-white hover:bg-slate-700"
                  >
                    <X className="h-5 w-5" />
                    {copy.cancelNo}
                  </button>
                </div>
              </div>
            )}

            {/* Ambiguous City / Area Clarification Chips */}
            {pendingAction?.type === "clarify_entity" && (
              <div className="rounded-2xl border-2 border-sky-400 bg-sky-500/15 p-3.5">
                <p className="text-xs font-bold tracking-wider text-sky-300 uppercase">
                  Clarify Location ({pendingAction.ambiguousLabel})
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  {pendingAction.options.map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => handleClarifyTap(opt)}
                      className="min-h-13 rounded-xl bg-sky-400 px-3 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-sky-300"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Failure Recovery: 1st Failure -> 3 Likely Intent Chips; 2+ Failures -> Loud Mode + Tap Buttons + Callback */}
            {consecutiveFailures === 1 && (
              <div className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <AlertCircle className="h-4 w-4" />
                  Tap one of these likely options:
                </p>
                <div className="flex flex-wrap gap-2">
                  {likelyIntents.slice(0, 3).map((intentKey) => (
                    <button
                      key={intentKey}
                      type="button"
                      onClick={() => handleQuickIntentTap(intentKey)}
                      className="min-h-11 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-slate-600 hover:bg-slate-700"
                    >
                      {copy.intentChips[intentKey]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {consecutiveFailures >= 2 && (
              <div className="rounded-2xl border-2 border-rose-500 bg-rose-500/15 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-rose-300 uppercase">
                  <AlertCircle className="h-4 w-4" />
                  Noisy Spot Mode • Tap to Answer
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {pendingAction ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void processUtterance("yes", 0.99)}
                        className="min-h-12 rounded-xl bg-emerald-500 px-3 py-2.5 text-sm font-extrabold text-slate-950"
                      >
                        {copy.confirmYes}
                      </button>
                      <button
                        type="button"
                        onClick={() => void processUtterance("no", 0.99)}
                        className="min-h-12 rounded-xl bg-slate-800 px-3 py-2.5 text-sm font-bold text-white"
                      >
                        {copy.cancelNo}
                      </button>
                    </>
                  ) : (
                    likelyIntents.slice(0, 2).map((intentKey) => (
                      <button
                        key={intentKey}
                        type="button"
                        onClick={() => handleQuickIntentTap(intentKey)}
                        className="min-h-12 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white ring-1 ring-slate-600"
                      >
                        {copy.intentChips[intentKey]}
                      </button>
                    ))
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleRequestCallback}
                  className="mt-2.5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
                >
                  <PhoneCall className="h-4 w-4" />
                  {copy.requestCallback}
                </button>
              </div>
            )}

            {callbackScheduled && (
              <div className="rounded-2xl border border-emerald-400/50 bg-emerald-500/15 p-3 text-sm font-bold text-emerald-200">
                {callbackScheduled}
              </div>
            )}

            {/* Parametric Status Card (Trigger, Policy, Amount, Timeline) */}
            <ParametricStatusCard
              language={language}
              worker={worker}
              zone={activeZone}
              thresholds={initialZonesData.thresholds}
              latestClaim={claims[0] ?? null}
            />

            {micStatusNote && (
              <p className="rounded-xl bg-slate-800/80 px-3 py-2 text-xs text-amber-200">
                {micStatusNote}
              </p>
            )}
          </div>

          {/* BOTTOM THUMB ZONE (ONE-HANDED CONTROLS + BIG MIC BUTTON) */}
          <footer className="border-t border-slate-800 bg-slate-900/95 px-4 pt-3 pb-4">
            {/* Expandable Text Fallback + Quick Test Utterances */}
            {(showTextFallback || !speechSupported) && (
              <div className="mb-3 space-y-2">
                <form onSubmit={handleTextSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder={copy.typePlaceholder}
                    className="min-h-12 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label={copy.send}
                    className="flex min-h-12 min-w-12 items-center justify-center rounded-xl bg-amber-400 px-4 font-bold text-slate-950 hover:bg-amber-300"
                  >
                    <Send className="h-5 w-5" />
                  </button>
                </form>

                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {SAMPLE_QUERIES.map((sq) => (
                    <button
                      key={sq.label}
                      type="button"
                      onClick={() => void processUtterance(sq.text, 0.96)}
                      className="shrink-0 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      {sq.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* One-Handed Utility Row */}
            <div className="mb-3 grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => speakReply(lastKavachReply, language)}
                className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-slate-800 px-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                {copy.repeat}
              </button>

              <button
                type="button"
                onClick={() => setSlowSpeech((s) => !s)}
                aria-pressed={slowSpeech}
                className={`flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold transition ${
                  slowSpeech
                    ? "bg-amber-400 text-slate-950"
                    : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                }`}
              >
                <Volume2 className="h-3.5 w-3.5" />
                {copy.slowVoice}
              </button>

              <button
                type="button"
                onClick={() => setShowTextFallback((v) => !v)}
                aria-pressed={showTextFallback}
                className={`flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold transition ${
                  showTextFallback
                    ? "bg-sky-400 text-slate-950"
                    : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                }`}
              >
                <Keyboard className="h-3.5 w-3.5" />
                {copy.typeText}
              </button>

              <button
                type="button"
                onClick={() => setSimulateNoise((v) => !v)}
                aria-pressed={simulateNoise}
                className={`flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold transition ${
                  simulateNoise
                    ? "bg-rose-500 text-white"
                    : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                }`}
              >
                <VolumeX className="h-3.5 w-3.5" />
                Noise
              </button>
            </div>

            {/* Giant Pulsing Mic Button */}
            <div className="flex flex-col items-center">
              <div className="relative flex items-center justify-center">
                {isListening && (
                  <>
                    <span className="kavach-pulse-ring absolute h-24 w-24 rounded-full bg-amber-400/35" />
                    <span className="kavach-pulse-ring-delayed absolute h-28 w-28 rounded-full bg-amber-400/20" />
                  </>
                )}
                <button
                  type="button"
                  onClick={handleMicTap}
                  aria-label={isListening ? copy.listening : copy.tapToSpeak}
                  className={`relative z-10 flex h-20 w-20 items-center justify-center rounded-full shadow-xl transition active:scale-95 ${
                    isListening
                      ? "bg-rose-500 text-white ring-4 ring-rose-300"
                      : simulateNoise
                        ? "bg-amber-500 text-slate-950 ring-4 ring-rose-400/70"
                        : "bg-amber-400 text-slate-950 ring-4 ring-amber-200/40 hover:bg-amber-300"
                  }`}
                >
                  {isListening ? (
                    <MicOff className="h-9 w-9 stroke-[2.5]" />
                  ) : (
                    <Mic className="h-9 w-9 stroke-[2.5]" />
                  )}
                </button>
              </div>
              <p className="mt-2 text-center text-xs font-bold text-slate-300">
                {isListening ? copy.listening : copy.tapToSpeak}
              </p>
            </div>
          </footer>
        </main>

        {/* DESKTOP DEMO PANEL (ALWAYS VISIBLE SIDE-BY-SIDE ON LG+) */}
        <div className="hidden lg:block">
          <DemoPanel
            zones={zones}
            selectedZoneId={activeZone.id}
            thresholds={initialZonesData.thresholds}
            worker={worker}
            simulateNoise={simulateNoise}
            lastNlu={lastNlu}
            customApiKey={customApiKey}
            onSelectZone={(id) => {
              setSelectedDemoZoneId(id);
              const z = zones.find((item) => item.id === id);
              if (z) {
                setWorker((w) => ({ ...w, zoneId: z.id, cityId: z.cityId }));
              }
            }}
            onUpdateZone={(zoneId, patch) =>
              setZones((prev) =>
                prev.map((z) => (z.id === zoneId ? { ...z, ...patch } : z))
              )
            }
            onResetZones={() => {
              setZones(cloneZones());
              setClaims([]);
              setPendingAction(null);
              setConsecutiveFailures(0);
              setCallbackScheduled(null);
            }}
            onSelectWorker={handleWorkerSwitch}
            onTogglePolicy={() =>
              setWorker((prev) => ({
                ...prev,
                hasActivePolicy: !prev.hasActivePolicy,
              }))
            }
            onToggleSimulateNoise={() => setSimulateNoise((v) => !v)}
            onTriggerNoisyTurn={triggerNoisyUtterance}
            onChangeCustomApiKey={setCustomApiKey}
          />
        </div>
      </div>

      {/* MOBILE SLIDE-OVER DEMO DRAWER */}
      {showMobileDemo && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 lg:hidden">
          <div className="max-h-[85dvh] w-full max-w-[430px] overflow-y-auto rounded-2xl bg-slate-900 p-2">
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowMobileDemo(false)}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-white"
              >
                <X className="h-4 w-4" />
                Close Demo Panel
              </button>
            </div>
            <DemoPanel
              zones={zones}
              selectedZoneId={activeZone.id}
              thresholds={initialZonesData.thresholds}
              worker={worker}
              simulateNoise={simulateNoise}
              lastNlu={lastNlu}
              customApiKey={customApiKey}
              onSelectZone={(id) => {
                setSelectedDemoZoneId(id);
                const z = zones.find((item) => item.id === id);
                if (z) {
                  setWorker((w) => ({ ...w, zoneId: z.id, cityId: z.cityId }));
                }
              }}
              onUpdateZone={(zoneId, patch) =>
                setZones((prev) =>
                  prev.map((z) => (z.id === zoneId ? { ...z, ...patch } : z))
                )
              }
              onResetZones={() => {
                setZones(cloneZones());
                setClaims([]);
                setPendingAction(null);
                setConsecutiveFailures(0);
                setCallbackScheduled(null);
              }}
              onSelectWorker={handleWorkerSwitch}
              onTogglePolicy={() =>
                setWorker((prev) => ({
                  ...prev,
                  hasActivePolicy: !prev.hasActivePolicy,
                }))
              }
              onToggleSimulateNoise={() => setSimulateNoise((v) => !v)}
              onTriggerNoisyTurn={() => {
                setShowMobileDemo(false);
                triggerNoisyUtterance();
              }}
              onChangeCustomApiKey={setCustomApiKey}
            />
          </div>
        </div>
      )}
    </div>
  );
}
