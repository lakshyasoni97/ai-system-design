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

// ---------------------------------------------------------------------------
// 4. session-22: Multi-Tier Document Parsing & Ingestion Fleet Sizer
// ---------------------------------------------------------------------------

export interface Session22Inputs {
  totalDocs: number;
  avgPages: number;
  textPct: number;
  ocrPct: number;
  layoutPct: number;
  vlmPct: number;
  dedupDropPct: number;
  backfillHours: number;
  cpuPagesPerSec: number;
  gpuPagesPerSec: number;
  vlmCostPer1kPages: number;
}

export const SESSION22_DEFAULT_INPUTS: Session22Inputs = {
  totalDocs: 100_000_000,
  avgPages: 8.0,
  textPct: 60.0,
  ocrPct: 25.0,
  layoutPct: 10.0,
  vlmPct: 5.0,
  dedupDropPct: 12.0,
  backfillHours: 72.0,
  cpuPagesPerSec: 45.0,
  gpuPagesPerSec: 6.0,
  vlmCostPer1kPages: 0.25,
};

export interface Session22Outputs {
  effDocs: number;
  totalPages: number;
  cpuPages: number;
  gpuPages: number;
  vlmPages: number;
  cpuWorkersNeeded: number;
  gpuWorkersNeeded: number;
  bindingLimit: "GPU Layout/VLM Fleet" | "CPU Text/OCR Fleet";
  vlmBackfillCostUsd: number;
}

export function calculateSession22Ingestion(
  i: Session22Inputs
): Session22Outputs {
  const effDocs = i.totalDocs * (1.0 - i.dedupDropPct / 100.0);
  const totalPages = effDocs * i.avgPages;
  const cpuPages = totalPages * ((i.textPct + i.ocrPct) / 100.0);
  const gpuPages = totalPages * ((i.layoutPct + i.vlmPct) / 100.0);
  const vlmPages = totalPages * (i.vlmPct / 100.0);
  const windowS = Math.max(1.0, i.backfillHours * 3600.0);

  const cpuWorkersNeeded = Math.ceil(
    (cpuPages / (windowS * Math.max(1.0, i.cpuPagesPerSec))) * 1.3
  );
  const gpuWorkersNeeded = Math.ceil(
    (gpuPages / (windowS * Math.max(0.5, i.gpuPagesPerSec))) * 1.3
  );
  const bindingLimit =
    gpuWorkersNeeded >= cpuWorkersNeeded
      ? "GPU Layout/VLM Fleet"
      : "CPU Text/OCR Fleet";
  const vlmBackfillCostUsd = (vlmPages / 1000.0) * i.vlmCostPer1kPages;

  return {
    effDocs,
    totalPages,
    cpuPages,
    gpuPages,
    vlmPages,
    cpuWorkersNeeded,
    gpuWorkersNeeded,
    bindingLimit,
    vlmBackfillCostUsd,
  };
}

// ---------------------------------------------------------------------------
// 5. session-23: Chunking RAM vs. Retrieval Context Budget Sizer
// ---------------------------------------------------------------------------

export interface Session23Inputs {
  numDocs: number;
  avgDocTokens: number;
  chunkTokens: number;
  overlapPct: number;
  topK: number;
  parentMult: number;
  vectorDims: number;
  bytesPerDim: number;
  ramBudgetGb: number;
  contextBudgetTokens: number;
}

export const SESSION23_DEFAULT_INPUTS: Session23Inputs = {
  numDocs: 10_000_000,
  avgDocTokens: 3200,
  chunkTokens: 512,
  overlapPct: 15.0,
  topK: 10,
  parentMult: 2.0,
  vectorDims: 1536,
  bytesPerDim: 1,
  ramBudgetGb: 300.0,
  contextBudgetTokens: 8000,
};

export interface Session23Outputs {
  stride: number;
  chunksPerDoc: number;
  totalChunks: number;
  indexRamGb: number;
  retrievedTokens: number;
  ramUtilPct: number;
  ctxUtilPct: number;
  bindingLimit: "Context Token Budget" | "Index RAM Budget";
  overBudget: boolean;
}

export function calculateSession23Chunking(
  i: Session23Inputs
): Session23Outputs {
  const stride = Math.max(
    64,
    Math.floor(i.chunkTokens * (1.0 - i.overlapPct / 100.0))
  );
  const chunksPerDoc = Math.ceil(i.avgDocTokens / stride);
  const totalChunks = i.numDocs * chunksPerDoc;
  const indexRamGb =
    (totalChunks * i.vectorDims * i.bytesPerDim * 1.5) / 1e9;
  const retrievedTokens = Math.floor(i.topK * i.chunkTokens * i.parentMult);
  const ramUtilPct = (indexRamGb / Math.max(1.0, i.ramBudgetGb)) * 100.0;
  const ctxUtilPct =
    (retrievedTokens / Math.max(1, i.contextBudgetTokens)) * 100.0;
  const bindingLimit =
    ctxUtilPct >= ramUtilPct ? "Context Token Budget" : "Index RAM Budget";
  const overBudget =
    indexRamGb > i.ramBudgetGb || retrievedTokens > i.contextBudgetTokens;

  return {
    stride,
    chunksPerDoc,
    totalChunks,
    indexRamGb,
    retrievedTokens,
    ramUtilPct,
    ctxUtilPct,
    bindingLimit,
    overBudget,
  };
}

// ---------------------------------------------------------------------------
// 6. session-24: Embedding Matryoshka & Shadow-Index Migration Sizer
// ---------------------------------------------------------------------------

export interface Session24Inputs {
  totalChunks: number;
  oldDims: number;
  oldBytes: number;
  newDims: number;
  newBytes: number;
  ramBudgetGb: number;
  chunksPerSecPerGpu: number;
  numGpus: number;
  slaHours: number;
}

export const SESSION24_DEFAULT_INPUTS: Session24Inputs = {
  totalChunks: 100_000_000,
  oldDims: 1536,
  oldBytes: 4,
  newDims: 512,
  newBytes: 1,
  ramBudgetGb: 850.0,
  chunksPerSecPerGpu: 1200.0,
  numGpus: 24,
  slaHours: 72.0,
};

export interface Session24Outputs {
  oldRamGb: number;
  newRamGb: number;
  shadowPeakRamGb: number;
  ramUtilPct: number;
  backfillHours: number;
  slaUtilPct: number;
  bindingLimit: "Shadow Migration Peak RAM" | "Backfill GPU Time SLA";
  steadySavingsPct: number;
  overLimit: boolean;
}

export function calculateSession24Embeddings(
  i: Session24Inputs
): Session24Outputs {
  const oldRamGb = (i.totalChunks * i.oldDims * i.oldBytes * 1.5) / 1e9;
  const newRamGb = (i.totalChunks * i.newDims * i.newBytes * 1.5) / 1e9;
  const shadowPeakRamGb = oldRamGb + newRamGb;
  const ramUtilPct = (shadowPeakRamGb / Math.max(1.0, i.ramBudgetGb)) * 100.0;
  const backfillHours =
    i.totalChunks /
    (Math.max(1.0, i.chunksPerSecPerGpu) * Math.max(1, i.numGpus) * 3600.0);
  const slaUtilPct = (backfillHours / Math.max(1.0, i.slaHours)) * 100.0;
  const bindingLimit =
    ramUtilPct >= slaUtilPct
      ? "Shadow Migration Peak RAM"
      : "Backfill GPU Time SLA";
  const steadySavingsPct =
    oldRamGb > 0 ? ((oldRamGb - newRamGb) / oldRamGb) * 100.0 : 0;
  const overLimit =
    shadowPeakRamGb > i.ramBudgetGb || backfillHours > i.slaHours;

  return {
    oldRamGb,
    newRamGb,
    shadowPeakRamGb,
    ramUtilPct,
    backfillHours,
    slaUtilPct,
    bindingLimit,
    steadySavingsPct,
    overLimit,
  };
}

// ---------------------------------------------------------------------------
// 7. session-05: 100M-Vector HNSW Shard RAM vs. QPS & Filter Sizer
// ---------------------------------------------------------------------------

export interface Session05Inputs {
  totalVectors: number;
  dims: number;
  bytesPerDim: number;
  hnswM: number;
  shardRamGb: number;
  peakQps: number;
  shardQpsCap: number;
  filterSelectivityPct: number;
  topK: number;
}

export const SESSION05_DEFAULT_INPUTS: Session05Inputs = {
  totalVectors: 100_000_000,
  dims: 1536,
  bytesPerDim: 1.0,
  hnswM: 16,
  shardRamGb: 64.0,
  peakQps: 150.0,
  shardQpsCap: 250.0,
  filterSelectivityPct: 10.0,
  topK: 20,
};

export interface Session05Outputs {
  vectorGb: number;
  graphGb: number;
  totalIndexGb: number;
  shardsRam: number;
  shardsQps: number;
  shardsNeeded: number;
  bindingLimit: "Shard RAM Capacity" | "Shard QPS Throughput";
  postFilterSurvivors: number;
}

export function calculateSession05VectorIndex(
  i: Session05Inputs
): Session05Outputs {
  const vectorGb = (i.totalVectors * i.dims * i.bytesPerDim) / 1e9;
  const graphGb = (i.totalVectors * i.hnswM * 8 * 1.3) / 1e9;
  const totalIndexGb = vectorGb + graphGb;
  const shardsRam = Math.ceil(totalIndexGb / Math.max(1.0, i.shardRamGb));
  const shardsQps = Math.ceil(
    (i.peakQps / Math.max(1.0, i.shardQpsCap)) * 1.3
  );
  const shardsNeeded = Math.max(shardsRam, shardsQps);
  const bindingLimit =
    shardsRam >= shardsQps ? "Shard RAM Capacity" : "Shard QPS Throughput";
  const postFilterSurvivors =
    Math.round(i.topK * (i.filterSelectivityPct / 100.0) * 10) / 10;

  return {
    vectorGb,
    graphGb,
    totalIndexGb,
    shardsRam,
    shardsQps,
    shardsNeeded,
    bindingLimit,
    postFilterSurvivors,
  };
}

// ---------------------------------------------------------------------------
// 8. session-06: Hybrid Retrieval & Two-Stage Reranking Latency/GPU Sizer
// ---------------------------------------------------------------------------

export interface Session06Inputs {
  peakQps: number;
  bm25P99Ms: number;
  denseP99Ms: number;
  rrfMs: number;
  rerankK: number;
  batchSize: number;
  msPerBatch: number;
  latencyBudgetMs: number;
  gpuBatchesPerSec: number;
}

export const SESSION06_DEFAULT_INPUTS: Session06Inputs = {
  peakQps: 80.0,
  bm25P99Ms: 35.0,
  denseP99Ms: 45.0,
  rrfMs: 5.0,
  rerankK: 100,
  batchSize: 32,
  msPerBatch: 38.0,
  latencyBudgetMs: 350.0,
  gpuBatchesPerSec: 26.0,
};

export interface Session06Outputs {
  stage1Ms: number;
  batchesPerQuery: number;
  stage2Ms: number;
  totalRetrievalMs: number;
  latencyUtilPct: number;
  rerankGpusNeeded: number;
  budgetStatus: "Over P99 Budget" | "Within P99 Budget";
  overBudget: boolean;
}

export function calculateSession06HybridRerank(
  i: Session06Inputs
): Session06Outputs {
  const stage1Ms = Math.max(i.bm25P99Ms, i.denseP99Ms) + i.rrfMs;
  const batchesPerQuery = Math.ceil(i.rerankK / Math.max(1, i.batchSize));
  const stage2Ms = batchesPerQuery * i.msPerBatch;
  const totalRetrievalMs = stage1Ms + stage2Ms;
  const latencyUtilPct =
    (totalRetrievalMs / Math.max(1.0, i.latencyBudgetMs)) * 100.0;
  const rerankGpusNeeded = Math.ceil(
    ((i.peakQps * batchesPerQuery) / Math.max(1.0, i.gpuBatchesPerSec)) * 1.3
  );
  const overBudget = totalRetrievalMs > i.latencyBudgetMs;
  const budgetStatus = overBudget ? "Over P99 Budget" : "Within P99 Budget";

  return {
    stage1Ms,
    batchesPerQuery,
    stage2Ms,
    totalRetrievalMs,
    latencyUtilPct,
    rerankGpusNeeded,
    budgetStatus,
    overBudget,
  };
}
