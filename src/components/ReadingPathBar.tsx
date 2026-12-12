"use client";

import React from "react";
import { BookOpen, Clock, Maximize2, Minimize2 } from "lucide-react";
import {
  CoreStudyTabId,
  STUDY_TABS,
  StudyTabId,
} from "@/lib/parseStudyArticle";
import { TIER_THEME } from "@/lib/tierTheme";
import { ActiveRecallToolbar } from "./ActiveRecallContext";
import { useFocusMode } from "./FocusModeContext";
import { KokoroListenButton } from "./KokoroTtsContext";

export interface ReadingPathListenConfig {
  id: string;
  title: string;
  subtitle?: string;
  getText: () => string;
}

interface ReadingPathBarProps {
  availableTabs: CoreStudyTabId[];
  tierMinutes: Record<CoreStudyTabId, number>;
  totalMinutes: number;
  activeTab: StudyTabId;
  onSelectTab: (tab: StudyTabId) => void;
  showFocusToggle?: boolean;
  listenConfig?: ReadingPathListenConfig;
}

export default function ReadingPathBar({
  availableTabs,
  tierMinutes,
  totalMinutes,
  activeTab,
  onSelectTab,
  showFocusToggle = true,
  listenConfig,
}: ReadingPathBarProps) {
  const { isFocusMode, toggleFocusMode } = useFocusMode();

  const visibleTiers = STUDY_TABS.filter((t) => availableTabs.includes(t.id));
  const safeTotal = Math.max(
    1,
    visibleTiers.reduce(
      (sum, t) => sum + (tierMinutes[t.id] || t.defaultMinutes),
      0
    )
  );

  return (
    <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4 shadow-sm space-y-3">
      {/* Top Meta Row: Total Reading Time + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-foreground">
            <Clock className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>Reading Path · ~{totalMinutes || safeTotal} min total</span>
          </span>
          <span className="hidden sm:inline text-muted-foreground">
            (Fast Track required · Deep Dive &amp; Interview optional)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {listenConfig && (
            <KokoroListenButton
              compact
              id={listenConfig.id}
              title={listenConfig.title}
              subtitle={listenConfig.subtitle}
              getText={listenConfig.getText}
              label="Listen"
            />
          )}

          {visibleTiers.length > 1 && (
            <button
              type="button"
              onClick={() => onSelectTab("all")}
              aria-pressed={activeTab === "all"}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-xs transition-all cursor-pointer ${
                activeTab === "all"
                  ? "bg-foreground text-background border-foreground font-semibold shadow-sm"
                  : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
              }`}
              title="Show all 3 tiers on one continuous page"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Full View</span>
            </button>
          )}

          {showFocusToggle && (
            <button
              type="button"
              onClick={toggleFocusMode}
              aria-pressed={isFocusMode}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-xs font-semibold transition-all cursor-pointer ${
                isFocusMode
                  ? "border-blue-500/50 bg-blue-500/15 text-blue-700 dark:text-blue-300"
                  : "border-border bg-muted/40 text-muted-foreground hover:text-foreground"
              }`}
              title="Focus Mode: center article and move headings to the left (Shortcut: F)"
            >
              {isFocusMode ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              <span>{isFocusMode ? "Exit Focus" : "Focus"}</span>
            </button>
          )}

          <ActiveRecallToolbar compact />
        </div>
      </div>

      {/* Proportional Reading Path Bar (Desktop + Tablet: interactive proportional segments) */}
      {visibleTiers.length > 0 && (
        <div className="space-y-2">
          {/* Desktop/Tablet: segments scaled proportionally to reading minutes */}
          <div
            role="tablist"
            aria-label="Study depth tiers"
            className="hidden sm:flex w-full items-stretch gap-1.5"
          >
            {visibleTiers.map((tier) => {
              const mins = Math.max(1, tierMinutes[tier.id] || tier.defaultMinutes);
              const pct = Math.round((mins / safeTotal) * 100);
              const isSelected = activeTab === tier.id;
              const style = TIER_THEME[tier.id];

              return (
                <button
                  key={tier.id}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  onClick={() => onSelectTab(tier.id)}
                  title={`${tier.label} (~${mins} min, ${pct}% of article) — ${tier.description}`}
                  style={{ flexGrow: mins, flexBasis: 0, minWidth: "120px" }}
                  className={`group flex flex-col justify-between rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                    isSelected ? style.segmentActive : style.segmentIdle
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 w-full">
                    <span className="font-mono text-xs font-semibold truncate">
                      {tier.label}
                    </span>
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-background/60 text-current"
                      }`}
                    >
                      ~{mins}m
                    </span>
                  </div>
                  <div
                    className={`mt-0.5 font-mono text-[10px] truncate ${
                      isSelected ? "text-white/85" : "opacity-80"
                    }`}
                  >
                    {tier.optional ? `Optional · ${pct}%` : `Core · ${pct}%`}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mobile (< sm): proportional color strip + responsive 3-column tap targets */}
          <div className="sm:hidden space-y-2">
            <div
              className="flex h-2 w-full overflow-hidden rounded-full bg-muted gap-0.5"
              aria-hidden="true"
            >
              {visibleTiers.map((tier) => {
                const mins = Math.max(1, tierMinutes[tier.id] || tier.defaultMinutes);
                const isSelected = activeTab === tier.id || activeTab === "all";
                const style = TIER_THEME[tier.id];
                return (
                  <div
                    key={tier.id}
                    style={{ flexGrow: mins, flexBasis: 0 }}
                    className={`h-full transition-opacity ${style.bgSolid} ${
                      isSelected ? "opacity-100" : "opacity-30"
                    }`}
                  />
                );
              })}
            </div>

            <div
              role="tablist"
              aria-label="Study depth tiers"
              className="grid grid-cols-3 gap-1.5"
            >
              {visibleTiers.map((tier) => {
                const mins = Math.max(1, tierMinutes[tier.id] || tier.defaultMinutes);
                const isSelected = activeTab === tier.id;
                const style = TIER_THEME[tier.id];

                return (
                  <button
                    key={tier.id}
                    role="tab"
                    type="button"
                    aria-selected={isSelected}
                    onClick={() => onSelectTab(tier.id)}
                    className={`flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition-all cursor-pointer ${
                      isSelected ? style.segmentActive : style.segmentIdle
                    }`}
                  >
                    <span className="font-mono text-[11px] font-semibold leading-tight truncate w-full">
                      {tier.shortLabel}
                    </span>
                    <span
                      className={`mt-0.5 font-mono text-[10px] ${
                        isSelected ? "text-white/85" : "opacity-80"
                      }`}
                    >
                      ~{mins}m{tier.optional ? " opt" : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
