import type { CoreStudyTabId, StudyTabId } from "./parseStudyArticle";

export interface TierStyleSet {
  label: string;
  text: string;
  bgSoft: string;
  bgSolid: string;
  border: string;
  borderLeft: string;
  activePill: string;
  badge: string;
  progressBar: string;
  dot: string;
  segmentIdle: string;
  segmentActive: string;
  cardAccentBorder: string;
}

export const TIER_THEME: Record<StudyTabId, TierStyleSet> = {
  "fast-track": {
    label: "Fast Track",
    text: "text-blue-600 dark:text-blue-400",
    bgSoft: "bg-blue-500/10 dark:bg-blue-500/15",
    bgSolid: "bg-blue-600 dark:bg-blue-500",
    border: "border-blue-500/35 dark:border-blue-400/35",
    borderLeft: "border-l-blue-600 dark:border-l-blue-400",
    activePill:
      "bg-blue-600/12 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/40",
    badge:
      "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
    progressBar: "bg-blue-600 dark:bg-blue-500",
    dot: "bg-blue-600 dark:bg-blue-400",
    segmentIdle:
      "bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/25",
    segmentActive:
      "bg-blue-600 dark:bg-blue-500 text-white border-blue-600 dark:border-blue-500 shadow-sm",
    cardAccentBorder: "border-t-2 border-t-blue-600 dark:border-t-blue-400",
  },
  "deep-dive": {
    label: "Deep Dive",
    text: "text-teal-600 dark:text-teal-400",
    bgSoft: "bg-teal-500/10 dark:bg-teal-500/15",
    bgSolid: "bg-teal-600 dark:bg-teal-500",
    border: "border-teal-500/35 dark:border-teal-400/35",
    borderLeft: "border-l-teal-600 dark:border-l-teal-400",
    activePill:
      "bg-teal-600/12 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300 border-teal-500/40",
    badge:
      "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
    progressBar: "bg-teal-600 dark:bg-teal-500",
    dot: "bg-teal-600 dark:bg-teal-400",
    segmentIdle:
      "bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 border-teal-500/25",
    segmentActive:
      "bg-teal-600 dark:bg-teal-500 text-white border-teal-600 dark:border-teal-500 shadow-sm",
    cardAccentBorder: "border-t-2 border-t-teal-600 dark:border-t-teal-400",
  },
  interview: {
    label: "Interview Mode",
    text: "text-purple-600 dark:text-purple-400",
    bgSoft: "bg-purple-500/10 dark:bg-purple-500/15",
    bgSolid: "bg-purple-600 dark:bg-purple-500",
    border: "border-purple-500/35 dark:border-purple-400/35",
    borderLeft: "border-l-purple-600 dark:border-l-purple-400",
    activePill:
      "bg-purple-600/12 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 border-purple-500/40",
    badge:
      "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300",
    progressBar: "bg-purple-600 dark:bg-purple-500",
    dot: "bg-purple-600 dark:bg-purple-400",
    segmentIdle:
      "bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 border-purple-500/25",
    segmentActive:
      "bg-purple-600 dark:bg-purple-500 text-white border-purple-600 dark:border-purple-500 shadow-sm",
    cardAccentBorder:
      "border-t-2 border-t-purple-600 dark:border-t-purple-400",
  },
  all: {
    label: "Full View",
    text: "text-primary",
    bgSoft: "bg-primary/10",
    bgSolid: "bg-primary",
    border: "border-border",
    borderLeft: "border-l-primary",
    activePill: "bg-card text-foreground border-border shadow-sm",
    badge: "border-border bg-secondary text-foreground",
    progressBar: "bg-gradient-to-r from-blue-600 via-teal-500 to-purple-600",
    dot: "bg-primary",
    segmentIdle: "bg-secondary text-muted-foreground border-border",
    segmentActive: "bg-foreground text-background border-foreground shadow-sm",
    cardAccentBorder: "",
  },
};

export function getTierTheme(tab: StudyTabId | CoreStudyTabId | null): TierStyleSet {
  if (!tab) return TIER_THEME["fast-track"];
  return TIER_THEME[tab] || TIER_THEME["fast-track"];
}
