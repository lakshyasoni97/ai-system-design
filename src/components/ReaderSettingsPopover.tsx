"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import {
  AlignJustify,
  AlignLeft,
  BookOpen,
  Check,
  Eye,
  RotateCcw,
  ScanLine,
  Sun,
  Zap,
} from "lucide-react";
import { Theme, useTheme } from "./ThemeProvider";
import {
  MAX_DIMMER,
  MAX_FONT_SIZE,
  MAX_WARMTH,
  MIN_FONT_SIZE,
  READER_FONTS,
  READER_LINE_HEIGHTS,
  READER_PARA_SPACINGS,
  READER_WIDTHS,
  useReaderPreferences,
} from "./ReaderPreferencesContext";

interface ReaderSettingsPopoverProps {
  compact?: boolean;
}

export default function ReaderSettingsPopover({
  compact = false,
}: ReaderSettingsPopoverProps) {
  const rawId = useId();
  const popoverId = `reader-appearance-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [supportsPopover, setSupportsPopover] = useState<boolean>(true);
  const [isOpen, setIsOpen] = useState<boolean>(false);

  const { theme, systemTheme, setTheme } = useTheme();
  const {
    font,
    fontSize,
    lineHeight,
    width,
    align,
    fontWeight,
    paraSpacing,
    warmth,
    dimmer,
    readingRuler,
    bionicReading,
    setFont,
    setFontSize,
    increaseFontSize,
    decreaseFontSize,
    setLineHeight,
    setWidth,
    setAlign,
    setFontWeight,
    setParaSpacing,
    setWarmth,
    setDimmer,
    setReadingRuler,
    setBionicReading,
    applyBookTypography,
    resetPreferences,
    isDefault,
  } = useReaderPreferences();

  // Feature-detect native Popover API
  useEffect(() => {
    const supported =
      typeof HTMLElement !== "undefined" &&
      Object.hasOwn(HTMLElement.prototype, "popover");
    setSupportsPopover(supported);
  }, []);

  // Track native popover open/closed state for aria-expanded
  useEffect(() => {
    const el = panelRef.current;
    if (!el || !supportsPopover) return;

    const handleToggle = (e: Event) => {
      const toggleEvent = e as Event & { newState?: string };
      if (toggleEvent.newState) {
        setIsOpen(toggleEvent.newState === "open");
      } else {
        setIsOpen(el.matches(":popover-open"));
      }
    };

    el.addEventListener("toggle", handleToggle);
    return () => el.removeEventListener("toggle", handleToggle);
  }, [supportsPopover]);

  // Fallback click-outside + Escape when native Popover API is absent
  useEffect(() => {
    if (supportsPopover || !isOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [supportsPopover, isOpen]);

  const activeFontMeta =
    READER_FONTS.find((f) => f.id === font) || READER_FONTS[0];
  const activeLeadingMeta =
    READER_LINE_HEIGHTS.find((l) => l.id === lineHeight) ||
    READER_LINE_HEIGHTS[1];

  const isBookLookActive =
    theme === "sepia" &&
    font === "literata" &&
    lineHeight === "relaxed" &&
    align === "justify";

  const themeOptions: Array<{
    id: Theme;
    label: string;
    swatchStyle: React.CSSProperties;
    previewTextColor: string;
  }> = [
    {
      id: "light",
      label: "Light",
      swatchStyle: { backgroundColor: "#f8f9fb" },
      previewTextColor: "#0f172a",
    },
    {
      id: "sepia",
      label: "Sepia",
      swatchStyle: {
        backgroundColor: "#f4ede0",
        boxShadow: "inset 0 0 0 2px #faf5eb",
      },
      previewTextColor: "#36281c",
    },
    {
      id: "sage",
      label: "Sage",
      swatchStyle: {
        backgroundColor: "#edf3ec",
        boxShadow: "inset 0 0 0 2px #f5f9f4",
      },
      previewTextColor: "#1e2e24",
    },
    {
      id: "dark",
      label: "Dark",
      swatchStyle: { backgroundColor: "#0b0b0e" },
      previewTextColor: "#f3f4f6",
    },
    {
      id: "amoled",
      label: "OLED",
      swatchStyle: {
        backgroundColor: "#000000",
        boxShadow: "inset 0 0 0 1px #27272a",
      },
      previewTextColor: "#f3f4f6",
    },
    {
      id: "system",
      label: "Auto",
      swatchStyle: {
        background:
          "linear-gradient(135deg, #f8f9fb 0% 50%, #0b0b0e 50% 100%)",
      },
      previewTextColor: systemTheme === "dark" ? "#f3f4f6" : "#0f172a",
    },
  ];

  const nativePopoverAttrs = supportsPopover
    ? ({ popover: "auto" } as React.HTMLAttributes<HTMLDivElement>)
    : {};

  const nativeTriggerAttrs = supportsPopover
    ? ({
        popoverTarget: popoverId,
      } as React.ButtonHTMLAttributes<HTMLButtonElement>)
    : {};

  const pctScale = Math.round((fontSize / 16) * 100);

  return (
    <div className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        {...nativeTriggerAttrs}
        onClick={
          supportsPopover ? undefined : () => setIsOpen((prev) => !prev)
        }
        aria-expanded={isOpen}
        aria-controls={popoverId}
        aria-label="Reader appearance and typography settings"
        title={`Reader Appearance (${activeFontMeta.shortLabel} · ${fontSize}px)`}
        className={`flex items-center gap-1.5 border border-border bg-card font-mono text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors cursor-pointer ${
          compact
            ? "rounded-lg px-2 py-1 text-xs"
            : "rounded-xl px-2.5 py-1.5 text-xs"
        }`}
      >
        <span
          className="font-semibold text-primary leading-none"
          style={{ fontFamily: activeFontMeta.cssFamily }}
        >
          Aa
        </span>
        <span className="font-semibold text-[11px]">{fontSize}px</span>
      </button>

      <div
        ref={panelRef}
        id={popoverId}
        {...nativePopoverAttrs}
        className={`reader-popover w-[336px] max-w-[calc(100vw-1.5rem)] max-h-[82vh] overflow-y-auto rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-2xl ${
          supportsPopover
            ? ""
            : isOpen
            ? "fixed right-3 top-14 z-50 block"
            : "hidden"
        }`}
      >
        <div className="space-y-4">
          {/* Header & One-Click Book Look */}
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h2 className="text-xs font-bold tracking-tight text-foreground">
                Reader Appearance
              </h2>
              <p className="text-[11px] text-muted-foreground">
                Paper theme, typeface &amp; eye comfort
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setTheme("sepia");
                  applyBookTypography();
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  isBookLookActive
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-secondary/70 text-foreground hover:border-primary/40"
                }`}
                title="Apply classic ebook feel (Sepia paper + Literata serif + relaxed spacing)"
              >
                <BookOpen className="h-3 w-3" />
                <span>Book Look</span>
              </button>
              {!isDefault && (
                <button
                  type="button"
                  onClick={resetPreferences}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-card p-1.5 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  title="Reset reader settings to defaults"
                  aria-label="Reset reader settings to defaults"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {/* Paper / Color Theme (6 Swatches: 3x2) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Paper &amp; Theme
              </span>
              <span className="font-mono text-[10px] text-muted-foreground capitalize">
                {theme === "system"
                  ? `Auto · ${systemTheme}`
                  : theme === "amoled"
                  ? "OLED Black"
                  : theme}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {themeOptions.map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    aria-pressed={active}
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all cursor-pointer ${
                      active
                        ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                        : "border-border bg-card/60 hover:border-primary/30"
                    }`}
                  >
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border/80 text-[10px] font-bold shadow-sm"
                      style={opt.swatchStyle}
                    >
                      {active ? (
                        <Check
                          className="h-3 w-3"
                          style={{
                            color:
                              opt.id === "system"
                                ? "#10b981"
                                : opt.previewTextColor,
                          }}
                        />
                      ) : (
                        <span
                          style={{
                            color:
                              opt.id === "system"
                                ? "transparent"
                                : opt.previewTextColor,
                          }}
                        >
                          A
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] font-medium leading-none text-foreground truncate">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font Family Selector */}
          <div className="space-y-2">
            <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Typeface
            </span>
            <div className="grid grid-cols-5 gap-1.5">
              {READER_FONTS.map((f) => {
                const active = font === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFont(f.id)}
                    aria-pressed={active}
                    title={`${f.label} — ${f.subtitle}`}
                    className={`flex flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-2 text-center transition-all cursor-pointer ${
                      active
                        ? "border-primary bg-primary/12 text-primary font-semibold"
                        : "border-border bg-card/60 text-muted-foreground hover:border-primary/30 hover:text-foreground"
                    }`}
                  >
                    <span
                      className="text-base leading-tight text-foreground"
                      style={{ fontFamily: f.cssFamily }}
                    >
                      Aa
                    </span>
                    <span className="truncate w-full text-[10px] leading-tight">
                      {f.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Text Size Slider + Stepper */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor={`${popoverId}-size`}
                className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Text Size
              </label>
              <span className="font-mono text-[11px] font-semibold text-foreground">
                {fontSize}px ({pctScale}%)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={decreaseFontSize}
                disabled={fontSize <= MIN_FONT_SIZE}
                aria-label="Decrease text size"
                className="flex h-8 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card font-mono text-xs font-semibold text-foreground hover:border-primary/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                A−
              </button>
              <input
                id={`${popoverId}-size`}
                type="range"
                min={MIN_FONT_SIZE}
                max={MAX_FONT_SIZE}
                step={1}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="reader-size-slider flex-1 cursor-pointer accent-primary"
                aria-label="Text size in pixels"
              />
              <button
                type="button"
                onClick={increaseFontSize}
                disabled={fontSize >= MAX_FONT_SIZE}
                aria-label="Increase text size"
                className="flex h-8 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card font-mono text-sm font-semibold text-foreground hover:border-primary/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                A+
              </button>
            </div>
          </div>

          {/* Line Spacing & Paragraph Spacing */}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Line Spacing
              </span>
              <div className="grid grid-cols-3 gap-1">
                {READER_LINE_HEIGHTS.map((lh) => {
                  const active = lineHeight === lh.id;
                  return (
                    <button
                      key={lh.id}
                      type="button"
                      onClick={() => setLineHeight(lh.id)}
                      aria-pressed={active}
                      className={`rounded-lg border px-1 py-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-primary bg-primary/12 text-primary font-semibold"
                          : "border-border bg-card/60 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {lh.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Paragraphs
              </span>
              <div className="grid grid-cols-3 gap-1">
                {READER_PARA_SPACINGS.map((ps) => {
                  const active = paraSpacing === ps.id;
                  return (
                    <button
                      key={ps.id}
                      type="button"
                      onClick={() => setParaSpacing(ps.id)}
                      aria-pressed={active}
                      className={`rounded-lg border px-1 py-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-primary bg-primary/12 text-primary font-semibold"
                          : "border-border bg-card/60 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {ps.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Page Width, Weight & Alignment */}
          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-5 space-y-1.5">
              <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Width
              </span>
              <div className="grid grid-cols-3 gap-1">
                {READER_WIDTHS.map((w) => {
                  const active = width === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWidth(w.id)}
                      aria-pressed={active}
                      className={`rounded-lg border px-1 py-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-primary bg-primary/12 text-primary font-semibold"
                          : "border-border bg-card/60 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {w.label === "Standard" ? "Std" : w.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="col-span-4 space-y-1.5">
              <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Weight
              </span>
              <div className="grid grid-cols-2 gap-1">
                {(["regular", "medium"] as const).map((wt) => {
                  const active = fontWeight === wt;
                  return (
                    <button
                      key={wt}
                      type="button"
                      onClick={() => setFontWeight(wt)}
                      aria-pressed={active}
                      className={`rounded-lg border px-1 py-1.5 text-[10px] font-medium capitalize transition-colors cursor-pointer ${
                        active
                          ? "border-primary bg-primary/12 text-primary font-semibold"
                          : "border-border bg-card/60 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {wt === "regular" ? "Reg" : "Med"}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="col-span-3 space-y-1.5">
              <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Align
              </span>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setAlign("left")}
                  aria-pressed={align === "left"}
                  title="Left-aligned prose"
                  aria-label="Left align prose"
                  className={`flex items-center justify-center rounded-lg border py-1.5 transition-colors cursor-pointer ${
                    align === "left"
                      ? "border-primary bg-primary/12 text-primary"
                      : "border-border bg-card/60 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <AlignLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setAlign("justify")}
                  aria-pressed={align === "justify"}
                  title="Justified book prose"
                  aria-label="Justify prose"
                  className={`flex items-center justify-center rounded-lg border py-1.5 transition-colors cursor-pointer ${
                    align === "justify"
                      ? "border-primary bg-primary/12 text-primary"
                      : "border-border bg-card/60 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <AlignJustify className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Screen Comfort: Warmth, Dimmer, Reading Ruler, Bionic Reading */}
          <div className="space-y-2.5 rounded-xl border border-border bg-muted/30 p-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Screen Comfort &amp; Focus
              </span>
            </div>

            {/* Warmth Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <label
                  htmlFor={`${popoverId}-warmth`}
                  className="inline-flex items-center gap-1.5 text-foreground/90 font-medium"
                >
                  <Eye className="h-3 w-3 text-amber-500" />
                  <span>Warmth Tint</span>
                </label>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {warmth}%
                </span>
              </div>
              <input
                id={`${popoverId}-warmth`}
                type="range"
                min={0}
                max={MAX_WARMTH}
                step={5}
                value={warmth}
                onChange={(e) => setWarmth(Number(e.target.value))}
                className="reader-size-slider w-full cursor-pointer accent-primary"
              />
            </div>

            {/* Dimmer Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <label
                  htmlFor={`${popoverId}-dimmer`}
                  className="inline-flex items-center gap-1.5 text-foreground/90 font-medium"
                >
                  <Sun className="h-3 w-3 text-primary" />
                  <span>Screen Dimmer</span>
                </label>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {dimmer}%
                </span>
              </div>
              <input
                id={`${popoverId}-dimmer`}
                type="range"
                min={0}
                max={MAX_DIMMER}
                step={5}
                value={dimmer}
                onChange={(e) => setDimmer(Number(e.target.value))}
                className="reader-size-slider w-full cursor-pointer accent-primary"
              />
            </div>

            {/* Reading Ruler & Bionic Reading Toggles */}
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setReadingRuler(!readingRuler)}
                aria-pressed={readingRuler}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                  readingRuler
                    ? "border-primary bg-primary/15 text-primary font-semibold"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
                title="Spotlight band that follows cursor/touch (Alt+↑/↓ to nudge)"
              >
                <ScanLine className="h-3.5 w-3.5 shrink-0" />
                <span>Reading Ruler</span>
              </button>

              <button
                type="button"
                onClick={() => setBionicReading(!bionicReading)}
                aria-pressed={bionicReading}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                  bionicReading
                    ? "border-primary bg-primary/15 text-primary font-semibold"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
                title="Bold leading fixation letters for faster skimming"
              >
                <Zap className="h-3.5 w-3.5 shrink-0" />
                <span>Bionic Mode</span>
              </button>
            </div>
          </div>

          {/* Live Mini Preview */}
          <div className="rounded-xl border border-border bg-card p-3">
            <div className="mb-1 flex items-center justify-between font-mono text-[10px] text-muted-foreground">
              <span>Live Preview</span>
              <span>
                {activeFontMeta.shortLabel} · {fontSize}px ·{" "}
                {activeLeadingMeta.ratio}×
              </span>
            </div>
            <p
              className="text-foreground/95 line-clamp-3"
              style={{
                fontFamily: activeFontMeta.cssFamily,
                fontSize: `${Math.min(fontSize, 20)}px`,
                fontWeight: fontWeight === "medium" ? 500 : 400,
                lineHeight: activeLeadingMeta.ratio,
                textAlign: align,
              }}
            >
              {bionicReading ? (
                <>
                  <b className="bionic-stem">Dist</b>ributed{" "}
                  <b className="bionic-stem">infer</b>ence{" "}
                  <b className="bionic-stem">bal</b>ances{" "}
                  <b className="bionic-stem">ta</b>il{" "}
                  <b className="bionic-stem">late</b>ncy{" "}
                  <b className="bionic-stem">agai</b>nst{" "}
                  <b className="bionic-stem">through</b>put.
                </>
              ) : (
                "Distributed inference balances tail latency against throughput—tuned like ink on calm paper."
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
