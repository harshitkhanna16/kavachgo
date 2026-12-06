import liveZonesRaw from "../data/liveZones.json";
import { clampToTwoSentences, getUiStrings } from "./i18n";
import type {
  ClaimRecord,
  DisruptionType,
  IntentType,
  LanguageCode,
  LiveZonesData,
  NluResult,
  PendingAction,
  ThresholdConfig,
  WorkerProfile,
  ZoneCondition,
} from "../types/kavach";

const liveZones = liveZonesRaw as LiveZonesData;

export interface EvaluationResult {
  qualified: boolean;
  disruptionType: DisruptionType;
  metricValue: number | boolean;
  thresholdLimit: number;
  triggerSummary: string;
}

export function evaluateZoneDisruption(
  zone: ZoneCondition,
  requestedType: DisruptionType | null,
  thresholds: ThresholdConfig = liveZones.thresholds
): EvaluationResult {
  const rainQualified =
    zone.rainfallMmHr >= thresholds.rainMmHr || zone.floodAlert;
  const heatQualified = zone.temperatureC >= thresholds.heatC;
  const aqiQualified = zone.aqi >= thresholds.aqi;
  const strikeQualified = zone.strikeFlag;
  const roadQualified = zone.roadClosureFlag;

  const checkType = (dtype: DisruptionType): EvaluationResult => {
    switch (dtype) {
      case "rain": {
        const floodNote = zone.floodAlert ? " + Flood alert" : "";
        return {
          qualified: rainQualified,
          disruptionType: "rain",
          metricValue: zone.rainfallMmHr,
          thresholdLimit: thresholds.rainMmHr,
          triggerSummary: `Rain: ${zone.rainfallMmHr} mm/hr, threshold ${thresholds.rainMmHr}${floodNote}`,
        };
      }
      case "heat":
        return {
          qualified: heatQualified,
          disruptionType: "heat",
          metricValue: zone.temperatureC,
          thresholdLimit: thresholds.heatC,
          triggerSummary: `Heat: ${zone.temperatureC}°C, threshold ${thresholds.heatC}°C`,
        };
      case "aqi":
        return {
          qualified: aqiQualified,
          disruptionType: "aqi",
          metricValue: zone.aqi,
          thresholdLimit: thresholds.aqi,
          triggerSummary: `AQI: ${zone.aqi}, threshold ${thresholds.aqi}`,
        };
      case "strike":
        return {
          qualified: strikeQualified,
          disruptionType: "strike",
          metricValue: zone.strikeFlag,
          thresholdLimit: 1,
          triggerSummary: `Strike: Verified bandh/strike active in ${zone.name}`,
        };
      case "road_closure":
        return {
          qualified: roadQualified,
          disruptionType: "road_closure",
          metricValue: zone.roadClosureFlag,
          thresholdLimit: 1,
          triggerSummary: `Road Closure: Major route blocked in ${zone.name}`,
        };
    }
  };

  if (requestedType) {
    return checkType(requestedType);
  }

  const order: DisruptionType[] = [
    "rain",
    "heat",
    "aqi",
    "strike",
    "road_closure",
  ];
  for (const dtype of order) {
    const res = checkType(dtype);
    if (res.qualified) return res;
  }

  return checkType("rain");
}

export interface TurnResolution {
  replyText: string;
  language: LanguageCode;
  pendingAction: PendingAction | null;
  activeZone: ZoneCondition;
  createdClaim?: ClaimRecord;
  activatedPolicy?: boolean;
  isLowConfidenceFailure: boolean;
  likelyIntents: IntentType[];
}

export function resolveConversationTurn(params: {
  nlu: NluResult;
  worker: WorkerProfile;
  zones: ZoneCondition[];
  pendingAction: PendingAction | null;
  claims: ClaimRecord[];
  consecutiveFailures: number;
}): TurnResolution {
  const { nlu, worker, zones, claims, consecutiveFailures } = params;
  let { pendingAction } = params;
  const lang = nlu.dominantLanguage;
  const copy = getUiStrings(lang);

  // 1. Handle Low Confidence / Garbled / Empty Speech
  if (
    nlu.confidence < 0.45 ||
    (!nlu.rawTranscript.trim() && nlu.intent === "unknown")
  ) {
    const nextFailCount = consecutiveFailures + 1;
    const reply =
      nextFailCount >= 2 ? copy.loudEnvironment : copy.didNotCatch;
    const fallbackZone =
      zones.find((z) => z.id === worker.zoneId) ?? zones[0];

    return {
      replyText: clampToTwoSentences(reply),
      language: lang,
      pendingAction,
      activeZone: fallbackZone,
      isLowConfidenceFailure: true,
      likelyIntents: nlu.likelyIntents,
    };
  }

  const workerZone = zones.find((z) => z.id === worker.zoneId) ?? zones[0];

  // 2. If we were waiting for entity clarification and worker answered by voice
  let resolvedIntent: IntentType = nlu.intent;
  let resolvedDisruption: DisruptionType | null = nlu.entities.disruptionType;
  let resolvedCityId: string | null = nlu.entities.cityId;
  let resolvedZoneId: string | null = nlu.entities.zoneId;
  let isStillAmbiguous = Boolean(
    nlu.entities.ambiguousLabel && nlu.entities.clarificationOptions.length >= 2
  );

  if (pendingAction?.type === "clarify_entity") {
    const lowerRaw = nlu.rawTranscript.toLowerCase();
    const matchedOpt = pendingAction.options.find((opt) => {
      if (opt.zoneId && opt.zoneId === nlu.entities.zoneId) return true;
      if (opt.cityId === nlu.entities.cityId) return true;
      if (lowerRaw.includes("rural") && opt.cityId.includes("rural")) return true;
      if (
        (lowerRaw.includes("city") ||
          lowerRaw.includes("urban") ||
          (lowerRaw.includes("bangalore") && !lowerRaw.includes("rural"))) &&
        opt.cityId === "bengaluru"
      ) {
        return true;
      }
      if (lowerRaw.includes("east") && opt.zoneId?.includes("east")) return true;
      if (lowerRaw.includes("west") && opt.zoneId?.includes("west")) return true;
      return false;
    });

    if (matchedOpt) {
      resolvedCityId = matchedOpt.cityId;
      resolvedZoneId = matchedOpt.zoneId ?? null;
      resolvedIntent = pendingAction.originalIntent;
      resolvedDisruption =
        resolvedDisruption ?? pendingAction.disruptionType;
      isStillAmbiguous = false;
      pendingAction = null;
    }
  }

  // 3. Ask for clarification when city/zone is ambiguous
  if (
    isStillAmbiguous &&
    nlu.entities.ambiguousLabel &&
    nlu.entities.clarificationOptions.length >= 2 &&
    (resolvedIntent === "check_eligibility" ||
      resolvedIntent === "report_disruption" ||
      resolvedIntent === "unknown")
  ) {
    const opt1 = nlu.entities.clarificationOptions[0].label;
    const opt2 = nlu.entities.clarificationOptions[1].label;
    const reply = copy.clarifyLocationReply(
      nlu.entities.ambiguousLabel,
      opt1,
      opt2
    );
    return {
      replyText: clampToTwoSentences(reply),
      language: lang,
      pendingAction: {
        type: "clarify_entity",
        ambiguousLabel: nlu.entities.ambiguousLabel,
        options: nlu.entities.clarificationOptions,
        originalIntent:
          resolvedIntent === "unknown" ? "check_eligibility" : resolvedIntent,
        disruptionType: resolvedDisruption,
        dateLabel: nlu.entities.date || "today",
      },
      activeZone: workerZone,
      isLowConfidenceFailure: false,
      likelyIntents: ["check_eligibility", "report_disruption", "explain_coverage"],
    };
  }

  // 4. Pick target zone: explicit zone > first zone in explicit city > worker profile zone
  let targetZone = workerZone;
  if (resolvedZoneId) {
    targetZone = zones.find((z) => z.id === resolvedZoneId) ?? workerZone;
  } else if (resolvedCityId) {
    const cityZones = zones.filter((z) => z.cityId === resolvedCityId);
    if (cityZones.length > 0) {
      targetZone =
        cityZones.find((z) => z.id === workerZone.id) ?? cityZones[0];
    }
  }

  // 5. Handle Confirmations for pending money-related actions
  if (pendingAction && pendingAction.type === "confirm_payout") {
    if (resolvedIntent === "confirm_yes") {
      const refNum = Math.floor(100000 + Math.random() * 899999);
      const claim: ClaimRecord = {
        id: `CLM-${Date.now().toString().slice(-5)}`,
        zoneId: pendingAction.zoneId,
        zoneName: pendingAction.zoneName,
        cityName: pendingAction.cityName,
        disruptionType: pendingAction.disruptionType,
        triggerLabel: pendingAction.triggerLabel,
        policyName: `${worker.policyName} (₹${worker.weeklyPriceInr}/wk)`,
        amountInr: pendingAction.amountInr,
        upiId: worker.upiId,
        upiRef: `UPI/KVG/${refNum}`,
        stage: "Reported",
        dateLabel: pendingAction.dateLabel,
        createdAt: new Date().toISOString(),
      };
      return {
        replyText: clampToTwoSentences(
          copy.payoutSentReply(pendingAction.amountInr, pendingAction.zoneName)
        ),
        language: lang,
        pendingAction: null,
        activeZone:
          zones.find((z) => z.id === pendingAction.zoneId) ?? targetZone,
        createdClaim: claim,
        isLowConfidenceFailure: false,
        likelyIntents: ["track_claim", "payout_status", "explain_coverage"],
      };
    }

    if (resolvedIntent === "confirm_no") {
      return {
        replyText: clampToTwoSentences(copy.cancelledAction),
        language: lang,
        pendingAction: null,
        activeZone: targetZone,
        isLowConfidenceFailure: false,
        likelyIntents: ["check_eligibility", "track_claim", "explain_coverage"],
      };
    }
  }

  if (pendingAction && pendingAction.type === "confirm_plan") {
    if (resolvedIntent === "confirm_yes") {
      return {
        replyText: clampToTwoSentences(
          copy.planActivatedReply(
            pendingAction.weeklyPriceInr,
            pendingAction.dailyPayoutInr
          )
        ),
        language: lang,
        pendingAction: null,
        activeZone: targetZone,
        activatedPolicy: true,
        isLowConfidenceFailure: false,
        likelyIntents: ["check_eligibility", "explain_coverage", "track_claim"],
      };
    }
    if (resolvedIntent === "confirm_no") {
      return {
        replyText: clampToTwoSentences(copy.cancelledAction),
        language: lang,
        pendingAction: null,
        activeZone: targetZone,
        isLowConfidenceFailure: false,
        likelyIntents: ["explain_coverage", "check_eligibility", "buy_plan"],
      };
    }
  }

  // 6. Handle Core 6 Intents
  switch (resolvedIntent) {
    case "check_eligibility":
    case "report_disruption": {
      if (!worker.hasActivePolicy) {
        return {
          replyText: clampToTwoSentences(
            copy.noActivePolicyReply(
              liveZones.plan.weeklyPriceInr,
              liveZones.plan.dailyPayoutInr
            )
          ),
          language: lang,
          pendingAction: {
            type: "confirm_plan",
            planName: liveZones.plan.name,
            weeklyPriceInr: liveZones.plan.weeklyPriceInr,
            dailyPayoutInr: liveZones.plan.dailyPayoutInr,
          },
          activeZone: targetZone,
          isLowConfidenceFailure: false,
          likelyIntents: ["buy_plan", "explain_coverage", "check_eligibility"],
        };
      }

      const evalRes = evaluateZoneDisruption(
        targetZone,
        resolvedDisruption,
        liveZones.thresholds
      );

      if (evalRes.qualified) {
        const thresholdText = copy.formatThreshold(
          evalRes.disruptionType,
          evalRes.metricValue,
          evalRes.thresholdLimit
        );
        const prompt = copy.confirmPayoutPrompt({
          zone: targetZone.name,
          disruption: copy.disruptionNames[evalRes.disruptionType],
          thresholdText,
          amount: worker.dailyPayoutInr,
        });
        return {
          replyText: clampToTwoSentences(prompt),
          language: lang,
          pendingAction: {
            type: "confirm_payout",
            zoneId: targetZone.id,
            zoneName: targetZone.name,
            cityName: targetZone.cityName,
            disruptionType: evalRes.disruptionType,
            triggerLabel: evalRes.triggerSummary,
            amountInr: worker.dailyPayoutInr,
            dateLabel: nlu.entities.date || "today",
          },
          activeZone: targetZone,
          isLowConfidenceFailure: false,
          likelyIntents: ["confirm_yes", "confirm_no", "explain_coverage"],
        };
      }

      const rawReason = copy
        .formatNotQualified(
          evalRes.disruptionType,
          targetZone.name,
          evalRes.metricValue,
          evalRes.thresholdLimit
        )
        .replace(/[.।]+$/, "");

      return {
        replyText: clampToTwoSentences(copy.notQualifiedReply(rawReason)),
        language: lang,
        pendingAction: null,
        activeZone: targetZone,
        isLowConfidenceFailure: false,
        likelyIntents: ["explain_coverage", "check_eligibility", "track_claim"],
      };
    }

    case "buy_plan": {
      return {
        replyText: clampToTwoSentences(
          copy.offerPlanReply(
            liveZones.plan.weeklyPriceInr,
            liveZones.plan.dailyPayoutInr
          )
        ),
        language: lang,
        pendingAction: {
          type: "confirm_plan",
          planName: liveZones.plan.name,
          weeklyPriceInr: liveZones.plan.weeklyPriceInr,
          dailyPayoutInr: liveZones.plan.dailyPayoutInr,
        },
        activeZone: targetZone,
        isLowConfidenceFailure: false,
        likelyIntents: ["confirm_yes", "confirm_no", "explain_coverage"],
      };
    }

    case "explain_coverage": {
      return {
        replyText: clampToTwoSentences(
          copy.explainCoverageReply(
            liveZones.plan.weeklyPriceInr,
            liveZones.plan.dailyPayoutInr
          )
        ),
        language: lang,
        pendingAction: null,
        activeZone: targetZone,
        isLowConfidenceFailure: false,
        likelyIntents: ["check_eligibility", "buy_plan", "track_claim"],
      };
    }

    case "track_claim": {
      const latest = claims[0];
      if (!latest) {
        return {
          replyText: clampToTwoSentences(copy.noClaimYetReply),
          language: lang,
          pendingAction: null,
          activeZone: targetZone,
          isLowConfidenceFailure: false,
          likelyIntents: ["check_eligibility", "explain_coverage", "buy_plan"],
        };
      }
      return {
        replyText: clampToTwoSentences(
          copy.trackClaimReply(
            copy.stages[latest.stage],
            latest.amountInr,
            latest.zoneName
          )
        ),
        language: lang,
        pendingAction: null,
        activeZone: zones.find((z) => z.id === latest.zoneId) ?? targetZone,
        isLowConfidenceFailure: false,
        likelyIntents: ["payout_status", "check_eligibility", "explain_coverage"],
      };
    }

    case "payout_status": {
      const latest = claims[0];
      if (!latest) {
        return {
          replyText: clampToTwoSentences(copy.noClaimYetReply),
          language: lang,
          pendingAction: null,
          activeZone: targetZone,
          isLowConfidenceFailure: false,
          likelyIntents: ["check_eligibility", "buy_plan", "explain_coverage"],
        };
      }
      if (latest.stage === "Paid") {
        return {
          replyText: clampToTwoSentences(
            copy.payoutStatusPaidReply(latest.amountInr, latest.upiId)
          ),
          language: lang,
          pendingAction: null,
          activeZone: zones.find((z) => z.id === latest.zoneId) ?? targetZone,
          isLowConfidenceFailure: false,
          likelyIntents: ["track_claim", "check_eligibility", "explain_coverage"],
        };
      }
      return {
        replyText: clampToTwoSentences(
          copy.trackClaimReply(
            copy.stages[latest.stage],
            latest.amountInr,
            latest.zoneName
          )
        ),
        language: lang,
        pendingAction: null,
        activeZone: zones.find((z) => z.id === latest.zoneId) ?? targetZone,
        isLowConfidenceFailure: false,
        likelyIntents: ["track_claim", "check_eligibility", "explain_coverage"],
      };
    }

    default: {
      const nextFailCount = consecutiveFailures + 1;
      const reply =
        nextFailCount >= 2 ? copy.loudEnvironment : copy.didNotCatch;
      return {
        replyText: clampToTwoSentences(reply),
        language: lang,
        pendingAction,
        activeZone: targetZone,
        isLowConfidenceFailure: true,
        likelyIntents: ["check_eligibility", "track_claim", "buy_plan"],
      };
    }
  }
}
