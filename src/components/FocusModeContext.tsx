"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { StudyTabId } from "@/lib/parseStudyArticle";

interface FocusModeContextValue {
  isFocusMode: boolean;
  setFocusMode: (value: boolean) => void;
  toggleFocusMode: () => void;
  activeTier: StudyTabId | null;
  setActiveTier: (tier: StudyTabId | null) => void;
  articleTitle: string;
  setArticleTitle: (title: string) => void;
  activeMinutes: number;
  setActiveMinutes: (mins: number) => void;
}

const FocusModeContext = createContext<FocusModeContextValue>({
  isFocusMode: false,
  setFocusMode: () => {},
  toggleFocusMode: () => {},
  activeTier: null,
  setActiveTier: () => {},
  articleTitle: "",
  setArticleTitle: () => {},
  activeMinutes: 0,
  setActiveMinutes: () => {},
});

const STORAGE_KEY = "antigravity_focus_mode_v1";

export function FocusModeProvider({ children }: { children: React.ReactNode }) {
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [activeTier, setActiveTier] = useState<StudyTabId | null>(null);
  const [articleTitle, setArticleTitle] = useState<string>("");
  const [activeMinutes, setActiveMinutes] = useState<number>(0);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "true") {
        setIsFocusMode(true);
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, isFocusMode ? "true" : "false");
      if (isFocusMode) {
        document.documentElement.setAttribute("data-focus-mode", "true");
      } else {
        document.documentElement.removeAttribute("data-focus-mode");
      }
    } catch {}
  }, [isFocusMode]);

  const setFocusMode = useCallback((value: boolean) => {
    setIsFocusMode(value);
  }, []);

  const toggleFocusMode = useCallback(() => {
    setIsFocusMode((prev) => !prev);
  }, []);

  // Keyboard shortcut: 'f' toggles focus mode when not typing; Esc exits focus mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isTyping =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        Boolean(target?.isContentEditable);

      if (isTyping) return;

      if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        (e.key === "f" || e.key === "F")
      ) {
        // Only activate on article pages where activeTier is set, or allow exit anytime
        if (activeTier !== null || isFocusMode) {
          e.preventDefault();
          setIsFocusMode((prev) => !prev);
        }
      } else if (e.key === "Escape" && isFocusMode) {
        setIsFocusMode(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTier, isFocusMode]);

  return (
    <FocusModeContext.Provider
      value={{
        isFocusMode,
        setFocusMode,
        toggleFocusMode,
        activeTier,
        setActiveTier,
        articleTitle,
        setArticleTitle,
        activeMinutes,
        setActiveMinutes,
      }}
    >
      {children}
    </FocusModeContext.Provider>
  );
}

export function useFocusMode() {
  return useContext(FocusModeContext);
}
