"use client";

import {
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  Clock,
  Flame,
  IndianRupee,
  ShieldCheck,
  ShieldOff,
  TrafficCone,
  Wind,
  Megaphone,
} from "lucide-react";
import { getUiStrings } from "@/lib/i18n";
import { evaluateZoneDisruption } from "@/lib/parametricEngine";
import type {
  ClaimRecord,
  ClaimStage,
  LanguageCode,
  ThresholdConfig,
  WorkerProfile,
  ZoneCondition,
} from "@/types/kavach";

interface ParametricStatusCardProps {
  language: LanguageCode;
  worker: WorkerProfile;
  zone: ZoneCondition;
  thresholds: ThresholdConfig;
  latestClaim: ClaimRecord | null;
}

const STAGES: ClaimStage[] = ["Reported", "Verified", "Paid"];

function getStageIndex(stage: ClaimStage): number {
  return STAGES.indexOf(stage);
}

export function ParametricStatusCard({
  language,
  worker,
  zone,
  thresholds,
  latestClaim,
}: ParametricStatusCardProps) {
  const copy = getUiStrings(language);
  const evalResult = evaluateZoneDisruption(zone, null, thresholds);

  const activeStageIdx = latestClaim ? getStageIndex(latestClaim.stage) : -1;

  const TriggerIcon = (() => {
    switch (evalResult.disruptionType) {
      case "rain":
        return CloudRain;
      case "heat":
        return Flame;
      case "aqi":
        return Wind;
      case "strike":
        return Megaphone;
      case "road_closure":
        return TrafficCone;
    }
  })();

  return (
    <section
      aria-label="Parametric Policy and Claim Status"
      className="rounded-2xl border border-slate-700/90 bg-slate-900/95 p-4 text-slate-100 shadow-lg"
    >
      {/* Trigger Row */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-start gap-2.5">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              evalResult.qualified
                ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40"
                : "bg-slate-800 text-slate-300"
            }`}
          >
            <TriggerIcon className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              {copy.triggerLabel} • {zone.name}, {zone.cityName}
            </p>
            <p className="mt-0.5 text-sm font-bold text-white">
              {latestClaim ? latestClaim.triggerLabel : evalResult.triggerSummary}
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
            evalResult.qualified
              ? "bg-amber-400 text-slate-950"
              : "bg-slate-800 text-slate-300"
          }`}
        >
          {evalResult.qualified ? "Triggered" : "Normal"}
        </span>
      </div>

      {/* Policy & Payout Amount Grid */}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-slate-800/80 p-2.5">
          <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 uppercase">
            {worker.hasActivePolicy ? (
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <ShieldOff className="h-3.5 w-3.5 text-rose-400" />
            )}
            {copy.policyLabel}
          </p>
          <p className="mt-1 text-sm font-bold text-white">
            {worker.hasActivePolicy
              ? `₹${worker.weeklyPriceInr}/wk Active`
              : copy.noPolicy}
          </p>
          <p className="text-[11px] text-slate-400">
            {worker.hasActivePolicy
              ? `Up to ₹${worker.dailyPayoutInr}/day`
              : `₹${worker.weeklyPriceInr}/wk cover`}
          </p>
        </div>

        <div className="rounded-xl bg-slate-800/80 p-2.5">
          <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 uppercase">
            <IndianRupee className="h-3.5 w-3.5 text-amber-400" />
            {copy.amountLabel}
          </p>
          <p className="mt-1 text-lg font-extrabold leading-none text-emerald-400">
            ₹{latestClaim ? latestClaim.amountInr : worker.dailyPayoutInr}
          </p>
          <p className="mt-1 truncate text-[11px] text-slate-400">
            {latestClaim
              ? `${latestClaim.upiId}`
              : `UPI: ${worker.upiId}`}
          </p>
        </div>
      </div>

      {/* Claim Timeline Stepper: Reported -> Verified -> Paid */}
      <div className="mt-3 rounded-xl bg-slate-950/70 p-3 ring-1 ring-slate-800">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            {copy.timelineLabel}
          </span>
          {latestClaim ? (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                latestClaim.stage === "Paid"
                  ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40"
                  : "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40"
              }`}
            >
              {latestClaim.stage === "Paid"
                ? `Paid • ${latestClaim.upiRef}`
                : `${latestClaim.stage}...`}
            </span>
          ) : (
            <span className="text-[11px] text-slate-500">No claim yet</span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {STAGES.map((stage, idx) => {
            const reached = activeStageIdx >= idx;
            const isCurrent = activeStageIdx === idx && stage !== "Paid";
            return (
              <div key={stage} className="flex flex-col items-center">
                <div className="flex w-full items-center">
                  <div
                    className={`h-1 flex-1 rounded-l ${
                      idx === 0
                        ? "bg-transparent"
                        : reached
                          ? "bg-emerald-400"
                          : "bg-slate-700"
                    }`}
                  />
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                      reached
                        ? "border-emerald-400 bg-emerald-500 text-slate-950"
                        : "border-slate-700 bg-slate-900 text-slate-500"
                    } ${isCurrent ? "animate-pulse ring-2 ring-amber-400/70" : ""}`}
                  >
                    {reached ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <div
                    className={`h-1 flex-1 rounded-r ${
                      idx === STAGES.length - 1
                        ? "bg-transparent"
                        : activeStageIdx > idx
                          ? "bg-emerald-400"
                          : "bg-slate-700"
                    }`}
                  />
                </div>
                <span
                  className={`mt-1.5 text-center text-xs font-semibold ${
                    reached ? "text-emerald-300" : "text-slate-500"
                  }`}
                >
                  {copy.stages[stage]}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick live sensor strip for worker clarity */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
        <span className="rounded-md bg-slate-800 px-2 py-0.5">
          Rain {zone.rainfallMmHr}mm
        </span>
        <span className="rounded-md bg-slate-800 px-2 py-0.5">
          Heat {zone.temperatureC}°C
        </span>
        <span className="rounded-md bg-slate-800 px-2 py-0.5">
          AQI {zone.aqi}
        </span>
        {zone.floodAlert && (
          <span className="flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-300">
            <AlertTriangle className="h-3 w-3" /> Flood Alert
          </span>
        )}
        {zone.strikeFlag && (
          <span className="rounded-md bg-rose-500/20 px-2 py-0.5 font-semibold text-rose-300">
            Strike
          </span>
        )}
        {zone.roadClosureFlag && (
          <span className="rounded-md bg-orange-500/20 px-2 py-0.5 font-semibold text-orange-300">
            Road Closed
          </span>
        )}
      </div>
    </section>
  );
}

