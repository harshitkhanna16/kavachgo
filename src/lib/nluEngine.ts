import liveZonesRaw from "../data/liveZones.json";
import {
  extractDateLabel,
  extractPlatform,
  matchDisruptionType,
  matchLocation,
} from "./fuzzyMatch";
import type {
  DisruptionType,
  IntentType,
  LanguageCode,
  LiveZonesData,
  NluResult,
  PendingAction,
  ZoneCondition,
} from "../types/kavach";

const liveZones = liveZonesRaw as LiveZonesData;

export function stripWakeWord(transcript: string): string {
  return transcript
    .replace(/^(hey|hi|ok|okay|hello)\s+(kavach|kavachgo|kawach|kavach go)[,:\s-]*/i, "")
    .trim();
}

export function isGarbledOrEmpty(transcript: string, confidence: number): boolean {
  const cleaned = stripWakeWord(transcript)
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\.{2,}/g, " ")
    .trim();

  if (!cleaned || cleaned.length < 2) return true;
  if (confidence < 0.45) return true;

  // Detect pure noise fillers like "uhh bzz shh krr"
  const noiseTokens = new Set([
    "uh",
    "uhh",
    "um",
    "umm",
    "bzz",
    "shh",
    "krr",
    "hmm",
    "err",
    "noise",
    "horn",
    "traffic",
    "static",
  ]);
  const words = cleaned
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u0cff\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return true;
  const nonNoiseWords = words.filter((w) => !noiseTokens.has(w));
  return nonNoiseWords.length === 0;
}

export function detectDominantLanguage(
  transcript: string,
  fallbackLang: LanguageCode
): LanguageCode {
  const text = stripWakeWord(transcript);
  if (!text) return fallbackLang;

  // 1. Native Unicode script detection
  const tamilMatches = (text.match(/[\u0B80-\u0BFF]/g) || []).length;
  const kannadaMatches = (text.match(/[\u0C80-\u0CFF]/g) || []).length;
  const devanagariMatches = (text.match(/[\u0900-\u097F]/g) || []).length;

  if (tamilMatches >= 2) return "ta";
  if (kannadaMatches >= 2) return "kn";
  if (devanagariMatches >= 2) {
    // Disambiguate Marathi vs Hindi in Devanagari
    const marathiScore =
      (text.includes("ळ") ? 3 : 0) +
      (text.match(/(आहे|आहेत|नाही|पाऊस|होय|मला|माझा|माझ्या|आजचा|कर|पैसा|पैसे|बंद|रस्ता)/g) || [])
        .length *
        2;
    const hindiScore =
      (text.match(/(है|हैं|नहीं|बारिश|हाँ|हां|मुझे|मेरा|मेरी|करो|मिल|क्या|कब|आज|पैसा)/g) || [])
        .length * 2;
    return marathiScore > hindiScore ? "mr" : "hi";
  }

  // 2. Romanized code-mixed lexicon scoring (Hinglish, Tanglish, Kanglish, Minglish, English)
  const words = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return fallbackLang;

  const hiWords = new Set([
    "aaj",
    "kal",
    "barish",
    "baarish",
    "barsaat",
    "bahut",
    "bohot",
    "hai",
    "hain",
    "ho",
    "hua",
    "kar",
    "karo",
    "kardo",
    "milega",
    "mil",
    "paise",
    "paisa",
    "mera",
    "meri",
    "mujhe",
    "haan",
    "ha",
    "nahi",
    "nhi",
    "kya",
    "kab",
    "garmi",
    "rasta",
    "band",
    "bhejo",
    "chahiye",
    "lena",
    "kitna",
    "mein",
    "me",
    "theek",
    "batao",
    "bata",
    "kahan",
    "aaye",
    "aaya",
  ]);

  const taWords = new Set([
    "mazhai",
    "malai",
    "romba",
    "inniku",
    "inru",
    "venum",
    "irukku",
    "iruku",
    "illa",
    "illai",
    "aama",
    "aamam",
    "panunga",
    "pannunga",
    "kaasu",
    "panam",
    "enna",
    "eppo",
    "veyil",
    "sari",
    "la",
    "naan",
    "enaku",
    "enakku",
    "kidaikuma",
  ]);

  const knWords = new Set([
    "male",
    "maley",
    "thumba",
    "tumba",
    "ivattu",
    "ivathu",
    "ide",
    "idhe",
    "sigutta",
    "sigutha",
    "houdu",
    "howdu",
    "beda",
    "maadi",
    "madi",
    "duddu",
    "hana",
    "yavaga",
    "bisi",
    "bisilu",
    "alli",
    "nanage",
    "nanna",
    "sari",
    "kodi",
  ]);

  const mrWords = new Set([
    "paus",
    "paoos",
    "khup",
    "khoop",
    "aahe",
    "ahe",
    "karaycha",
    "kara",
    "milnar",
    "hoy",
    "nako",
    "kadhi",
    "unha",
    "unhala",
    "mala",
    "majha",
    "maza",
    "kasa",
    "kay",
    "nahi",
    "thik",
  ]);

  const enWords = new Set([
    "the",
    "is",
    "are",
    "am",
    "was",
    "has",
    "have",
    "my",
    "your",
    "heavy",
    "rain",
    "rainfall",
    "heat",
    "weather",
    "deliveries",
    "delivery",
    "stopped",
    "today",
    "yesterday",
    "eligible",
    "compensation",
    "claim",
    "plan",
    "buy",
    "coverage",
    "cover",
    "explain",
    "track",
    "payout",
    "status",
    "check",
    "report",
    "road",
    "closed",
    "strike",
    "yes",
    "confirm",
    "cancel",
    "no",
    "for",
    "in",
    "with",
    "what",
    "when",
    "how",
    "much",
    "please",
  ]);

  const scores: Record<LanguageCode, number> = {
    hi: 0,
    ta: 0,
    kn: 0,
    mr: 0,
    en: 0,
  };

  for (const w of words) {
    if (hiWords.has(w)) scores.hi += 2;
    if (taWords.has(w)) scores.ta += 2;
    if (knWords.has(w)) scores.kn += 2;
    if (mrWords.has(w)) scores.mr += 2;
    if (enWords.has(w)) scores.en += 1.2;
  }

  // Disambiguate shared "aaj"/"nahi"/"paise" between Hindi & Marathi
  if (scores.mr > 0 && (words.includes("aahe") || words.includes("ahe") || words.includes("paus") || words.includes("hoy") || words.includes("mala") || words.includes("milnar"))) {
    scores.mr += 3;
  }
  if (scores.hi > 0 && (words.includes("hai") || words.includes("barish") || words.includes("baarish") || words.includes("haan") || words.includes("milega") || words.includes("karo"))) {
    scores.hi += 3;
  }

  // If pure short confirmation like "yes" / "haan" / "aama"
  if (words.length <= 2) {
    if (words.some((w) => ["haan", "ha", "theek"].includes(w))) return "hi";
    if (words.some((w) => ["aama", "aamam"].includes(w))) return "ta";
    if (words.some((w) => ["houdu", "howdu"].includes(w))) return "kn";
    if (words.some((w) => ["hoy"].includes(w))) return "mr";
    if (words.some((w) => ["yes", "yeah", "ok", "confirm", "no", "cancel"].includes(w))) {
      // Keep active language for universal short taps/utterances unless clearly English
      return fallbackLang === "en" ? "en" : fallbackLang;
    }
  }

  const best = (Object.entries(scores) as [LanguageCode, number][])
    .sort((a, b) => b[1] - a[1])[0];

  if (best[1] === 0) return fallbackLang;
  return best[0];
}

export function normalizeMixedTranscript(
  rawTranscript: string,
  intent: IntentType,
  disruptionType: DisruptionType | null,
  locationName: string | null
): string {
  const cleaned = stripWakeWord(rawTranscript);
  if (!cleaned) return "";

  const replacements: [RegExp, string][] = [
    [/\baaj\b/gi, "today"],
    [/\binniku\b|\binru\b|\bivattu\b/gi, "today"],
    [/\b(barish|baarish|barsaat|mazhai|malai|male|paus|paoos)\b/gi, "rain"],
    [/\b(garmi|garmee|veyil|bisilu|unhala)\b/gi, "heat"],
    [/\b(pradushan|dhua|dhuan|maasu)\b/gi, "pollution"],
    [/\b(rasta band|sadak band|marg band|road adaipu)\b/gi, "road closure"],
    [/\b(bandh|hartal|chakka jam|sampa)\b/gi, "strike"],
    [/\b(bahut|bohot|romba|thumba|khup)\b/gi, "heavy"],
    [/\b(claim kar do|claim karo|claim panunga|claim maadi|claim kara)\b/gi, "check eligibility and claim payout"],
    [/\b(milega|kidaikuma|sigutta|milnar)\b/gi, "am I eligible for payout"],
    [/\b(paise|paisa|kaasu|duddu)\b/gi, "payout"],
    [/\b(lena hai|venum|beku|pahije)\b/gi, "want to buy"],
    [/\b(haan|ha|aama|aamam|houdu|howdu|hoy)\b/gi, "yes"],
    [/\b(nahi|illa|beda|nako)\b/gi, "no"],
  ];

  let norm = cleaned;
  for (const [pattern, target] of replacements) {
    norm = norm.replace(pattern, target);
  }

  if (norm === cleaned && intent !== "unknown") {
    const bits: string[] = [];
    if (intent === "check_eligibility") bits.push("Check eligibility");
    if (intent === "report_disruption") bits.push("Report disruption");
    if (intent === "buy_plan") bits.push("Buy weekly plan");
    if (intent === "track_claim") bits.push("Track claim");
    if (intent === "payout_status") bits.push("Check payout status");
    if (intent === "explain_coverage") bits.push("Explain coverage");
    if (disruptionType) bits.push(`(${disruptionType})`);
    if (locationName) bits.push(`in ${locationName}`);
    if (bits.length > 0 && /[\u0900-\u0cff]/.test(cleaned)) {
      return `${bits.join(" ")} [from: "${cleaned}"]`;
    }
  }

  return norm;
}

export function classifyIntent(
  rawTranscript: string,
  pendingAction: PendingAction | null,
  disruptionType: DisruptionType | null
): { intent: IntentType; likelyIntents: IntentType[] } {
  const text = stripWakeWord(rawTranscript).toLowerCase();

  // Check confirmation words first when pendingAction is awaiting yes/no
  const yesRegex =
    /\b(yes|yeah|yep|yup|sure|ok|okay|confirm|proceed|send|activate|haan|ha|han|ji|theek hai|thik hai|kar do|kardo|bhejo|bhej do|aama|aamam|sari|houdu|howdu|maadi|ho|hoy|kara)\b/i;
  const noRegex =
    /\b(no|nope|cancel|stop|dont|don't|nahi|nhi|na|mat|mat karo|illa|illai|vendam|beda|nako)\b/i;

  if (
    pendingAction &&
    (pendingAction.type === "confirm_payout" || pendingAction.type === "confirm_plan")
  ) {
    if (noRegex.test(text) || /(नहीं|ना|வேண்டாம்|ಬೇಡ|नको)/.test(rawTranscript)) {
      return {
        intent: "confirm_no",
        likelyIntents: ["confirm_no", "check_eligibility", "explain_coverage"],
      };
    }
    if (
      yesRegex.test(text) ||
      /(हाँ|हां|जी|ठीक|ஆமா|சரி|ಹೌದು|ಸರಿ|हो|होय)/.test(rawTranscript)
    ) {
      return {
        intent: "confirm_yes",
        likelyIntents: ["confirm_yes", "confirm_no", "explain_coverage"],
      };
    }
  }

  // Score each of the 6 core intents
  const scores: Record<
    Exclude<IntentType, "confirm_yes" | "confirm_no" | "unknown">,
    number
  > = {
    check_eligibility: 0,
    buy_plan: 0,
    report_disruption: 0,
    track_claim: 0,
    explain_coverage: 0,
    payout_status: 0,
  };

  if (
    /\b(eligible|eligibility|qualify|compensation|payout milega|milega|milnar|sigutta|kidaikuma|claim kar|claim karo|claim pan|claim maadi|am i covered)\b/i.test(
      text
    ) ||
    /(पात्र|मुआवजा|क्लेम|तपासा|தகுதி|கிடைக்குமா|ಅರ್ಹ|ಪರಿಹಾರ|मिळेल)/.test(
      rawTranscript
    )
  ) {
    scores.check_eligibility += 4;
  }

  if (
    /\b(buy|purchase|subscribe|start|activate|new plan|weekly plan|plan lena|lena hai|plan chahiye|29|₹29|rs 29|get cover|enroll|join)\b/i.test(
      text
    ) ||
    /(खरीद|प्लान लेना|नया प्लान|வாங்க|திட்டம்|ಖರೀದಿ|योजना घ्या)/.test(
      rawTranscript
    )
  ) {
    scores.buy_plan += 5;
  }

  if (
    /\b(track|where is my claim|claim status|kahan hai|progress|timeline|status of claim|my claim)\b/i.test(
      text
    ) ||
    /(स्टेटस|कहाँ है|ट्रैक|நிலை|ಟ್ರ್ಯಾಕ್|स्थिती)/.test(rawTranscript)
  ) {
    scores.track_claim += 4.5;
  }

  if (
    /\b(payout status|upi|money|paisa|paise|kaasu|duddu|amount|sent|received|credited|bank|payment|aaya|aaye)\b/i.test(
      text
    ) ||
    /(पैसे|यूपीआई|भुगतान|பணம்|ಹಣ|पैसे आले)/.test(rawTranscript)
  ) {
    scores.payout_status += 4.2;
  }

  if (
    /\b(explain|coverage|cover|terms|rules|threshold|how does it work|what is covered|kya kya cover|kya cover|details|policy)\b/i.test(
      text
    ) ||
    /(कवर|नियम|समझा|जानकारी|விளக்கு|கவரேஜ்|ವಿವರ|माहिती)/.test(
      rawTranscript
    )
  ) {
    scores.explain_coverage += 4.2;
  }

  if (
    /\b(report|stopped|struck|stuck|cannot deliver|can't deliver|cant deliver|unable to drive|disruption|happening|flooded|blocked)\b/i.test(
      text
    ) ||
    /(रुक|बंद हो|नहीं जा|தடை|ನಿಲ್ಲ|थांब|अडक)/.test(rawTranscript)
  ) {
    scores.report_disruption += 3.5;
  }

  // If user mentions a disruption type or city/zone without explicit buy/track/explain, treat as eligibility/disruption check
  if (disruptionType) {
    scores.check_eligibility += 2.2;
    scores.report_disruption += 2.0;
  }

  // Boost check_eligibility if explicit question + disruption ("Heavy rainfall has stopped my deliveries today. Am I eligible for compensation?")
  if (scores.check_eligibility > 0 && scores.report_disruption > 0) {
    scores.check_eligibility += 1.5;
  }

  const ranked = (Object.entries(scores) as [IntentType, number][])
    .sort((a, b) => b[1] - a[1]);

  const topIntent = ranked[0][1] > 0 ? ranked[0][0] : "unknown";
  const topThree: IntentType[] = ranked
    .slice(0, 3)
    .map(([intent]) => intent);

  // Ensure useful default top 3 when unknown
  if (topIntent === "unknown") {
    return {
      intent: "unknown",
      likelyIntents: ["check_eligibility", "track_claim", "buy_plan"],
    };
  }

  return {
    intent: topIntent,
    likelyIntents: topThree,
  };
}

export function runLocalNlu(params: {
  transcript: string;
  confidence?: number;
  currentLanguage: LanguageCode;
  pendingAction: PendingAction | null;
  zones?: ZoneCondition[];
}): NluResult {
  const rawTranscript = params.transcript.trim();
  const confidence = params.confidence ?? 0.92;
  const zones = params.zones ?? liveZones.zones;

  const dominantLanguage = detectDominantLanguage(
    rawTranscript,
    params.currentLanguage
  );

  if (isGarbledOrEmpty(rawTranscript, confidence)) {
    const fallbackIntents: IntentType[] = params.pendingAction
      ? ["confirm_yes", "confirm_no", "explain_coverage"]
      : ["check_eligibility", "track_claim", "buy_plan"];
    return {
      rawTranscript,
      normalizedTranscript: "",
      dominantLanguage,
      intent: "unknown",
      entities: {
        cityId: null,
        cityName: null,
        zoneId: null,
        zoneName: null,
        date: null,
        disruptionType: null,
        platform: null,
        ambiguousLabel: null,
        clarificationOptions: [],
      },
      confidence: Math.min(confidence, 0.35),
      engine: "local-multilingual-nlu",
      likelyIntents: fallbackIntents,
    };
  }

  const cleaned = stripWakeWord(rawTranscript);
  const disruptionType = matchDisruptionType(cleaned);
  const location = matchLocation(cleaned, zones);
  const date = extractDateLabel(cleaned);
  const platform = extractPlatform(cleaned);

  const { intent, likelyIntents } = classifyIntent(
    cleaned,
    params.pendingAction,
    disruptionType
  );

  const normalizedTranscript = normalizeMixedTranscript(
    rawTranscript,
    intent,
    disruptionType,
    location.zoneName || location.cityName
  );

  return {
    rawTranscript,
    normalizedTranscript,
    dominantLanguage,
    intent,
    entities: {
      cityId: location.cityId,
      cityName: location.cityName,
      zoneId: location.zoneId,
      zoneName: location.zoneName,
      date,
      disruptionType,
      platform,
      ambiguousLabel: location.ambiguousLabel,
      clarificationOptions: location.clarificationOptions,
    },
    confidence,
    engine: "local-multilingual-nlu",
    likelyIntents,
  };
}

export function buildLlmSystemPrompt(): string {
  return `You are KavachGo's voice NLU normalizer for Indian gig workers (Swiggy, Zomato, Uber, Rapido) across Bengaluru, Delhi, Mumbai, and Chennai.
Normalize Hinglish, Tanglish, Kanglish, Minglish, and code-mixed speech (e.g., "aaj barish bahut hai, claim kar do") into clean intent + entities.
Return ONLY valid JSON with:
{
  "normalizedTranscript": string (clean English normalization of what the worker said),
  "dominantLanguage": "hi" | "en" | "ta" | "kn" | "mr" (dominant language of the worker's last utterance),
  "intent": "check_eligibility" | "buy_plan" | "report_disruption" | "track_claim" | "explain_coverage" | "payout_status" | "confirm_yes" | "confirm_no" | "unknown",
  "disruptionType": "rain" | "heat" | "aqi" | "strike" | "road_closure" | null,
  "city": string | null,
  "area": string | null,
  "date": "today" | "yesterday" | string | null,
  "platform": "Swiggy" | "Zomato" | "Uber" | "Rapido" | null
}`;
}
