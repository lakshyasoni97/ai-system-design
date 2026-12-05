"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { GlossaryEntry } from "@/lib/glossary";
import { useActiveRecall } from "./ActiveRecallContext";

interface GlossaryTermProps {
  entry: GlossaryEntry;
  children: React.ReactNode;
  isCode?: boolean;
}

export default function GlossaryTerm({
  entry,
  children,
  isCode = false,
}: GlossaryTermProps) {
  const { isRecallMode } = useActiveRecall();
  const triggerRef = useRef<HTMLSpanElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    placement: "top" | "bottom";
  }>({ top: 0, left: 0, placement: "top" });

  useEffect(() => {
    setMounted(true);
    return () => {
      if (openTimerRef.current) clearTimeout(openTimerRef.current);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const clearTimers = () => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const popoverWidth = Math.min(310, window.innerWidth - 24);
    const spaceAbove = rect.top;
    const placement: "top" | "bottom" = spaceAbove > 145 ? "top" : "bottom";

    const rawLeft = rect.left + rect.width / 2 - popoverWidth / 2;
    const clampedLeft = Math.min(
      Math.max(12, rawLeft),
      Math.max(12, window.innerWidth - popoverWidth - 12)
    );
    const top = placement === "top" ? rect.top - 8 : rect.bottom + 8;

    setCoords({ top, left: clampedLeft, placement });
  }, []);

  const openPopover = useCallback(
    (pin = false) => {
      clearTimers();
      updatePosition();
      setIsOpen(true);
      if (pin) setIsPinned(true);
    },
    [updatePosition]
  );

  const scheduleClose = useCallback(() => {
    if (isPinned) return;
    clearTimers();
    closeTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 150);
  }, [isPinned]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsPinned(false);
      setIsOpen(false);
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsPinned(false);
        setIsOpen(false);
      }
    };

    const handleScroll = () => {
      setIsPinned(false);
      setIsOpen(false);
    };

    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("touchstart", handleOutside, { passive: true });
    window.addEventListener("keydown", handleEscape);
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("touchstart", handleOutside);
      window.removeEventListener("keydown", handleEscape);
      window.removeEventListener("scroll", handleScroll);
    };
  }, [isOpen]);

  // Keep Active Recall mode unspoiled
  if (isRecallMode) {
    return <>{children}</>;
  }

  return (
    <>
      <span
        ref={triggerRef}
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        onMouseEnter={() => {
          if (isPinned) return;
          clearTimers();
          openTimerRef.current = setTimeout(() => openPopover(false), 90);
        }}
        onMouseLeave={scheduleClose}
        onClick={(e) => {
          // Don't hijack drag-to-highlight selections
          const sel = window.getSelection()?.toString().trim();
          if (sel && sel.length > 0) return;
          e.stopPropagation();
          if (isOpen && isPinned) {
            setIsPinned(false);
            setIsOpen(false);
          } else {
            openPopover(true);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (isOpen) {
              setIsPinned(false);
              setIsOpen(false);
            } else {
              openPopover(true);
            }
          }
        }}
        className={
          isCode
            ? "inline cursor-help underline decoration-dotted decoration-primary/60 underline-offset-4"
            : "inline cursor-help border-b border-dotted border-primary/55 hover:border-primary hover:bg-primary/5 rounded-[2px] transition-colors"
        }
      >
        {children}
      </span>

      {mounted &&
        isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            data-no-highlight="true"
            role="tooltip"
            onMouseEnter={() => clearTimers()}
            onMouseLeave={scheduleClose}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: "min(310px, calc(100vw - 24px))",
              transform:
                coords.placement === "top" ? "translateY(-100%)" : "none",
              zIndex: 60,
            }}
            className="rounded-xl border border-border bg-popover/95 backdrop-blur-md p-3 shadow-xl text-left animate-in fade-in-0 duration-100"
          >
            <div className="flex items-start justify-between gap-2 mb-1">
              <span className="font-mono text-xs font-bold text-foreground leading-snug">
                {entry.term}
              </span>
              <span
                className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider ${
                  entry.source === "article"
                    ? "bg-blue-500/15 text-blue-600 dark:text-blue-400"
                    : "bg-primary/15 text-primary"
                }`}
              >
                {entry.source === "article" ? "Jargon Table" : "Glossary"}
              </span>
            </div>

            {entry.plain && (
              <div className="mb-1.5 text-[11px] font-medium text-primary">
                Plain English: {entry.plain}
              </div>
            )}

            <p className="text-xs leading-relaxed text-muted-foreground">
              {entry.definition}
            </p>
          </div>,
          document.body
        )}
    </>
  );
}
