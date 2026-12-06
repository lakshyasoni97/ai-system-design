"use client";

import React, { useState } from "react";
import {
  BookMarked,
  CheckCircle2,
  ChevronDown,
  Clock,
  HelpCircle,
  Layers,
  ListChecks,
  MessageSquareQuote,
  RotateCcw,
  ShieldCheck,
  XCircle,
  Zap,
} from "lucide-react";
import type {
  CoreStudyTabId,
  ExplainLayer,
  InterviewQAItem,
  RapidFireItem,
  SocraticStep,
  TimelineEvent,
} from "@/lib/parseStudyArticle";
import { getTierTheme } from "@/lib/tierTheme";
import { useProgress } from "./ProgressProvider";
import type { QuizQuestion } from "./ScenarioQuiz";

type RenderMarkdownFn = (md: string) => React.ReactNode;

function InlineFormatted({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
          return (
            <code
              key={idx}
              className="rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[0.85em] font-medium text-primary"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
          return (
            <strong key={idx} className="font-semibold text-foreground">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
}

export function SocraticLadderBlock({
  id,
  heading,
  steps,
  tier = "fast-track",
  renderMarkdown,
}: {
  id: string;
  heading: string;
  steps: SocraticStep[];
  tier?: CoreStudyTabId;
  renderMarkdown: RenderMarkdownFn;
}) {
  const [openIndices, setOpenIndices] = useState<Record<number, boolean>>({});
  const allOpen = steps.every((_, idx) => openIndices[idx]);
  const theme = getTierTheme(tier);

  const toggleAll = () => {
    if (allOpen) {
      setOpenIndices({});
    } else {
      const next: Record<number, boolean> = {};
      steps.forEach((_, idx) => {
        next[idx] = true;
      });
      setOpenIndices(next);
    }
  };

  return (
    <div className="my-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          id={id}
          className="flex items-center gap-2 text-base sm:text-lg font-semibold text-foreground scroll-mt-24"
        >
          <HelpCircle className={`h-4 w-4 shrink-0 ${theme.text}`} />
          <span>{heading}</span>
        </h3>
        <button
          type="button"
          onClick={toggleAll}
          className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 font-mono text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          {allOpen ? "Hide all answers" : "Reveal all answers"}
        </button>
      </div>

      <div className="space-y-2.5">
        {steps.map((step, idx) => {
          const isOpen = Boolean(openIndices[idx]);
          return (
            <div
              key={idx}
              className={`rounded-xl border transition-colors ${
                isOpen
                  ? `${theme.border} ${theme.bgSoft}`
                  : "border-border bg-muted/20 hover:border-border/80"
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setOpenIndices((prev) => ({ ...prev, [idx]: !prev[idx] }))
                }
                aria-expanded={isOpen}
                className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left cursor-pointer"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={`mt-0.5 shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${theme.badge}`}
                  >
                    Q{idx + 1}
                  </span>
                  <span className="text-sm sm:text-[15px] font-semibold leading-snug text-foreground">
                    {step.question}
                  </span>
                </div>
                <span className="mt-0.5 flex items-center gap-1 shrink-0 font-mono text-[11px] text-muted-foreground">
                  <span className="hidden sm:inline">
                    {isOpen ? "Hide" : "Think & Reveal"}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      isOpen ? `rotate-180 ${theme.text}` : ""
                    }`}
                  />
                </span>
              </button>

              {isOpen && (
                <div className="border-t border-border/70 px-4 py-3 text-sm leading-relaxed text-foreground/95 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                  {renderMarkdown(step.answerMarkdown)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ExplainInLayersBlock({
  id,
  heading,
  layers,
  tier = "fast-track",
  renderMarkdown,
}: {
  id: string;
  heading: string;
  layers: ExplainLayer[];
  tier?: CoreStudyTabId;
  renderMarkdown: RenderMarkdownFn;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const activeLayer = layers[activeIdx] || layers[0];
  const theme = getTierTheme(tier);

  return (
    <div className="my-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          id={id}
          className="flex items-center gap-2 text-base sm:text-lg font-semibold text-foreground scroll-mt-24"
        >
          <Layers className={`h-4 w-4 shrink-0 ${theme.text}`} />
          <span>{heading}</span>
        </h3>

        <div className="inline-flex flex-wrap items-center rounded-xl border border-border bg-muted/40 p-0.5 gap-0.5">
          {layers.map((layer, idx) => (
            <button
              key={layer.label}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`rounded-lg px-2.5 py-1 font-mono text-[11px] transition-all cursor-pointer ${
                idx === activeIdx
                  ? `${theme.activePill} font-semibold shadow-sm border`
                  : "text-muted-foreground hover:text-foreground border border-transparent"
              }`}
            >
              {layer.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {activeLayer && (
        <div className={`rounded-xl border p-4 sm:p-5 ${theme.border} ${theme.bgSoft}`}>
          <div className={`mb-1.5 font-mono text-[11px] font-semibold ${theme.text}`}>
            {activeLayer.label}
          </div>
          <div className="text-sm sm:text-base leading-relaxed text-foreground/95 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
            {renderMarkdown(activeLayer.bodyMarkdown)}
          </div>
        </div>
      )}
    </div>
  );
}

export function RecapBlock({
  id,
  heading,
  items,
  tier = "fast-track",
  renderMarkdown,
}: {
  id: string;
  heading: string;
  items: string[];
  tier?: CoreStudyTabId;
  renderMarkdown: RenderMarkdownFn;
}) {
  const theme = getTierTheme(tier);
  return (
    <div className={`my-6 rounded-2xl border p-4 sm:p-5 space-y-3 ${theme.border} ${theme.bgSoft}`}>
      <h3
        id={id}
        className="flex items-center gap-2 text-base sm:text-lg font-semibold text-foreground scroll-mt-24"
      >
        <ListChecks className={`h-4 w-4 shrink-0 ${theme.text}`} />
        <span>{heading}</span>
      </h3>
      <div className="space-y-2.5">
        {items.map((item, idx) => (
          <div
            key={idx}
            className="flex items-start gap-3 rounded-xl border border-border/80 bg-card/85 px-3.5 py-2.5"
          >
            <span
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold text-white ${theme.bgSolid}`}
            >
              {idx + 1}
            </span>
            <div className="text-sm leading-relaxed text-foreground [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
              {renderMarkdown(item)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function JargonTableBlock({
  id,
  heading,
  headers,
  rows,
  tier = "fast-track",
}: {
  id: string;
  heading: string;
  headers: string[];
  rows: string[][];
  tier?: CoreStudyTabId;
}) {
  const theme = getTierTheme(tier);
  return (
    <div className="my-6 space-y-3">
      <h3
        id={id}
        className="flex items-center gap-2 text-base sm:text-lg font-semibold text-foreground scroll-mt-24"
      >
        <BookMarked className={`h-4 w-4 shrink-0 ${theme.text}`} />
        <span>{heading}</span>
      </h3>

      {/* Desktop / Tablet Table */}
      <div className="hidden sm:block overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full text-left border-collapse">
          <thead className="border-b border-border bg-muted/50 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr>
              {headers.map((h, i) => (
                <th key={i} className="px-4 py-2.5 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70 text-sm">
            {rows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-muted/25 transition-colors">
                {headers.map((_, cIdx) => (
                  <td
                    key={cIdx}
                    className={`px-4 py-2.5 align-top leading-relaxed ${
                      cIdx === 1 ? `font-semibold ${theme.text}` : "text-foreground/90"
                    }`}
                  >
                    <InlineFormatted text={row[cIdx] || ""} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Jargon Cards (< sm) */}
      <div className="sm:hidden space-y-2.5">
        {rows.map((row, rIdx) => (
          <div
            key={rIdx}
            className="rounded-xl border border-border bg-card p-3.5 space-y-1.5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className={`font-mono text-xs font-bold ${theme.text}`}>
                <InlineFormatted text={row[1] || row[0] || ""} />
              </span>
              {row[0] && row[1] && (
                <span className="text-[11px] text-muted-foreground">
                  <InlineFormatted text={row[0]} />
                </span>
              )}
            </div>
            {row[2] && (
              <p className="text-xs leading-relaxed text-foreground/90">
                <InlineFormatted text={row[2]} />
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function InlineFastTrackQuiz({
  id,
  heading,
  questions,
  tier = "fast-track",
}: {
  id: string;
  heading: string;
  questions: QuizQuestion[];
  tier?: CoreStudyTabId;
}) {
  const { quizResults, recordQuizAnswer, resetQuizQuestions } = useProgress();
  const [expandedTraps, setExpandedTraps] = useState<Record<string, boolean>>({});
  const theme = getTierTheme(tier);

  if (!questions || questions.length === 0) {
    return null;
  }

  const answeredCount = questions.filter((q) => Boolean(quizResults[q.id])).length;
  const correctCount = questions.filter((q) => quizResults[q.id]?.isCorrect).length;

  return (
    <div className={`my-6 rounded-2xl border p-4 sm:p-5 space-y-4 ${theme.border} ${theme.bgSoft}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className={`h-4 w-4 shrink-0 ${theme.text}`} />
          <h3
            id={id}
            className="text-base sm:text-lg font-semibold text-foreground scroll-mt-24"
          >
            {heading}
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${theme.badge}`}>
            {correctCount}/{questions.length} Correct
          </span>
          {answeredCount > 0 && (
            <button
              type="button"
              onClick={() => {
                resetQuizQuestions(questions.map((q) => q.id));
                setExpandedTraps({});
              }}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 font-mono text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {questions.map((q, qIdx) => {
          const attempt = quizResults[q.id];
          const isAnswered = Boolean(attempt);
          const showAllTraps = Boolean(expandedTraps[q.id]);
          const otherTrapCount = q.options.filter(
            (opt) => opt.id !== q.correctOptionId && opt.id !== attempt?.selectedOptionId
          ).length;

          return (
            <div
              key={q.id}
              className="rounded-2xl border border-border bg-card p-4 space-y-3"
            >
              <div className="space-y-2">
                <span className={`font-mono text-[11px] font-bold ${theme.text}`}>
                  Check {qIdx + 1} of {questions.length} · {q.category}
                </span>
                <p className="rounded-r-xl border-l-2 border-amber-500/60 bg-muted/35 px-3 py-2 text-xs sm:text-[13px] leading-relaxed text-muted-foreground">
                  <InlineFormatted text={q.scenario} />
                </p>
                <p className="reader-heading text-sm sm:text-base font-semibold text-foreground leading-snug">
                  <InlineFormatted text={q.question} />
                </p>
              </div>

              <div className="space-y-2">
                {q.options.map((opt) => {
                  const isCorrectOpt = opt.id === q.correctOptionId;
                  const isSelected = attempt?.selectedOptionId === opt.id;
                  const showDetails =
                    isAnswered && (isCorrectOpt || isSelected || showAllTraps);

                  let btnClass =
                    "border-border bg-background/60 hover:border-blue-500/45 hover:bg-blue-500/[0.04] cursor-pointer";
                  if (isAnswered) {
                    if (isCorrectOpt) {
                      btnClass =
                        "border-emerald-500/55 bg-emerald-500/10 cursor-default";
                    } else if (isSelected) {
                      btnClass =
                        "border-rose-500/55 bg-rose-500/10 cursor-default";
                    } else {
                      btnClass = showAllTraps
                        ? "border-border/80 bg-muted/20 cursor-default"
                        : "border-border/60 bg-muted/15 opacity-60 cursor-default";
                    }
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isAnswered}
                      onClick={() =>
                        recordQuizAnswer(q.id, opt.id, opt.id === q.correctOptionId)
                      }
                      className={`w-full min-h-[48px] rounded-xl border p-3 text-left transition-all ${btnClass}`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono text-[11px] font-bold ${
                            isAnswered && isCorrectOpt
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : isAnswered && isSelected
                              ? "border-rose-500 bg-rose-500 text-white"
                              : "border-border bg-card text-foreground"
                          }`}
                        >
                          {opt.id}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="text-xs sm:text-sm leading-relaxed text-foreground">
                            <InlineFormatted text={opt.text} />
                          </div>

                          {showDetails && (
                            <div className="space-y-1 border-t border-border/60 pt-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                    isCorrectOpt
                                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                      : isSelected
                                      ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                      : "bg-secondary text-muted-foreground"
                                  }`}
                                >
                                  {isCorrectOpt ? (
                                    <CheckCircle2 className="h-3 w-3" />
                                  ) : (
                                    <XCircle className="h-3 w-3" />
                                  )}
                                  {opt.trapLabel}
                                </span>
                                {isSelected && (
                                  <span className="font-mono text-[10px] text-muted-foreground">
                                    Your choice
                                  </span>
                                )}
                              </div>
                              <p className="text-xs leading-relaxed text-muted-foreground">
                                <InlineFormatted text={opt.explanation} />
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {isAnswered && (
                <div className="space-y-2.5">
                  {otherTrapCount > 0 && (
                    <button
                      type="button"
                      aria-expanded={showAllTraps}
                      onClick={() =>
                        setExpandedTraps((prev) => ({
                          ...prev,
                          [q.id]: !prev[q.id],
                        }))
                      }
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-border bg-secondary/70 px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      <ChevronDown
                        className={`h-3 w-3 transition-transform ${
                          showAllTraps ? "rotate-180" : ""
                        }`}
                      />
                      <span>
                        {showAllTraps
                          ? "Hide other traps"
                          : `Inspect ${otherTrapCount} other ${
                              otherTrapCount === 1 ? "trap" : "traps"
                            }`}
                      </span>
                    </button>
                  )}

                  <div className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${theme.border} ${theme.bgSoft}`}>
                    <strong className={theme.text}>Takeaway: </strong>
                    <InlineFormatted text={q.takeaway} />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TimestampedTimelineBlock({
  id,
  heading,
  events,
  takeawayMarkdown,
  tier = "deep-dive",
  renderMarkdown,
}: {
  id: string;
  heading: string;
  events: TimelineEvent[];
  takeawayMarkdown?: string;
  tier?: CoreStudyTabId;
  renderMarkdown: RenderMarkdownFn;
}) {
  const theme = getTierTheme(tier);
  return (
    <div className="my-6 space-y-3">
      <h3
        id={id}
        className="flex items-center gap-2 text-base sm:text-lg font-semibold text-foreground scroll-mt-24"
      >
        <Clock className={`h-4 w-4 shrink-0 ${theme.text}`} />
        <span>{heading}</span>
      </h3>

      <div className="relative ml-2 border-l-2 border-border pl-5 space-y-3.5 py-1">
        {events.map((ev, idx) => (
          <div key={idx} className="relative">
            <span
              className={`absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-card ${theme.dot}`}
            />
            <div className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3">
              <span className="inline-block w-fit shrink-0 rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                {ev.time}
              </span>
              <div className="text-sm sm:text-[15px] leading-relaxed text-foreground/95 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                {renderMarkdown(ev.bodyMarkdown)}
              </div>
            </div>
          </div>
        ))}
      </div>

      {takeawayMarkdown && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm leading-relaxed text-foreground/95 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 ${theme.border} ${theme.bgSoft}`}
        >
          {renderMarkdown(takeawayMarkdown)}
        </div>
      )}
    </div>
  );
}

export function InterviewQAGroup({
  items,
  tier = "interview",
  renderMarkdown,
}: {
  items: InterviewQAItem[];
  tier?: CoreStudyTabId;
  renderMarkdown: RenderMarkdownFn;
}) {
  const [openIds, setOpenIds] = useState<Record<string, boolean>>(() =>
    items.length > 0 ? { [items[0].id]: true } : {}
  );
  const allOpen = items.every((item) => openIds[item.id]);
  const theme = getTierTheme(tier);

  const toggleAll = () => {
    if (allOpen) {
      setOpenIds({});
    } else {
      const next: Record<string, boolean> = {};
      items.forEach((item) => {
        next[item.id] = true;
      });
      setOpenIds(next);
    }
  };

  return (
    <div className="my-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-muted-foreground">
          <MessageSquareQuote className={`h-3.5 w-3.5 ${theme.text}`} />
          <span>{items.length} Practice Questions — practice aloud before revealing</span>
        </span>
        <button
          type="button"
          onClick={toggleAll}
          className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 font-mono text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          {allOpen ? "Collapse all" : "Expand all"}
        </button>
      </div>

      <div className="space-y-3">
        {items.map((item) => {
          const isOpen = Boolean(openIds[item.id]);
          return (
            <div
              key={item.id}
              className={`rounded-xl border bg-muted/15 overflow-hidden transition-colors ${
                isOpen ? theme.border : "border-border"
              }`}
            >
              <button
                type="button"
                id={item.id}
                onClick={() =>
                  setOpenIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                }
                aria-expanded={isOpen}
                className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left hover:bg-muted/30 transition-colors cursor-pointer scroll-mt-24"
              >
                <span className="text-sm sm:text-base font-semibold leading-snug text-foreground">
                  {item.title}
                </span>
                <ChevronDown
                  className={`mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                    isOpen ? `rotate-180 ${theme.text}` : ""
                  }`}
                />
              </button>

              {isOpen && (
                <div className="border-t border-border/70 bg-card/60 px-4 py-4 text-sm sm:text-base leading-relaxed text-foreground/95 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                  {renderMarkdown(item.bodyMarkdown)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RapidFireBlock({
  id,
  heading,
  items,
  tier = "fast-track",
  renderMarkdown,
}: {
  id: string;
  heading: string;
  items: RapidFireItem[];
  tier?: CoreStudyTabId;
  renderMarkdown: RenderMarkdownFn;
}) {
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const allRevealed = items.every((_, idx) => revealed[idx]);
  const theme = getTierTheme(tier);

  const toggleAll = () => {
    if (allRevealed) {
      setRevealed({});
    } else {
      const next: Record<number, boolean> = {};
      items.forEach((_, idx) => {
        next[idx] = true;
      });
      setRevealed(next);
    }
  };

  return (
    <div className="my-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          id={id}
          className="flex items-center gap-2 text-base sm:text-lg font-semibold text-foreground scroll-mt-24"
        >
          <Zap className={`h-4 w-4 shrink-0 ${theme.text}`} />
          <span>{heading}</span>
        </h3>
        <button
          type="button"
          onClick={toggleAll}
          className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 font-mono text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          {allRevealed ? "Hide all" : "Reveal all"}
        </button>
      </div>

      <div className="divide-y divide-border rounded-xl border border-border bg-muted/15 overflow-hidden">
        {items.map((item, idx) => {
          const isOpen = Boolean(revealed[idx]);
          return (
            <button
              key={idx}
              type="button"
              onClick={() =>
                setRevealed((prev) => ({ ...prev, [idx]: !prev[idx] }))
              }
              className="w-full px-4 py-3 text-left hover:bg-muted/30 transition-colors cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="text-sm font-medium text-foreground">
                  {item.prompt}
                </span>
                <span className={`shrink-0 font-mono text-[11px] font-medium ${theme.text}`}>
                  {isOpen ? "Hide" : "Reveal"}
                </span>
              </div>
              {isOpen && (
                <div className={`mt-2 border-l-2 pl-3 text-sm text-foreground/90 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 ${theme.borderLeft}`}>
                  {renderMarkdown(item.answer)}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
