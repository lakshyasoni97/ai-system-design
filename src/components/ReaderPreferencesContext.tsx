"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type ReaderFont =
  | "sans"
  | "literata"
  | "newsreader"
  | "atkinson"
  | "mono";
export type ReaderLineHeight = "compact" | "normal" | "relaxed";
export type ReaderWidth = "narrow" | "medium" | "wide";
export type ReaderAlign = "left" | "justify";
export type ReaderFontWeight = "regular" | "medium";
export type ReaderParaSpacing = "tight" | "normal" | "relaxed";

export interface ReaderPreferences {
  font: ReaderFont;
  fontSize: number;
  lineHeight: ReaderLineHeight;
  width: ReaderWidth;
  align: ReaderAlign;
  fontWeight: ReaderFontWeight;
  paraSpacing: ReaderParaSpacing;
  warmth: number;
  dimmer: number;
  readingRuler: boolean;
  bionicReading: boolean;
}

export const MIN_FONT_SIZE = 14;
export const MAX_FONT_SIZE = 24;
export const MAX_WARMTH = 45;
export const MAX_DIMMER = 55;

export const READER_PREFS_STORAGE_KEY = "antigravity_reader_prefs_v1";
const LEGACY_FONT_SCALE_KEY = "antigravity_font_scale_v1";

export const DEFAULT_READER_PREFS: ReaderPreferences = {
  font: "sans",
  fontSize: 16,
  lineHeight: "normal",
  width: "medium",
  align: "left",
  fontWeight: "regular",
  paraSpacing: "normal",
  warmth: 0,
  dimmer: 0,
  readingRuler: false,
  bionicReading: false,
};

export const READER_FONTS: ReadonlyArray<{
  id: ReaderFont;
  label: string;
  shortLabel: string;
  subtitle: string;
  cssFamily: string;
}> = [
  {
    id: "sans",
    label: "Inter (Sans)",
    shortLabel: "Inter",
    subtitle: "Clean technical UI",
    cssFamily: "var(--font-sans)",
  },
  {
    id: "literata",
    label: "Literata (Book)",
    shortLabel: "Literata",
    subtitle: "Ebook serif",
    cssFamily: "var(--font-serif-book)",
  },
  {
    id: "newsreader",
    label: "Newsreader (Classic)",
    shortLabel: "Classic",
    subtitle: "Editorial print",
    cssFamily: "var(--font-serif-classic)",
  },
  {
    id: "atkinson",
    label: "Atkinson (Accessible)",
    shortLabel: "Atkinson",
    subtitle: "High legibility",
    cssFamily: "var(--font-readable)",
  },
  {
    id: "mono",
    label: "JetBrains Mono",
    shortLabel: "Mono",
    subtitle: "Code & spec feel",
    cssFamily: "var(--font-mono)",
  },
];

export const READER_LINE_HEIGHTS: ReadonlyArray<{
  id: ReaderLineHeight;
  label: string;
  ratio: string;
}> = [
  { id: "compact", label: "Compact", ratio: "1.5" },
  { id: "normal", label: "Normal", ratio: "1.75" },
  { id: "relaxed", label: "Relaxed", ratio: "2.0" },
];

export const READER_WIDTHS: ReadonlyArray<{
  id: ReaderWidth;
  label: string;
  measure: string;
}> = [
  { id: "narrow", label: "Narrow", measure: "56ch" },
  { id: "medium", label: "Standard", measure: "66ch" },
  { id: "wide", label: "Wide", measure: "78ch" },
];

export const READER_PARA_SPACINGS: ReadonlyArray<{
  id: ReaderParaSpacing;
  label: string;
}> = [
  { id: "tight", label: "Tight" },
  { id: "normal", label: "Normal" },
  { id: "relaxed", label: "Relaxed" },
];

const VALID_FONTS = new Set<string>(READER_FONTS.map((f) => f.id));
const VALID_LEADINGS = new Set<string>(READER_LINE_HEIGHTS.map((l) => l.id));
const VALID_WIDTHS = new Set<string>(READER_WIDTHS.map((w) => w.id));
const VALID_ALIGNS = new Set<string>(["left", "justify"]);
const VALID_WEIGHTS = new Set<string>(["regular", "medium"]);
const VALID_PARAS = new Set<string>(READER_PARA_SPACINGS.map((p) => p.id));

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function sanitizePrefs(raw: unknown): ReaderPreferences {
  if (!raw || typeof raw !== "object") return DEFAULT_READER_PREFS;
  const obj = raw as Record<string, unknown>;
  return {
    font:
      typeof obj.font === "string" && VALID_FONTS.has(obj.font)
        ? (obj.font as ReaderFont)
        : DEFAULT_READER_PREFS.font,
    fontSize: clampInt(
      obj.fontSize,
      MIN_FONT_SIZE,
      MAX_FONT_SIZE,
      DEFAULT_READER_PREFS.fontSize
    ),
    lineHeight:
      typeof obj.lineHeight === "string" && VALID_LEADINGS.has(obj.lineHeight)
        ? (obj.lineHeight as ReaderLineHeight)
        : DEFAULT_READER_PREFS.lineHeight,
    width:
      typeof obj.width === "string" && VALID_WIDTHS.has(obj.width)
        ? (obj.width as ReaderWidth)
        : DEFAULT_READER_PREFS.width,
    align:
      typeof obj.align === "string" && VALID_ALIGNS.has(obj.align)
        ? (obj.align as ReaderAlign)
        : DEFAULT_READER_PREFS.align,
    fontWeight:
      typeof obj.fontWeight === "string" && VALID_WEIGHTS.has(obj.fontWeight)
        ? (obj.fontWeight as ReaderFontWeight)
        : DEFAULT_READER_PREFS.fontWeight,
    paraSpacing:
      typeof obj.paraSpacing === "string" && VALID_PARAS.has(obj.paraSpacing)
        ? (obj.paraSpacing as ReaderParaSpacing)
        : DEFAULT_READER_PREFS.paraSpacing,
    warmth: clampInt(obj.warmth, 0, MAX_WARMTH, DEFAULT_READER_PREFS.warmth),
    dimmer: clampInt(obj.dimmer, 0, MAX_DIMMER, DEFAULT_READER_PREFS.dimmer),
    readingRuler:
      typeof obj.readingRuler === "boolean"
        ? obj.readingRuler
        : DEFAULT_READER_PREFS.readingRuler,
    bionicReading:
      typeof obj.bionicReading === "boolean"
        ? obj.bionicReading
        : DEFAULT_READER_PREFS.bionicReading,
  };
}

function applyPrefsToDom(prefs: ReaderPreferences) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-reader-font", prefs.font);
  root.setAttribute("data-reader-leading", prefs.lineHeight);
  root.setAttribute("data-reader-width", prefs.width);
  root.setAttribute("data-reader-align", prefs.align);
  root.setAttribute("data-reader-weight", prefs.fontWeight);
  root.setAttribute("data-reader-para", prefs.paraSpacing);
  root.style.setProperty("--reader-font-size", `${prefs.fontSize}px`);
  root.removeAttribute("data-font-scale");
}

interface ReaderPreferencesContextValue extends ReaderPreferences {
  setFont: (font: ReaderFont) => void;
  setFontSize: (size: number) => void;
  increaseFontSize: () => void;
  decreaseFontSize: () => void;
  setLineHeight: (lineHeight: ReaderLineHeight) => void;
  setWidth: (width: ReaderWidth) => void;
  setAlign: (align: ReaderAlign) => void;
  setFontWeight: (weight: ReaderFontWeight) => void;
  setParaSpacing: (spacing: ReaderParaSpacing) => void;
  setWarmth: (warmth: number) => void;
  setDimmer: (dimmer: number) => void;
  setReadingRuler: (enabled: boolean) => void;
  setBionicReading: (enabled: boolean) => void;
  applyBookTypography: () => void;
  resetPreferences: () => void;
  isDefault: boolean;
}

const ReaderPreferencesContext = createContext<
  ReaderPreferencesContextValue | undefined
>(undefined);

export function ReaderPreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [prefs, setPrefs] = useState<ReaderPreferences>(DEFAULT_READER_PREFS);
  const [hydrated, setHydrated] = useState(false);

  // Initial load with migration from legacy antigravity_font_scale_v1
  useEffect(() => {
    let initial = DEFAULT_READER_PREFS;
    try {
      const stored = localStorage.getItem(READER_PREFS_STORAGE_KEY);
      if (stored) {
        initial = sanitizePrefs(JSON.parse(stored));
      } else {
        const legacyScale = localStorage.getItem(LEGACY_FONT_SCALE_KEY);
        if (legacyScale === "md") {
          initial = { ...DEFAULT_READER_PREFS, fontSize: 18 };
        } else if (legacyScale === "lg") {
          initial = { ...DEFAULT_READER_PREFS, fontSize: 20 };
        }
      }
    } catch {
      // ignore storage access errors
    }

    setPrefs(initial);
    applyPrefsToDom(initial);
    setHydrated(true);

    const onStorage = (e: StorageEvent) => {
      if (e.key !== READER_PREFS_STORAGE_KEY) return;
      if (!e.newValue) {
        setPrefs(DEFAULT_READER_PREFS);
        applyPrefsToDom(DEFAULT_READER_PREFS);
        return;
      }
      try {
        const parsed = sanitizePrefs(JSON.parse(e.newValue));
        setPrefs(parsed);
        applyPrefsToDom(parsed);
      } catch {
        // ignore malformed storage sync
      }
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Persist and reflect in DOM whenever preferences change after initial hydration
  useEffect(() => {
    if (!hydrated) return;
    applyPrefsToDom(prefs);
    try {
      localStorage.setItem(READER_PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs, hydrated]);

  const setFont = useCallback((font: ReaderFont) => {
    setPrefs((prev) => ({ ...prev, font }));
  }, []);

  const setFontSize = useCallback((size: number) => {
    setPrefs((prev) => ({
      ...prev,
      fontSize: clampInt(size, MIN_FONT_SIZE, MAX_FONT_SIZE, prev.fontSize),
    }));
  }, []);

  const increaseFontSize = useCallback(() => {
    setPrefs((prev) => ({
      ...prev,
      fontSize: clampInt(
        prev.fontSize + 1,
        MIN_FONT_SIZE,
        MAX_FONT_SIZE,
        prev.fontSize
      ),
    }));
  }, []);

  const decreaseFontSize = useCallback(() => {
    setPrefs((prev) => ({
      ...prev,
      fontSize: clampInt(
        prev.fontSize - 1,
        MIN_FONT_SIZE,
        MAX_FONT_SIZE,
        prev.fontSize
      ),
    }));
  }, []);

  const setLineHeight = useCallback((lineHeight: ReaderLineHeight) => {
    setPrefs((prev) => ({ ...prev, lineHeight }));
  }, []);

  const setWidth = useCallback((width: ReaderWidth) => {
    setPrefs((prev) => ({ ...prev, width }));
  }, []);

  const setAlign = useCallback((align: ReaderAlign) => {
    setPrefs((prev) => ({ ...prev, align }));
  }, []);

  const setFontWeight = useCallback((fontWeight: ReaderFontWeight) => {
    setPrefs((prev) => ({ ...prev, fontWeight }));
  }, []);

  const setParaSpacing = useCallback((paraSpacing: ReaderParaSpacing) => {
    setPrefs((prev) => ({ ...prev, paraSpacing }));
  }, []);

  const setWarmth = useCallback((warmth: number) => {
    setPrefs((prev) => ({
      ...prev,
      warmth: clampInt(warmth, 0, MAX_WARMTH, prev.warmth),
    }));
  }, []);

  const setDimmer = useCallback((dimmer: number) => {
    setPrefs((prev) => ({
      ...prev,
      dimmer: clampInt(dimmer, 0, MAX_DIMMER, prev.dimmer),
    }));
  }, []);

  const setReadingRuler = useCallback((readingRuler: boolean) => {
    setPrefs((prev) => ({ ...prev, readingRuler }));
  }, []);

  const setBionicReading = useCallback((bionicReading: boolean) => {
    setPrefs((prev) => ({ ...prev, bionicReading }));
  }, []);

  const applyBookTypography = useCallback(() => {
    setPrefs((prev) => ({
      ...prev,
      font: "literata",
      lineHeight: "relaxed",
      width: "medium",
      align: "justify",
      paraSpacing: "normal",
    }));
  }, []);

  const resetPreferences = useCallback(() => {
    setPrefs(DEFAULT_READER_PREFS);
    try {
      localStorage.removeItem(LEGACY_FONT_SCALE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const isDefault = useMemo(
    () =>
      prefs.font === DEFAULT_READER_PREFS.font &&
      prefs.fontSize === DEFAULT_READER_PREFS.fontSize &&
      prefs.lineHeight === DEFAULT_READER_PREFS.lineHeight &&
      prefs.width === DEFAULT_READER_PREFS.width &&
      prefs.align === DEFAULT_READER_PREFS.align &&
      prefs.fontWeight === DEFAULT_READER_PREFS.fontWeight &&
      prefs.paraSpacing === DEFAULT_READER_PREFS.paraSpacing &&
      prefs.warmth === DEFAULT_READER_PREFS.warmth &&
      prefs.dimmer === DEFAULT_READER_PREFS.dimmer &&
      prefs.readingRuler === DEFAULT_READER_PREFS.readingRuler &&
      prefs.bionicReading === DEFAULT_READER_PREFS.bionicReading,
    [prefs]
  );

  return (
    <ReaderPreferencesContext.Provider
      value={{
        ...prefs,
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
      }}
    >
      {children}
    </ReaderPreferencesContext.Provider>
  );
}

export function useReaderPreferences() {
  const ctx = useContext(ReaderPreferencesContext);
  if (!ctx) {
    throw new Error(
      "useReaderPreferences must be used within a ReaderPreferencesProvider"
    );
  }
  return ctx;
}
