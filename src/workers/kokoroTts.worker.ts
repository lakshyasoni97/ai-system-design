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

let ttsInstance: KokoroTTS | null = null;
let loadingPromise: Promise<KokoroTTS> | null = null;
let activeRunId = 0;

interface FileProgressEntry {
  loaded: number;
  total: number;
}

const fileProgressMap = new Map<string, FileProgressEntry>();

function reportAggregatedProgress(info: Record<string, unknown>) {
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

  // Quantized q8 ONNX + tokenizer is ~92 MB if total hasn't been reported yet
  const effectiveTotal = totalBytes > 0 ? totalBytes : 92 * 1024 * 1024;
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
  });
}

async function ensureModel(): Promise<KokoroTTS> {
  if (ttsInstance) return ttsInstance;
  if (loadingPromise) return loadingPromise;

  fileProgressMap.clear();
  self.postMessage({ type: "status", state: "downloading" });

  loadingPromise = KokoroTTS.from_pretrained(MODEL_ID, {
    dtype: "q8",
    device: "wasm",
    progress_callback: (info: unknown) => {
      if (info && typeof info === "object") {
        reportAggregatedProgress(info as Record<string, unknown>);
      }
    },
  })
    .then((instance) => {
      ttsInstance = instance;
      self.postMessage({ type: "status", state: "ready" });
      return instance;
    })
    .catch((err) => {
      loadingPromise = null;
      throw err;
    });

  return loadingPromise;
}

self.addEventListener("message", async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === "cancel") {
    activeRunId = Math.max(activeRunId, msg.runId);
    return;
  }

  if (msg.type === "init") {
    try {
      await ensureModel();
    } catch (err) {
      self.postMessage({
        type: "error",
        runId: activeRunId,
        message: err instanceof Error ? err.message : "Failed to load Kokoro-82M model",
      });
    }
    return;
  }

  if (msg.type === "synthesize") {
    activeRunId = msg.runId;
    try {
      const tts = await ensureModel();
      if (msg.runId !== activeRunId) return;

      const rawAudio = await tts.generate(msg.text, {
        voice: msg.voice as keyof typeof tts.voices,
        speed: msg.speed,
      });

      if (msg.runId !== activeRunId) return;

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
      if (msg.runId !== activeRunId) return;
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
});
