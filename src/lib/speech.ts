import type { SpeechLocale } from "@/types/kavach";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

export interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function startSpeechRecognition(options: {
  locale: SpeechLocale;
  continuous?: boolean;
  onInterim: (transcript: string) => void;
  onFinal: (transcript: string, confidence: number) => void;
  onError: (errorCode: string) => void;
  onEnd: () => void;
}): SpeechRecognitionLike | null {
  const Ctor = getRecognitionCtor();
  if (!Ctor) return null;

  const recognition = new Ctor();
  recognition.lang = options.locale;
  recognition.continuous = Boolean(options.continuous);
  recognition.interimResults = true;
  recognition.maxAlternatives = 2;

  let finalized = false;

  recognition.onresult = (event) => {
    let interimText = "";
    let finalText = "";
    let finalConfidence = 0.85;

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const alt = result[0];
      if (!alt) continue;
      if (result.isFinal) {
        finalText += alt.transcript + " ";
        // Many browsers emit 0 when confidence isn't computed for a valid final phrase
        finalConfidence =
          typeof alt.confidence === "number" && alt.confidence > 0
            ? alt.confidence
            : alt.transcript.trim().length >= 3
              ? 0.82
              : 0.35;
      } else {
        interimText += alt.transcript + " ";
      }
    }

    if (interimText.trim()) {
      options.onInterim(interimText.trim());
    }

    if (finalText.trim() && !finalized) {
      finalized = !options.continuous;
      options.onFinal(finalText.trim(), finalConfidence);
    }
  };

  recognition.onerror = (event) => {
    options.onError(event.error || "unknown");
  };

  recognition.onend = () => {
    options.onEnd();
  };

  try {
    recognition.start();
    return recognition;
  } catch {
    options.onError("start-failed");
    return null;
  }
}

export function speakUtterance(options: {
  text: string;
  locale: SpeechLocale;
  slow?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
}): void {
  if (!isSpeechSynthesisSupported() || !options.text.trim()) {
    options.onEnd?.();
    return;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const utter = new SpeechSynthesisUtterance(options.text);
    utter.lang = options.locale;
    utter.rate = options.slow ? 0.72 : 0.96;
    utter.pitch = 1.0;

    const voices = synth.getVoices();
    if (voices.length > 0) {
      const langPrefix = options.locale.split("-")[0].toLowerCase();
      const matched =
        voices.find(
          (v) => v.lang.toLowerCase() === options.locale.toLowerCase()
        ) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ||
        voices.find((v) => v.lang.toLowerCase() === "en-in") ||
        voices[0];
      if (matched) utter.voice = matched;
    }

    utter.onstart = () => options.onStart?.();
    utter.onend = () => options.onEnd?.();
    utter.onerror = () => options.onEnd?.();

    synth.speak(utter);
  } catch {
    options.onEnd?.();
  }
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

