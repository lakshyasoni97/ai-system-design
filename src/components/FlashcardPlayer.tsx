"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Filter,
  RotateCcw,
  RotateCw,
  Sparkles,
  X,
} from "lucide-react";
import { FlashcardRating, useProgress } from "./ProgressProvider";
import { KokoroListenButton } from "./KokoroTtsContext";

export interface FlashcardItem {
  id: string;
  sessionId: string;
  module: string;
  projectTag: string;
  question: string;
  answer: string;
}

interface FlashcardPlayerProps {
  cards: FlashcardItem[];
  compact?: boolean;
  initialSessionFilter?: string;
}

type DeckScope = "due" | "studied" | "all";

const MODULE_LABELS: Record<string, string> = {
  "Module 0": "Mod 0 · Fundamentals",
  "Module 1": "Mod 1 · Backend & Capacity",
  "Module 2": "Mod 2 · RAG & Multimodal",
  "Module 3": "Mod 3 · Agents & Latency",
  "Module 4": "Mod 4 · Models & Serving",
  "Module 5": "Mod 5 · LLMOps & Security",
};

const MODULE_SHORT: Record<string, string> = {
  "Module 0": "Mod 0",
  "Module 1": "Mod 1",
  "Module 2": "Mod 2",
  "Module 3": "Mod 3",
  "Module 4": "Mod 4",
  "Module 5": "Mod 5",
};

function formatIntervalLabel(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

export default function FlashcardPlayer({
  cards,
  compact = false,
  initialSessionFilter = "ALL",
}: FlashcardPlayerProps) {
  const {
    isHydrated,
    getFlashcardRating,
    rateFlashcard,
    getFlashcardSRS,
    isCardUnlocked,
    isCardDue,
  } = useProgress();

  const [deckScope, setDeckScope] = useState<DeckScope>("due");
  const [moduleFilter, setModuleFilter] = useState<string>("ALL");
  const [projectFilter, setProjectFilter] = useState<string>("ALL");
  const [sessionFilter, setSessionFilter] = useState<string>(initialSessionFilter);
  const [showFilters, setShowFilters] = useState<boolean>(false);
  const [restartNonce, setRestartNonce] = useState<number>(0);

  // Snapshotted sprint queue so rating cards doesn't re-sort or skip mid-sprint
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [initialQueueCount, setInitialQueueCount] = useState<number>(0);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [sessionStats, setSessionStats] = useState({ hard: 0, medium: 0, easy: 0 });
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [lastAnnouncement, setLastAnnouncement] = useState<string>("");

  // Horizontal swipe gesture state (active only when card is flipped)
  const [dragX, setDragX] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const pointerStartRef = useRef<{
    id: number;
    x: number;
    y: number;
    locked: "none" | "horizontal" | "vertical";
  } | null>(null);

  const uniqueModules = useMemo(
    () => Array.from(new Set(cards.map((c) => c.module))).sort(),
    [cards]
  );

  const uniqueProjects = useMemo(
    () => Array.from(new Set(cards.map((c) => c.projectTag))),
    [cards]
  );

  const cardById = useMemo(() => {
    const map = new Map<string, FlashcardItem>();
    cards.forEach((c) => map.set(c.id, c));
    return map;
  }, [cards]);

  // Base module/project/session subset (used for scope counts)
  const scopedBaseCards = useMemo(() => {
    return cards.filter((card) => {
      if (sessionFilter !== "ALL" && card.sessionId !== sessionFilter) return false;
      if (!compact) {
        if (moduleFilter !== "ALL" && card.module !== moduleFilter) return false;
        if (projectFilter !== "ALL" && card.projectTag !== projectFilter) return false;
      }
      return true;
    });
  }, [cards, compact, sessionFilter, moduleFilter, projectFilter]);

  const scopeCounts = useMemo(() => {
    let due = 0;
    let studied = 0;
    for (const c of scopedBaseCards) {
      if (isCardUnlocked(c.id, c.sessionId)) {
        studied += 1;
        if (isCardDue(c.id, c.sessionId)) due += 1;
      }
    }
    return { due, studied, all: scopedBaseCards.length };
  }, [scopedBaseCards, isCardUnlocked, isCardDue]);

  // Ref holds latest progress readers so the sprint snapshot only rebuilds on filter/scope/restart changes
  const progressReadersRef = useRef({
    isCardUnlocked,
    isCardDue,
    getFlashcardRating,
    getFlashcardSRS,
  });
  progressReadersRef.current = {
    isCardUnlocked,
    isCardDue,
    getFlashcardRating,
    getFlashcardSRS,
  };

  useEffect(() => {
    if (!isHydrated) return;

    const {
      isCardUnlocked: unlockedFn,
      isCardDue: dueFn,
      getFlashcardRating: ratingFn,
      getFlashcardSRS: srsFn,
    } = progressReadersRef.current;

    const filtered = scopedBaseCards.filter((card) => {
      if (compact) return true;
      if (deckScope === "due") return dueFn(card.id, card.sessionId);
      if (deckScope === "studied") return unlockedFn(card.id, card.sessionId);
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      const aDue = dueFn(a.id, a.sessionId);
      const bDue = dueFn(b.id, b.sessionId);
      if (aDue && !bDue) return -1;
      if (!aDue && bDue) return 1;

      const weight: Record<FlashcardRating, number> = {
        hard: 0,
        unseen: 1,
        medium: 2,
        easy: 3,
      };
      const ratingDiff = weight[ratingFn(a.id)] - weight[ratingFn(b.id)];
      if (ratingDiff !== 0) return ratingDiff;

      const aSrs = srsFn(a.id);
      const bSrs = srsFn(b.id);
      const aTime = aSrs ? new Date(aSrs.dueAt).getTime() : 0;
      const bTime = bSrs ? new Date(bSrs.dueAt).getTime() : 0;
      return aTime - bTime;
    });

    const ids = sorted.map((c) => c.id);
    setQueueIds(ids);
    setInitialQueueCount(ids.length);
    setCompletedIds([]);
    setSessionStats({ hard: 0, medium: 0, easy: 0 });
    setIsFlipped(false);
    setDragX(0);
    setIsDragging(false);
  }, [
    isHydrated,
    compact,
    deckScope,
    scopedBaseCards,
    restartNonce,
  ]);

  const activeCard = queueIds.length > 0 ? cardById.get(queueIds[0]) || null : null;
  const activeSRS = activeCard ? getFlashcardSRS(activeCard.id) : null;
  const activeRating = activeCard ? getFlashcardRating(activeCard.id) : "unseen";

  // Next SM-2 interval labels matching ProgressProvider.tsx
  const nextHardLabel = "<10m";
  let nextMediumDays = 1;
  if (activeSRS) {
    const reps = activeSRS.repetitions + 1;
    if (reps === 1) nextMediumDays = 1;
    else if (reps === 2) nextMediumDays = 3;
    else nextMediumDays = Math.max(1, Math.round(activeSRS.intervalDays * activeSRS.easeFactor));
  }
  const nextMediumLabel = `${nextMediumDays}d`;

  let nextEasyDays = 3;
  if (activeSRS) {
    const reps = activeSRS.repetitions + 1;
    const ef = activeSRS.easeFactor + 0.15;
    if (reps === 1) nextEasyDays = 3;
    else if (reps === 2) nextEasyDays = 7;
    else nextEasyDays = Math.max(1, Math.round(activeSRS.intervalDays * ef * 1.3));
  }
  const nextEasyLabel = `${nextEasyDays}d`;

  const handleFlip = useCallback(() => {
    if (!activeCard) return;
    setIsFlipped((f) => !f);
  }, [activeCard]);

  const handleNext = useCallback(() => {
    if (queueIds.length <= 1) return;
    setIsFlipped(false);
    setDragX(0);
    setQueueIds((prev) => (prev.length <= 1 ? prev : [...prev.slice(1), prev[0]]));
  }, [queueIds.length]);

  const handlePrev = useCallback(() => {
    if (queueIds.length <= 1) return;
    setIsFlipped(false);
    setDragX(0);
    setQueueIds((prev) =>
      prev.length <= 1 ? prev : [prev[prev.length - 1], ...prev.slice(0, -1)]
    );
  }, [queueIds.length]);

  const handleRate = useCallback(
    (rating: FlashcardRating) => {
      if (!activeCard || rating === "unseen") return;
      rateFlashcard(activeCard.id, rating);

      setSessionStats((prev) => ({
        hard: prev.hard + (rating === "hard" ? 1 : 0),
        medium: prev.medium + (rating === "medium" ? 1 : 0),
        easy: prev.easy + (rating === "easy" ? 1 : 0),
      }));

      if (rating === "hard") {
        setLastAnnouncement("Rated Hard · Re-queued in this sprint for another look");
      } else if (rating === "medium") {
        setLastAnnouncement(`Rated Good · Next review in ${formatIntervalLabel(nextMediumDays)}`);
      } else {
        setLastAnnouncement(`Rated Easy · Next review in ${formatIntervalLabel(nextEasyDays)}`);
      }

      setIsFlipped(false);
      setDragX(0);
      setIsDragging(false);

      if (rating === "hard") {
        setQueueIds((prev) => {
          if (prev.length <= 1) return prev;
          const [head, ...rest] = prev;
          const insertAt = Math.min(3, rest.length);
          return [...rest.slice(0, insertAt), head, ...rest.slice(insertAt)];
        });
      } else {
        const ratedId = activeCard.id;
        setCompletedIds((prev) => (prev.includes(ratedId) ? prev : [...prev, ratedId]));
        setQueueIds((prev) => prev.slice(1));
      }
    },
    [activeCard, rateFlashcard, nextMediumDays, nextEasyDays]
  );

  // Keyboard shortcuts: global in full mode, container-scoped in compact mode
  const handleKeyCommand = useCallback(
    (e: KeyboardEvent | React.KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === "Space" || e.key === " ") {
        if (!activeCard) return;
        e.preventDefault();
        handleFlip();
      } else if (e.key === "Enter") {
        if (!activeCard || target?.tagName === "BUTTON" || target?.tagName === "A") return;
        e.preventDefault();
        handleFlip();
      } else if (e.key === "1" && isFlipped && activeCard) {
        e.preventDefault();
        handleRate("hard");
      } else if (e.key === "2" && isFlipped && activeCard) {
        e.preventDefault();
        handleRate("medium");
      } else if (e.key === "3" && isFlipped && activeCard) {
        e.preventDefault();
        handleRate("easy");
      } else if (e.code === "ArrowRight") {
        if (!activeCard) return;
        e.preventDefault();
        handleNext();
      } else if (e.code === "ArrowLeft") {
        if (!activeCard) return;
        e.preventDefault();
        handlePrev();
      }
    },
    [activeCard, isFlipped, handleFlip, handleRate, handleNext, handlePrev]
  );

  useEffect(() => {
    if (compact) return;
    const onKeyDown = (e: KeyboardEvent) => handleKeyCommand(e);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [compact, handleKeyCommand]);

  // Pointer swipe handlers (only active when flipped)
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isFlipped || !activeCard) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("a, button")) return;
    pointerStartRef.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      locked: "none",
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId || !isFlipped) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (start.locked === "none") {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.2) {
        start.locked = "horizontal";
        setIsDragging(true);
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } else {
        start.locked = "vertical";
        return;
      }
    }

    if (start.locked === "horizontal") {
      setDragX(Math.max(-220, Math.min(220, dx)));
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;
    const finalDx = dragX;
    pointerStartRef.current = null;
    setIsDragging(false);
    setDragX(0);

    if (start.locked === "horizontal" && isFlipped) {
      if (finalDx < -110) {
        handleRate("hard");
      } else if (finalDx > 110) {
        handleRate("easy");
      }
    }
  };

  const hasActiveFilters =
    moduleFilter !== "ALL" || projectFilter !== "ALL" || sessionFilter !== "ALL";

  const progressPct =
    initialQueueCount > 0
      ? Math.min(100, Math.round((completedIds.length / initialQueueCount) * 100))
      : 0;

  const isSprintComplete =
    isHydrated && initialQueueCount > 0 && queueIds.length === 0;

  const sessionHref = activeCard
    ? activeCard.sessionId.startsWith("fund-")
      ? `/fundamentals/${activeCard.sessionId}`
      : `/roadmap/${activeCard.sessionId}`
    : "/flashcards";

  return (
    <div
      className="mx-auto w-full max-w-2xl space-y-4 outline-none"
      tabIndex={compact ? 0 : undefined}
      onKeyDown={compact ? handleKeyCommand : undefined}
    >
      {/* Screen-reader rating announcement */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {lastAnnouncement}
      </div>

      {/* Top Scope & Filter Bar (Full Mode only) */}
      {!compact && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Segmented Scope Pills */}
            <div
              role="group"
              aria-label="Flashcard deck scope"
              className="inline-flex items-center rounded-full border border-border bg-secondary/70 p-1"
            >
              {(
                [
                  { id: "due", label: "Due", count: scopeCounts.due },
                  { id: "studied", label: "Studied", count: scopeCounts.studied },
                  { id: "all", label: "All", count: scopeCounts.all },
                ] as const
              ).map((tab) => {
                const active = deckScope === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDeckScope(tab.id)}
                    aria-pressed={active}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-card text-foreground shadow-sm border border-border/80"
                        : "text-muted-foreground hover:text-foreground border border-transparent"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[11px] ${
                        active ? "text-primary" : "text-muted-foreground/80"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              aria-expanded={showFilters || hasActiveFilters}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                showFilters || hasActiveFilters
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              <span>Filter</span>
              {hasActiveFilters && (
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
              )}
            </button>
          </div>

          {(showFilters || hasActiveFilters) && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card/70 px-3 py-2.5">
              <select
                aria-label="Filter by Module"
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="min-h-[36px] rounded-xl border border-border bg-secondary px-3 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="ALL">All Modules</option>
                {uniqueModules.map((m) => (
                  <option key={m} value={m}>
                    {MODULE_LABELS[m] || m}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by Project Tag"
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="min-h-[36px] rounded-xl border border-border bg-secondary px-3 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="ALL">All Projects</option>
                {uniqueProjects.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setModuleFilter("ALL");
                    setProjectFilter("ALL");
                    setSessionFilter("ALL");
                  }}
                  className="ml-auto inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2.5 py-1 font-mono text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Sprint Complete State */}
      {isSprintComplete ? (
        <div className="rounded-3xl border border-primary/30 bg-card p-8 sm:p-10 text-center shadow-sm space-y-5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <Sparkles className="h-6 w-6" />
          </div>

          <div className="space-y-1.5">
            <h2 className="reader-heading text-2xl font-bold text-foreground">
              Sprint complete
            </h2>
            <p className="text-sm text-muted-foreground">
              You cleared {completedIds.length}{" "}
              {completedIds.length === 1 ? "card" : "cards"} in this review session.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-xs">
            <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 font-semibold text-primary">
              Easy: {sessionStats.easy}
            </span>
            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-semibold text-amber-600 dark:text-amber-400">
              Good: {sessionStats.medium}
            </span>
            {sessionStats.hard > 0 && (
              <span className="rounded-full border border-destructive/30 bg-destructive/10 px-3 py-1 font-semibold text-destructive">
                Retried: {sessionStats.hard}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setRestartNonce((n) => n + 1)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border bg-secondary px-5 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restart Sprint</span>
            </button>

            {!compact && deckScope === "due" && scopeCounts.studied > 0 && (
              <button
                type="button"
                onClick={() => setDeckScope("studied")}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer"
              >
                <span>Practice Studied ({scopeCounts.studied})</span>
              </button>
            )}

            {!compact && deckScope !== "all" && scopeCounts.all > scopeCounts.studied && (
              <button
                type="button"
                onClick={() => setDeckScope("all")}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border bg-card px-5 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <span>Preview All ({scopeCounts.all})</span>
              </button>
            )}
          </div>
        </div>
      ) : !activeCard ? (
        /* Empty / Caught Up State */
        <div className="rounded-3xl border border-border bg-card p-8 sm:p-10 text-center shadow-sm space-y-4">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h2 className="reader-heading text-xl font-bold text-foreground">
              {deckScope === "due" && !hasActiveFilters
                ? "You're caught up on studied topics"
                : "No flashcards match this view"}
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              {deckScope === "due" && !hasActiveFilters
                ? scopeCounts.studied > 0
                  ? `${scopeCounts.studied} studied cards are scheduled for later, with ${scopeCounts.all - scopeCounts.studied} more waiting in upcoming topics.`
                  : "Complete a Fundamental or Session to unlock its cards into your daily due queue, or preview all cards below."
                : "Try switching deck scope or clearing your active module/project filters."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setModuleFilter("ALL");
                  setProjectFilter("ALL");
                  setSessionFilter("ALL");
                }}
                className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-secondary px-5 py-2 text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            )}
            {!compact && deckScope === "due" && scopeCounts.studied > 0 && (
              <button
                type="button"
                onClick={() => setDeckScope("studied")}
                className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer"
              >
                Practice Studied ({scopeCounts.studied})
              </button>
            )}
            {!compact && deckScope !== "all" && scopeCounts.all > 0 && (
              <button
                type="button"
                onClick={() => setDeckScope("all")}
                className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-card px-5 py-2 text-xs font-semibold text-foreground hover:border-primary/40 transition-colors cursor-pointer"
              >
                Preview All Cards ({scopeCounts.all})
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Active Sprint Card Stage */
        <div className="space-y-4">
          {/* Progress Strip + Quiet Single Meta Line */}
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div
                className="h-2 flex-1 overflow-hidden rounded-full bg-secondary"
                role="progressbar"
                aria-valuenow={completedIds.length}
                aria-valuemin={0}
                aria-valuemax={initialQueueCount}
                aria-label="Sprint progress"
              >
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="font-mono text-xs font-semibold text-muted-foreground tabular-nums">
                {completedIds.length} / {initialQueueCount}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <div className="flex items-center gap-2 min-w-0 truncate font-mono text-[11px]">
                <span className="font-semibold text-foreground/80">
                  {MODULE_SHORT[activeCard.module] || activeCard.module}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{activeCard.projectTag}</span>
                {activeRating === "hard" && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-destructive font-semibold">Needs review</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <KokoroListenButton
                  compact
                  id={`flashcard:${activeCard.id}:${isFlipped ? "qa" : "q"}`}
                  title={`Flashcard · ${activeCard.sessionId}`}
                  subtitle={isFlipped ? "Question & Answer" : "Question"}
                  label="Listen"
                  getText={() =>
                    isFlipped
                      ? `Question: ${activeCard.question}.\n\nAnswer: ${activeCard.answer}`
                      : `Question: ${activeCard.question}`
                  }
                />
                {!compact && (
                  <Link
                    href={sessionHref}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground hover:text-primary transition-colors shrink-0"
                  >
                    <span>{activeCard.sessionId}</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Card Stack + 3D Flip Scene */}
          <div className="relative pb-2">
            {/* Layered card stack depth underneath */}
            {queueIds.length > 2 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 bottom-0 top-4 rounded-3xl border border-border/50 bg-card/50"
              />
            )}
            {queueIds.length > 1 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-3 bottom-1 top-2 rounded-3xl border border-border/75 bg-card/80 shadow-sm"
              />
            )}

            <div
              className="fc-scene relative touch-pan-y select-none"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              style={{
                transform:
                  dragX !== 0
                    ? `translate3d(${dragX}px, 0, 0) rotate(${(dragX * 0.03).toFixed(2)}deg)`
                    : undefined,
                transition: isDragging ? "none" : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              {/* Swipe direction indicator pill when dragging */}
              {isFlipped && Math.abs(dragX) > 24 && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-4 z-20 rounded-full border px-3 py-1 font-mono text-xs font-bold shadow-sm ${
                    dragX < 0
                      ? "right-4 border-destructive/50 bg-destructive/15 text-destructive"
                      : "left-4 border-primary/50 bg-primary/15 text-primary"
                  }`}
                >
                  {dragX < 0 ? `Hard · ${nextHardLabel}` : `Easy · +${nextEasyLabel}`}
                </div>
              )}

              <div className="fc-card" data-flipped={isFlipped ? "true" : "false"}>
                {/* FRONT FACE: Centered Question */}
                <button
                  type="button"
                  onClick={handleFlip}
                  aria-hidden={isFlipped}
                  tabIndex={isFlipped ? -1 : 0}
                  aria-label="Flip flashcard to show answer"
                  className={`fc-face fc-face-front flex w-full flex-col justify-between rounded-3xl border border-border bg-card text-left shadow-md hover:border-primary/40 transition-colors cursor-pointer ${
                    compact
                      ? "min-h-[260px] p-6 sm:p-8"
                      : "min-h-[340px] sm:min-h-[370px] p-7 sm:p-10"
                  } ${isFlipped ? "pointer-events-none" : ""}`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                      Question
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground/70">
                      {queueIds.length} left
                    </span>
                  </div>

                  <div className="my-auto py-6 text-center">
                    <h3
                      className={`reader-heading font-semibold tracking-tight leading-snug text-foreground ${
                        compact ? "text-lg sm:text-xl" : "text-xl sm:text-2xl md:text-[1.6rem]"
                      }`}
                    >
                      {activeCard.question}
                    </h3>
                  </div>

                  <div className="flex w-full items-center justify-center">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground/80">
                      <RotateCw className="h-3 w-3" />
                      <span>Tap card or press Space</span>
                    </span>
                  </div>
                </button>

                {/* BACK FACE: Clean Answer */}
                <div
                  aria-hidden={!isFlipped}
                  className={`fc-face fc-face-back flex w-full flex-col justify-between rounded-3xl border border-primary/40 bg-card shadow-lg ${
                    compact
                      ? "min-h-[260px] p-6 sm:p-8"
                      : "min-h-[340px] sm:min-h-[370px] p-7 sm:p-10"
                  } ${!isFlipped ? "pointer-events-none" : ""}`}
                >
                  <div className="mb-4 flex items-center justify-between gap-2 border-b border-border/70 pb-3">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-primary">
                      Answer
                    </span>
                    <button
                      type="button"
                      onClick={handleFlip}
                      tabIndex={isFlipped ? 0 : -1}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[11px] text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer"
                    >
                      <RotateCw className="h-3 w-3" />
                      <span>Question</span>
                    </button>
                  </div>

                  <div className="my-auto prose max-w-none text-sm sm:text-[15.5px] leading-relaxed text-foreground/95 space-y-2.5 [&_strong]:text-foreground [&_strong]:font-semibold [&_code]:rounded-md [&_code]:border [&_code]:border-border [&_code]:bg-secondary [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:text-primary [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {activeCard.answer}
                    </ReactMarkdown>
                  </div>

                  <div className="mt-5 flex items-center justify-between pt-2 font-mono text-[11px] text-muted-foreground/75">
                    <span>Rate recall below</span>
                    <span className="hidden sm:inline">1 Hard · 2 Good · 3 Easy</span>
                    <span className="sm:hidden">Swipe ← Hard · Easy →</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* State-Aware Action Dock */}
          {!isFlipped ? (
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handlePrev}
                disabled={queueIds.length <= 1}
                aria-label="Previous card"
                className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl border border-border bg-card text-muted-foreground hover:text-foreground hover:border-primary/40 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={handleFlip}
                className="inline-flex min-h-[48px] flex-1 max-w-sm items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
              >
                <RotateCw className="h-4 w-4" />
                <span>Show Answer</span>
                <kbd className="hidden sm:inline-block rounded bg-black/15 dark:bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">
                  Space
                </kbd>
              </button>

              <button
                type="button"
                onClick={handleNext}
                disabled={queueIds.length <= 1}
                aria-label="Skip to next card"
                className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl border border-border bg-card text-muted-foreground hover:text-foreground hover:border-primary/40 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => handleRate("hard")}
                className="flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-destructive/45 bg-destructive/10 px-3 py-2 text-destructive hover:bg-destructive/20 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5 text-sm font-bold">
                  <span>Hard</span>
                  <kbd className="hidden sm:inline rounded bg-destructive/15 px-1.5 py-0.5 font-mono text-[10px]">
                    1
                  </kbd>
                </span>
                <span className="font-mono text-[11px] opacity-85">
                  Re-queue · {nextHardLabel}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleRate("medium")}
                className="flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-amber-500/45 bg-amber-500/10 px-3 py-2 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5 text-sm font-bold">
                  <span>Good</span>
                  <kbd className="hidden sm:inline rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px]">
                    2
                  </kbd>
                </span>
                <span className="font-mono text-[11px] opacity-85">+{nextMediumLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => handleRate("easy")}
                className="flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-primary/45 bg-primary/10 px-3 py-2 text-primary hover:bg-primary/20 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5 text-sm font-bold">
                  <span>Easy</span>
                  <kbd className="hidden sm:inline rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px]">
                    3
                  </kbd>
                </span>
                <span className="font-mono text-[11px] opacity-85">+{nextEasyLabel}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
