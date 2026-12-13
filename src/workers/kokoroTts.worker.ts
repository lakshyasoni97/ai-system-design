/// <reference lib="webworker" />

import { KokoroTTS } from "kokoro-js";

const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";

type WorkerRequest =
  | { type: "init" }
  | { type: "cancel"; runId: number }
  | {
      type: "synthesize";
      runId: number;
      chunkIndex: number;
      text: string;
      voice: string;
      speed: number;
    };

type SynthesizeJob = Extract<WorkerRequest, { type: "synthesize" }>;

let ttsInstance: KokoroTTS | null = null;
let loadingPromise: Promise<KokoroTTS> | null = null;
let activeBackend: "webgpu" | "wasm" = "wasm";
let activeRunId = 0;

const jobQueue: SynthesizeJob[] = [];
let isProcessingQueue = false;

interface FileProgressEntry {
  loaded: number;
  total: number;
}

const fileProgressMap = new Map<string, FileProgressEntry>();

async function detectWebGpu(): Promise<boolean> {
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown> };
    };
    if (!nav || !nav.gpu) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

function reportAggregatedProgress(
  info: Record<string, unknown>,
  fallbackTotalMb: number
) {
  const status = String(info.status || "");
  const file = String(info.file || info.name || "model");

  if (status === "initiate") {
    if (!fileProgressMap.has(file)) {
      fileProgressMap.set(file, { loaded: 0, total: 0 });
    }
  } else if (status === "progress") {
    const loaded = typeof info.loaded === "number" ? info.loaded : 0;
    const total = typeof info.total === "number" ? info.total : 0;
    fileProgressMap.set(file, { loaded, total });
  } else if (status === "done") {
    const prev = fileProgressMap.get(file);
    if (prev && prev.total > 0) {
      fileProgressMap.set(file, { loaded: prev.total, total: prev.total });
    }
  }

  let loadedBytes = 0;
  let totalBytes = 0;
  fileProgressMap.forEach((entry) => {
    loadedBytes += entry.loaded;
    totalBytes += entry.total;
  });

  const effectiveTotal =
    totalBytes > 0 ? totalBytes : fallbackTotalMb * 1024 * 1024;
  const percent =
    totalBytes > 0
      ? Math.min(99, Math.round((loadedBytes / effectiveTotal) * 100))
      : undefined;

  self.postMessage({
    type: "download-progress",
    file,
    loadedBytes,
    totalBytes,
    percent,
    backend: activeBackend,
  });
}

async function ensureModel(): Promise<KokoroTTS> {
  if (ttsInstance) return ttsInstance;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const hasWebGpu = await detectWebGpu();
    activeBackend = hasWebGpu ? "webgpu" : "wasm";
    fileProgressMap.clear();
    self.postMessage({
      type: "status",
      state: "downloading",
      backend: activeBackend,
    });

    if (hasWebGpu) {
      try {
        const instance = await KokoroTTS.from_pretrained(MODEL_ID, {
          dtype: "fp32",
          device: "webgpu",
          progress_callback: (info: unknown) => {
            if (info && typeof info === "object") {
              reportAggregatedProgress(info as Record<string, unknown>, 326);
            }
          },
        });
        ttsInstance = instance;
        self.postMessage({
          type: "status",
          state: "ready",
          backend: "webgpu",
        });
        return instance;
      } catch {
        // Gracefully fall back to quantized q8 WASM if WebGPU fails to initialize
        activeBackend = "wasm";
        fileProgressMap.clear();
        self.postMessage({
          type: "status",
          state: "downloading",
          backend: "wasm",
        });
      }
    }

    const instance = await KokoroTTS.from_pretrained(MODEL_ID, {
      dtype: "q8",
      device: "wasm",
      progress_callback: (info: unknown) => {
        if (info && typeof info === "object") {
          reportAggregatedProgress(info as Record<string, unknown>, 92);
        }
      },
    });
    ttsInstance = instance;
    self.postMessage({ type: "status", state: "ready", backend: "wasm" });
    return instance;
  })().catch((err) => {
    loadingPromise = null;
    throw err;
  });

  return loadingPromise;
}

async function processQueue() {
  if (isProcessingQueue) return;
  isProcessingQueue = true;

  try {
    while (jobQueue.length > 0) {
      const msg = jobQueue.shift()!;
      if (msg.runId !== activeRunId) continue;

      try {
        const tts = await ensureModel();
        if (msg.runId !== activeRunId) continue;

        const rawAudio = await tts.generate(msg.text, {
          voice: msg.voice as keyof typeof tts.voices,
          speed: msg.speed,
        });

        if (msg.runId !== activeRunId) continue;

        const samples =
          rawAudio.audio instanceof Float32Array
            ? rawAudio.audio
            : new Float32Array(rawAudio.audio);
        const sampleRate = rawAudio.sampling_rate || 24000;

        self.postMessage(
          {
            type: "chunk-ready",
            runId: msg.runId,
            chunkIndex: msg.chunkIndex,
            samples,
            sampleRate,
          },
          [samples.buffer]
        );
      } catch (err) {
        if (msg.runId !== activeRunId) continue;
        self.postMessage({
          type: "error",
          runId: msg.runId,
          chunkIndex: msg.chunkIndex,
          message:
            err instanceof Error
              ? err.message
              : "Kokoro-82M synthesis failed",
        });
      }
    }
  } finally {
    isProcessingQueue = false;
  }
}

self.addEventListener("message", (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === "cancel") {
    activeRunId = Math.max(activeRunId, msg.runId);
    // Drop any queued jobs from older runs immediately
    for (let i = jobQueue.length - 1; i >= 0; i--) {
      if (jobQueue[i].runId < activeRunId) {
        jobQueue.splice(i, 1);
      }
    }
    return;
  }

  if (msg.type === "init") {
    ensureModel().catch((err) => {
      self.postMessage({
        type: "error",
        runId: activeRunId,
        message:
          err instanceof Error
            ? err.message
            : "Failed to load Kokoro-82M model",
      });
    });
    return;
  }

  if (msg.type === "synthesize") {
    if (msg.runId < activeRunId) return;
    activeRunId = msg.runId;
    jobQueue.push(msg);
    void processQueue();
  }
});
