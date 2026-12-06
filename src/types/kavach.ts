export type LanguageCode = "hi" | "en" | "ta" | "kn" | "mr";

export type SpeechLocale = "hi-IN" | "en-IN" | "ta-IN" | "kn-IN" | "mr-IN";

export type IntentType =
  | "check_eligibility"
  | "buy_plan"
  | "report_disruption"
  | "track_claim"
  | "explain_coverage"
  | "payout_status"
  | "confirm_yes"
  | "confirm_no"
  | "unknown";

export type DisruptionType =
  | "rain"
  | "heat"
  | "aqi"
  | "strike"
  | "road_closure";

export type ClaimStage = "Reported" | "Verified" | "Paid";

export interface ThresholdConfig {
  rainMmHr: number;
  heatC: number;
  aqi: number;
}

export interface ZoneCondition {
  id: string;
  name: string;
  cityId: string;
  cityName: string;
  aliases: string[];
  rainfallMmHr: number;
  temperatureC: number;
  aqi: number;
  floodAlert: boolean;
  strikeFlag: boolean;
  roadClosureFlag: boolean;
  updatedAt: string;
}

export interface CityConfig {
  id: string;
  name: string;
  aliases: string[];
  defaultLanguage: LanguageCode;
}

export interface LiveZonesData {
  thresholds: ThresholdConfig;
  plan: {
    id: string;
    name: string;
    weeklyPriceInr: number;
    dailyPayoutInr: number;
    weeklyCapInr: number;
  };
  cities: CityConfig[];
  zones: ZoneCondition[];
}

export interface WorkerProfile {
  id: string;
  name: string;
  platform: "Swiggy" | "Zomato" | "Uber" | "Rapido";
  phoneMasked: string;
  upiId: string;
  cityId: string;
  zoneId: string;
  defaultLanguage: LanguageCode;
  hasActivePolicy: boolean;
  policyName: string;
  weeklyPriceInr: number;
  dailyPayoutInr: number;
  policyValidUntil: string;
}

export interface ClaimRecord {
  id: string;
  zoneId: string;
  zoneName: string;
  cityName: string;
  disruptionType: DisruptionType;
  triggerLabel: string;
  policyName: string;
  amountInr: number;
  upiId: string;
  upiRef: string;
  stage: ClaimStage;
  dateLabel: string;
  createdAt: string;
}

export interface ClarificationOption {
  label: string;
  cityId: string;
  zoneId?: string;
}

export interface NluEntities {
  cityId: string | null;
  cityName: string | null;
  zoneId: string | null;
  zoneName: string | null;
  date: string | null;
  disruptionType: DisruptionType | null;
  platform: string | null;
  ambiguousLabel: string | null;
  clarificationOptions: ClarificationOption[];
}

export interface NluResult {
  rawTranscript: string;
  normalizedTranscript: string;
  dominantLanguage: LanguageCode;
  intent: IntentType;
  entities: NluEntities;
  confidence: number;
  engine: "gemini" | "openai" | "local-multilingual-nlu";
  keyNotice?: string;
  likelyIntents: IntentType[];
}

export type PendingAction =
  | {
      type: "confirm_payout";
      zoneId: string;
      zoneName: string;
      cityName: string;
      disruptionType: DisruptionType;
      triggerLabel: string;
      amountInr: number;
      dateLabel: string;
    }
  | {
      type: "confirm_plan";
      planName: string;
      weeklyPriceInr: number;
      dailyPayoutInr: number;
    }
  | {
      type: "clarify_entity";
      ambiguousLabel: string;
      options: ClarificationOption[];
      originalIntent: IntentType;
      disruptionType: DisruptionType | null;
      dateLabel: string;
    };

export interface TurnMessage {
  id: string;
  role: "worker" | "kavach";
  text: string;
  normalizedText?: string;
  language: LanguageCode;
  intent?: IntentType;
  confidence?: number;
  timestamp: string;
}

