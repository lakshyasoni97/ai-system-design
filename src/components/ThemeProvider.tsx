"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type Theme = "light" | "sepia" | "sage" | "dark" | "amoled" | "system";
export type ResolvedTheme = "light" | "sepia" | "sage" | "dark" | "amoled";

interface ThemeContextType {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  systemTheme: "light" | "dark";
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const THEME_STORAGE_KEY = "antigravity_theme_v1";
const VALID_THEMES: Theme[] = ["light", "sepia", "sage", "dark", "amoled", "system"];
const ROOT_THEME_CLASSES = ["light", "sepia", "theme-sepia", "sage", "dark", "amoled"] as const;

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function isValidTheme(value: string | null): value is Theme {
  return Boolean(value && (VALID_THEMES as string[]).includes(value));
}

export function ThemeProvider({
  children,
  defaultTheme = "system",
}: {
  children: React.ReactNode;
  defaultTheme?: Theme;
}) {
  const [theme, setThemeState] = useState<Theme>(defaultTheme);
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>("dark");
  const [systemTheme, setSystemTheme] = useState<"light" | "dark">("dark");

  // Read saved theme on mount and sync across tabs
  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (isValidTheme(saved)) {
        setThemeState(saved);
      }
    } catch {
      // localStorage may be disabled or restricted
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key !== THEME_STORAGE_KEY) return;
      if (isValidTheme(e.newValue)) {
        setThemeState(e.newValue);
      } else if (e.newValue === null) {
        setThemeState(defaultTheme);
      }
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [defaultTheme]);

  // Update HTML class, color-scheme meta, & resolvedTheme whenever theme changes
  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const applyTheme = () => {
      const osTheme: "light" | "dark" = mediaQuery.matches ? "dark" : "light";
      setSystemTheme(osTheme);

      const resolved: ResolvedTheme = theme === "system" ? osTheme : theme;
      setResolvedTheme(resolved);

      root.classList.remove(...ROOT_THEME_CLASSES);
      root.setAttribute("data-theme", resolved);
      if (resolved === "amoled") {
        // Keep .dark active so all Tailwind dark: utilities match on OLED True Black
        root.classList.add("dark", "amoled");
      } else if (resolved === "sepia") {
        // Use .theme-sepia instead of .sepia to avoid colliding with Tailwind's `sepia` filter utility
        root.classList.add("theme-sepia");
      } else {
        root.classList.add(resolved);
      }

      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) {
        if (theme === "system") {
          meta.setAttribute("content", "light dark");
        } else if (resolved === "dark" || resolved === "amoled") {
          meta.setAttribute("content", "dark");
        } else {
          // Light, Sepia, and Sage are light-polarity paper themes
          meta.setAttribute("content", "light");
        }
      }
    };

    applyTheme();

    const listener = () => {
      applyTheme();
    };

    mediaQuery.addEventListener("change", listener);
    return () => mediaQuery.removeEventListener("change", listener);
  }, [theme]);

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, newTheme);
    } catch {
      // ignore
    }
  };

  const toggleTheme = () => {
    if (resolvedTheme === "light") {
      setTheme("sepia");
    } else if (resolvedTheme === "sepia") {
      setTheme("sage");
    } else if (resolvedTheme === "sage") {
      setTheme("dark");
    } else if (resolvedTheme === "dark") {
      setTheme("amoled");
    } else {
      setTheme("light");
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        resolvedTheme,
        systemTheme,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
