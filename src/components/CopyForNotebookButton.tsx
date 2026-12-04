"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, BookOpen, Check, ChevronDown, Copy, FileText } from "lucide-react";
import {
  copyModuleExportToClipboard,
  copyTextToClipboard,
  countExportWords,
  prefetchModuleExport,
} from "@/lib/notebookLmExport";

type CopyFeedbackState = "idle" | "copied" | "failed";

interface BaseCopyProps {
  label?: string;
  copiedLabel?: string;
  title?: string;
  compact?: boolean;
  stopPropagation?: boolean;
  className?: string;
}

type CopySourceProps =
  | { getText: () => string; moduleId?: never }
  | { moduleId: string; getText?: never };

export type CopyForNotebookButtonProps = BaseCopyProps & CopySourceProps;

function useCopyStatus() {
  const [status, setStatus] = useState<CopyFeedbackState>("idle");
  const [announcement, setAnnouncement] = useState<string>("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastMsgRef = useRef<string>("");

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const report = (ok: boolean, customMessage?: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setStatus(ok ? "copied" : "failed");

    let msg = customMessage || (ok ? "Copied" : "Copy failed");
    // Toggle trailing NBSP so VoiceOver re-announces repeated copies in the same live region
    if (msg === lastMsgRef.current) {
      msg = `${msg}\u00A0`;
    }
    lastMsgRef.current = msg;
    setAnnouncement("");
    requestAnimationFrame(() => setAnnouncement(msg));

    timerRef.current = setTimeout(() => {
      setStatus("idle");
      setAnnouncement("");
    }, 2200);
  };

  return { status, announcement, report };
}

export function CopyForNotebookButton({
  label = "Copy Text",
  copiedLabel = "Copied",
  title = "Copy full text for NotebookLM",
  compact = false,
  stopPropagation = false,
  className = "",
  ...source
}: CopyForNotebookButtonProps) {
  const { status, announcement, report } = useCopyStatus();
  const [busy, setBusy] = useState(false);

  const handlePrefetch = () => {
    if ("moduleId" in source && source.moduleId) {
      prefetchModuleExport(source.moduleId);
    }
  };

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (stopPropagation) {
      e.stopPropagation();
    }
    if (busy) return;

    if ("moduleId" in source && source.moduleId) {
      setBusy(true);
      try {
        const res = await copyModuleExportToClipboard(source.moduleId);
        report(
          res.ok,
          res.ok
            ? `Copied module (${res.words?.toLocaleString() || ""} words)`
            : "Copy failed"
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if ("getText" in source && source.getText) {
      const text = source.getText();
      const ok = await copyTextToClipboard(text);
      report(ok, ok ? "Copied for NotebookLM" : "Copy failed");
    }
  };

  const buttonText =
    status === "copied"
      ? copiedLabel
      : status === "failed"
      ? "Copy failed"
      : busy
      ? "Copying…"
      : label;

  return (
    <span className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        onClick={handleClick}
        onMouseEnter={handlePrefetch}
        onFocus={handlePrefetch}
        title={title}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border font-mono text-xs font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
          compact ? "min-h-[32px] min-w-[32px] px-2.5 py-1.5" : "min-h-[36px] min-w-[36px] px-3 py-2"
        } ${
          status === "copied"
            ? "border-primary/50 bg-primary/15 text-primary"
            : status === "failed"
            ? "border-destructive/50 bg-destructive/10 text-destructive"
            : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-muted"
        }`}
      >
        {status === "copied" ? (
          <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
        ) : status === "failed" ? (
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-destructive" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <span>{buttonText}</span>
      </button>
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </span>
  );
}

interface CopyTopicOrModuleButtonProps {
  getTopicText: () => string;
  moduleId: string;
  moduleLabel: string;
  moduleItemCount: number;
}

export function CopyTopicOrModuleButton({
  getTopicText,
  moduleId,
  moduleLabel,
  moduleItemCount,
}: CopyTopicOrModuleButtonProps) {
  const { status, announcement, report } = useCopyStatus();
  const [copiedScope, setCopiedScope] = useState<"topic" | "module" | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busyModule, setBusyModule] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const menuId = useId();

  useEffect(() => {
    if (!menuOpen) return;
    prefetchModuleExport(moduleId);

    const onPointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        toggleBtnRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen, moduleId]);

  const handleCopyTopic = async () => {
    setMenuOpen(false);
    const text = getTopicText();
    const ok = await copyTextToClipboard(text);
    setCopiedScope(ok ? "topic" : null);
    report(
      ok,
      ok
        ? `Topic copied (${countExportWords(text).toLocaleString()} words)`
        : "Copy failed"
    );
  };

  const handleCopyModule = async () => {
    setMenuOpen(false);
    if (busyModule) return;
    setBusyModule(true);
    try {
      const res = await copyModuleExportToClipboard(moduleId);
      setCopiedScope(res.ok ? "module" : null);
      report(
        res.ok,
        res.ok
          ? `Entire module copied (${res.words?.toLocaleString() || ""} words)`
          : "Copy failed"
      );
    } finally {
      setBusyModule(false);
    }
  };

  const primaryLabel =
    status === "copied"
      ? copiedScope === "module"
        ? "Module Copied"
        : "Topic Copied"
      : status === "failed"
      ? "Copy failed"
      : busyModule
      ? "Copying…"
      : "Copy Text";

  const topicWords = countExportWords(getTopicText());

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <div className="inline-flex items-stretch rounded-xl border border-border bg-card overflow-hidden">
        <button
          type="button"
          onClick={handleCopyTopic}
          title="Copy full topic text for NotebookLM"
          className={`inline-flex min-h-[36px] min-w-[36px] items-center gap-1.5 px-3 py-2 font-mono text-xs font-semibold transition-colors motion-reduce:transition-none cursor-pointer ${
            status === "copied"
              ? "bg-primary/15 text-primary"
              : status === "failed"
              ? "bg-destructive/10 text-destructive"
              : "text-foreground hover:bg-muted"
          }`}
        >
          {status === "copied" ? (
            <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          ) : status === "failed" ? (
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-destructive" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          )}
          <span>{primaryLabel}</span>
        </button>

        <span className="w-px bg-border" aria-hidden="true" />

        <button
          ref={toggleBtnRef}
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          onMouseEnter={() => prefetchModuleExport(moduleId)}
          onFocus={() => prefetchModuleExport(moduleId)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={menuId}
          aria-label="More NotebookLM copy options"
          title="Copy topic or entire module for NotebookLM"
          className="inline-flex min-h-[36px] min-w-[32px] items-center justify-center px-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors motion-reduce:transition-none cursor-pointer"
        >
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {menuOpen && (
        <div
          id={menuId}
          role="menu"
          aria-label="NotebookLM copy options"
          className="absolute right-0 top-full z-30 mt-2 w-72 rounded-2xl border border-border bg-card p-1.5 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={handleCopyTopic}
            className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left hover:bg-muted transition-colors cursor-pointer"
          >
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-foreground">
                Copy This Topic
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                ~{topicWords.toLocaleString()} words · Paste into NotebookLM
              </div>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={handleCopyModule}
            className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left hover:bg-muted transition-colors cursor-pointer"
          >
            <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-foreground">
                Copy Entire Module
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-muted-foreground truncate">
                {moduleLabel} · {moduleItemCount} topics
              </div>
            </div>
          </button>
        </div>
      )}

      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
