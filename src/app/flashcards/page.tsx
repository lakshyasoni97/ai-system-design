"use client";

import React, { useMemo } from "react";
import flashcardsData from "@/data/flashcards.json";
import FlashcardPlayer from "@/components/FlashcardPlayer";
import { useProgress } from "@/components/ProgressProvider";

export default function FlashcardsPage() {
  const { getFlashcardRating } = useProgress();

  const masteredCount = useMemo(() => {
    let count = 0;
    for (const c of flashcardsData) {
      const r = getFlashcardRating(c.id);
      if (r === "easy" || r === "medium") count += 1;
    }
    return count;
  }, [getFlashcardRating]);

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-2 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="reader-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Flashcards
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Active recall sprint unlocked from topics you study.
          </p>
        </div>

        <span className="inline-flex items-center rounded-full border border-border bg-card px-3 py-1 font-mono text-xs font-semibold text-muted-foreground">
          <span className="text-primary">{masteredCount}</span>
          <span className="mx-1">/</span>
          <span>{flashcardsData.length} mastered</span>
        </span>
      </header>

      <FlashcardPlayer cards={flashcardsData} />
    </div>
  );
}
