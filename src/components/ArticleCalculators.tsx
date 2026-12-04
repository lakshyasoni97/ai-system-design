"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Calculator, CheckCircle2, RotateCcw, Sliders } from "lucide-react";
import {
  calculateFund06RateCache,
  calculateFund07LlmGpu,
  calculateSession21Roofline,
  FUND06_DEFAULT_INPUTS,
  FUND07_DEFAULT_INPUTS,
  Fund06Inputs,
  Fund07Inputs,
  SESSION21_DEFAULT_INPUTS,
  Session21Inputs,
} from "@/lib/calculatorFormulas";

function SliderRow({
  id,
  label,
  value,
  displayValue,
  min,
  max,
  step,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="font-medium text-foreground">
          {label}
        </label>
        <span className="font-mono font-semibold text-teal-600 dark:text-teal-400">
          {displayValue}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-teal-600 dark:accent-teal-400 cursor-pointer"
      />
    </div>
  );
}

function LimitBar({
  label,
  valueText,
  ratioPct,
  isBinding,
}: {
  label: string;
  valueText: string;
  ratioPct: number;
  isBinding: boolean;
}) {
  const clamped = Math.min(100, Math.max(4, ratioPct));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span
          className={
            isBinding
              ? "font-semibold text-teal-700 dark:text-teal-300"
              : "text-muted-foreground"
          }
        >
          {label} {isBinding ? "← Binding" : ""}
        </span>
        <span className="font-mono text-xs font-semibold text-foreground">
          {valueText}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full transition-all duration-150 ${
            isBinding
              ? "bg-teal-600 dark:bg-teal-400"
              : "bg-slate-400/60 dark:bg-slate-500/60"
          }`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

function Fund06Calculator({ heading }: { heading?: string }) {
  const [inputs, setInputs] = useState<Fund06Inputs>(FUND06_DEFAULT_INPUTS);
  const out = useMemo(() => calculateFund06RateCache(inputs), [inputs]);
  const maxPct = Math.max(100, out.rpmUtilPct, out.tpmUtilPct);

  return (
    <div className="my-5 rounded-2xl border border-teal-500/35 bg-teal-500/[0.04] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-teal-500/20 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
            <Calculator className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-bold text-foreground">
              {heading || "Live Rate-Limit & AI Cache Calculator"}
            </h4>
            <p className="font-mono text-[11px] text-muted-foreground">
              Synced 1:1 with Python Lua bucket &amp; layered latency formulas
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInputs(FUND06_DEFAULT_INPUTS)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 font-mono text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>HR Example</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setInputs({
                ...FUND06_DEFAULT_INPUTS,
                requestsPerMin: 260,
                inputTokens: 250,
                actualOutputTokens: 120,
                estOutputTokens: 300,
              })
            }
            className="rounded-lg border border-teal-500/35 bg-teal-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 cursor-pointer"
          >
            Flip to RPM-Bound
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SliderRow
          id="f6-rpm"
          label="Incoming Requests / Min"
          value={inputs.requestsPerMin}
          displayValue={`${inputs.requestsPerMin} req/m`}
          min={20}
          max={400}
          step={10}
          onChange={(v) => setInputs((p) => ({ ...p, requestsPerMin: v }))}
        />
        <SliderRow
          id="f6-in"
          label="Avg Input Tokens / Call"
          value={inputs.inputTokens}
          displayValue={`${inputs.inputTokens.toLocaleString()} tok`}
          min={100}
          max={6000}
          step={100}
          onChange={(v) => setInputs((p) => ({ ...p, inputTokens: v }))}
        />
        <SliderRow
          id="f6-out"
          label="Avg Actual Output Tokens"
          value={inputs.actualOutputTokens}
          displayValue={`${inputs.actualOutputTokens} tok`}
          min={50}
          max={1500}
          step={50}
          onChange={(v) => setInputs((p) => ({ ...p, actualOutputTokens: v }))}
        />
        <SliderRow
          id="f6-l2"
          label="L2 Semantic Cache Hit %"
          value={inputs.l2SemanticHitPct}
          displayValue={`${inputs.l2SemanticHitPct}%`}
          min={0}
          max={70}
          step={5}
          onChange={(v) => setInputs((p) => ({ ...p, l2SemanticHitPct: v }))}
        />
        <SliderRow
          id="f6-maxrpm"
          label="Tenant Max RPM Quota"
          value={inputs.maxRpm}
          displayValue={`${inputs.maxRpm} RPM`}
          min={60}
          max={500}
          step={20}
          onChange={(v) => setInputs((p) => ({ ...p, maxRpm: v }))}
        />
        <SliderRow
          id="f6-maxtpm"
          label="Tenant Max TPM Quota"
          value={inputs.maxTpm}
          displayValue={`${Math.round(inputs.maxTpm / 1000)}k TPM`}
          min={50_000}
          max={800_000}
          step={25_000}
          onChange={(v) => setInputs((p) => ({ ...p, maxTpm: v }))}
        />
      </div>

      {/* Binding Limit Banner */}
      <div
        className={`rounded-xl border p-3.5 space-y-2.5 ${
          out.overLimit
            ? "border-rose-500/40 bg-rose-500/10"
            : "border-teal-500/35 bg-card"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {out.overLimit ? (
              <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
            )}
            <span className="font-mono text-xs font-bold text-foreground">
              Binding Limit: {out.bindingLimit}
              {out.overLimit ? " (429 Throttled!)" : " (Within Quota)"}
            </span>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            Break-even L2 hit: &gt;{out.semanticBreakEvenPct.toFixed(1)}%
          </span>
        </div>

        <LimitBar
          label="RPM Bucket Utilization"
          valueText={`${out.effectiveLlmRpm.toFixed(0)} / ${inputs.maxRpm} (${out.rpmUtilPct.toFixed(0)}%)`}
          ratioPct={(out.rpmUtilPct / maxPct) * 100}
          isBinding={out.bindingLimit === "RPM Quota"}
        />
        <LimitBar
          label="TPM Bucket Utilization (Post-Refund)"
          valueText={`${Math.round(out.settledTpmDemand).toLocaleString()} / ${inputs.maxTpm.toLocaleString()} (${out.tpmUtilPct.toFixed(0)}%)`}
          ratioPct={(out.tpmUtilPct / maxPct) * 100}
          isBinding={out.bindingLimit === "TPM Quota"}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">LLM Calls / Min</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.effectiveLlmRpm.toFixed(0)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Pre-Auth Hold</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.reservedTokensPerCall.toLocaleString()} tok
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Post-Stream Refund</div>
          <div className="mt-0.5 font-mono text-base font-bold text-teal-600 dark:text-teal-400">
            {out.refundedTokensPerCall >= 0 ? "+" : ""}
            {out.refundedTokensPerCall} tok
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Effective Latency</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {Math.round(out.effectiveLatencyMs)} ms
          </div>
        </div>
      </div>
    </div>
  );
}

function Fund07Calculator({ heading }: { heading?: string }) {
  const [inputs, setInputs] = useState<Fund07Inputs>(FUND07_DEFAULT_INPUTS);
  const out = useMemo(() => calculateFund07LlmGpu(inputs), [inputs]);
  const maxGpus = Math.max(1, out.gpusCompute, out.gpusMemory);

  return (
    <div className="my-5 rounded-2xl border border-teal-500/35 bg-teal-500/[0.04] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-teal-500/20 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
            <Calculator className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-bold text-foreground">
              {heading || "Live Dual-Constraint LLM Capacity & Cost Calculator"}
            </h4>
            <p className="font-mono text-[11px] text-muted-foreground">
              Synced 1:1 with estimate() in Python code below
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInputs(FUND07_DEFAULT_INPUTS)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 font-mono text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Bank Example</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setInputs({
                ...FUND07_DEFAULT_INPUTS,
                inputTokens: 16_000,
                kvKbPerToken: 320,
              })
            }
            className="rounded-lg border border-teal-500/35 bg-teal-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 cursor-pointer"
          >
            Flip to Memory-Bound (16k + 70B)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SliderRow
          id="f7-dau"
          label="Daily Active Users (DAU)"
          value={inputs.dau}
          displayValue={inputs.dau.toLocaleString()}
          min={1000}
          max={100_000}
          step={1000}
          onChange={(v) => setInputs((p) => ({ ...p, dau: v }))}
        />
        <SliderRow
          id="f7-calls"
          label="LLM Fan-Out Calls / User Turn"
          value={inputs.llmCallsPerRequest}
          displayValue={`${inputs.llmCallsPerRequest}x`}
          min={1}
          max={10}
          step={1}
          onChange={(v) => setInputs((p) => ({ ...p, llmCallsPerRequest: v }))}
        />
        <SliderRow
          id="f7-in"
          label="Input Prompt Tokens / Call"
          value={inputs.inputTokens}
          displayValue={`${inputs.inputTokens.toLocaleString()} tok`}
          min={500}
          max={32_000}
          step={500}
          onChange={(v) => setInputs((p) => ({ ...p, inputTokens: v }))}
        />
        <SliderRow
          id="f7-out"
          label="Output Tokens / Call"
          value={inputs.outputTokens}
          displayValue={`${inputs.outputTokens} tok`}
          min={50}
          max={1000}
          step={50}
          onChange={(v) => setInputs((p) => ({ ...p, outputTokens: v }))}
        />
        <SliderRow
          id="f7-kv"
          label="KV Cache / Token (128 KB 8B · 320 KB 70B)"
          value={inputs.kvKbPerToken}
          displayValue={`${inputs.kvKbPerToken} KB/tok`}
          min={64}
          max={320}
          step={64}
          onChange={(v) => setInputs((p) => ({ ...p, kvKbPerToken: v }))}
        />
        <SliderRow
          id="f7-res"
          label="Agent Resolution Rate"
          value={Math.round(inputs.resolutionRate * 100)}
          displayValue={`${Math.round(inputs.resolutionRate * 100)}%`}
          min={20}
          max={95}
          step={5}
          onChange={(v) => setInputs((p) => ({ ...p, resolutionRate: v / 100 }))}
        />
      </div>

      {/* Binding Limit Banner */}
      <div className="rounded-xl border border-teal-500/35 bg-card p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="font-mono text-xs font-bold text-foreground">
              Binding Limit: {out.bindingLimit} → {out.gpusNeeded} GPUs (with {inputs.headroom}× headroom)
            </span>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            {Math.round(out.concurrentStreams)} live streams
          </span>
        </div>

        <LimitBar
          label="Decode Compute Constraint"
          valueText={`${out.gpusCompute.toFixed(2)} GPUs`}
          ratioPct={(out.gpusCompute / maxGpus) * 100}
          isBinding={out.bindingLimit === "Decode Compute"}
        />
        <LimitBar
          label="KV-Cache Memory Constraint"
          valueText={`${out.gpusMemory.toFixed(2)} GPUs (${out.kvGb.toFixed(1)} GB KV)`}
          ratioPct={(out.gpusMemory / maxGpus) * 100}
          isBinding={out.bindingLimit === "KV-Cache Memory"}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Peak LLM QPS</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.peakLlmQps.toFixed(1)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Self-Host GPUs</div>
          <div className="mt-0.5 font-mono text-base font-bold text-teal-600 dark:text-teal-400">
            {out.gpusNeeded} GPUs
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">API Cost / 1k Turns</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            ${out.costPer1kRequestsUsd.toFixed(2)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Cost / Resolved Ticket</div>
          <div className="mt-0.5 font-mono text-base font-bold text-teal-600 dark:text-teal-400">
            ${out.costPerResolvedTaskUsd.toFixed(3)}
          </div>
        </div>
      </div>
    </div>
  );
}

function Session21Calculator({ heading }: { heading?: string }) {
  const [inputs, setInputs] = useState<Session21Inputs>(SESSION21_DEFAULT_INPUTS);
  const out = useMemo(() => calculateSession21Roofline(inputs), [inputs]);
  const maxRep = Math.max(
    1,
    Number.isFinite(out.replicasMem) ? out.replicasMem : 0,
    out.replicasBw
  );

  return (
    <div className="my-5 rounded-2xl border border-teal-500/35 bg-teal-500/[0.04] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-teal-500/20 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
            <Calculator className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-bold text-foreground">
              {heading || "Live Roofline, KV-Cache & Fertility Sizer"}
            </h4>
            <p className="font-mono text-[11px] text-muted-foreground">
              Synced 1:1 with size_inference_fleet() in Python code below
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInputs(SESSION21_DEFAULT_INPUTS)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 font-mono text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>English 70B-FP8</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setInputs({
                ...SESSION21_DEFAULT_INPUTS,
                langFertilityMult: 2.2,
                promptTokens: 3000,
                kvBytes: 2.0,
              })
            }
            className="rounded-lg border border-teal-500/35 bg-teal-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 cursor-pointer"
          >
            Hindi 2.2× Fertility
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SliderRow
          id="s21-qps"
          label="Peak QPS"
          value={inputs.peakQps}
          displayValue={`${inputs.peakQps} QPS`}
          min={5}
          max={80}
          step={5}
          onChange={(v) => setInputs((p) => ({ ...p, peakQps: v }))}
        />
        <SliderRow
          id="s21-in"
          label="Prompt Tokens (Base)"
          value={inputs.promptTokens}
          displayValue={`${inputs.promptTokens.toLocaleString()} tok`}
          min={500}
          max={24000}
          step={500}
          onChange={(v) => setInputs((p) => ({ ...p, promptTokens: v }))}
        />
        <SliderRow
          id="s21-out"
          label="Output Tokens (Base)"
          value={inputs.outputTokens}
          displayValue={`${inputs.outputTokens} tok`}
          min={100}
          max={1000}
          step={50}
          onChange={(v) => setInputs((p) => ({ ...p, outputTokens: v }))}
        />
        <SliderRow
          id="s21-fert"
          label="Tokenizer Fertility (1.0× EN · 2.2× Indic)"
          value={inputs.langFertilityMult}
          displayValue={`${inputs.langFertilityMult.toFixed(1)}×`}
          min={1.0}
          max={3.0}
          step={0.2}
          onChange={(v) => setInputs((p) => ({ ...p, langFertilityMult: v }))}
        />
        <div className="space-y-1">
          <span className="block text-xs font-medium text-foreground">
            Weight Precision (70B Params)
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { label: "FP8 (1 B · 70 GB)", val: 1.0 },
              { label: "FP16 (2 B · 140 GB)", val: 2.0 },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => setInputs((p) => ({ ...p, weightBytes: opt.val }))}
                className={`rounded-xl border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  inputs.weightBytes === opt.val
                    ? "border-teal-500 bg-teal-600 text-white"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1">
          <span className="block text-xs font-medium text-foreground">
            KV Cache Precision
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { label: "FP16 KV (320 KB/tok)", val: 2.0 },
              { label: "FP8 KV (160 KB/tok)", val: 1.0 },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => setInputs((p) => ({ ...p, kvBytes: opt.val }))}
                className={`rounded-xl border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  inputs.kvBytes === opt.val
                    ? "border-teal-500 bg-teal-600 text-white"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Binding Limit Banner */}
      <div
        className={`rounded-xl border p-3.5 space-y-2.5 ${
          out.bindingLimit === "Weights Exceed HBM"
            ? "border-rose-500/40 bg-rose-500/10"
            : "border-teal-500/35 bg-card"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {out.bindingLimit === "Weights Exceed HBM" ? (
              <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />
            ) : (
              <Sliders className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
            )}
            <span className="font-mono text-xs font-bold text-foreground">
              Binding Limit: {out.bindingLimit}
              {out.totalGpus > 0 ? ` → ${out.totalGpus} H100s (${out.replicasNeeded}× TP2)` : ""}
            </span>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            Usable KV HBM: {out.usableKvGb.toFixed(0)} GB/replica
          </span>
        </div>

        <LimitBar
          label="Decode HBM Bandwidth Replicas"
          valueText={`${out.replicasBw.toFixed(2)} replicas`}
          ratioPct={(out.replicasBw / maxRep) * 100}
          isBinding={out.bindingLimit === "Decode HBM Bandwidth"}
        />
        <LimitBar
          label="KV-Cache HBM Memory Replicas"
          valueText={
            Number.isFinite(out.replicasMem)
              ? `${out.replicasMem.toFixed(2)} replicas`
              : "OOM (Weights > 90% HBM)"
          }
          ratioPct={
            Number.isFinite(out.replicasMem)
              ? (out.replicasMem / maxRep) * 100
              : 100
          }
          isBinding={
            out.bindingLimit === "KV-Cache HBM Memory" ||
            out.bindingLimit === "Weights Exceed HBM"
          }
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Effective Tokens</div>
          <div className="mt-0.5 font-mono text-sm sm:text-base font-bold text-foreground">
            {out.effIn.toLocaleString()} / {out.effOut}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">KV / Token</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.kvKbPerToken.toFixed(0)} KB
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Live Streams</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {Math.round(out.concurrentStreams)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Total H100 GPUs</div>
          <div className="mt-0.5 font-mono text-base font-bold text-teal-600 dark:text-teal-400">
            {out.totalGpus > 0 ? `${out.totalGpus} GPUs` : "Needs TP≥4"}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ArticleCalculatorBlock({
  calculatorId,
  heading,
}: {
  calculatorId: string;
  heading?: string;
}) {
  switch (calculatorId) {
    case "fund-06-rate-cache":
      return <Fund06Calculator heading={heading} />;
    case "fund-07-llm-gpu":
      return <Fund07Calculator heading={heading} />;
    case "session-21-roofline":
      return <Session21Calculator heading={heading} />;
    default:
      return null;
  }
}
