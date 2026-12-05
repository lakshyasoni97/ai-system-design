"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Cpu,
  Layers,
  Maximize2,
} from "lucide-react";
import MarkdownArticle, { TocQuickJump } from "./MarkdownArticle";
import ReadingList, { ReadingItem } from "./ReadingList";
import StudyScratchpad from "./StudyScratchpad";
import ScenarioQuiz, { QuizQuestion } from "./ScenarioQuiz";
import FlashcardPlayer, { FlashcardItem } from "./FlashcardPlayer";
import AudioOverviewPlayer, { AudioOverviewMeta } from "./AudioOverviewPlayer";
import { useFocusMode } from "./FocusModeContext";
import audioData from "@/data/audio.json";
import { useProgress } from "./ProgressProvider";
import fundamentalsData from "@/data/fundamentals.json";
import {
  CopyForNotebookButton,
  CopyTopicOrModuleButton,
} from "./CopyForNotebookButton";
import { formatTopicForNotebookLm } from "@/lib/notebookLmExport";

export function useFundamentalsDone() {
  const { completedItems, toggleItemCompleted, isItemCompleted } = useProgress();
  return {
    done: completedItems.filter((id) => id.startsWith("fund-")),
    toggle: toggleItemCompleted,
    isDone: isItemCompleted,
  };
}

interface Topic {
  id: string;
  number: number;
  title: string;
  readTime: string;
  aiTieIn: string;
}

export default function FundamentalsStudyClient({
  topic,
  content,
  reading,
  quizzes = [],
  flashcards = [],
  prev,
  next,
}: {
  topic: Topic;
  content: string;
  reading: ReadingItem[];
  quizzes?: QuizQuestion[];
  flashcards?: FlashcardItem[];
  prev: Topic | null;
  next: Topic | null;
}) {
  const { isDone: checkDone, toggle } = useFundamentalsDone();
  const { scratchpadNotes, getHighlightsForSource, quizResults } = useProgress();
  const { isFocusMode, toggleFocusMode } = useFocusMode();
  const isDone = checkDone(topic.id);
  const topicAudio = (audioData as Record<string, AudioOverviewMeta>)[topic.id];

  const topicHighlights = getHighlightsForSource(topic.id);
  const personalNote = scratchpadNotes[topic.id] || "";

  const formattedTopicText = useMemo(
    () =>
      formatTopicForNotebookLm({
        title: topic.title,
        moduleTitle: fundamentalsData.title,
        itemLabel: `Topic ${topic.number}`,
        tieIn: topic.aiTieIn,
        markdown: content,
      }),
    [topic.title, topic.number, topic.aiTieIn, content]
  );

  const hasInlineQuiz = useMemo(() => /```quiz-check/.test(content), [content]);
  const footerQuizzes = useMemo(() => {
    if (!hasInlineQuiz) return quizzes;
    const fastTrack = quizzes.filter((q) => q.tier === "fast-track");
    const inlineIds = new Set(
      (fastTrack.length > 0 ? fastTrack : quizzes).slice(0, 2).map((q) => q.id)
    );
    return quizzes.filter((q) => !inlineIds.has(q.id));
  }, [hasInlineQuiz, quizzes]);

  const quizAnsweredCount = useMemo(
    () => quizzes.filter((q) => Boolean(quizResults[q.id])).length,
    [quizzes, quizResults]
  );
  const quizCorrectCount = useMemo(
    () => quizzes.filter((q) => quizResults[q.id]?.isCorrect).length,
    [quizzes, quizResults]
  );

  const handleToggle = () => {
    toggle(topic.id);
  };

  const quickJumps: TocQuickJump[] = useMemo(() => {
    const jumps: TocQuickJump[] = [];
    if (topicHighlights.length > 0) {
      jumps.push({
        id: "page-highlights-drawer",
        label: "Highlights & Comments",
        badge: String(topicHighlights.length),
        tone: "emerald",
      });
    }
    jumps.push({
      id: "session-scratchpad",
      label: "Architect Notebook",
      dot: Boolean(personalNote.trim()),
      tone: "amber",
    });
    if (footerQuizzes.length > 0) {
      jumps.push({
        id: "topic-quiz",
        label: hasInlineQuiz ? "Deep-Dive Check" : "Scenario Quiz",
        badge:
          quizAnsweredCount > 0
            ? `${quizCorrectCount}/${quizzes.length}`
            : undefined,
        tone: "amber",
      });
    }
    if (flashcards.length > 0) {
      jumps.push({
        id: "topic-flashcards",
        label: "Flashcards",
        badge: String(flashcards.length),
        tone: "primary",
      });
    }
    return jumps;
  }, [
    topicHighlights.length,
    personalNote,
    footerQuizzes.length,
    hasInlineQuiz,
    quizzes.length,
    quizAnsweredCount,
    quizCorrectCount,
    flashcards.length,
  ]);

  return (
    <div className="space-y-6">
      {isFocusMode ? (
        <div className="mx-auto max-w-6xl lg:flex lg:items-start lg:gap-10">
          <div className="hidden lg:block w-60 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="reader-measure mx-auto w-full pt-1 pb-2 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-xs text-muted-foreground">
                  Module 0 · Topic {topic.number}
                </div>
                <h1 className="reader-heading mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  {topic.title}
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <CopyForNotebookButton
                  compact
                  label="Copy Text"
                  copiedLabel="Copied"
                  title="Copy full topic text for NotebookLM"
                  getText={() => formattedTopicText}
                />
                <button
                  type="button"
                  onClick={handleToggle}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs font-semibold transition-all cursor-pointer ${
                    isDone
                      ? "border-primary/50 bg-primary/20 text-primary"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Circle className="h-3.5 w-3.5" />
                  )}
                  <span>{isDone ? "Completed" : "Mark Done"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl sm:rounded-3xl border border-border bg-card p-4 sm:p-6 md:p-8 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/fundamentals"
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary/60 px-2.5 py-1 font-mono text-xs text-muted-foreground hover:text-foreground"
              >
                Module 0 / Topic {topic.number} of {fundamentalsData.topics.length}
              </Link>
              <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary/60 px-2.5 py-1 font-mono text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5 text-primary" />
                {topic.readTime}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 font-mono text-xs font-semibold text-primary">
                <Cpu className="h-3.5 w-3.5" />
                {topic.aiTieIn}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <CopyTopicOrModuleButton
                getTopicText={() => formattedTopicText}
                moduleId="mod-0"
                moduleLabel="Module 0: Fundamentals"
                moduleItemCount={fundamentalsData.topics.length}
              />
              <button
                type="button"
                onClick={toggleFocusMode}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 font-mono text-xs font-semibold text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors cursor-pointer"
                title="Enter distraction-free Focus Mode (Shortcut: F)"
              >
                <Maximize2 className="h-3.5 w-3.5 text-primary" />
                <span>Focus Mode</span>
              </button>
              <button
                type="button"
                onClick={handleToggle}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 font-mono text-xs font-semibold transition-all cursor-pointer ${
                  isDone
                    ? "border-primary/50 bg-primary/20 text-primary"
                    : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                }`}
              >
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Circle className="h-4 w-4" />
                )}
                {isDone ? "Completed" : "Mark as Completed"}
              </button>
            </div>
          </div>
          <h1 className="reader-heading mt-4 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {topic.title}
          </h1>
        </div>
      )}

      {!isFocusMode && topicAudio && (
        <AudioOverviewPlayer conceptId={topic.id} audio={topicAudio} />
      )}

      <MarkdownArticle
        content={content}
        diagramTitle={`Fundamentals ${topic.number} — Diagram`}
        sourceType="fundamental"
        sourceId={topic.id}
        sourceTitle={`Topic ${topic.number}: ${topic.title}`}
        articleTitle={topic.title}
        href={`/fundamentals/${topic.id}`}
        showToc
        tocQuickJumps={quickJumps}
        quizzes={quizzes}
        footerContent={
          <div className="space-y-6 pt-2">
            {!isFocusMode && footerQuizzes.length > 0 && (
              <div id="topic-quiz" className="scroll-mt-24">
                <ScenarioQuiz
                  questions={footerQuizzes}
                  sourceTitle={topic.title}
                  sourceId={topic.id}
                  isTopicCompleted={isDone}
                  onMarkTopicCompleted={handleToggle}
                />
              </div>
            )}
            {!isFocusMode && flashcards.length > 0 && (
              <div
                id="topic-flashcards"
                className="rounded-3xl border border-border bg-card p-6 shadow-sm scroll-mt-24"
              >
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
                  <div className="flex items-center gap-2.5">
                    <Layers className="h-5 w-5 text-primary" />
                    <div>
                      <h2 className="text-lg font-bold text-foreground">
                        Check Your Understanding
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Active recall testing on the core architectural trade-offs of{" "}
                        {topic.title}
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/flashcards"
                    className="rounded-xl border border-primary/30 bg-primary/10 px-3 py-1.5 font-mono text-xs text-primary hover:bg-primary/20 transition-colors font-semibold"
                  >
                    All Flashcards →
                  </Link>
                </div>

                <FlashcardPlayer cards={flashcards} compact />
              </div>
            )}
            {!isFocusMode && <ReadingList items={reading} />}
            {!isFocusMode && (
              <StudyScratchpad
                sourceId={topic.id}
                sourceTitle={`Topic ${topic.number}: ${topic.title}`}
                placeholder="Jot down core distributed systems invariants, CAP/PACELC trade-offs, or AI tie-ins for this topic..."
                collapsibleWhenEmpty
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              {prev ? (
                <Link
                  href={`/fundamentals/${prev.id}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-foreground hover:border-primary/40"
                >
                  <ArrowLeft className="h-4 w-4" /> {prev.title}
                </Link>
              ) : (
                <span />
              )}
              {next ? (
                <Link
                  href={`/fundamentals/${next.id}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-foreground hover:border-primary/40"
                >
                  {next.title} <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <Link
                  href="/roadmap/session-01"
                  className="inline-flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary"
                >
                  Start Session 1 <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>
        }
      />
    </div>
  );
}
