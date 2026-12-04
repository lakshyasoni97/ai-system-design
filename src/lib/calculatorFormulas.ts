// Shared formula engine synced 1:1 with the Python code snippets in Tier 2 Deep Dive.

export const SECONDS_PER_DAY = 86_400;

// ---------------------------------------------------------------------------
// 1. fund-06: Dual RPM + TPM Rate Limiter & Layered AI Cache
// ---------------------------------------------------------------------------

export interface Fund06Inputs {
  requestsPerMin: number;
  inputTokens: number;
  estOutputTokens: number;
  actualOutputTokens: number;
  l1ExactHitPct: number;
  l2SemanticHitPct: number;
  llmLatencyMs: number;
  maxRpm: number;
  maxTpm: number;
}

export const FUND06_DEFAULT_INPUTS: Fund06Inputs = {
  requestsPerMin: 120,
  inputTokens: 1800,
  estOutputTokens: 800,
  actualOutputTokens: 400,
  l1ExactHitPct: 15,
  l2SemanticHitPct: 25,
  llmLatencyMs: 2500,
  maxRpm: 180,
  maxTpm: 250_000,
};

export interface Fund06Outputs {
  effectiveHitPct: number;
  effectiveLlmRpm: number;
  reservedTokensPerCall: number;
  actualTokensPerCall: number;
  refundedTokensPerCall: number;
  preAuthTpmDemand: number;
  settledTpmDemand: number;
  rpmUtilPct: number;
  tpmUtilPct: number;
  bindingLimit: "TPM Quota" | "RPM Quota";
  overLimit: boolean;
  effectiveLatencyMs: number;
  semanticBreakEvenPct: number;
}

export function calculateFund06RateCache(i: Fund06Inputs): Fund06Outputs {
  const l1Frac = Math.min(1, Math.max(0, i.l1ExactHitPct / 100));
  const l2Frac = Math.min(1 - l1Frac, Math.max(0, i.l2SemanticHitPct / 100));
  const missFrac = Math.max(0, 1 - l1Frac - l2Frac);

  const effectiveLlmRpm = i.requestsPerMin * missFrac;
  const reservedTokensPerCall = i.inputTokens + i.estOutputTokens;
  const actualTokensPerCall = i.inputTokens + i.actualOutputTokens;
  const refundedTokensPerCall = reservedTokensPerCall - actualTokensPerCall;

  const preAuthTpmDemand = effectiveLlmRpm * reservedTokensPerCall;
  const settledTpmDemand = effectiveLlmRpm * actualTokensPerCall;

  const rpmUtilPct = (effectiveLlmRpm / Math.max(1, i.maxRpm)) * 100;
  const tpmUtilPct = (settledTpmDemand / Math.max(1, i.maxTpm)) * 100;

  const bindingLimit = tpmUtilPct >= rpmUtilPct ? "TPM Quota" : "RPM Quota";
  const overLimit = effectiveLlmRpm > i.maxRpm || settledTpmDemand > i.maxTpm;

  const effectiveLatencyMs =
    l1Frac * 0.5 + l2Frac * 20.0 + missFrac * i.llmLatencyMs;
  const semanticBreakEvenPct = (20.0 / Math.max(1, i.llmLatencyMs)) * 100;

  return {
    effectiveHitPct: (l1Frac + l2Frac) * 100,
    effectiveLlmRpm,
    reservedTokensPerCall,
    actualTokensPerCall,
    refundedTokensPerCall,
    preAuthTpmDemand,
    settledTpmDemand,
    rpmUtilPct,
    tpmUtilPct,
    bindingLimit,
    overLimit,
    effectiveLatencyMs,
    semanticBreakEvenPct,
  };
}

// ---------------------------------------------------------------------------
// 2. fund-07: Dual-Constraint LLM GPU & Cost Estimator
// ---------------------------------------------------------------------------

export interface Fund07Inputs {
  dau: number;
  requestsPerUser: number;
  llmCallsPerRequest: number;
  inputTokens: number;
  outputTokens: number;
  resolutionRate: number;
  peakFactor: number;
  headroom: number;
  gpuTokPerSec: number;
  kvKbPerToken: number;
  gpuKvGb: number;
  ttftSec: number;
  tpotSec: number;
  priceInPerM: number;
  priceOutPerM: number;
}

export const FUND07_DEFAULT_INPUTS: Fund07Inputs = {
  dau: 17_000,
  requestsPerUser: 6,
  llmCallsPerRequest: 4,
  inputTokens: 3_000,
  outputTokens: 250,
  resolutionRate: 0.6,
  peakFactor: 3.0,
  headroom: 1.3,
  gpuTokPerSec: 1_500,
  kvKbPerToken: 128,
  gpuKvGb: 40,
  ttftSec: 0.5,
  tpotSec: 0.025,
  priceInPerM: 1.25,
  priceOutPerM: 10.0,
};

export interface Fund07Outputs {
  avgQps: number;
  peakLlmQps: number;
  streamSeconds: number;
  concurrentStreams: number;
  kvGb: number;
  gpusCompute: number;
  gpusMemory: number;
  bindingLimit: "Decode Compute" | "KV-Cache Memory";
  gpusNeeded: number;
  costPer1kRequestsUsd: number;
  costPerResolvedTaskUsd: number;
  dailyApiCostUsd: number;
}

export function calculateFund07LlmGpu(i: Fund07Inputs): Fund07Outputs {
  const avgQps = (i.dau * i.requestsPerUser) / SECONDS_PER_DAY;
  const peakLlmQps = avgQps * i.peakFactor * i.llmCallsPerRequest;

  const gpusCompute = (peakLlmQps * i.outputTokens) / Math.max(1, i.gpuTokPerSec);

  const streamSeconds = i.ttftSec + i.outputTokens * i.tpotSec;
  const concurrentStreams = peakLlmQps * streamSeconds;
  const kvGb =
    (concurrentStreams * (i.inputTokens + i.outputTokens) * i.kvKbPerToken) /
    1e6;
  const gpusMemory = kvGb / Math.max(1, i.gpuKvGb);

  const bindingLimit =
    gpusCompute >= gpusMemory ? "Decode Compute" : "KV-Cache Memory";
  const gpusNeeded = Math.ceil(Math.max(gpusCompute, gpusMemory) * i.headroom);

  const costPerCall =
    (i.inputTokens * i.priceInPerM + i.outputTokens * i.priceOutPerM) / 1e6;
  const costPerRequest = costPerCall * i.llmCallsPerRequest;

  return {
    avgQps,
    peakLlmQps,
    streamSeconds,
    concurrentStreams,
    kvGb,
    gpusCompute,
    gpusMemory,
    bindingLimit,
    gpusNeeded,
    costPer1kRequestsUsd: costPerRequest * 1_000,
    costPerResolvedTaskUsd: costPerRequest / Math.max(0.05, i.resolutionRate),
    dailyApiCostUsd: costPerRequest * avgQps * SECONDS_PER_DAY,
  };
}

// ---------------------------------------------------------------------------
// 3. session-21: Roofline-Aware LLM GPU & Token Economics Sizer
// ---------------------------------------------------------------------------

export interface Session21Inputs {
  totalParamsB: number;
  activeParamsB: number;
  nLayers: number;
  nKvHeads: number;
  headDim: number;
  weightBytes: number;
  kvBytes: number;
  gpuHbmGb: number;
  gpuTflopsFp8: number;
  gpuBandwidthGbS: number;
  tpDegree: number;
  peakQps: number;
  promptTokens: number;
  outputTokens: number;
  ttftSloS: number;
  tpotSloS: number;
  langFertilityMult: number;
}

export const SESSION21_DEFAULT_INPUTS: Session21Inputs = {
  totalParamsB: 70.0,
  activeParamsB: 70.0,
  nLayers: 80,
  nKvHeads: 8,
  headDim: 128,
  weightBytes: 1.0,
  kvBytes: 2.0,
  gpuHbmGb: 80.0,
  gpuTflopsFp8: 1979.0,
  gpuBandwidthGbS: 3350.0,
  tpDegree: 2,
  peakQps: 20.0,
  promptTokens: 3000,
  outputTokens: 300,
  ttftSloS: 0.8,
  tpotSloS: 0.035,
  langFertilityMult: 1.0,
};

export interface Session21Outputs {
  effIn: number;
  effOut: number;
  ridgeFlopsPerByte: number;
  minTpotMs: number;
  kvKbPerToken: number;
  weightsTotalGb: number;
  usableKvGb: number;
  concurrentStreams: number;
  replicasMem: number;
  replicasBw: number;
  bindingLimit:
    | "KV-Cache HBM Memory"
    | "Decode HBM Bandwidth"
    | "Weights Exceed HBM";
  replicasNeeded: number;
  totalGpus: number;
}

export function calculateSession21Roofline(i: Session21Inputs): Session21Outputs {
  const effIn = Math.floor(i.promptTokens * i.langFertilityMult);
  const effOut = Math.floor(i.outputTokens * i.langFertilityMult);

  const ridgeFlopsPerByte =
    (i.gpuTflopsFp8 * 1e12) / (i.gpuBandwidthGbS * 1e9);
  const activeWeightGb = i.activeParamsB * i.weightBytes;
  const minTpotMs =
    (activeWeightGb / (i.gpuBandwidthGbS * i.tpDegree)) * 1000.0;

  const kvBytesPerTok =
    2 * i.nLayers * i.nKvHeads * i.headDim * i.kvBytes;
  const replicaHbmGb = i.gpuHbmGb * i.tpDegree;
  const weightsTotalGb = i.totalParamsB * i.weightBytes;
  const usableKvGb = replicaHbmGb * 0.9 - weightsTotalGb;

  const streamS = i.ttftSloS + effOut * i.tpotSloS;
  const concurrentStreams = i.peakQps * streamS;
  const kvGbPerStream = ((effIn + effOut) * kvBytesPerTok) / 1e9;

  const maxBatchAtSlo = Math.max(
    1,
    Math.floor(((i.tpotSloS * 1000.0) / Math.max(0.1, minTpotMs)) * 18)
  );
  const replicaDecodeTokS = Math.min(
    maxBatchAtSlo / Math.max(0.005, i.tpotSloS),
    ridgeFlopsPerByte * 12
  );
  const replicasBw = (i.peakQps * effOut) / Math.max(1, replicaDecodeTokS);

  if (usableKvGb <= 0) {
    return {
      effIn,
      effOut,
      ridgeFlopsPerByte,
      minTpotMs,
      kvKbPerToken: kvBytesPerTok / 1024,
      weightsTotalGb,
      usableKvGb,
      concurrentStreams,
      replicasMem: Infinity,
      replicasBw,
      bindingLimit: "Weights Exceed HBM",
      replicasNeeded: 0,
      totalGpus: 0,
    };
  }

  const replicasMem = (concurrentStreams * kvGbPerStream) / usableKvGb;
  const bindingLimit =
    replicasMem >= replicasBw ? "KV-Cache HBM Memory" : "Decode HBM Bandwidth";
  const replicasNeeded = Math.ceil(Math.max(replicasMem, replicasBw) * 1.3);

  return {
    effIn,
    effOut,
    ridgeFlopsPerByte,
    minTpotMs,
    kvKbPerToken: kvBytesPerTok / 1024,
    weightsTotalGb,
    usableKvGb,
    concurrentStreams,
    replicasMem,
    replicasBw,
    bindingLimit,
    replicasNeeded,
    totalGpus: replicasNeeded * i.tpDegree,
  };
}
