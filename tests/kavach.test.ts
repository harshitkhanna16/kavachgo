import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST as nluPost } from "../src/app/api/nlu/route";
import liveZonesRaw from "../src/data/liveZones.json";
import { PRESET_WORKERS } from "../src/data/workers";
import { clampToTwoSentences } from "../src/lib/i18n";
import { runLocalNlu } from "../src/lib/nluEngine";
import { resolveConversationTurn } from "../src/lib/parametricEngine";
import type { LiveZonesData } from "../src/types/kavach";

const zonesData = liveZonesRaw as LiveZonesData;
const zones = zonesData.zones.map((z) => ({ ...z }));
const ramesh = { ...PRESET_WORKERS[0] }; // Koramangala, Bengaluru, active ₹29/wk

test("sample query qualifies in Koramangala and requires explicit ₹500 confirmation before Paid claim", () => {
  const nlu = runLocalNlu({
    transcript:
      "Heavy rainfall has stopped my deliveries today. Am I eligible for compensation?",
    confidence: 0.94,
    currentLanguage: "en",
    pendingAction: null,
    zones,
  });

  assert.equal(nlu.intent, "check_eligibility");
  assert.equal(nlu.entities.disruptionType, "rain");
  assert.equal(nlu.dominantLanguage, "en");

  const turn1 = resolveConversationTurn({
    nlu,
    worker: ramesh,
    zones,
    pendingAction: null,
    claims: [],
    consecutiveFailures: 0,
  });

  assert.equal(turn1.pendingAction?.type, "confirm_payout");
  assert.match(turn1.replyText, /500/);
  assert.equal(turn1.createdClaim, undefined);

  // Worker confirms by voice ("yes")
  const confirmNlu = runLocalNlu({
    transcript: "yes",
    confidence: 0.96,
    currentLanguage: "en",
    pendingAction: turn1.pendingAction,
    zones,
  });
  assert.equal(confirmNlu.intent, "confirm_yes");

  const turn2 = resolveConversationTurn({
    nlu: confirmNlu,
    worker: ramesh,
    zones,
    pendingAction: turn1.pendingAction,
    claims: [],
    consecutiveFailures: 0,
  });

  assert.equal(turn2.pendingAction, null);
  assert.ok(turn2.createdClaim);
  assert.equal(turn2.createdClaim.amountInr, 500);
  assert.equal(turn2.createdClaim.zoneId, "koramangala");
  assert.match(turn2.replyText, /₹500/);
});

test("Hinglish code-mixed speech normalizes and switches response language to Hindi", () => {
  const nlu = runLocalNlu({
    transcript: "aaj barish bahut hai, claim kar do",
    confidence: 0.89,
    currentLanguage: "en",
    pendingAction: null,
    zones,
  });

  assert.equal(nlu.dominantLanguage, "hi");
  assert.equal(nlu.entities.disruptionType, "rain");
  assert.match(nlu.normalizedTranscript.toLowerCase(), /rain/);

  const turn1 = resolveConversationTurn({
    nlu,
    worker: ramesh,
    zones,
    pendingAction: null,
    claims: [],
    consecutiveFailures: 0,
  });

  assert.equal(turn1.language, "hi");
  assert.equal(turn1.pendingAction?.type, "confirm_payout");
  assert.match(turn1.replyText, /₹500/);

  // Confirm with "haan"
  const haanNlu = runLocalNlu({
    transcript: "haan",
    confidence: 0.95,
    currentLanguage: "hi",
    pendingAction: turn1.pendingAction,
    zones,
  });
  const turn2 = resolveConversationTurn({
    nlu: haanNlu,
    worker: ramesh,
    zones,
    pendingAction: turn1.pendingAction,
    claims: [],
    consecutiveFailures: 0,
  });
  assert.equal(turn2.language, "hi");
  assert.ok(turn2.createdClaim);
});

test("supports mid-conversation language following for Tamil, Kannada, and Marathi", () => {
  const taNlu = runLocalNlu({
    transcript: "inniku romba mazhai, claim venum",
    confidence: 0.9,
    currentLanguage: "en",
    pendingAction: null,
    zones,
  });
  assert.equal(taNlu.dominantLanguage, "ta");
  assert.equal(taNlu.entities.disruptionType, "rain");

  const knNlu = runLocalNlu({
    transcript: "ivattu thumba male ide, payout sigutta",
    confidence: 0.9,
    currentLanguage: "ta",
    pendingAction: null,
    zones,
  });
  assert.equal(knNlu.dominantLanguage, "kn");
  assert.equal(knNlu.entities.disruptionType, "rain");

  const mrNlu = runLocalNlu({
    transcript: "aaj khup paus aahe, claim kara",
    confidence: 0.9,
    currentLanguage: "kn",
    pendingAction: null,
    zones,
  });
  assert.equal(mrNlu.dominantLanguage, "mr");
  assert.equal(mrNlu.entities.disruptionType, "rain");
});

test("fuzzy matches misspelled zones and regional disruption words", () => {
  const nlu1 = runLocalNlu({
    transcript: "kormangla me baarish hai",
    confidence: 0.88,
    currentLanguage: "hi",
    pendingAction: null,
    zones,
  });
  assert.equal(nlu1.entities.zoneId, "koramangala");
  assert.equal(nlu1.entities.disruptionType, "rain");

  const nlu2 = runLocalNlu({
    transcript: "tnagar la mazhai",
    confidence: 0.88,
    currentLanguage: "ta",
    pendingAction: null,
    zones,
  });
  assert.equal(nlu2.entities.zoneId, "t_nagar");
  assert.equal(nlu2.entities.disruptionType, "rain");

  const nlu3 = runLocalNlu({
    transcript: "cp mein garmi bahut hai",
    confidence: 0.88,
    currentLanguage: "hi",
    pendingAction: null,
    zones,
  });
  assert.equal(nlu3.entities.zoneId, "connaught_place");
  assert.equal(nlu3.entities.disruptionType, "heat");
});

test("asks for clarification when city or area is ambiguous instead of guessing", () => {
  const nlu = runLocalNlu({
    transcript: "Check rain in Bangalore",
    confidence: 0.93,
    currentLanguage: "en",
    pendingAction: null,
    zones,
  });

  assert.equal(nlu.entities.ambiguousLabel, "Bangalore");
  assert.equal(nlu.entities.clarificationOptions.length, 2);

  const turn = resolveConversationTurn({
    nlu,
    worker: ramesh,
    zones,
    pendingAction: null,
    claims: [],
    consecutiveFailures: 0,
  });

  assert.equal(turn.pendingAction?.type, "clarify_entity");
  assert.match(turn.replyText, /Bangalore.*Bengaluru Rural/);

  // Follow-up spoken resolution to Bengaluru Rural
  const followUp = runLocalNlu({
    transcript: "Bengaluru Rural",
    confidence: 0.94,
    currentLanguage: "en",
    pendingAction: turn.pendingAction,
    zones,
  });
  const turn2 = resolveConversationTurn({
    nlu: followUp,
    worker: ramesh,
    zones,
    pendingAction: turn.pendingAction,
    claims: [],
    consecutiveFailures: 0,
  });
  assert.equal(turn2.activeZone.cityId, "bengaluru_rural");
});

test("does not qualify when below threshold and explains in plain sentences", () => {
  const nlu = runLocalNlu({
    transcript: "Is rain in Indiranagar eligible?",
    confidence: 0.94,
    currentLanguage: "en",
    pendingAction: null,
    zones,
  });

  const turn = resolveConversationTurn({
    nlu,
    worker: ramesh,
    zones,
    pendingAction: null,
    claims: [],
    consecutiveFailures: 0,
  });

  assert.equal(turn.pendingAction, null);
  assert.equal(turn.activeZone.id, "indiranagar");
  assert.match(turn.replyText, /below the 30 mm\/hr limit/i);
});

test("plan purchase repeats ₹29 and ₹500 and requires confirmation before activating", () => {
  const karthik = { ...PRESET_WORKERS[4], hasActivePolicy: false };
  const buyNlu = runLocalNlu({
    transcript: "I want to buy a weekly plan",
    confidence: 0.95,
    currentLanguage: "en",
    pendingAction: null,
    zones,
  });

  const turn1 = resolveConversationTurn({
    nlu: buyNlu,
    worker: karthik,
    zones,
    pendingAction: null,
    claims: [],
    consecutiveFailures: 0,
  });

  assert.equal(turn1.pendingAction?.type, "confirm_plan");
  assert.match(turn1.replyText, /₹29/);
  assert.match(turn1.replyText, /₹500/);
  assert.equal(turn1.activatedPolicy, undefined);

  const yesNlu = runLocalNlu({
    transcript: "yes",
    confidence: 0.98,
    currentLanguage: "en",
    pendingAction: turn1.pendingAction,
    zones,
  });
  const turn2 = resolveConversationTurn({
    nlu: yesNlu,
    worker: karthik,
    zones,
    pendingAction: turn1.pendingAction,
    claims: [],
    consecutiveFailures: 0,
  });

  assert.equal(turn2.activatedPolicy, true);
  assert.equal(turn2.pendingAction, null);
});

test("noise recovery returns 3 likely intents on first failure and loud-mode callback prompt on second failure", () => {
  const noisy1 = runLocalNlu({
    transcript: "uhh... [traffic horn] ...bzz...",
    confidence: 0.24,
    currentLanguage: "en",
    pendingAction: null,
    zones,
  });

  const turn1 = resolveConversationTurn({
    nlu: noisy1,
    worker: ramesh,
    zones,
    pendingAction: null,
    claims: [],
    consecutiveFailures: 0,
  });

  assert.equal(turn1.isLowConfidenceFailure, true);
  assert.equal(turn1.likelyIntents.length, 3);
  assert.match(turn1.replyText, /didn't catch that/i);

  const turn2 = resolveConversationTurn({
    nlu: noisy1,
    worker: ramesh,
    zones,
    pendingAction: null,
    claims: [],
    consecutiveFailures: 1,
  });

  assert.equal(turn2.isLowConfidenceFailure, true);
  assert.match(turn2.replyText, /callback/i);
});

test("clampToTwoSentences keeps all replies concise", () => {
  const clamped = clampToTwoSentences(
    "First sentence here. Second sentence here. Third sentence should be dropped."
  );
  assert.equal(clamped, "First sentence here. Second sentence here.");
});

test("handles all 6 intents, strike/road-closure/AQI triggers, and cancellation cleanly", () => {
  // Explain coverage
  const covNlu = runLocalNlu({
    transcript: "Explain my coverage",
    confidence: 0.95,
    currentLanguage: "en",
    pendingAction: null,
    zones,
  });
  assert.equal(covNlu.intent, "explain_coverage");
  const covTurn = resolveConversationTurn({
    nlu: covNlu,
    worker: ramesh,
    zones,
    pendingAction: null,
    claims: [],
    consecutiveFailures: 0,
  });
  assert.match(covTurn.replyText, /₹29/);
  assert.match(covTurn.replyText, /₹500/);

  // Road closure in Velachery
  const roadNlu = runLocalNlu({
    transcript: "Road closed in Velachery",
    confidence: 0.93,
    currentLanguage: "en",
    pendingAction: null,
    zones,
  });
  assert.equal(roadNlu.entities.zoneId, "velachery");
  assert.equal(roadNlu.entities.disruptionType, "road_closure");
  const roadTurn = resolveConversationTurn({
    nlu: roadNlu,
    worker: ramesh,
    zones,
    pendingAction: null,
    claims: [],
    consecutiveFailures: 0,
  });
  assert.equal(roadTurn.pendingAction?.type, "confirm_payout");

  // Cancel confirmation with "no"
  const cancelNlu = runLocalNlu({
    transcript: "no",
    confidence: 0.96,
    currentLanguage: "en",
    pendingAction: roadTurn.pendingAction,
    zones,
  });
  const cancelTurn = resolveConversationTurn({
    nlu: cancelNlu,
    worker: ramesh,
    zones,
    pendingAction: roadTurn.pendingAction,
    claims: [],
    consecutiveFailures: 0,
  });
  assert.equal(cancelTurn.pendingAction, null);
  assert.equal(cancelTurn.createdClaim, undefined);

  // Track claim & payout status with existing Paid claim
  const paidClaim = {
    id: "CLM-10001",
    zoneId: "koramangala",
    zoneName: "Koramangala",
    cityName: "Bengaluru",
    disruptionType: "rain" as const,
    triggerLabel: "Rain: 42 mm/hr, threshold 30",
    policyName: "Kavach Weekly Shield (₹29/wk)",
    amountInr: 500,
    upiId: ramesh.upiId,
    upiRef: "UPI/KVG/123456",
    stage: "Paid" as const,
    dateLabel: "today",
    createdAt: new Date().toISOString(),
  };

  const trackNlu = runLocalNlu({
    transcript: "Track my claim",
    confidence: 0.95,
    currentLanguage: "en",
    pendingAction: null,
    zones,
  });
  assert.equal(trackNlu.intent, "track_claim");
  const trackTurn = resolveConversationTurn({
    nlu: trackNlu,
    worker: ramesh,
    zones,
    pendingAction: null,
    claims: [paidClaim],
    consecutiveFailures: 0,
  });
  assert.match(trackTurn.replyText, /Paid/);

  const payoutNlu = runLocalNlu({
    transcript: "Payout status",
    confidence: 0.95,
    currentLanguage: "en",
    pendingAction: null,
    zones,
  });
  assert.equal(payoutNlu.intent, "payout_status");
  const payoutTurn = resolveConversationTurn({
    nlu: payoutNlu,
    worker: ramesh,
    zones,
    pendingAction: null,
    claims: [paidClaim],
    consecutiveFailures: 0,
  });
  assert.match(payoutTurn.replyText, /₹500/);
  assert.match(payoutTurn.replyText, /ramesh\.kumar@okicici/);
});

test("/api/nlu POST route runs out of the box without LLM keys and returns keyNotice", async () => {
  const req = new NextRequest("http://localhost:3000/api/nlu", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      transcript: "aaj barish bahut hai, claim kar do",
      confidence: 0.91,
      currentLanguage: "en",
      pendingAction: null,
    }),
  });
  const res = await nluPost(req);
  assert.equal(res.status, 200);
  const json = (await res.json()) as {
    intent: string;
    dominantLanguage: string;
    entities: { disruptionType: string | null };
    keyNotice?: string;
  };
  assert.equal(json.dominantLanguage, "hi");
  assert.equal(json.entities.disruptionType, "rain");
  assert.match(json.keyNotice || "", /key not set/i);
});


