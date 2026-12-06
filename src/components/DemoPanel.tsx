"use client";

import { useState } from "react";
import {
  Activity,
  CloudRain,
  Cpu,
  KeyRound,
  Radio,
  RotateCcw,
  Shield,
  Sliders,
  UserCheck,
  VolumeX,
} from "lucide-react";
import { PRESET_WORKERS } from "@/data/workers";
import type {
  NluResult,
  ThresholdConfig,
  WorkerProfile,
  ZoneCondition,
} from "@/types/kavach";

interface DemoPanelProps {
  zones: ZoneCondition[];
  selectedZoneId: string;
  thresholds: ThresholdConfig;
  worker: WorkerProfile;
  simulateNoise: boolean;
  lastNlu: NluResult | null;
  customApiKey: string;
  onSelectZone: (zoneId: string) => void;
  onUpdateZone: (zoneId: string, patch: Partial<ZoneCondition>) => void;
  onResetZones: () => void;
  onSelectWorker: (worker: WorkerProfile) => void;
  onTogglePolicy: () => void;
  onToggleSimulateNoise: () => void;
  onTriggerNoisyTurn: () => void;
  onChangeCustomApiKey: (key: string) => void;
}

export function DemoPanel({
  zones,
  selectedZoneId,
  thresholds,
  worker,
  simulateNoise,
  lastNlu,
  customApiKey,
  onSelectZone,
  onUpdateZone,
  onResetZones,
  onSelectWorker,
  onTogglePolicy,
  onToggleSimulateNoise,
  onTriggerNoisyTurn,
  onChangeCustomApiKey,
}: DemoPanelProps) {
  const [showKeyInput, setShowKeyInput] = useState(false);

  const activeZone =
    zones.find((z) => z.id === selectedZoneId) ?? zones[0];

  const applyPreset = (
    preset: "heavy_rain" | "clear" | "heatwave" | "aqi" | "strike_road"
  ) => {
    if (preset === "heavy_rain") {
      onUpdateZone(activeZone.id, {
        rainfallMmHr: 42,
        temperatureC: 25,
        aqi: 70,
        floodAlert: true,
        strikeFlag: false,
        roadClosureFlag: false,
      });
    } else if (preset === "clear") {
      onUpdateZone(activeZone.id, {
        rainfallMmHr: 6,
        temperatureC: 29,
        aqi: 85,
        floodAlert: false,
        strikeFlag: false,
        roadClosureFlag: false,
      });
    } else if (preset === "heatwave") {
      onUpdateZone(activeZone.id, {
        rainfallMmHr: 0,
        temperatureC: 45,
        aqi: 160,
        floodAlert: false,
        strikeFlag: false,
        roadClosureFlag: false,
      });
    } else if (preset === "aqi") {
      onUpdateZone(activeZone.id, {
        rainfallMmHr: 0,
        temperatureC: 34,
        aqi: 438,
        floodAlert: false,
        strikeFlag: false,
        roadClosureFlag: false,
      });
    } else if (preset === "strike_road") {
      onUpdateZone(activeZone.id, {
        rainfallMmHr: 10,
        temperatureC: 30,
        aqi: 110,
        floodAlert: false,
        strikeFlag: true,
        roadClosureFlag: true,
      });
    }
  };

  return (
    <aside
      aria-label="Judge Demo and Weather Control Panel"
      className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/95 p-4 text-slate-100 shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-bold tracking-wide text-white uppercase">
            Judge Demo Panel
          </h2>
        </div>
        <button
          type="button"
          onClick={onResetZones}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Data
        </button>
      </div>

      {/* Noise Simulation Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <VolumeX className="h-4 w-4 text-rose-400" />
            <div>
              <p className="text-xs font-bold text-white">Simulate Traffic Noise</p>
              <p className="text-[11px] text-slate-400">
                Injects garbled transcripts & low confidence (2x triggers callback mode)
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={simulateNoise}
            onClick={onToggleSimulateNoise}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
              simulateNoise
                ? "bg-rose-500 text-white ring-2 ring-rose-300"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            {simulateNoise ? "ON" : "OFF"}
          </button>
        </div>
        <button
          type="button"
          onClick={onTriggerNoisyTurn}
          className="mt-2.5 w-full rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/20"
        >
          Inject Garbled Utterance Now
        </button>
      </div>

      {/* Live Zone Weather Simulator */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-amber-300 uppercase">
            <CloudRain className="h-4 w-4" /> Live Zone Sensors
          </span>
          <select
            aria-label="Select city and zone"
            value={activeZone.id}
            onChange={(e) => onSelectZone(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white"
          >
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.cityName} — {z.name}
              </option>
            ))}
          </select>
        </div>

        {/* Presets */}
        <div className="mb-3 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset("heavy_rain")}
            className="rounded-md bg-sky-500/20 px-2 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/30"
          >
            Heavy Rain (42mm)
          </button>
          <button
            type="button"
            onClick={() => applyPreset("clear")}
            className="rounded-md bg-slate-800 px-2 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => applyPreset("heatwave")}
            className="rounded-md bg-orange-500/20 px-2 py-1 text-[11px] font-bold text-orange-200 hover:bg-orange-500/30"
          >
            Heat (45°C)
          </button>
          <button
            type="button"
            onClick={() => applyPreset("aqi")}
            className="rounded-md bg-purple-500/20 px-2 py-1 text-[11px] font-bold text-purple-200 hover:bg-purple-500/30"
          >
            AQI (438)
          </button>
          <button
            type="button"
            onClick={() => applyPreset("strike_road")}
            className="rounded-md bg-rose-500/20 px-2 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30"
          >
            Strike + Block
          </button>
        </div>

        {/* Sliders */}
        <div className="space-y-2.5 text-xs">
          <div>
            <div className="flex justify-between font-semibold">
              <span>Rainfall (limit {thresholds.rainMmHr} mm/hr)</span>
              <span
                className={
                  activeZone.rainfallMmHr >= thresholds.rainMmHr
                    ? "text-amber-400"
                    : "text-slate-300"
                }
              >
                {activeZone.rainfallMmHr} mm/hr
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={80}
              value={activeZone.rainfallMmHr}
              onChange={(e) =>
                onUpdateZone(activeZone.id, {
                  rainfallMmHr: Number(e.target.value),
                })
              }
              className="mt-1 w-full accent-amber-400"
            />
          </div>

          <div>
            <div className="flex justify-between font-semibold">
              <span>Temperature (limit {thresholds.heatC}°C)</span>
              <span
                className={
                  activeZone.temperatureC >= thresholds.heatC
                    ? "text-orange-400"
                    : "text-slate-300"
                }
              >
                {activeZone.temperatureC}°C
              </span>
            </div>
            <input
              type="range"
              min={20}
              max={50}
              value={activeZone.temperatureC}
              onChange={(e) =>
                onUpdateZone(activeZone.id, {
                  temperatureC: Number(e.target.value),
                })
              }
              className="mt-1 w-full accent-orange-400"
            />
          </div>

          <div>
            <div className="flex justify-between font-semibold">
              <span>AQI (limit {thresholds.aqi})</span>
              <span
                className={
                  activeZone.aqi >= thresholds.aqi
                    ? "text-purple-400"
                    : "text-slate-300"
                }
              >
                {activeZone.aqi}
              </span>
            </div>
            <input
              type="range"
              min={30}
              max={500}
              step={5}
              value={activeZone.aqi}
              onChange={(e) =>
                onUpdateZone(activeZone.id, { aqi: Number(e.target.value) })
              }
              className="mt-1 w-full accent-purple-400"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() =>
                onUpdateZone(activeZone.id, {
                  floodAlert: !activeZone.floodAlert,
                })
              }
              className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
                activeZone.floodAlert
                  ? "bg-amber-500 text-slate-950"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              Flood: {activeZone.floodAlert ? "YES" : "NO"}
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateZone(activeZone.id, {
                  strikeFlag: !activeZone.strikeFlag,
                })
              }
              className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
                activeZone.strikeFlag
                  ? "bg-rose-500 text-white"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              Strike: {activeZone.strikeFlag ? "YES" : "NO"}
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateZone(activeZone.id, {
                  roadClosureFlag: !activeZone.roadClosureFlag,
                })
              }
              className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
                activeZone.roadClosureFlag
                  ? "bg-orange-500 text-slate-950"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              Road Block: {activeZone.roadClosureFlag ? "YES" : "NO"}
            </button>
          </div>
        </div>
      </div>

      {/* Worker Profile & Policy Toggle */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-300 uppercase">
            <UserCheck className="h-4 w-4" /> Worker Profile
          </span>
          <button
            type="button"
            onClick={onTogglePolicy}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
              worker.hasActivePolicy
                ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                : "bg-slate-800 text-slate-300"
            }`}
          >
            <Shield className="h-3 w-3" />
            Policy: {worker.hasActivePolicy ? "Active ₹29/wk" : "None"}
          </button>
        </div>
        <select
          aria-label="Select worker persona"
          value={worker.id}
          onChange={(e) => {
            const next = PRESET_WORKERS.find((w) => w.id === e.target.value);
            if (next) onSelectWorker(next);
          }}
          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-white"
        >
          {PRESET_WORKERS.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} • {w.platform} ({w.zoneId.replace("_", " ")})
            </option>
          ))}
        </select>
      </div>

      {/* NLU Inspector & Optional LLM Key Status */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-slate-300 uppercase">
            <Cpu className="h-4 w-4 text-sky-400" /> NLU & LLM Pipeline
          </span>
          <button
            type="button"
            onClick={() => setShowKeyInput((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-700"
          >
            <KeyRound className="h-3 w-3" />
            {customApiKey ? "Key Added" : "Optional Key"}
          </button>
        </div>

        <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-400">
          <Radio className="h-3 w-3 text-emerald-400" />
          {lastNlu?.keyNotice ||
            (lastNlu?.engine === "gemini" || lastNlu?.engine === "openai"
              ? `Live LLM active (${lastNlu.engine})`
              : "LLM key not set — built-in multilingual NLU active")}
        </p>

        {showKeyInput && (
          <div className="mt-2">
            <input
              type="password"
              value={customApiKey}
              onChange={(e) => onChangeCustomApiKey(e.target.value)}
              placeholder="Optional Gemini (AIza...) or OpenAI (sk-...) key"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
            />
          </div>
        )}

        {lastNlu && (
          <div className="mt-2 rounded-lg bg-slate-900 p-2 text-[11px] font-mono text-slate-300">
            <div className="flex items-center justify-between text-sky-300">
              <span>intent: {lastNlu.intent}</span>
              <span>
                lang: {lastNlu.dominantLanguage} •{" "}
                {Math.round(lastNlu.confidence * 100)}%
              </span>
            </div>
            {lastNlu.normalizedTranscript && (
              <p className="mt-1 text-slate-400">
                norm: {lastNlu.normalizedTranscript}
              </p>
            )}
            <p className="mt-1 flex items-center gap-1 text-slate-400">
              <Activity className="h-3 w-3 text-amber-400" />
              zone={lastNlu.entities.zoneName || lastNlu.entities.cityName || "profile"} •
              disruption={lastNlu.entities.disruptionType || "auto"}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}

