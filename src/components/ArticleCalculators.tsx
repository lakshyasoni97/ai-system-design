"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Calculator, CheckCircle2, RotateCcw, Sliders } from "lucide-react";
import {
  calculateFund06RateCache,
  calculateFund07LlmGpu,
  calculateSession05VectorIndex,
  calculateSession06HybridRerank,
  calculateSession21Roofline,
  calculateSession22Ingestion,
  calculateSession23Chunking,
  calculateSession24Embeddings,
  FUND06_DEFAULT_INPUTS,
  FUND07_DEFAULT_INPUTS,
  Fund06Inputs,
  Fund07Inputs,
  SESSION05_DEFAULT_INPUTS,
  SESSION06_DEFAULT_INPUTS,
  SESSION21_DEFAULT_INPUTS,
  SESSION22_DEFAULT_INPUTS,
  SESSION23_DEFAULT_INPUTS,
  SESSION24_DEFAULT_INPUTS,
  Session05Inputs,
  Session06Inputs,
  Session21Inputs,
  Session22Inputs,
  Session23Inputs,
  Session24Inputs,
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

function Session22Calculator({ heading }: { heading?: string }) {
  const [inputs, setInputs] = useState<Session22Inputs>(SESSION22_DEFAULT_INPUTS);
  const out = useMemo(() => calculateSession22Ingestion(inputs), [inputs]);
  const maxW = Math.max(1, out.cpuWorkersNeeded, out.gpuWorkersNeeded);

  return (
    <div className="my-5 rounded-2xl border border-teal-500/35 bg-teal-500/[0.04] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-teal-500/20 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
            <Calculator className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-bold text-foreground">
              {heading || "Live Multi-Tier Ingestion & Backfill Sizer"}
            </h4>
            <p className="font-mono text-[11px] text-muted-foreground">
              Synced 1:1 with size_ingestion_fleet() in Python code below
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInputs(SESSION22_DEFAULT_INPUTS)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 font-mono text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>100M Hub (5% VLM)</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setInputs({
                ...SESSION22_DEFAULT_INPUTS,
                textPct: 20,
                ocrPct: 20,
                layoutPct: 30,
                vlmPct: 30,
                dedupDropPct: 0,
              })
            }
            className="rounded-lg border border-teal-500/35 bg-teal-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 cursor-pointer"
          >
            VLM-Heavy (No Dedup)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SliderRow
          id="s22-docs"
          label="Total Documents (Millions)"
          value={inputs.totalDocs / 1e6}
          displayValue={`${(inputs.totalDocs / 1e6).toFixed(0)}M docs`}
          min={10}
          max={200}
          step={10}
          onChange={(v) => setInputs((p) => ({ ...p, totalDocs: v * 1e6 }))}
        />
        <SliderRow
          id="s22-dedup"
          label="MinHash Near-Duplicate Drop %"
          value={inputs.dedupDropPct}
          displayValue={`${inputs.dedupDropPct}%`}
          min={0}
          max={35}
          step={2}
          onChange={(v) => setInputs((p) => ({ ...p, dedupDropPct: v }))}
        />
        <SliderRow
          id="s22-vlm"
          label="Slide / Chart VLM Route %"
          value={inputs.vlmPct}
          displayValue={`${inputs.vlmPct}%`}
          min={0}
          max={50}
          step={5}
          onChange={(v) =>
            setInputs((p) => {
              const rem = Math.max(0, 100 - v - p.layoutPct);
              const ocr = Math.min(p.ocrPct, rem);
              const text = Math.max(0, rem - ocr);
              return { ...p, vlmPct: v, ocrPct: ocr, textPct: text };
            })
          }
        />
        <SliderRow
          id="s22-sla"
          label="Backfill Window SLA (Hours)"
          value={inputs.backfillHours}
          displayValue={`${inputs.backfillHours} hrs`}
          min={12}
          max={168}
          step={12}
          onChange={(v) => setInputs((p) => ({ ...p, backfillHours: v }))}
        />
      </div>

      <div className="rounded-xl border border-teal-500/35 bg-card p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="font-mono text-xs font-bold text-foreground">
              Binding Fleet: {out.bindingLimit}
            </span>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            {(out.totalPages / 1e6).toFixed(0)}M effective pages
          </span>
        </div>
        <LimitBar
          label="CPU Text + OCR Workers (1.3× headroom)"
          valueText={`${out.cpuWorkersNeeded.toLocaleString()} workers`}
          ratioPct={(out.cpuWorkersNeeded / maxW) * 100}
          isBinding={out.bindingLimit === "CPU Text/OCR Fleet"}
        />
        <LimitBar
          label="GPU Layout + VLM Workers (1.3× headroom)"
          valueText={`${out.gpuWorkersNeeded.toLocaleString()} GPUs`}
          ratioPct={(out.gpuWorkersNeeded / maxW) * 100}
          isBinding={out.bindingLimit === "GPU Layout/VLM Fleet"}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Unique Docs</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {(out.effDocs / 1e6).toFixed(1)}M
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">CPU Workers</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.cpuWorkersNeeded.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">GPU Workers</div>
          <div className="mt-0.5 font-mono text-base font-bold text-teal-600 dark:text-teal-400">
            {out.gpuWorkersNeeded.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">VLM Backfill Cost</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            ${Math.round(out.vlmBackfillCostUsd).toLocaleString()}
          </div>
        </div>
      </div>
    </div>
  );
}

function Session23Calculator({ heading }: { heading?: string }) {
  const [inputs, setInputs] = useState<Session23Inputs>(SESSION23_DEFAULT_INPUTS);
  const out = useMemo(() => calculateSession23Chunking(inputs), [inputs]);
  const maxPct = Math.max(100, out.ramUtilPct, out.ctxUtilPct);

  return (
    <div className="my-5 rounded-2xl border border-teal-500/35 bg-teal-500/[0.04] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-teal-500/20 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
            <Calculator className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-bold text-foreground">
              {heading || "Live Chunk Size: Index RAM vs. Context Window Sizer"}
            </h4>
            <p className="font-mono text-[11px] text-muted-foreground">
              Synced 1:1 with evaluate_chunking() in Python code below
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInputs(SESSION23_DEFAULT_INPUTS)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 font-mono text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>512-tok Balanced</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setInputs({
                ...SESSION23_DEFAULT_INPUTS,
                chunkTokens: 128,
                overlapPct: 25,
                parentMult: 1.0,
              })
            }
            className="rounded-lg border border-teal-500/35 bg-teal-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 cursor-pointer"
          >
            Flip to RAM-Bound (128-tok)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SliderRow
          id="s23-chunk"
          label="Chunk Size (Tokens)"
          value={inputs.chunkTokens}
          displayValue={`${inputs.chunkTokens} tok`}
          min={128}
          max={1536}
          step={64}
          onChange={(v) => setInputs((p) => ({ ...p, chunkTokens: v }))}
        />
        <SliderRow
          id="s23-ov"
          label="Overlap %"
          value={inputs.overlapPct}
          displayValue={`${inputs.overlapPct}%`}
          min={0}
          max={40}
          step={5}
          onChange={(v) => setInputs((p) => ({ ...p, overlapPct: v }))}
        />
        <SliderRow
          id="s23-topk"
          label="Retrieved Chunks (top_k)"
          value={inputs.topK}
          displayValue={`${inputs.topK}`}
          min={3}
          max={25}
          step={1}
          onChange={(v) => setInputs((p) => ({ ...p, topK: v }))}
        />
        <SliderRow
          id="s23-pmult"
          label="Parent-Child Expansion"
          value={inputs.parentMult}
          displayValue={`${inputs.parentMult.toFixed(1)}×`}
          min={1.0}
          max={4.0}
          step={0.5}
          onChange={(v) => setInputs((p) => ({ ...p, parentMult: v }))}
        />
      </div>

      <div
        className={`rounded-xl border p-3.5 space-y-2.5 ${
          out.overBudget ? "border-rose-500/40 bg-rose-500/10" : "border-teal-500/35 bg-card"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {out.overBudget ? (
              <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
            )}
            <span className="font-mono text-xs font-bold text-foreground">
              Binding Limit: {out.bindingLimit}
              {out.overBudget ? " (Over Budget!)" : " (Within Budget)"}
            </span>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            Stride: {out.stride} tok
          </span>
        </div>
        <LimitBar
          label="Vector Index RAM vs 300 GB Budget"
          valueText={`${out.indexRamGb.toFixed(1)} GB (${out.ramUtilPct.toFixed(0)}%)`}
          ratioPct={(out.ramUtilPct / maxPct) * 100}
          isBinding={out.bindingLimit === "Index RAM Budget"}
        />
        <LimitBar
          label="Retrieved Context vs 8,000 Token Budget"
          valueText={`${out.retrievedTokens.toLocaleString()} tok (${out.ctxUtilPct.toFixed(0)}%)`}
          ratioPct={(out.ctxUtilPct / maxPct) * 100}
          isBinding={out.bindingLimit === "Context Token Budget"}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Chunks / Doc</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.chunksPerDoc}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Total Vectors</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {(out.totalChunks / 1e6).toFixed(0)}M
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Index RAM</div>
          <div className="mt-0.5 font-mono text-base font-bold text-teal-600 dark:text-teal-400">
            {out.indexRamGb.toFixed(1)} GB
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Prompt Context</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.retrievedTokens.toLocaleString()} tok
          </div>
        </div>
      </div>
    </div>
  );
}

function Session24Calculator({ heading }: { heading?: string }) {
  const [inputs, setInputs] = useState<Session24Inputs>(SESSION24_DEFAULT_INPUTS);
  const out = useMemo(() => calculateSession24Embeddings(inputs), [inputs]);
  const maxPct = Math.max(100, out.ramUtilPct, out.slaUtilPct);

  return (
    <div className="my-5 rounded-2xl border border-teal-500/35 bg-teal-500/[0.04] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-teal-500/20 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
            <Calculator className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-bold text-foreground">
              {heading || "Live Matryoshka & Shadow-Index Migration Sizer"}
            </h4>
            <p className="font-mono text-[11px] text-muted-foreground">
              Synced 1:1 with plan_embedding_migration() in Python code below
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInputs(SESSION24_DEFAULT_INPUTS)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 font-mono text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>512d INT8 Target</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setInputs({
                ...SESSION24_DEFAULT_INPUTS,
                newDims: 1536,
                newBytes: 4,
                numGpus: 8,
              })
            }
            className="rounded-lg border border-teal-500/35 bg-teal-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 cursor-pointer"
          >
            Full 1536d FP32 Shadow
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <span className="block text-xs font-medium text-foreground">
            New Matryoshka Dimensions
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {[256, 512, 768, 1536].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setInputs((p) => ({ ...p, newDims: d }))}
                className={`rounded-xl border px-2 py-1.5 font-mono text-[11px] font-semibold cursor-pointer ${
                  inputs.newDims === d
                    ? "border-teal-500 bg-teal-600 text-white"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <span className="block text-xs font-medium text-foreground">
            New Vector Dtype
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { label: "INT8 (1 B)", val: 1 },
              { label: "FP32 (4 B)", val: 4 },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => setInputs((p) => ({ ...p, newBytes: opt.val }))}
                className={`rounded-xl border px-2 py-1.5 font-mono text-[11px] font-semibold cursor-pointer ${
                  inputs.newBytes === opt.val
                    ? "border-teal-500 bg-teal-600 text-white"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <SliderRow
          id="s24-gpus"
          label="Backfill Embedding GPUs"
          value={inputs.numGpus}
          displayValue={`${inputs.numGpus} GPUs`}
          min={4}
          max={64}
          step={4}
          onChange={(v) => setInputs((p) => ({ ...p, numGpus: v }))}
        />
        <SliderRow
          id="s24-ram"
          label="Cluster RAM Budget (Dual-Write)"
          value={inputs.ramBudgetGb}
          displayValue={`${inputs.ramBudgetGb} GB`}
          min={400}
          max={2000}
          step={50}
          onChange={(v) => setInputs((p) => ({ ...p, ramBudgetGb: v }))}
        />
      </div>

      <div
        className={`rounded-xl border p-3.5 space-y-2.5 ${
          out.overLimit ? "border-rose-500/40 bg-rose-500/10" : "border-teal-500/35 bg-card"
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
              {out.overLimit ? " (Exceeds Window/RAM!)" : " (Safe Cutover)"}
            </span>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            Post-cutover savings: {out.steadySavingsPct.toFixed(1)}%
          </span>
        </div>
        <LimitBar
          label="Dual-Write Shadow Peak RAM (Old + New)"
          valueText={`${out.shadowPeakRamGb.toFixed(0)} GB / ${inputs.ramBudgetGb} GB (${out.ramUtilPct.toFixed(0)}%)`}
          ratioPct={(out.ramUtilPct / maxPct) * 100}
          isBinding={out.bindingLimit === "Shadow Migration Peak RAM"}
        />
        <LimitBar
          label="Backfill Re-Embed Time vs 72h SLA"
          valueText={`${out.backfillHours.toFixed(1)}h / ${inputs.slaHours}h (${out.slaUtilPct.toFixed(0)}%)`}
          ratioPct={(out.slaUtilPct / maxPct) * 100}
          isBinding={out.bindingLimit === "Backfill GPU Time SLA"}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Legacy RAM</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.oldRamGb.toFixed(0)} GB
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">New Index RAM</div>
          <div className="mt-0.5 font-mono text-base font-bold text-teal-600 dark:text-teal-400">
            {out.newRamGb.toFixed(1)} GB
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Shadow Peak</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.shadowPeakRamGb.toFixed(0)} GB
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Backfill ETA</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.backfillHours.toFixed(1)} hrs
          </div>
        </div>
      </div>
    </div>
  );
}

function Session05Calculator({ heading }: { heading?: string }) {
  const [inputs, setInputs] = useState<Session05Inputs>(SESSION05_DEFAULT_INPUTS);
  const out = useMemo(() => calculateSession05VectorIndex(inputs), [inputs]);
  const maxShards = Math.max(1, out.shardsRam, out.shardsQps);

  return (
    <div className="my-5 rounded-2xl border border-teal-500/35 bg-teal-500/[0.04] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-teal-500/20 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
            <Calculator className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-bold text-foreground">
              {heading || "Live 100M-Vector HNSW RAM, QPS & Post-Filter Sizer"}
            </h4>
            <p className="font-mono text-[11px] text-muted-foreground">
              Synced 1:1 with size_vector_cluster() in Python code below
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInputs(SESSION05_DEFAULT_INPUTS)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 font-mono text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>INT8 + 10% Filter</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setInputs({
                ...SESSION05_DEFAULT_INPUTS,
                bytesPerDim: 0.125,
                peakQps: 1500,
                filterSelectivityPct: 1.0,
              })
            }
            className="rounded-lg border border-teal-500/35 bg-teal-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 cursor-pointer"
          >
            Flip to QPS-Bound + 1% Filter
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <span className="block text-xs font-medium text-foreground">
            Vector Quantization (1,536-d)
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { label: "FP32", val: 4.0 },
              { label: "INT8", val: 1.0 },
              { label: "PQ", val: 0.25 },
              { label: "1-Bit", val: 0.125 },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setInputs((p) => ({ ...p, bytesPerDim: opt.val }))}
                className={`rounded-xl border px-2 py-1.5 font-mono text-[11px] font-semibold cursor-pointer ${
                  inputs.bytesPerDim === opt.val
                    ? "border-teal-500 bg-teal-600 text-white"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <SliderRow
          id="s05-m"
          label="HNSW Edges (M)"
          value={inputs.hnswM}
          displayValue={`M = ${inputs.hnswM}`}
          min={8}
          max={48}
          step={8}
          onChange={(v) => setInputs((p) => ({ ...p, hnswM: v }))}
        />
        <SliderRow
          id="s05-qps"
          label="Peak Search QPS"
          value={inputs.peakQps}
          displayValue={`${inputs.peakQps} QPS`}
          min={50}
          max={2000}
          step={50}
          onChange={(v) => setInputs((p) => ({ ...p, peakQps: v }))}
        />
        <SliderRow
          id="s05-sel"
          label="RBAC Filter Selectivity %"
          value={inputs.filterSelectivityPct}
          displayValue={`${inputs.filterSelectivityPct}%`}
          min={1}
          max={100}
          step={1}
          onChange={(v) =>
            setInputs((p) => ({ ...p, filterSelectivityPct: v }))
          }
        />
      </div>

      <div className="rounded-xl border border-teal-500/35 bg-card p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="font-mono text-xs font-bold text-foreground">
              Binding Limit: {out.bindingLimit} → {out.shardsNeeded} Shards (64 GB/shard)
            </span>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            Post-filter survivors (top-{inputs.topK}): {out.postFilterSurvivors}
          </span>
        </div>
        <LimitBar
          label="Shards Needed for RAM (Vectors + HNSW Graph)"
          valueText={`${out.shardsRam} shards (${out.totalIndexGb.toFixed(1)} GB total)`}
          ratioPct={(out.shardsRam / maxShards) * 100}
          isBinding={out.bindingLimit === "Shard RAM Capacity"}
        />
        <LimitBar
          label="Shards Needed for Peak QPS (1.3× headroom)"
          valueText={`${out.shardsQps} shards`}
          ratioPct={(out.shardsQps / maxShards) * 100}
          isBinding={out.bindingLimit === "Shard QPS Throughput"}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Vector Bytes</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.vectorGb.toFixed(1)} GB
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">HNSW Graph</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.graphGb.toFixed(1)} GB
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Shards Required</div>
          <div className="mt-0.5 font-mono text-base font-bold text-teal-600 dark:text-teal-400">
            {out.shardsNeeded}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Post-Filter Hits</div>
          <div
            className={`mt-0.5 font-mono text-base font-bold ${
              out.postFilterSurvivors < 1 ? "text-rose-500" : "text-foreground"
            }`}
          >
            {out.postFilterSurvivors} / {inputs.topK}
          </div>
        </div>
      </div>
    </div>
  );
}

function Session06Calculator({ heading }: { heading?: string }) {
  const [inputs, setInputs] = useState<Session06Inputs>(SESSION06_DEFAULT_INPUTS);
  const out = useMemo(() => calculateSession06HybridRerank(inputs), [inputs]);

  return (
    <div className="my-5 rounded-2xl border border-teal-500/35 bg-teal-500/[0.04] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-teal-500/20 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
            <Calculator className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-bold text-foreground">
              {heading || "Live Two-Stage Hybrid Retrieval & Rerank Budget Sizer"}
            </h4>
            <p className="font-mono text-[11px] text-muted-foreground">
              Synced 1:1 with size_rerank_pipeline() in Python code below
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInputs(SESSION06_DEFAULT_INPUTS)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 font-mono text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>BGE-Large (K=100)</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setInputs({
                ...SESSION06_DEFAULT_INPUTS,
                rerankK: 200,
                msPerBatch: 85,
                gpuBatchesPerSec: 12,
              })
            }
            className="rounded-lg border border-teal-500/35 bg-teal-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 cursor-pointer"
          >
            Heavy LLM Reranker (Blows SLO)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SliderRow
          id="s06-k"
          label="Stage 2 Candidates (rerank_k)"
          value={inputs.rerankK}
          displayValue={`Top ${inputs.rerankK}`}
          min={20}
          max={250}
          step={10}
          onChange={(v) => setInputs((p) => ({ ...p, rerankK: v }))}
        />
        <SliderRow
          id="s06-batch"
          label="Reranker Batch Size"
          value={inputs.batchSize}
          displayValue={`${inputs.batchSize} pairs`}
          min={8}
          max={64}
          step={8}
          onChange={(v) => setInputs((p) => ({ ...p, batchSize: v }))}
        />
        <SliderRow
          id="s06-ms"
          label="Cross-Encoder ms / Batch"
          value={inputs.msPerBatch}
          displayValue={`${inputs.msPerBatch} ms`}
          min={10}
          max={100}
          step={5}
          onChange={(v) =>
            setInputs((p) => ({
              ...p,
              msPerBatch: v,
              gpuBatchesPerSec: Math.round(1000 / v),
            }))
          }
        />
        <SliderRow
          id="s06-qps"
          label="Peak Search QPS"
          value={inputs.peakQps}
          displayValue={`${inputs.peakQps} QPS`}
          min={20}
          max={250}
          step={10}
          onChange={(v) => setInputs((p) => ({ ...p, peakQps: v }))}
        />
      </div>

      <div
        className={`rounded-xl border p-3.5 space-y-2.5 ${
          out.overBudget ? "border-rose-500/40 bg-rose-500/10" : "border-teal-500/35 bg-card"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {out.overBudget ? (
              <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
            )}
            <span className="font-mono text-xs font-bold text-foreground">
              {out.budgetStatus}: {out.totalRetrievalMs.toFixed(0)}ms / {inputs.latencyBudgetMs}ms P99
            </span>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            {out.batchesPerQuery} batches/query
          </span>
        </div>
        <LimitBar
          label="Stage 1 Parallel (max(BM25, Dense) + RRF)"
          valueText={`${out.stage1Ms.toFixed(0)} ms`}
          ratioPct={(out.stage1Ms / Math.max(1, inputs.latencyBudgetMs)) * 100}
          isBinding={false}
        />
        <LimitBar
          label="Total Retrieval + Rerank P99 Latency"
          valueText={`${out.totalRetrievalMs.toFixed(0)} ms (${out.latencyUtilPct.toFixed(0)}% of budget)`}
          ratioPct={Math.min(100, out.latencyUtilPct)}
          isBinding={true}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Stage 1 Recall</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.stage1Ms.toFixed(0)} ms
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Stage 2 Rerank</div>
          <div className="mt-0.5 font-mono text-base font-bold text-foreground">
            {out.stage2Ms.toFixed(0)} ms
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Total Retrieval</div>
          <div
            className={`mt-0.5 font-mono text-base font-bold ${
              out.overBudget ? "text-rose-500" : "text-teal-600 dark:text-teal-400"
            }`}
          >
            {out.totalRetrievalMs.toFixed(0)} ms
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Rerank GPUs</div>
          <div className="mt-0.5 font-mono text-base font-bold text-teal-600 dark:text-teal-400">
            {out.rerankGpusNeeded} L4s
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
    case "session-22-ingestion":
      return <Session22Calculator heading={heading} />;
    case "session-23-chunking":
      return <Session23Calculator heading={heading} />;
    case "session-24-embeddings":
      return <Session24Calculator heading={heading} />;
    case "session-05-vector-index":
      return <Session05Calculator heading={heading} />;
    case "session-06-hybrid-rerank":
      return <Session06Calculator heading={heading} />;
    default:
      return null;
  }
}
