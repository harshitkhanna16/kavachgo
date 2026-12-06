import { NextRequest, NextResponse } from "next/server";
import { matchDisruptionType, matchLocation } from "../../../lib/fuzzyMatch";
import { buildLlmSystemPrompt, runLocalNlu } from "../../../lib/nluEngine";
import type {
  DisruptionType,
  IntentType,
  LanguageCode,
  NluResult,
  PendingAction,
  ZoneCondition,
} from "../../../types/kavach";

interface NluRequestBody {
  transcript?: string;
  confidence?: number;
  currentLanguage?: LanguageCode;
  pendingAction?: PendingAction | null;
  zones?: ZoneCondition[];
  customApiKey?: string;
}

const VALID_LANGS = new Set<LanguageCode>(["hi", "en", "ta", "kn", "mr"]);
const VALID_INTENTS = new Set<IntentType>([
  "check_eligibility",
  "buy_plan",
  "report_disruption",
  "track_claim",
  "explain_coverage",
  "payout_status",
  "confirm_yes",
  "confirm_no",
  "unknown",
]);
const VALID_DISRUPTIONS = new Set<DisruptionType>([
  "rain",
  "heat",
  "aqi",
  "strike",
  "road_closure",
]);

function isRealKey(val: string | undefined): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith("your_") ||
    trimmed.includes("_here") ||
    trimmed === "placeholder"
  ) {
    return false;
  }
  return trimmed.length > 10;
}

async function callGemini(
  apiKey: string,
  transcript: string,
  currentLanguage: LanguageCode,
  pendingAction: PendingAction | null
): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const prompt = `${buildLlmSystemPrompt()}\n\nCurrent UI language: ${currentLanguage}\nPending confirmation: ${pendingAction ? pendingAction.type : "none"}\nWorker utterance: "${transcript}"`;
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
          },
        }),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof rawText !== "string") return null;
    return JSON.parse(rawText);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAI(
  apiKey: string,
  transcript: string,
  currentLanguage: LanguageCode,
  pendingAction: PendingAction | null
): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: buildLlmSystemPrompt() },
          {
            role: "user",
            content: `Current UI language: ${currentLanguage}\nPending confirmation: ${pendingAction ? pendingAction.type : "none"}\nWorker utterance: "${transcript}"`,
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const rawText = data?.choices?.[0]?.message?.content;
    if (typeof rawText !== "string") return null;
    return JSON.parse(rawText);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as NluRequestBody;
    const transcript = body.transcript ?? "";
    const confidence =
      typeof body.confidence === "number" ? body.confidence : 0.92;
    const currentLanguage: LanguageCode =
      body.currentLanguage && VALID_LANGS.has(body.currentLanguage)
        ? body.currentLanguage
        : "en";
    const pendingAction = body.pendingAction ?? null;
    const zones = Array.isArray(body.zones) ? body.zones : undefined;

    // Run local multilingual NLU as baseline & low-confidence gate
    const localResult = runLocalNlu({
      transcript,
      confidence,
      currentLanguage,
      pendingAction,
      zones,
    });

    // Never send garbled/low-confidence noise to LLM
    if (localResult.confidence < 0.45) {
      return NextResponse.json({
        ...localResult,
        keyNotice:
          isRealKey(process.env.GEMINI_API_KEY) ||
          isRealKey(process.env.OPENAI_API_KEY) ||
          isRealKey(body.customApiKey)
            ? undefined
            : "LLM key not set — built-in multilingual NLU active",
      });
    }

    const customKey = isRealKey(body.customApiKey)
      ? body.customApiKey.trim()
      : undefined;
    const envGemini = isRealKey(process.env.GEMINI_API_KEY)
      ? process.env.GEMINI_API_KEY.trim()
      : undefined;
    const envOpenAI = isRealKey(process.env.OPENAI_API_KEY)
      ? process.env.OPENAI_API_KEY.trim()
      : undefined;

    const geminiKey =
      customKey && customKey.startsWith("AIza") ? customKey : envGemini;
    const openaiKey =
      customKey && customKey.startsWith("sk-") ? customKey : envOpenAI;

    if (!geminiKey && !openaiKey) {
      return NextResponse.json({
        ...localResult,
        keyNotice: "LLM key not set — built-in multilingual NLU active",
      } satisfies NluResult);
    }

    let llmJson: Record<string, unknown> | null = null;
    let engine: NluResult["engine"] = "local-multilingual-nlu";

    if (geminiKey) {
      llmJson = await callGemini(
        geminiKey,
        transcript,
        currentLanguage,
        pendingAction
      );
      if (llmJson) engine = "gemini";
    }
    if (!llmJson && openaiKey) {
      llmJson = await callOpenAI(
        openaiKey,
        transcript,
        currentLanguage,
        pendingAction
      );
      if (llmJson) engine = "openai";
    }

    if (!llmJson) {
      return NextResponse.json({
        ...localResult,
        keyNotice: "External LLM unavailable — fell back to built-in NLU",
      } satisfies NluResult);
    }

    // Merge LLM extractions safely with local fuzzy/ambiguity guards
    const llmLang =
      typeof llmJson.dominantLanguage === "string" &&
      VALID_LANGS.has(llmJson.dominantLanguage as LanguageCode)
        ? (llmJson.dominantLanguage as LanguageCode)
        : localResult.dominantLanguage;

    const llmIntent =
      typeof llmJson.intent === "string" &&
      VALID_INTENTS.has(llmJson.intent as IntentType)
        ? (llmJson.intent as IntentType)
        : localResult.intent;

    const llmDisruption =
      typeof llmJson.disruptionType === "string" &&
      VALID_DISRUPTIONS.has(llmJson.disruptionType as DisruptionType)
        ? (llmJson.disruptionType as DisruptionType)
        : localResult.entities.disruptionType ??
          matchDisruptionType(String(llmJson.normalizedTranscript || ""));

    const locationText = [llmJson.area, llmJson.city, transcript]
      .filter((x) => typeof x === "string" && x.trim().length > 0)
      .join(" ");
    const verifiedLocation = matchLocation(locationText, zones);

    const merged: NluResult = {
      rawTranscript: localResult.rawTranscript,
      normalizedTranscript:
        typeof llmJson.normalizedTranscript === "string" &&
        llmJson.normalizedTranscript.trim()
          ? llmJson.normalizedTranscript.trim()
          : localResult.normalizedTranscript,
      dominantLanguage: llmLang,
      intent: llmIntent,
      entities: {
        cityId: verifiedLocation.cityId ?? localResult.entities.cityId,
        cityName: verifiedLocation.cityName ?? localResult.entities.cityName,
        zoneId: verifiedLocation.zoneId ?? localResult.entities.zoneId,
        zoneName: verifiedLocation.zoneName ?? localResult.entities.zoneName,
        date:
          typeof llmJson.date === "string" && llmJson.date.trim()
            ? llmJson.date.trim()
            : localResult.entities.date,
        disruptionType: llmDisruption,
        platform:
          typeof llmJson.platform === "string" && llmJson.platform.trim()
            ? llmJson.platform.trim()
            : localResult.entities.platform,
        ambiguousLabel:
          verifiedLocation.ambiguousLabel ??
          localResult.entities.ambiguousLabel,
        clarificationOptions:
          verifiedLocation.clarificationOptions.length > 0
            ? verifiedLocation.clarificationOptions
            : localResult.entities.clarificationOptions,
      },
      confidence: localResult.confidence,
      engine,
      likelyIntents: localResult.likelyIntents,
    };

    return NextResponse.json(merged);
  } catch {
    return NextResponse.json(
      { error: "Failed to process speech NLU request." },
      { status: 400 }
    );
  }
}

