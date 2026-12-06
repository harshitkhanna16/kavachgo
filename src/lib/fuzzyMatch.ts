import liveZonesRaw from "../data/liveZones.json";
import type {
  ClarificationOption,
  DisruptionType,
  LiveZonesData,
  ZoneCondition,
} from "../types/kavach";

const liveZones = liveZonesRaw as LiveZonesData;

export const DISRUPTION_SYNONYMS: Record<DisruptionType, string[]> = {
  rain: [
    "rain",
    "rainfall",
    "heavy rain",
    "downpour",
    "flood",
    "flooding",
    "waterlogging",
    "water logging",
    "monsoon",
    "drizzle",
    "storm",
    "barish",
    "baarish",
    "barsaat",
    "barsat",
    "paani",
    "pani",
    "jalbharav",
    "mazhai",
    "malai",
    "vellam",
    "male",
    "maley",
    "paus",
    "paoos",
    "pavus",
    "बारिश",
    "बरसात",
    "पानी",
    "बाढ़",
    "मഴ",
    "மழை",
    "வெள்ளம்",
    "ಮಳೆ",
    "ಪ್ರವಾಹ",
    "पाऊस",
    "पूर",
  ],
  heat: [
    "heat",
    "heatwave",
    "heat wave",
    "hot",
    "sunstroke",
    "temperature",
    "loo",
    "garmi",
    "garmee",
    "dhoop",
    "dhup",
    "taapman",
    "veyil",
    "soodu",
    "bisi",
    "bisilu",
    "dhage",
    "unha",
    "oon",
    "ukda",
    "गर्मी",
    "लू",
    "धूप",
    "வெயில்",
    "சூடு",
    "ಬಿಸಿಲು",
    "ಉಷ್ಣಾಂಶ",
    "उन्हाळा",
    "ऊन",
  ],
  aqi: [
    "aqi",
    "pollution",
    "smog",
    "smoke",
    "air quality",
    "dust",
    "toxic air",
    "pradushan",
    "pradooshan",
    "dhua",
    "dhuan",
    "hawa kharab",
    "pukai",
    "maasu",
    "kaattu",
    "hoge",
    "dhoor",
    "dhur",
    "प्रदूषण",
    "धुआं",
    "धुंध",
    "மாசு",
    "புகை",
    "ಮಾಲಿನ್ಯ",
    "ಹೊಗೆ",
    "प्रदूषण",
    "धूर",
  ],
  strike: [
    "strike",
    "bandh",
    "band",
    "hartal",
    "chakka jam",
    "protest",
    "andolan",
    "union",
    "curfew",
    "velai niruttam",
    "porattam",
    "bandh ide",
    "hartal",
    "sampa",
    "morcha",
    "हड़ताल",
    "बंद",
    "चक्का जाम",
    "வேலைநிறுத்தம்",
    "பந்த்",
    "ಬಂದ್",
    "ಮುಷ್ಕರ",
    "संप",
    "बंद",
  ],
  road_closure: [
    "road closure",
    "road closed",
    "road block",
    "roadblock",
    "blocked",
    "diversion",
    "barricade",
    "flyover closed",
    "bridge closed",
    "tree fallen",
    "traffic jam",
    "jam",
    "rasta band",
    "rasta bandh",
    "sadak band",
    "marg band",
    "vazhi adai",
    "road adaipu",
    "raste band",
    "rasta block",
    "रास्ता बंद",
    "सड़क बंद",
    "सामान",
    "பாதை அடைப்பு",
    "ರಸ್ತೆ ಬಂದ್",
    "रस्ता बंद",
  ],
};

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

export function normalizedTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[.,!?;:'"()\[\]{}]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function fuzzyPhraseMatch(textLower: string, tokens: string[], candidate: string): number {
  const cleanCandidate = candidate.toLowerCase().trim();
  if (!cleanCandidate) return 0;

  const isAscii = /^[a-z0-9\s.-]+$/.test(cleanCandidate);
  if (!isAscii) {
    return textLower.includes(cleanCandidate) ? 1.0 : 0;
  }

  const candParts = cleanCandidate.replace(/[.-]/g, " ").split(/\s+/).filter(Boolean);
  if (candParts.length === 0) return 0;

  if (candParts.length === 1) {
    const word = candParts[0];
    if (tokens.includes(word)) {
      return 1.0;
    }
    if (word.length < 5) {
      return 0;
    }
    const maxDist = word.length >= 7 ? 2 : 1;
    let best = 0;
    for (const tok of tokens) {
      if (tok.length < 4) continue;
      const dist = levenshtein(tok, word);
      const maxLen = Math.max(tok.length, word.length);
      const sim = 1 - dist / maxLen;
      if (dist <= maxDist && sim >= 0.74 && sim > best) {
        best = sim;
      }
    }
    return best;
  }

  // Multi-word candidate matching on normalized space-joined tokens
  const joinedText = tokens.join(" ");
  const joinedCand = candParts.join(" ");
  if (
    joinedText === joinedCand ||
    joinedText.startsWith(joinedCand + " ") ||
    joinedText.endsWith(" " + joinedCand) ||
    joinedText.includes(" " + joinedCand + " ")
  ) {
    return 1.0;
  }

  if (joinedCand.length < 6) {
    return 0;
  }

  const windowSize = candParts.length;
  const maxDist = joinedCand.length >= 9 ? 2 : 1;
  let best = 0;
  for (let i = 0; i <= tokens.length - windowSize; i++) {
    const slice = tokens.slice(i, i + windowSize).join(" ");
    const dist = levenshtein(slice, joinedCand);
    const maxLen = Math.max(slice.length, joinedCand.length);
    const sim = 1 - dist / maxLen;
    if (dist <= maxDist && sim >= 0.78 && sim > best) {
      best = sim;
    }
  }
  return best;
}

export function matchDisruptionType(text: string): DisruptionType | null {
  const lower = text.toLowerCase();
  const tokens = normalizedTokens(text);

  let bestType: DisruptionType | null = null;
  let bestScore = 0;

  // Check road_closure & strike before rain if specific phrase appears, or pick highest weighted score
  const order: DisruptionType[] = [
    "road_closure",
    "strike",
    "aqi",
    "heat",
    "rain",
  ];

  for (const dtype of order) {
    for (const syn of DISRUPTION_SYNONYMS[dtype]) {
      const score = fuzzyPhraseMatch(lower, tokens, syn);
      // Exact multi-word match wins over single generic token
      const bonus = syn.includes(" ") && score === 1 ? 0.15 : 0;
      if (score + bonus > bestScore && score >= 0.72) {
        bestScore = score + bonus;
        bestType = dtype;
      }
    }
  }

  return bestType;
}

export function extractDateLabel(text: string): string | null {
  const lower = text.toLowerCase();
  if (
    /\b(today|aaj|inniku|inru|ivattu|ee dina|आज|இன்று|ಇಂದು|आजचा)\b/i.test(lower) ||
    text.includes("आज") ||
    text.includes("இன்று") ||
    text.includes("ಇಂದು")
  ) {
    return "today";
  }
  if (
    /\b(yesterday|kal|nethu|ninne|काल|நேற்று|ನಿನ್ನೆ)\b/i.test(lower) ||
    text.includes("कल") ||
    text.includes("நேற்று") ||
    text.includes("ನಿನ್ನೆ")
  ) {
    return "yesterday";
  }
  return null;
}

export function extractPlatform(text: string): string | null {
  const lower = text.toLowerCase();
  if (lower.includes("swiggy") || lower.includes("swigy")) return "Swiggy";
  if (lower.includes("zomato") || lower.includes("zomoto")) return "Zomato";
  if (lower.includes("uber")) return "Uber";
  if (lower.includes("rapido")) return "Rapido";
  return null;
}

export interface LocationMatchResult {
  cityId: string | null;
  cityName: string | null;
  zoneId: string | null;
  zoneName: string | null;
  ambiguousLabel: string | null;
  clarificationOptions: ClarificationOption[];
}

export function matchLocation(
  text: string,
  zones: ZoneCondition[] = liveZones.zones
): LocationMatchResult {
  const lower = text.toLowerCase();
  const tokens = normalizedTokens(text);

  // Check explicit ambiguity: "andheri" without "east" or "west"
  const mentionsAndheri =
    lower.includes("andheri") ||
    tokens.some((t) => t.length >= 6 && levenshtein(t, "andheri") <= 2);
  const mentionsEast = /\b(east|andheri\s+e|marol|saki|chakala)\b/i.test(lower);
  const mentionsWest = /\b(west|andheri\s+w|lokhandwala|versova)\b/i.test(lower);

  if (mentionsAndheri && !mentionsEast && !mentionsWest) {
    return {
      cityId: "mumbai",
      cityName: "Mumbai",
      zoneId: null,
      zoneName: null,
      ambiguousLabel: "Andheri",
      clarificationOptions: [
        { label: "Andheri East", cityId: "mumbai", zoneId: "andheri_east" },
        { label: "Andheri West", cityId: "mumbai", zoneId: "andheri_west" },
      ],
    };
  }

  // First try specific zone matching across all zones
  let bestZone: ZoneCondition | null = null;
  let bestZoneScore = 0;

  for (const zone of zones) {
    const candidates = [zone.name, ...zone.aliases];
    for (const alias of candidates) {
      const score = fuzzyPhraseMatch(lower, tokens, alias);
      if (score > bestZoneScore && score >= 0.74) {
        bestZoneScore = score;
        bestZone = zone;
      }
    }
  }

  if (bestZone) {
    return {
      cityId: bestZone.cityId,
      cityName: bestZone.cityName,
      zoneId: bestZone.id,
      zoneName: bestZone.name,
      ambiguousLabel: null,
      clarificationOptions: [],
    };
  }

  // Check explicit "bengaluru rural" / "bangalore rural" first
  const ruralCity = liveZones.cities.find((c) => c.id === "bengaluru_rural");
  if (ruralCity) {
    for (const alias of ruralCity.aliases) {
      if (fuzzyPhraseMatch(lower, tokens, alias) >= 0.8) {
        return {
          cityId: ruralCity.id,
          cityName: ruralCity.name,
          zoneId: null,
          zoneName: null,
          ambiguousLabel: null,
          clarificationOptions: [],
        };
      }
    }
  }

  // Check ambiguous Bangalore / Bengaluru without a specific zone
  const urbanBlr = liveZones.cities.find((c) => c.id === "bengaluru");
  if (urbanBlr) {
    for (const alias of urbanBlr.aliases) {
      if (fuzzyPhraseMatch(lower, tokens, alias) >= 0.78) {
        return {
          cityId: null,
          cityName: null,
          zoneId: null,
          zoneName: null,
          ambiguousLabel: "Bangalore",
          clarificationOptions: [
            { label: "Bangalore (City)", cityId: "bengaluru" },
            { label: "Bengaluru Rural", cityId: "bengaluru_rural" },
          ],
        };
      }
    }
  }

  // Check remaining cities (Delhi, Mumbai, Chennai)
  for (const city of liveZones.cities) {
    if (city.id === "bengaluru" || city.id === "bengaluru_rural") continue;
    for (const alias of [city.name, ...city.aliases]) {
      if (fuzzyPhraseMatch(lower, tokens, alias) >= 0.78) {
        return {
          cityId: city.id,
          cityName: city.name,
          zoneId: null,
          zoneName: null,
          ambiguousLabel: null,
          clarificationOptions: [],
        };
      }
    }
  }

  return {
    cityId: null,
    cityName: null,
    zoneId: null,
    zoneName: null,
    ambiguousLabel: null,
    clarificationOptions: [],
  };
}
