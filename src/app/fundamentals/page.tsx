"use client";

import React from "react";
import Link from "next/link";
import { BookOpen, CheckCircle2, Circle, Clock, Headphones, Layers, ShieldAlert } from "lucide-react";
import fundamentals from "@/data/fundamentals.json";
import resources from "@/data/resources.json";
import quizzesData from "@/data/quizzes.json";
import flashcardsData from "@/data/flashcards.json";
import audioData from "@/data/audio.json";
import ReadingList from "@/components/ReadingList";
import { useFundamentalsDone } from "@/components/FundamentalsStudyClient";
import { useProgress } from "@/components/ProgressProvider";
import { CopyForNotebookButton } from "@/components/CopyForNotebookButton";

export default function FundamentalsIndexPage() {
  const { done } = useFundamentalsDone();
  const { quizResults } = useProgress();
  const pct = Math.round((done.length / fundamentals.topics.length) * 100);

  return (
    <div className="space-y-8">
      <div className="border-b border-border pb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Module 0</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {fundamentals.title.replace("Module 0: ", "")}
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{fundamentals.focus}</p>
          </div>
          <CopyForNotebookButton
            moduleId="mod-0"
            label="Copy Module 0"
            copiedLabel="Module Copied"
            title="Copy all 8 Fundamentals topics for NotebookLM"
          />
        </div>
        <div className="mt-4 flex items-center gap-3">
          <div className="h-2 w-48 overflow-hidden rounded-full bg-secondary">
            <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            {done.length}/{fundamentals.topics.length} done
          </span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {fundamentals.topics.map((t) => {
          const isDone = done.includes(t.id);
          const topicQuestions = quizzesData.filter((q) => q.sourceId === t.id);
          const topicFlashcards = flashcardsData.filter((c) => c.sessionId === t.id);
          const answeredCount = topicQuestions.filter((q) => quizResults[q.id]).length;
          const correctCount = topicQuestions.filter(
            (q) => quizResults[q.id]?.isCorrect
          ).length;
          const topicAudio = (
            audioData as Record<
              string,
              { title: string; src: string; duration: string; format?: string }
            >
          )[t.id];

          return (
            <Link
              key={t.id}
              href={`/fundamentals/${t.id}`}
              className="group rounded-2xl border border-border bg-card p-5 shadow-sm transition-colors hover:border-primary/40"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-muted-foreground">
                  Topic {t.number}
                </span>
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground/50" />
                )}
              </div>
              <h2 className="mt-1.5 text-base font-bold text-foreground group-hover:text-primary">{t.title}</h2>
              <p className="mt-2 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">AI tie-in:</span> {t.aiTieIn}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                    <Clock className="h-3 w-3" /> {t.readTime}
                  </span>
                  {topicAudio && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
                      <Headphones className="h-3 w-3" /> Audio · {topicAudio.duration}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {topicFlashcards.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
                      <Layers className="h-3 w-3" />
                      {topicFlashcards.length} Flashcards
                    </span>
                  )}
                  {topicQuestions.length > 0 && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        answeredCount === topicQuestions.length &&
                        correctCount === topicQuestions.length
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : answeredCount > 0
                          ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          : "border-border bg-secondary text-muted-foreground"
                      }`}
                    >
                      <ShieldAlert className="h-3 w-3" />
                      {answeredCount > 0
                        ? `Quiz: ${correctCount}/${topicQuestions.length}${
                            answeredCount === topicQuestions.length &&
                            correctCount === topicQuestions.length
                              ? " ✓"
                              : ""
                          }`
                        : `${topicQuestions.length} Scenario MCQs`}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      <div>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-foreground">
          <BookOpen className="h-5 w-5 text-primary" /> Foundational books to own
        </h2>
        <ReadingList items={resources.foundationalBooks} title="Core library" />
      </div>
    </div>
  );
}
