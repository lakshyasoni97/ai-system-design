"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Pause,
  Play,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import {
  DEFAULT_KOKORO_VOICE,
  KOKORO_VOICES,
  splitIntoSpeechChunks,
  stripMarkdownForSpeech,
} from "@/lib/speechText";

export type KokoroModelState = "idle" | "downloading" | "ready" | "fallback";
export type KokoroPlaybackState =
  | "stopped"
  | "synthesizing"
  | "playing"
  | "paused";

export interface SpeakPayload {
  id: string;
  title: string;
  subtitle?: string;
  /** Raw markdown or plain text */
  text: string;
  isMarkdown?: boolean;
}

export interface DownloadProgressInfo {
  percent?: number;
  loadedBytes: number;
  totalBytes: number;
  backend?: "webgpu" | "wasm";
}

interface KokoroTtsContextValue {
  modelState: KokoroModelState;
  playbackState: KokoroPlaybackState;
  downloadProgress: DownloadProgressInfo;
  activeItem: { id: string; title: string; subtitle?: string } | null;
  currentChunkIndex: number;
  totalChunks: number;
  currentChunkText: string;
  voice: string;
  speed: number;
  errorMessage: string | null;
  toggleSpeak: (payload: SpeakPayload) => void;
  speak: (payload: SpeakPayload) => void;
  pauseOrResume: () => void;
  stop: () => void;
  skipChunk: (delta: number) => void;
  setVoice: (voiceId: string) => void;
  cycleSpeed: () => void;
}

const SPEED_OPTIONS = [1, 1.25, 1.5, 1.75] as const;
const VOICE_STORAGE_KEY = "ai-sysdesign-kokoro-voice";
const SPEED_STORAGE_KEY = "ai-sysdesign-kokoro-speed";
const LOOKAHEAD_CHUNKS = 5;

const KokoroTtsContext = createContext<KokoroTtsContextValue | null>(null);

function formatMegabytes(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

export function KokoroTtsProvider({ children }: { children: React.ReactNode }) {
  const [modelState, setModelState] = useState<KokoroModelState>("idle");
  const [playbackState, setPlaybackState] =
    useState<KokoroPlaybackState>("stopped");
  const [downloadProgress, setDownloadProgress] =
    useState<DownloadProgressInfo>({
      percent: undefined,
      loadedBytes: 0,
      totalBytes: 0,
    });
  const [activeItem, setActiveItem] = useState<{
    id: string;
    title: string;
    subtitle?: string;
  } | null>(null);
  const [chunks, setChunks] = useState<string[]>([]);
  const [currentChunkIndex, setCurrentChunkIndex] = useState(0);
  const [voice, setVoiceState] = useState<string>(DEFAULT_KOKORO_VOICE);
  const [speed, setSpeedState] = useState<number>(1);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const runIdRef = useRef<number>(0);
  const chunksRef = useRef<string[]>([]);
  const currentIdxRef = useRef<number>(0);
  const voiceRef = useRef<string>(DEFAULT_KOKORO_VOICE);
  const speedRef = useRef<number>(1);
  const playbackStateRef = useRef<KokoroPlaybackState>("stopped");
  const modelStateRef = useRef<KokoroModelState>("idle");

  const bufferCacheRef = useRef<
    Map<number, { samples: Float32Array; sampleRate: number }>
  >(new Map());
  const requestedSetRef = useRef<Set<number>>(new Set());
  const isPlayingNodeRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      const savedVoice = localStorage.getItem(VOICE_STORAGE_KEY);
      if (savedVoice && KOKORO_VOICES.some((v) => v.id === savedVoice)) {
        setVoiceState(savedVoice);
        voiceRef.current = savedVoice;
      }
      const savedSpeed = Number(localStorage.getItem(SPEED_STORAGE_KEY));
      if (
        SPEED_OPTIONS.includes(savedSpeed as (typeof SPEED_OPTIONS)[number])
      ) {
        setSpeedState(savedSpeed);
        speedRef.current = savedSpeed;
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const updatePlaybackState = useCallback((next: KokoroPlaybackState) => {
    playbackStateRef.current = next;
    setPlaybackState(next);
  }, []);

  const updateModelState = useCallback((next: KokoroModelState) => {
    modelStateRef.current = next;
    setModelState(next);
  }, []);

  const stopActiveAudioNode = useCallback(() => {
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.onended = null;
        activeSourceRef.current.stop();
        activeSourceRef.current.disconnect();
      } catch {
        // Ignore already-stopped source errors
      }
      activeSourceRef.current = null;
    }
    isPlayingNodeRef.current = false;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const speakWithBrowserFallback = useCallback(
    (startIndex: number, expectedRunId: number) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        updatePlaybackState("stopped");
        return;
      }
      const list = chunksRef.current;
      if (startIndex >= list.length || expectedRunId !== runIdRef.current) {
        updatePlaybackState("stopped");
        setActiveItem(null);
        return;
      }

      window.speechSynthesis.cancel();
      currentIdxRef.current = startIndex;
      setCurrentChunkIndex(startIndex);
      updatePlaybackState("playing");

      const utter = new SpeechSynthesisUtterance(list[startIndex]);
      utter.rate = speedRef.current;
      utter.lang = voiceRef.current.startsWith("b") ? "en-GB" : "en-US";
      utter.onend = () => {
        if (expectedRunId !== runIdRef.current) return;
        const next = startIndex + 1;
        if (next < chunksRef.current.length) {
          speakWithBrowserFallback(next, expectedRunId);
        } else {
          updatePlaybackState("stopped");
          setActiveItem(null);
        }
      };
      utter.onerror = () => {
        if (expectedRunId !== runIdRef.current) return;
        updatePlaybackState("stopped");
      };
      window.speechSynthesis.speak(utter);
    },
    [updatePlaybackState]
  );

  const requestLookaheadChunks = useCallback((fromIndex: number) => {
    const worker = workerRef.current;
    if (!worker) return;
    const list = chunksRef.current;
    const runId = runIdRef.current;
    const maxIdx = Math.min(list.length - 1, fromIndex + LOOKAHEAD_CHUNKS);

    for (let idx = fromIndex; idx <= maxIdx; idx++) {
      if (
        !bufferCacheRef.current.has(idx) &&
        !requestedSetRef.current.has(idx)
      ) {
        requestedSetRef.current.add(idx);
        worker.postMessage({
          type: "synthesize",
          runId,
          chunkIndex: idx,
          text: list[idx],
          voice: voiceRef.current,
          speed: speedRef.current,
        });
      }
    }
  }, []);

  const playNextBufferedChunk = useCallback(
    (expectedRunId: number) => {
      if (expectedRunId !== runIdRef.current) return;
      if (isPlayingNodeRef.current) return;
      if (playbackStateRef.current === "paused") return;

      const idx = currentIdxRef.current;
      const list = chunksRef.current;
      if (idx >= list.length) {
        updatePlaybackState("stopped");
        setActiveItem(null);
        return;
      }

      const ready = bufferCacheRef.current.get(idx);
      if (!ready) {
        updatePlaybackState("synthesizing");
        requestLookaheadChunks(idx);
        return;
      }

      const ctx = ensureAudioContext();
      if (!ctx) {
        updateModelState("fallback");
        speakWithBrowserFallback(idx, expectedRunId);
        return;
      }

      const audioBuffer = ctx.createBuffer(
        1,
        ready.samples.length,
        ready.sampleRate
      );
      audioBuffer.getChannelData(0).set(ready.samples);

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      activeSourceRef.current = source;
      isPlayingNodeRef.current = true;
      updatePlaybackState("playing");

      // Pipeline upcoming sentences while this chunk plays
      requestLookaheadChunks(idx + 1);

      source.onended = () => {
        if (expectedRunId !== runIdRef.current) return;
        activeSourceRef.current = null;
        isPlayingNodeRef.current = false;
        // Free played PCM buffer
        bufferCacheRef.current.delete(idx);

        const nextIdx = idx + 1;
        if (nextIdx >= chunksRef.current.length) {
          updatePlaybackState("stopped");
          setActiveItem(null);
          return;
        }
        currentIdxRef.current = nextIdx;
        setCurrentChunkIndex(nextIdx);
        playNextBufferedChunk(expectedRunId);
      };

      source.start(0);
    },
    [
      ensureAudioContext,
      requestLookaheadChunks,
      speakWithBrowserFallback,
      updateModelState,
      updatePlaybackState,
    ]
  );

  const ensureWorker = useCallback((): Worker | null => {
    if (typeof window === "undefined" || typeof Worker === "undefined") {
      return null;
    }
    if (workerRef.current) return workerRef.current;

    const worker = new Worker(
      new URL("../workers/kokoroTts.worker.ts", import.meta.url),
      { type: "module" }
    );

    worker.onmessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data) return;

      if (data.type === "status") {
        if (data.backend === "webgpu" || data.backend === "wasm") {
          setDownloadProgress((prev) => ({ ...prev, backend: data.backend }));
        }
        if (data.state === "downloading") {
          updateModelState("downloading");
        } else if (data.state === "ready") {
          updateModelState("ready");
          setErrorMessage(null);
        }
        return;
      }

      if (data.type === "download-progress") {
        if (modelStateRef.current !== "ready") {
          updateModelState("downloading");
        }
        setDownloadProgress({
          percent: data.percent,
          loadedBytes: data.loadedBytes || 0,
          totalBytes: data.totalBytes || 0,
          backend: data.backend,
        });
        return;
      }

      if (data.type === "chunk-ready") {
        if (data.runId !== runIdRef.current) return;
        requestedSetRef.current.delete(data.chunkIndex);
        bufferCacheRef.current.set(data.chunkIndex, {
          samples: data.samples,
          sampleRate: data.sampleRate,
        });
        if (data.chunkIndex === currentIdxRef.current) {
          playNextBufferedChunk(data.runId);
        }
        return;
      }

      if (data.type === "error") {
        if (typeof data.runId === "number" && data.runId !== runIdRef.current) {
          return;
        }
        setErrorMessage(
          "Offline HD model unavailable right now — using browser voice fallback."
        );
        updateModelState("fallback");
        speakWithBrowserFallback(currentIdxRef.current, runIdRef.current);
      }
    };

    worker.onerror = () => {
      setErrorMessage(
        "Web Worker failed to load Kokoro-82M — using browser voice fallback."
      );
      updateModelState("fallback");
      speakWithBrowserFallback(currentIdxRef.current, runIdRef.current);
    };

    workerRef.current = worker;
    return worker;
  }, [playNextBufferedChunk, speakWithBrowserFallback, updateModelState]);

  const startRunFromChunk = useCallback(
    (startIdx: number) => {
      const nextRunId = runIdRef.current + 1;
      runIdRef.current = nextRunId;

      stopActiveAudioNode();
      bufferCacheRef.current.clear();
      requestedSetRef.current.clear();

      const safeIdx = Math.max(
        0,
        Math.min(startIdx, Math.max(0, chunksRef.current.length - 1))
      );
      currentIdxRef.current = safeIdx;
      setCurrentChunkIndex(safeIdx);

      if (modelStateRef.current === "fallback") {
        speakWithBrowserFallback(safeIdx, nextRunId);
        return;
      }

      ensureAudioContext();
      const worker = ensureWorker();
      if (!worker) {
        updateModelState("fallback");
        speakWithBrowserFallback(safeIdx, nextRunId);
        return;
      }

      worker.postMessage({ type: "cancel", runId: nextRunId });
      updatePlaybackState("synthesizing");
      requestLookaheadChunks(safeIdx);
    },
    [
      ensureAudioContext,
      ensureWorker,
      requestLookaheadChunks,
      speakWithBrowserFallback,
      stopActiveAudioNode,
      updateModelState,
      updatePlaybackState,
    ]
  );

  const stop = useCallback(() => {
    const nextRunId = runIdRef.current + 1;
    runIdRef.current = nextRunId;
    workerRef.current?.postMessage({ type: "cancel", runId: nextRunId });
    stopActiveAudioNode();
    bufferCacheRef.current.clear();
    requestedSetRef.current.clear();
    updatePlaybackState("stopped");
    setActiveItem(null);
    setChunks([]);
    chunksRef.current = [];
    setCurrentChunkIndex(0);
    currentIdxRef.current = 0;
  }, [stopActiveAudioNode, updatePlaybackState]);

  const speak = useCallback(
    (payload: SpeakPayload) => {
      const cleaned =
        payload.isMarkdown === false
          ? payload.text.trim()
          : stripMarkdownForSpeech(payload.text);
      const split = splitIntoSpeechChunks(cleaned);
      if (split.length === 0) return;

      setErrorMessage(null);
      setActiveItem({
        id: payload.id,
        title: payload.title,
        subtitle: payload.subtitle,
      });
      setChunks(split);
      chunksRef.current = split;
      startRunFromChunk(0);
    },
    [startRunFromChunk]
  );

  const toggleSpeak = useCallback(
    (payload: SpeakPayload) => {
      if (
        activeItem?.id === payload.id &&
        playbackStateRef.current !== "stopped"
      ) {
        stop();
      } else {
        speak(payload);
      }
    },
    [activeItem?.id, speak, stop]
  );

  const pauseOrResume = useCallback(() => {
    if (modelStateRef.current === "fallback") {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        if (playbackStateRef.current === "playing") {
          window.speechSynthesis.pause();
          updatePlaybackState("paused");
        } else if (playbackStateRef.current === "paused") {
          window.speechSynthesis.resume();
          updatePlaybackState("playing");
        }
      }
      return;
    }

    const ctx = audioCtxRef.current;
    if (!ctx) return;

    if (playbackStateRef.current === "playing") {
      ctx.suspend().then(() => {
        updatePlaybackState("paused");
      });
    } else if (playbackStateRef.current === "paused") {
      ctx.resume().then(() => {
        if (isPlayingNodeRef.current) {
          updatePlaybackState("playing");
        } else {
          playNextBufferedChunk(runIdRef.current);
        }
      });
    }
  }, [playNextBufferedChunk, updatePlaybackState]);

  const skipChunk = useCallback(
    (delta: number) => {
      if (chunksRef.current.length === 0) return;
      const target = Math.max(
        0,
        Math.min(chunksRef.current.length - 1, currentIdxRef.current + delta)
      );
      startRunFromChunk(target);
    },
    [startRunFromChunk]
  );

  const setVoice = useCallback(
    (voiceId: string) => {
      setVoiceState(voiceId);
      voiceRef.current = voiceId;
      try {
        localStorage.setItem(VOICE_STORAGE_KEY, voiceId);
      } catch {
        // Ignore storage errors
      }
      if (
        playbackStateRef.current !== "stopped" &&
        chunksRef.current.length > 0
      ) {
        startRunFromChunk(currentIdxRef.current);
      }
    },
    [startRunFromChunk]
  );

  const cycleSpeed = useCallback(() => {
    const idx = SPEED_OPTIONS.indexOf(
      speedRef.current as (typeof SPEED_OPTIONS)[number]
    );
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setSpeedState(next);
    speedRef.current = next;
    try {
      localStorage.setItem(SPEED_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
    if (
      playbackStateRef.current !== "stopped" &&
      chunksRef.current.length > 0
    ) {
      startRunFromChunk(currentIdxRef.current);
    }
  }, [startRunFromChunk]);

  useEffect(() => {
    return () => {
      stopActiveAudioNode();
      workerRef.current?.terminate();
      workerRef.current = null;
      audioCtxRef.current?.close().catch(() => {});
    };
  }, [stopActiveAudioNode]);

  const value = useMemo<KokoroTtsContextValue>(
    () => ({
      modelState,
      playbackState,
      downloadProgress,
      activeItem,
      currentChunkIndex,
      totalChunks: chunks.length,
      currentChunkText: chunks[currentChunkIndex] || "",
      voice,
      speed,
      errorMessage,
      toggleSpeak,
      speak,
      pauseOrResume,
      stop,
      skipChunk,
      setVoice,
      cycleSpeed,
    }),
    [
      activeItem,
      chunks,
      currentChunkIndex,
      cycleSpeed,
      downloadProgress,
      errorMessage,
      modelState,
      pauseOrResume,
      playbackState,
      setVoice,
      skipChunk,
      speak,
      speed,
      stop,
      toggleSpeak,
      voice,
    ]
  );

  return (
    <KokoroTtsContext.Provider value={value}>
      {children}
      <KokoroFloatingDock />
    </KokoroTtsContext.Provider>
  );
}

export function useKokoroTts(): KokoroTtsContextValue {
  const ctx = useContext(KokoroTtsContext);
  if (!ctx) {
    throw new Error("useKokoroTts must be used inside KokoroTtsProvider");
  }
  return ctx;
}

interface KokoroListenButtonProps {
  id: string;
  title: string;
  subtitle?: string;
  getText: () => string;
  isMarkdown?: boolean;
  label?: string;
  compact?: boolean;
  className?: string;
}

export function KokoroListenButton({
  id,
  title,
  subtitle,
  getText,
  isMarkdown = true,
  label = "Listen",
  compact = false,
  className = "",
}: KokoroListenButtonProps) {
  const { activeItem, playbackState, modelState, downloadProgress, toggleSpeak } =
    useKokoroTts();

  const isThisActive = activeItem?.id === id && playbackState !== "stopped";
  const isDownloadingThis = isThisActive && modelState === "downloading";

  return (
    <button
      type="button"
      onClick={() =>
        toggleSpeak({
          id,
          title,
          subtitle,
          text: getText(),
          isMarkdown,
        })
      }
      aria-pressed={isThisActive}
      title={
        isThisActive
          ? "Stop Kokoro-82M neural narration"
          : "Listen offline with on-device Kokoro-82M neural TTS"
      }
      className={`inline-flex items-center gap-1.5 rounded-xl border font-mono text-xs font-semibold transition-all cursor-pointer ${
        compact ? "px-2.5 py-1.5" : "px-3 py-2"
      } ${
        isThisActive
          ? "border-primary/50 bg-primary/15 text-primary shadow-sm"
          : "border-border bg-muted/40 text-muted-foreground hover:border-primary/40 hover:text-foreground"
      } ${className}`}
    >
      {isDownloadingThis ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          <span>
            {typeof downloadProgress.percent === "number"
              ? `Voice ${downloadProgress.percent}%`
              : "Loading Voice…"}
          </span>
        </>
      ) : isThisActive ? (
        <>
          <Square className="h-3 w-3 fill-current" />
          <span>Stop</span>
        </>
      ) : (
        <>
          <Volume2 className="h-3.5 w-3.5 text-primary" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

function KokoroFloatingDock() {
  const {
    modelState,
    playbackState,
    downloadProgress,
    activeItem,
    currentChunkIndex,
    totalChunks,
    currentChunkText,
    voice,
    speed,
    errorMessage,
    pauseOrResume,
    stop,
    skipChunk,
    setVoice,
    cycleSpeed,
  } = useKokoroTts();

  const dlProgressId = useId();
  const chunkProgressId = useId();
  const voiceSelectId = useId();

  if (!activeItem || playbackState === "stopped") {
    return null;
  }

  const isDownloading = modelState === "downloading";
  const isSynthesizing = !isDownloading && playbackState === "synthesizing";
  const isPlaying = playbackState === "playing";

  return (
    <aside
      aria-label="Kokoro-82M Neural Read Aloud Player"
      className="fixed inset-x-3 bottom-[4.75rem] lg:bottom-5 lg:left-auto lg:right-6 lg:w-[27rem] z-40 rounded-2xl border border-border bg-popover/95 p-3.5 sm:p-4 shadow-2xl backdrop-blur-md"
    >
      {/* Polite SR status announcement */}
      <div role="status" aria-live="polite" className="sr-only">
        {isDownloading
          ? "Downloading Kokoro-82M offline neural voice model"
          : modelState === "ready"
            ? `Kokoro-82M voice ready. Reading ${activeItem.title}`
            : errorMessage || ""}
      </div>

      {/* Top Header: Model badge + Active Title + Close */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
              <Sparkles className="h-2.5 w-2.5" />
              {modelState === "fallback"
                ? "Browser TTS Fallback"
                : downloadProgress.backend === "webgpu"
                  ? "Kokoro-82M · WebGPU Fast"
                  : "Kokoro-82M · On-Device"}
            </span>
            {activeItem.subtitle && (
              <span className="truncate font-mono text-[10px] text-muted-foreground">
                {activeItem.subtitle}
              </span>
            )}
          </div>
          <div className="mt-1 truncate text-xs sm:text-sm font-semibold text-foreground">
            {activeItem.title}
          </div>
        </div>

        <button
          type="button"
          onClick={stop}
          aria-label="Stop and close audio player"
          className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {isDownloading ? (
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
            <label
              htmlFor={dlProgressId}
              className="inline-flex items-center gap-1.5 text-foreground font-medium"
            >
              <Download className="h-3.5 w-3.5 text-primary animate-bounce" />
              <span>Downloading HD Offline Voice…</span>
            </label>
            <span className="tabular-nums text-muted-foreground">
              {downloadProgress.loadedBytes > 0
                ? `${formatMegabytes(downloadProgress.loadedBytes)}${
                    downloadProgress.totalBytes > 0
                      ? ` / ${formatMegabytes(downloadProgress.totalBytes)} MB`
                      : " MB"
                  }`
                : "Initializing…"}
              {typeof downloadProgress.percent === "number"
                ? ` (${downloadProgress.percent}%)`
                : ""}
            </span>
          </div>

          {typeof downloadProgress.percent === "number" ? (
            <progress
              id={dlProgressId}
              className="kokoro-progress block h-2 w-full"
              value={downloadProgress.percent}
              max={100}
            />
          ) : (
            <progress
              id={dlProgressId}
              className="kokoro-progress block h-2 w-full"
            />
          )}

          <p className="font-mono text-[10px] text-muted-foreground">
            Cached locally in your browser after first download — 100% offline
            &amp; private thereafter.
          </p>
        </div>
      ) : (
        <div className="mt-2.5 space-y-2.5">
          {/* Active sentence preview */}
          {currentChunkText && (
            <p className="line-clamp-2 rounded-xl border border-border/70 bg-muted/35 px-2.5 py-1.5 text-xs text-muted-foreground leading-relaxed">
              {currentChunkText}
            </p>
          )}

          {/* Sentence progress bar */}
          {totalChunks > 0 && (
            <div className="space-y-1">
              <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground">
                <label htmlFor={chunkProgressId}>
                  {isSynthesizing ? "Synthesizing audio…" : "Reading aloud"}
                </label>
                <span className="tabular-nums">
                  Sentence {currentChunkIndex + 1} / {totalChunks}
                </span>
              </div>
              {isSynthesizing ? (
                <progress
                  id={chunkProgressId}
                  className="kokoro-progress block h-1.5 w-full"
                />
              ) : (
                <progress
                  id={chunkProgressId}
                  className="kokoro-progress block h-1.5 w-full"
                  value={currentChunkIndex + 1}
                  max={totalChunks}
                />
              )}
            </div>
          )}

          {/* Playback + Voice + Speed Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => skipChunk(-1)}
                disabled={currentChunkIndex <= 0}
                aria-label="Previous sentence"
                title="Previous sentence"
                className="rounded-lg border border-border bg-secondary/70 p-1.5 text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={pauseOrResume}
                disabled={isSynthesizing}
                aria-label={isPlaying ? "Pause narration" : "Resume narration"}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
              >
                {isSynthesizing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5 translate-x-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => skipChunk(1)}
                disabled={currentChunkIndex >= totalChunks - 1}
                aria-label="Next sentence"
                title="Next sentence"
                className="rounded-lg border border-border bg-secondary/70 p-1.5 text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 min-w-0">
              <label htmlFor={voiceSelectId} className="sr-only">
                Kokoro Voice
              </label>
              <select
                id={voiceSelectId}
                value={voice}
                onChange={(e) => setVoice(e.target.value)}
                aria-label="Select Kokoro neural voice"
                className="max-w-[9.5rem] truncate rounded-lg border border-border bg-secondary/70 px-2 py-1 font-mono text-[11px] font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
              >
                {KOKORO_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={cycleSpeed}
                title="Cycle playback speed"
                className="rounded-lg border border-border bg-secondary/70 px-2 py-1 font-mono text-[11px] font-semibold text-foreground hover:border-primary/40 transition-colors cursor-pointer"
              >
                {speed}x
              </button>
            </div>
          </div>

          {errorMessage && (
            <p className="font-mono text-[10px] text-amber-600 dark:text-amber-400">
              {errorMessage}
            </p>
          )}
        </div>
      )}
    </aside>
  );
}
