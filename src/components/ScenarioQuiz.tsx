"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { useProgress } from "./ProgressProvider";

export interface QuizOption {
  id: "A" | "B" | "C" | "D";
  text: string;
  trapLabel: string;
  explanation: string;
}

export interface QuizQuestion {
  id: string;
  sourceId: string;
  module: string;
  category: "Trade-Off" | "2 AM Failure" | "Capacity Math" | "Architecture" | string;
  tier?: "fast-track" | "deep-dive" | string;
  projectTag?: string;
  scenario: string;
  question: string;
  options: QuizOption[];
  correctOptionId: "A" | "B" | "C" | "D";
  takeaway: string;
}

interface ScenarioQuizProps {
  questions: QuizQuestion[];
  sourceTitle: string;
  sourceId: string;
  isTopicCompleted?: boolean;
  onMarkTopicCompleted?: () => void;
}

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

const CATEGORY_STYLE: Record<string, string> = {
  "2 AM Failure": "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400",
  "Capacity Math": "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  "Trade-Off": "border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  Architecture: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  Observability: "border-cyan-500/30 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
};

const OPTION_KEYS: Array<"A" | "B" | "C" | "D"> = ["A", "B", "C", "D"];

export default function ScenarioQuiz({
  questions,
  sourceTitle,
  isTopicCompleted = false,
  onMarkTopicCompleted,
}: ScenarioQuizProps) {
  const { quizResults, recordQuizAnswer, resetQuizQuestions } = useProgress();
  const [activeIndex, setActiveIndex] = useState(0);
  const [showOtherTraps, setShowOtherTraps] = useState(false);

  const safeIndex = Math.min(activeIndex, Math.max(0, questions.length - 1));
  const current = questions[safeIndex];

  const stats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    questions.forEach((q) => {
      const attempt = quizResults[q.id];
      if (attempt) {
        answered += 1;
        if (attempt.isCorrect) correct += 1;
      }
    });
    return { answered, correct, total: questions.length };
  }, [questions, quizResults]);

  if (!questions || questions.length === 0 || !current) {
    return null;
  }

  const currentAttempt = quizResults[current.id];
  const isAnswered = Boolean(currentAttempt);
  const allAnswered = stats.answered === stats.total;
  const isLastQuestion = safeIndex >= questions.length - 1;

  const otherTrapCount = current.options.filter(
    (opt) =>
      opt.id !== current.correctOptionId &&
      opt.id !== currentAttempt?.selectedOptionId
  ).length;

  const goToIndex = (nextIdx: number) => {
    setActiveIndex(Math.max(0, Math.min(questions.length - 1, nextIdx)));
    setShowOtherTraps(false);
  };

  const handleSelectOption = (optionId: "A" | "B" | "C" | "D") => {
    if (isAnswered) return;
    recordQuizAnswer(current.id, optionId, optionId === current.correctOptionId);
  };

  const handleReset = () => {
    resetQuizQuestions(questions.map((q) => q.id));
    goToIndex(0);
  };

  const handleSectionKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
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

    if (!isAnswered) {
      const upper = e.key.toUpperCase();
      if (upper === "A" || upper === "B" || upper === "C" || upper === "D") {
        if (current.options.some((o) => o.id === upper)) {
          e.preventDefault();
          handleSelectOption(upper);
        }
      } else if (e.key >= "1" && e.key <= "4") {
        const mapped = OPTION_KEYS[Number(e.key) - 1];
        if (mapped && current.options.some((o) => o.id === mapped)) {
          e.preventDefault();
          handleSelectOption(mapped);
        }
      }
    } else if (e.key === "ArrowRight" && !isLastQuestion) {
      e.preventDefault();
      goToIndex(safeIndex + 1);
    } else if (e.key === "ArrowLeft" && safeIndex > 0) {
      e.preventDefault();
      goToIndex(safeIndex - 1);
    } else if (
      e.key === "Enter" &&
      target?.tagName !== "BUTTON" &&
      target?.tagName !== "SUMMARY" &&
      !isLastQuestion
    ) {
      e.preventDefault();
      goToIndex(safeIndex + 1);
    }
  };

  const liveFeedback = isAnswered
    ? currentAttempt?.isCorrect
      ? `Correct. Option ${current.correctOptionId}.`
      : `Incorrect. Option ${current.correctOptionId} is optimal.`
    : "";

  return (
    <section
      tabIndex={-1}
      onKeyDown={handleSectionKeyDown}
      aria-label={`Scenario check for ${sourceTitle}`}
      className="rounded-3xl border border-border bg-card p-5 sm:p-7 shadow-sm space-y-5 outline-none"
    >
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveFeedback}
      </div>

      {/* Minimal Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="reader-heading text-lg sm:text-xl font-bold text-foreground">
              Scenario Check
            </h2>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                CATEGORY_STYLE[current.category] ||
                "border-border bg-secondary text-muted-foreground"
              }`}
            >
              {current.category}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 font-mono text-xs font-semibold tabular-nums ${
                allAnswered && stats.correct === stats.total
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "border-border bg-secondary text-foreground"
              }`}
            >
              {stats.correct} / {stats.total}
            </span>

            {stats.answered > 0 && (
              <button
                type="button"
                onClick={handleReset}
                aria-label="Reset quiz attempts"
                title="Reset quiz"
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Duolingo-style Segmented Stepper */}
        <div className="flex items-center gap-1.5" role="group" aria-label="Question progress">
          {questions.map((q, idx) => {
            const attempt = quizResults[q.id];
            const isActive = idx === safeIndex;

            let barTone = "bg-secondary hover:bg-muted-foreground/30";
            if (attempt?.isCorrect) {
              barTone = "bg-emerald-500";
            } else if (attempt && !attempt.isCorrect) {
              barTone = "bg-rose-500";
            } else if (isActive) {
              barTone = "bg-primary/65";
            }

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => goToIndex(idx)}
                aria-label={`Question ${idx + 1} of ${questions.length}${
                  attempt
                    ? attempt.isCorrect
                      ? " (correct)"
                      : " (incorrect)"
                    : ""
                }`}
                aria-current={isActive ? "step" : undefined}
                className="group flex flex-1 items-center py-2 cursor-pointer"
              >
                <span
                  className={`block h-2 w-full rounded-full transition-all ${barTone} ${
                    isActive ? "ring-2 ring-primary/35 ring-offset-2 ring-offset-card" : ""
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Question Stage */}
      <div className="space-y-4">
        {/* Restrained Editorial Scenario Callout */}
        <div className="rounded-r-2xl border-l-2 border-amber-500/70 bg-muted/35 px-4 py-3 space-y-1">
          <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400">
            Scenario · Q{safeIndex + 1} of {questions.length}
          </div>
          <p className="text-sm leading-relaxed text-foreground/90">
            <InlineFormatted text={current.scenario} />
          </p>
        </div>

        {/* Question Stem */}
        <h3 className="reader-heading text-lg sm:text-xl font-semibold text-foreground leading-snug tracking-tight">
          <InlineFormatted text={current.question} />
        </h3>

        {/* Tactile Option Cards */}
        <div className="space-y-2.5">
          {current.options.map((opt) => {
            const isCorrectOption = opt.id === current.correctOptionId;
            const isSelected = currentAttempt?.selectedOptionId === opt.id;
            const isFocusedExplanation =
              isAnswered && (isCorrectOption || isSelected || showOtherTraps);

            let cardStyle =
              "border-border bg-background/60 hover:border-primary/50 hover:bg-primary/[0.04] cursor-pointer";
            if (isAnswered) {
              if (isCorrectOption) {
                cardStyle = "border-emerald-500/60 bg-emerald-500/10 cursor-default";
              } else if (isSelected) {
                cardStyle = "border-rose-500/60 bg-rose-500/10 cursor-default";
              } else {
                cardStyle = showOtherTraps
                  ? "border-border/80 bg-muted/20 cursor-default"
                  : "border-border/60 bg-muted/15 opacity-60 cursor-default";
              }
            }

            return (
              <button
                key={opt.id}
                type="button"
                disabled={isAnswered}
                onClick={() => handleSelectOption(opt.id)}
                className={`w-full min-h-[56px] text-left rounded-2xl border p-3.5 sm:p-4 transition-all ${cardStyle}`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold transition-colors ${
                      isAnswered && isCorrectOption
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : isAnswered && isSelected
                        ? "border-rose-500 bg-rose-500 text-white"
                        : "border-border bg-card text-foreground"
                    }`}
                  >
                    {opt.id}
                  </span>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="text-sm sm:text-[15px] leading-relaxed text-foreground">
                      <InlineFormatted text={opt.text} />
                    </div>

                    {isFocusedExplanation && (
                      <div className="space-y-1.5 border-t border-border/60 pt-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                              isCorrectOption
                                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : isSelected
                                ? "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                : "border-border bg-secondary text-muted-foreground"
                            }`}
                          >
                            {isCorrectOption ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <XCircle className="h-3 w-3" />
                            )}
                            {opt.trapLabel}
                          </span>
                          {isSelected && (
                            <span className="font-mono text-[11px] text-muted-foreground">
                              Your choice
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-[13px] leading-relaxed text-muted-foreground">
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

        {/* Calm Progressive Disclosure + Golden Rule */}
        {isAnswered && (
          <div className="space-y-3 pt-1">
            {otherTrapCount > 0 && (
              <div className="flex justify-start">
                <button
                  type="button"
                  aria-expanded={showOtherTraps}
                  onClick={() => setShowOtherTraps((prev) => !prev)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border bg-secondary/70 px-3 py-1 font-mono text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      showOtherTraps ? "rotate-180" : ""
                    }`}
                  />
                  <span>
                    {showOtherTraps
                      ? "Hide other distractor traps"
                      : `Inspect the other ${otherTrapCount} distractor ${
                          otherTrapCount === 1 ? "trap" : "traps"
                        }`}
                  </span>
                </button>
              </div>
            )}

            <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4 space-y-1">
              <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-primary">
                Key takeaway
              </div>
              <p className="text-sm leading-relaxed text-foreground">
                <InlineFormatted text={current.takeaway} />
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Completion Action Strip */}
      {allAnswered && !isTopicCompleted && onMarkTopicCompleted && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3">
          <div className="font-mono text-xs font-semibold text-primary">
            Quiz complete · {stats.correct}/{stats.total} correct
          </div>
          <button
            type="button"
            onClick={onMarkTopicCompleted}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 font-mono text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Mark Topic Completed</span>
          </button>
        </div>
      )}

      {/* Calm Footer Navigation */}
      <div className="flex items-center justify-between border-t border-border pt-4">
        <button
          type="button"
          disabled={safeIndex === 0}
          onClick={() => goToIndex(safeIndex - 1)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-border bg-secondary px-4 py-2 text-xs font-semibold text-foreground disabled:opacity-35 disabled:cursor-not-allowed hover:bg-muted transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Previous</span>
        </button>

        <span className="hidden sm:inline font-mono text-[11px] text-muted-foreground">
          {!isAnswered ? "Press A–D to answer" : "Press → for next"}
        </span>

        {!isLastQuestion ? (
          <button
            type="button"
            onClick={() => goToIndex(safeIndex + 1)}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
              isAnswered
                ? "bg-primary text-primary-foreground shadow-sm hover:opacity-95"
                : "border border-border bg-secondary text-foreground hover:bg-muted"
            }`}
          >
            <span>Next Question</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="font-mono text-xs text-muted-foreground">
            {safeIndex + 1} / {questions.length}
          </span>
        )}
      </div>
    </section>
  );
}
