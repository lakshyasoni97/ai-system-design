"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Layers,
  ShieldCheck,
  CheckCircle2,
  Circle,
  Download,
  Upload,
  Search,
  Terminal,
  Menu,
  X,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  ChevronRight as BreadcrumbSeparator,
  Command,
  Settings,
  Target,
  Library,
  ListChecks,
  Highlighter,
  Cloud,
  RefreshCw,
  CalendarDays,
  BookOpen,
  Leaf,
  Contrast,
  Maximize2,
  Minimize2,
} from "lucide-react";
import curriculumData from "@/data/curriculum.json";
import fundamentalsData from "@/data/fundamentals.json";
import projectsData from "@/data/projects.json";
import flashcardsData from "@/data/flashcards.json";
import problemsData from "@/data/problems.json";
import { useProgress } from "./ProgressProvider";
import { useTheme } from "./ThemeProvider";
import { useReaderPreferences } from "./ReaderPreferencesContext";
import { useFocusMode } from "./FocusModeContext";
import { getTierTheme } from "@/lib/tierTheme";
import CloudSyncModal from "./CloudSyncModal";
import ReaderSettingsPopover from "./ReaderSettingsPopover";

export default function Sidebar({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme, toggleTheme } = useTheme();
  const { applyBookTypography } = useReaderPreferences();
  const {
    completedSessions,
    completedItems,
    isSessionCompleted,
    isItemCompleted,
    isSyncConfigured,
    isSyncing,
    githubUser,
    highlights,
    scratchpadNotes,
    isCardDue,
  } = useProgress();

  const dueFlashcardsCount = useMemo(
    () => flashcardsData.filter((c) => isCardDue(c.id, c.sessionId)).length,
    [isCardDue]
  );

  const activeScratchpadCount = useMemo(
    () =>
      Object.values(scratchpadNotes || {}).filter((val) => Boolean(val?.trim()))
        .length,
    [scratchpadNotes]
  );
  const totalAnnotationsCount = highlights.length + activeScratchpadCount;

  // Desktop sidebar collapse state
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);
  const [paletteQuery, setPaletteQuery] = useState<string>("");
  const [selectedPaletteIndex, setSelectedPaletteIndex] = useState<number>(0);
  const [readProgress, setReadProgress] = useState<number>(0);

  const isArticlePage = /^\/(roadmap|fundamentals)\/[^/]+/.test(pathname);
  const { isFocusMode, toggleFocusMode, activeTier, articleTitle, activeMinutes } = useFocusMode();
  const focusActive = isFocusMode && isArticlePage;
  const activeTierTheme = getTierTheme(activeTier);
  const minsRemaining =
    activeMinutes > 0
      ? Math.max(1, Math.round((activeMinutes * (100 - readProgress)) / 100))
      : 0;
  const readingRemainingLabel =
    activeMinutes > 0
      ? readProgress >= 98
        ? "Done"
        : `~${minsRemaining}m left`
      : null;

  useEffect(() => {
    if (!isArticlePage) {
      setReadProgress(0);
      return;
    }

    const updateProgress = () => {
      const article = document.querySelector("article");
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      if (scrollTop <= 0) {
        setReadProgress(0);
        return;
      }

      if (article) {
        const rect = article.getBoundingClientRect();
        const articleBottom = rect.bottom + scrollTop;
        const totalScroll = articleBottom - window.innerHeight;
        if (totalScroll > 0) {
          setReadProgress(Math.min(100, Math.max(0, (scrollTop / totalScroll) * 100)));
          return;
        }
      }

      const docScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      setReadProgress(
        docScroll > 0 ? Math.min(100, Math.max(0, (scrollTop / docScroll) * 100)) : 100
      );
    };

    updateProgress();
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateProgress);
      observer.observe(document.querySelector("article") || document.body);
    }

    return () => {
      window.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
      observer?.disconnect();
    };
  }, [pathname, isArticlePage, focusActive, activeTier]);

  const [showSyncModal, setShowSyncModal] = useState<boolean>(false);
  const [showCompletedInWeek, setShowCompletedInWeek] = useState<boolean>(false);

  const allSessions = useMemo(() => {
    return curriculumData.modules.flatMap((m) =>
      m.sessions.map((s) => ({ ...s, moduleId: m.id, moduleTitle: m.title }))
    );
  }, []);

  // Resolve full 10-week study sequence (Fundamentals + Sessions + Case Studies)
  const weeklyPlan = useMemo(() => {
    const sessionMap = new Map(allSessions.map((s) => [s.id, s]));
    const fundMap = new Map(fundamentalsData.topics.map((t) => [t.id, t]));
    const problemMap = new Map(problemsData.map((p) => [p.id, p]));

    return curriculumData.weeks.map((w) => {
      const resolvedItems = w.items
        .map((itemId) => {
          if (itemId.startsWith("fund-")) {
            const t = fundMap.get(itemId);
            if (!t) return null;
            return {
              id: itemId,
              week: w.week,
              code: `T${t.number}`,
              title: t.title,
              href: `/fundamentals/${t.id}`,
              readTime: t.readTime,
              completed: isItemCompleted(itemId),
            };
          }
          if (itemId.startsWith("session-")) {
            const s = sessionMap.get(itemId);
            if (!s) return null;
            return {
              id: itemId,
              week: w.week,
              code: `S${s.number}`,
              title: s.title,
              href: `/roadmap/${s.id}`,
              readTime: s.estimatedReadTime || "15 min",
              completed: isItemCompleted(itemId) || isSessionCompleted(s.id),
            };
          }
          if (itemId.startsWith("problem:")) {
            const pId = itemId.replace("problem:", "");
            const p = problemMap.get(pId);
            if (!p) return null;
            return {
              id: itemId,
              week: w.week,
              code: "Case",
              title: p.title,
              href: `/problems?id=${p.id}`,
              readTime: "45m mock",
              completed: isItemCompleted(itemId) || isItemCompleted(pId),
            };
          }
          return null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const doneCount = resolvedItems.filter((i) => i.completed).length;
      return {
        week: w.week,
        focus: w.focus,
        items: resolvedItems,
        doneCount,
        totalCount: resolvedItems.length,
        upcoming: resolvedItems.filter((i) => !i.completed),
        completed: resolvedItems.filter((i) => i.completed),
      };
    });
  }, [allSessions, isItemCompleted, isSessionCompleted]);

  // Current week = first week that still has uncompleted topics (or final week if all done)
  const currentWeekInfo = useMemo(() => {
    const activeWeek =
      weeklyPlan.find((w) => w.upcoming.length > 0) ||
      weeklyPlan[weeklyPlan.length - 1];
    const nextWeek =
      activeWeek && activeWeek.week < weeklyPlan.length
        ? weeklyPlan[activeWeek.week]
        : null;
    const nextWeekPreview =
      activeWeek && nextWeek && activeWeek.upcoming.length < 3
        ? nextWeek.upcoming.slice(0, Math.max(2, 4 - activeWeek.upcoming.length))
        : [];

    return {
      week: activeWeek,
      totalWeeks: weeklyPlan.length,
      nextWeekNumber: nextWeek?.week ?? null,
      nextWeekPreview,
    };
  }, [weeklyPlan]);

  const totalRoadmapItemsCount = useMemo(() => {
    return curriculumData.weeks.reduce((acc, w) => acc + w.items.length, 0);
  }, []);

  const completedRoadmapItemsCount = useMemo(() => {
    let count = 0;
    curriculumData.weeks.forEach((w) => {
      w.items.forEach((itemId) => {
        if (isItemCompleted(itemId)) count++;
      });
    });
    return count;
  }, [isItemCompleted]);

  const completionPct = Math.round(
    (completedRoadmapItemsCount / (totalRoadmapItemsCount || 1)) * 100
  );

  // Keyboard shortcut listener for Cmd+K and Cmd+B
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        setPaletteQuery("");
      } else if ((e.metaKey || e.ctrlKey) && (e.key === "b" || e.key === "B")) {
        e.preventDefault();
        setCollapsed((prev) => !prev);
      } else if (e.key === "Escape") {
        setCommandPaletteOpen(false);
        setShowSyncModal(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Command palette search results
  const paletteResults = useMemo(() => {
    const q = paletteQuery.toLowerCase().trim();
    if (!q) {
      return [
        {
          id: "nav-plan",
          category: "Navigation",
          title: "Go to 10-Week Plan (Home)",
          subtitle: "Phases, weekly schedule, sessions & case studies",
          onSelect: () => router.push("/"),
        },
        {
          id: "nav-problems",
          category: "Navigation",
          title: "Go to Problem Bank",
          subtitle: `${problemsData.length} canonical AI system design problems`,
          onSelect: () => router.push("/problems"),
        },
        {
          id: "nav-highlights",
          category: "Navigation",
          title: "Go to Notes & Highlights",
          subtitle: `${highlights.length} saved knowledge anchors & interview defenses`,
          onSelect: () => router.push("/highlights"),
        },
        {
          id: "nav-flashcards",
          category: "Navigation",
          title: "Go to Flashcards",
          subtitle: "Practice spaced-repetition architecture cards",
          onSelect: () => router.push("/flashcards"),
        },
        {
          id: "nav-projects",
          category: "Navigation",
          title: "Go to Projects",
          subtitle: "100x scale resume architecture defense",
          onSelect: () => router.push("/projects"),
        },
        {
          id: "action-book-preset",
          category: "Preferences",
          title: "Apply Classic Book Preset (Sepia + Book Serif)",
          subtitle: "Warm parchment paper with Literata serif & relaxed spacing",
          onSelect: () => {
            setTheme("sepia");
            applyBookTypography();
          },
        },
        {
          id: "action-theme-sepia",
          category: "Preferences",
          title: "Switch to Sepia Book Mode",
          subtitle: "Warm cream paper contrast for long study sessions",
          onSelect: () => setTheme("sepia"),
        },
        {
          id: "action-theme-next",
          category: "Preferences",
          title: `Switch Theme to ${
            resolvedTheme === "light"
              ? "Sepia"
              : resolvedTheme === "sepia"
              ? "Sage"
              : resolvedTheme === "sage"
              ? "Dark"
              : resolvedTheme === "dark"
              ? "OLED Black"
              : "Light"
          } Mode`,
          subtitle: "Cycle Light · Sepia · Sage · Dark · OLED",
          onSelect: toggleTheme,
        },
      ];
    }

    const results: Array<{
      id: string;
      category: string;
      title: string;
      subtitle: string;
      onSelect: () => void;
    }> = [];

    // Search Appearance / Reader Preferences
    const prefActions = [
      {
        id: "pref-book-preset",
        keywords: "sepia book preset serif literata reader paper ebook",
        title: "Apply Classic Book Preset (Sepia + Book Serif)",
        subtitle: "Warm parchment paper with Literata serif & relaxed spacing",
        onSelect: () => {
          setTheme("sepia");
          applyBookTypography();
        },
      },
      {
        id: "pref-theme-sepia",
        keywords: "sepia book paper theme color cream warm",
        title: "Switch to Sepia Book Mode",
        subtitle: "Warm archival paper palette",
        onSelect: () => setTheme("sepia"),
      },
      {
        id: "pref-theme-sage",
        keywords: "sage green eye care paper theme color",
        title: "Switch to Eye-Care Sage Mode",
        subtitle: "Soft botanical green paper for reduced glare",
        onSelect: () => setTheme("sage"),
      },
      {
        id: "pref-theme-dark",
        keywords: "dark night obsidian theme color",
        title: "Switch to Dark Mode",
        subtitle: "Calm obsidian contrast",
        onSelect: () => setTheme("dark"),
      },
      {
        id: "pref-theme-amoled",
        keywords: "amoled oled true black night theme color",
        title: "Switch to OLED True Black Mode",
        subtitle: "Pure #000000 contrast for OLED screens",
        onSelect: () => setTheme("amoled"),
      },
      {
        id: "pref-theme-light",
        keywords: "light bright day white theme color",
        title: "Switch to Light Mode",
        subtitle: "Crisp daylight contrast",
        onSelect: () => setTheme("light"),
      },
    ];
    prefActions.forEach((pa) => {
      if (
        pa.keywords.includes(q) ||
        pa.title.toLowerCase().includes(q)
      ) {
        results.push({
          id: pa.id,
          category: "Preferences",
          title: pa.title,
          subtitle: pa.subtitle,
          onSelect: pa.onSelect,
        });
      }
    });

    // Search sessions
    allSessions.forEach((s) => {
      if (
        s.title.toLowerCase().includes(q) ||
        s.projectTieIn.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.moduleTitle.toLowerCase().includes(q)
      ) {
        results.push({
          id: `session-${s.id}`,
          category: "Sessions",
          title: `Session ${s.number}: ${s.title}`,
          subtitle: `${s.moduleTitle} — ${s.projectTieIn}`,
          onSelect: () => router.push(`/roadmap/${s.id}`),
        });
      }
    });

    // Search Resume Projects
    projectsData.forEach((p) => {
      if (
        p.title.toLowerCase().includes(q) ||
        p.company.toLowerCase().includes(q) ||
        p.tag.toLowerCase().includes(q)
      ) {
        results.push({
          id: `project-${p.id}`,
          category: "Projects",
          title: `${p.company}: ${p.title}`,
          subtitle: p.elevatorPitch.slice(0, 75) + "...",
          onSelect: () => router.push(`/projects?tab=${p.id}`),
        });
      }
    });

    // Search Highlights & Comments
    highlights.forEach((h) => {
      if (
        h.text.toLowerCase().includes(q) ||
        (h.note && h.note.toLowerCase().includes(q)) ||
        h.sourceTitle.toLowerCase().includes(q) ||
        h.sectionTitle.toLowerCase().includes(q)
      ) {
        const displayTitle = h.note?.trim()
          ? `💬 ${h.note.length > 65 ? h.note.slice(0, 65) + "..." : h.note}`
          : h.text.length > 60
          ? h.text.slice(0, 60) + "..."
          : h.text;
        results.push({
          id: `hl-${h.id}`,
          category: "Notes & Highlights",
          title: displayTitle,
          subtitle: `${h.sourceTitle} — "${h.text.slice(0, 50)}..."`,
          onSelect: () => router.push(`${h.href}?highlight=${h.id}`),
        });
      }
    });

    // Search Scratchpad Notebooks
    Object.entries(scratchpadNotes || {}).forEach(([sourceId, noteText]) => {
      if (!noteText?.trim()) return;
      if (
        noteText.toLowerCase().includes(q) ||
        sourceId.toLowerCase().includes(q)
      ) {
        const href = sourceId.startsWith("fund")
          ? `/fundamentals/${sourceId}#session-scratchpad`
          : sourceId.startsWith("session")
          ? `/roadmap/${sourceId}#session-scratchpad`
          : "/highlights";
        results.push({
          id: `nb-${sourceId}`,
          category: "Notebooks",
          title: `📓 ${sourceId.toUpperCase()} Notebook`,
          subtitle: noteText.trim().slice(0, 75) + "...",
          onSelect: () => router.push(href),
        });
      }
    });

    // Search Flashcard topics
    flashcardsData.forEach((fc) => {
      if (
        fc.question.toLowerCase().includes(q) ||
        fc.answer.toLowerCase().includes(q)
      ) {
        results.push({
          id: `fc-${fc.id}`,
          category: "Flashcards",
          title: fc.question,
          subtitle: `${fc.module} — ${fc.projectTag}`,
          onSelect: () => router.push("/flashcards"),
        });
      }
    });

    return results.slice(0, 10);
  }, [paletteQuery, allSessions, router, setTheme, toggleTheme, applyBookTypography, resolvedTheme, highlights, scratchpadNotes]);

  useEffect(() => {
    setSelectedPaletteIndex(0);
  }, [paletteQuery]);

  const handlePaletteKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedPaletteIndex((prev) =>
        prev < paletteResults.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedPaletteIndex((prev) =>
        prev > 0 ? prev - 1 : paletteResults.length - 1
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = paletteResults[selectedPaletteIndex];
      if (target) {
        target.onSelect();
        setCommandPaletteOpen(false);
      }
    }
  };

  // Clean Breadcrumbs Generator
  const breadcrumbs = useMemo(() => {
    if (pathname === "/") {
      return [{ label: "Home", href: "/" }];
    }
    if (pathname.startsWith("/plan")) {
      return [{ label: "10-Week Plan", href: "/plan" }];
    }
    if (pathname.startsWith("/roles")) {
      return [{ label: "Target Roles", href: "/roles" }];
    }
    if (pathname.startsWith("/fundamentals")) {
      return [{ label: "Fundamentals", href: "/fundamentals" }];
    }
    if (pathname.startsWith("/problems")) {
      return [{ label: "Problem Bank", href: "/problems" }];
    }
    if (pathname.startsWith("/highlights")) {
      return [{ label: "Notes & Highlights", href: "/highlights" }];
    }
    if (pathname.startsWith("/projects")) {
      return [{ label: "Projects", href: "/projects" }];
    }
    if (pathname.startsWith("/flashcards")) {
      return [{ label: "Flashcards", href: "/flashcards" }];
    }
    if (pathname.startsWith("/roadmap/")) {
      const sessionId = pathname.replace("/roadmap/", "");
      const session = allSessions.find((s) => s.id === sessionId);
      if (session) {
        return [
          { label: "10-Week Plan", href: "/" },
          {
            label: `S${String(session.number).padStart(2, "0")}: ${session.title}`,
            href: `/roadmap/${session.id}`,
          },
        ];
      }
    }
    return [{ label: "Home", href: "/" }];
  }, [pathname, allSessions]);

  const navItems = [
    {
      href: "/",
      label: "10-Week Plan",
      icon: CalendarDays,
      exact: true,
    },
    {
      href: "/problems",
      label: "Problem Bank",
      icon: ListChecks,
    },
    {
      href: "/flashcards",
      label: "Flashcards",
      icon: Layers,
      badge: dueFlashcardsCount > 0 ? String(dueFlashcardsCount) : undefined,
    },
    {
      href: "/projects",
      label: "Projects (100x Defense)",
      icon: ShieldCheck,
    },
    {
      href: "/highlights",
      label: "Notes & Highlights",
      icon: Highlighter,
      badge:
        totalAnnotationsCount > 0 ? String(totalAnnotationsCount) : undefined,
    },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-card text-card-foreground border-r border-border">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 group"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary transition-transform group-hover:scale-105">
            <Terminal className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-sm font-bold tracking-tight text-foreground">
                AI.SYS.DESIGN
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Study & Interview Portal
            </p>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Primary Navigation */}
      <div className="p-3 border-b border-border">
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? "bg-primary/15 text-primary border border-primary/30 font-semibold shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground border border-transparent"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={`h-4.5 w-4.5 shrink-0 ${
                      isActive ? "text-primary" : "text-muted-foreground"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Global Overall Readiness Meter (Single Source of Truth) */}
      <div className="px-4 py-3 border-b border-border bg-muted/20">
        <div className="flex items-center justify-between text-xs text-muted-foreground mb-1.5">
          <span className="font-medium text-foreground">Roadmap Readiness</span>
          <span className="font-mono text-[11px] font-semibold text-primary">
            {completedRoadmapItemsCount} / {totalRoadmapItemsCount} ({completionPct}%)
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${completionPct}%` }}
          />
        </div>
      </div>

      {/* Contextual Content: Current Week & Upcoming Topics */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {currentWeekInfo.week && (
          <div className="space-y-2.5">
            {/* Current Week Summary Card */}
            <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Current Week
                </span>
                <span className="rounded-full bg-primary/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
                  Week {currentWeekInfo.week.week} / {currentWeekInfo.totalWeeks}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-foreground">
                    Week {currentWeekInfo.week.week} Progress
                  </span>
                  <span className="font-mono font-semibold text-primary">
                    {currentWeekInfo.week.doneCount}/{currentWeekInfo.week.totalCount}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{
                      width: `${Math.round(
                        (currentWeekInfo.week.doneCount /
                          (currentWeekInfo.week.totalCount || 1)) *
                          100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-muted-foreground break-words">
                {currentWeekInfo.week.focus}
              </p>
            </div>

            {/* Upcoming Topics List */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Upcoming Topics
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {currentWeekInfo.week.upcoming.length} left
                </span>
              </div>

              {currentWeekInfo.week.upcoming.length > 0 ? (
                <div className="space-y-1">
                  {currentWeekInfo.week.upcoming.map((item, idx) => {
                    const isCurrentPage =
                      pathname === item.href ||
                      (item.href.startsWith("/problems?") &&
                        pathname === "/problems");
                    const isUpNext = idx === 0;

                    return (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={`group flex items-start gap-2.5 rounded-xl border px-2.5 py-2 transition-colors ${
                          isCurrentPage
                            ? "bg-primary/15 text-primary border-primary/35 shadow-sm"
                            : isUpNext
                            ? "bg-card text-foreground border-primary/25 hover:border-primary/45 hover:bg-primary/5"
                            : "bg-card/50 text-foreground/90 border-transparent hover:border-border hover:bg-muted/60"
                        }`}
                      >
                        <Circle
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            isCurrentPage || isUpNext
                              ? "text-primary"
                              : "text-muted-foreground/50 group-hover:text-foreground/70"
                          }`}
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`font-mono text-[10px] font-semibold ${
                                isCurrentPage || isUpNext
                                  ? "text-primary"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {item.code}
                            </span>
                            {isCurrentPage ? (
                              <span className="rounded bg-primary/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wide text-primary">
                                Reading
                              </span>
                            ) : isUpNext ? (
                              <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wide text-primary">
                                Next
                              </span>
                            ) : null}
                          </div>
                          <div
                            className={`text-xs leading-snug break-words text-pretty ${
                              isCurrentPage || isUpNext
                                ? "font-semibold"
                                : "font-medium"
                            }`}
                          >
                            {item.title}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-primary/25 bg-primary/10 px-3 py-2.5 text-xs font-medium text-primary">
                  All 10 weeks completed!
                </div>
              )}

              {/* Seamless preview of next week when current week is almost done */}
              {currentWeekInfo.nextWeekPreview.length > 0 &&
                currentWeekInfo.nextWeekNumber && (
                  <div className="pt-2 space-y-1">
                    <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Next Up · Week {currentWeekInfo.nextWeekNumber}
                    </div>
                    {currentWeekInfo.nextWeekPreview.map((item) => (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className="group flex items-start gap-2.5 rounded-xl border border-transparent px-2.5 py-2 text-muted-foreground hover:border-border hover:bg-muted/60 hover:text-foreground transition-colors"
                      >
                        <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/40" />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <span className="font-mono text-[10px] font-semibold text-muted-foreground">
                            {item.code}
                          </span>
                          <div className="text-xs font-medium leading-snug break-words text-pretty">
                            {item.title}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}

              {/* Optional collapsible completed topics in current week */}
              {currentWeekInfo.week.completed.length > 0 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCompletedInWeek((v) => !v)}
                    className="flex w-full items-center justify-between rounded-lg px-1.5 py-1.5 text-[11px] font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors cursor-pointer"
                  >
                    <span>
                      Completed in Week {currentWeekInfo.week.week} (
                      {currentWeekInfo.week.completed.length})
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        showCompletedInWeek ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {showCompletedInWeek && (
                    <div className="mt-1 space-y-1">
                      {currentWeekInfo.week.completed.map((item) => {
                        const isCurrentPage = pathname === item.href;
                        return (
                          <Link
                            key={item.id}
                            href={item.href}
                            onClick={() => setMobileOpen(false)}
                            className={`flex items-start gap-2.5 rounded-xl border px-2.5 py-2 transition-colors ${
                              isCurrentPage
                                ? "bg-primary/15 text-primary border-primary/35 font-semibold"
                                : "border-transparent text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                            }`}
                          >
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {item.code}
                              </span>
                              <div className="text-xs leading-snug break-words text-pretty">
                                {item.title}
                              </div>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer: Cloud Sync & Settings */}
      <div className="border-t border-border bg-muted/40 p-3">
        <button
          type="button"
          onClick={() => {
            setShowSyncModal(true);
          }}
          className="flex w-full items-center justify-between rounded-xl border border-border bg-card px-3 py-2 font-mono text-[11px] hover:border-primary/40 hover:text-foreground transition-all cursor-pointer group"
          title="Open Cross-Device Cloud Sync settings"
        >
          <div className="flex items-center gap-2 min-w-0">
            {isSyncConfigured ? (
              isSyncing ? (
                <RefreshCw className="h-3 w-3 animate-spin text-amber-500 shrink-0" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
              )
            ) : (
              <Cloud className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
            )}
            <span className="truncate font-medium text-foreground">
              {isSyncConfigured
                ? isSyncing
                  ? "Syncing Gist..."
                  : `@${githubUser?.login || "Gist Sync"}`
                : "Cloud Sync (Gist)"}
            </span>
          </div>
          <span className="rounded bg-secondary/80 px-1.5 py-0.5 text-[10px] text-muted-foreground shrink-0">
            {isSyncConfigured ? "Active" : "Setup"}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Persistent Sidebar (hidden in Focus Mode) */}
      {!focusActive && (
        <aside
          className={`hidden lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:flex-col transition-all duration-200 ${
            collapsed ? "lg:w-0 -translate-x-full overflow-hidden" : "lg:w-72 translate-x-0"
          }`}
        >
          {sidebarContent}
        </aside>
      )}

      {/* Mobile Drawer Overlay */}
      {!focusActive && mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex w-72 flex-col border-r border-border bg-card shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area + Top Command Bar */}
      <div
        className={`flex flex-1 flex-col transition-all duration-200 ${
          focusActive || collapsed ? "lg:pl-0" : "lg:pl-72"
        }`}
      >
        {focusActive ? (
          <header className="sticky top-0 z-20 flex h-12 items-center justify-between gap-3 border-b border-border bg-background/90 px-4 backdrop-blur-md sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={toggleFocusMode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 font-mono text-xs font-semibold text-foreground hover:border-primary/40 transition-colors cursor-pointer shrink-0"
                title="Exit Focus Mode (F or Esc)"
              >
                <Minimize2 className="h-3.5 w-3.5 text-primary" />
                <span>Exit Focus</span>
              </button>
              {articleTitle && (
                <span className="truncate font-mono text-xs text-muted-foreground">
                  {articleTitle}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {readingRemainingLabel && (
                <span className="hidden sm:inline-flex items-center rounded-lg border border-border bg-card px-2 py-1 font-mono text-[11px] text-muted-foreground">
                  {readingRemainingLabel}
                </span>
              )}
              <ReaderSettingsPopover compact />
              <button
                type="button"
                onClick={toggleTheme}
                className="rounded-lg border border-border bg-card p-1.5 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                title={
                  resolvedTheme === "light"
                    ? "Light Mode — click for Sepia Book Mode"
                    : resolvedTheme === "sepia"
                    ? "Sepia Book Mode — click for Eye-Care Sage"
                    : resolvedTheme === "sage"
                    ? "Eye-Care Sage — click for Dark Mode"
                    : resolvedTheme === "dark"
                    ? "Dark Mode — click for OLED True Black"
                    : "OLED True Black — click for Light Mode"
                }
                aria-label="Cycle color theme (Light, Sepia, Sage, Dark, OLED)"
              >
                {resolvedTheme === "amoled" ? (
                  <Contrast className="h-3.5 w-3.5 text-primary" />
                ) : resolvedTheme === "dark" ? (
                  <Moon className="h-3.5 w-3.5 text-foreground" />
                ) : resolvedTheme === "sepia" ? (
                  <BookOpen className="h-3.5 w-3.5 text-primary" />
                ) : resolvedTheme === "sage" ? (
                  <Leaf className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Sun className="h-3.5 w-3.5 text-foreground" />
                )}
              </button>
            </div>

            <div
              role="progressbar"
              aria-label="Article reading progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(readProgress)}
              className="pointer-events-none absolute bottom-0 left-0 right-0 h-1 bg-border/40 overflow-hidden"
            >
              <div
                className={`h-full transition-[width] duration-75 ease-out ${activeTierTheme.progressBar}`}
                style={{ width: `${readProgress}%` }}
              />
            </div>
          </header>
        ) : (
          <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-border bg-background/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            {/* Mobile Open Button */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-border bg-card p-2 text-muted-foreground hover:text-foreground lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Desktop Collapse Toggle */}
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:flex items-center gap-1 rounded-lg border border-border bg-card p-1.5 text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors cursor-pointer"
              title={collapsed ? "Expand Sidebar (Cmd+B)" : "Collapse Sidebar for Focus (Cmd+B)"}
              aria-label="Toggle sidebar collapse"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4 text-primary" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            {/* Breadcrumb Navigation Trail / Mobile Active Label */}
            <nav
              aria-label="Breadcrumbs"
              className="flex items-center gap-1.5 text-xs sm:text-sm text-muted-foreground truncate"
            >
              {breadcrumbs.map((bc, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={bc.href + idx}>
                    {idx > 0 && (
                      <BreadcrumbSeparator className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
                    )}
                    {isLast ? (
                      <span className="font-semibold text-foreground truncate max-w-[170px] sm:max-w-none">
                        {bc.label}
                      </span>
                    ) : (
                      <Link
                        href={bc.href}
                        className="hover:text-foreground transition-colors truncate hidden sm:inline"
                      >
                        {bc.label}
                      </Link>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          {/* Right Header Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Command Palette Trigger Button */}
            <button
              type="button"
              onClick={() => {
                setCommandPaletteOpen(true);
                setPaletteQuery("");
              }}
              className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors cursor-pointer"
              aria-label="Search and command palette"
            >
              <Search className="h-3.5 w-3.5 text-primary" />
              <span className="hidden md:inline">Search sessions & topics...</span>
              <kbd className="hidden sm:inline rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                ⌘K
              </kbd>
            </button>

            {/* Cloud Sync Header Quick Status Button (Desktop only, drawer has it on mobile) */}
            <button
              type="button"
              onClick={() => setShowSyncModal(true)}
              className={`hidden md:flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-mono transition-all cursor-pointer ${
                isSyncConfigured
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
              }`}
              title={
                isSyncConfigured
                  ? `Cloud Sync Active (@${githubUser?.login}) - Click for sync settings`
                  : "Setup Cross-Device Cloud Sync via GitHub Gist"
              }
              aria-label="Cloud sync settings"
            >
              {isSyncing ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-500" />
              ) : (
                <Cloud className="h-3.5 w-3.5" />
              )}
              <span>
                {isSyncConfigured
                  ? isSyncing
                    ? "Syncing"
                    : "Synced"
                  : "Sync"}
              </span>
              {isSyncConfigured && (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              )}
            </button>

            {/* Live Time Remaining Pill on Article Pages */}
            {isArticlePage && readingRemainingLabel && (
              <span className="hidden xl:inline-flex items-center rounded-xl border border-border bg-card px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
                {readingRemainingLabel}
              </span>
            )}

            {/* Reader Appearance & Typography Popover */}
            <ReaderSettingsPopover />

            {/* Focus Mode Quick Toggle on Article Pages */}
            {isArticlePage && (
              <button
                type="button"
                onClick={toggleFocusMode}
                className="hidden sm:flex items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs font-mono text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors cursor-pointer"
                title="Enter distraction-free Focus Mode (Shortcut: F)"
                aria-label="Enter Focus Mode"
              >
                <Maximize2 className="h-3.5 w-3.5 text-primary" />
                <span>Focus</span>
              </button>
            )}

            {/* Theme Quick Cycle Button (Light -> Sepia -> Sage -> Dark -> OLED) */}
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-border bg-card p-2 text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors cursor-pointer"
              title={
                resolvedTheme === "light"
                  ? "Light Mode — click for Sepia Book Mode"
                  : resolvedTheme === "sepia"
                  ? "Sepia Book Mode — click for Eye-Care Sage"
                  : resolvedTheme === "sage"
                  ? "Eye-Care Sage — click for Dark Mode"
                  : resolvedTheme === "dark"
                  ? "Dark Mode — click for OLED True Black"
                  : "OLED True Black — click for Light Mode"
              }
              aria-label="Cycle color theme (Light, Sepia, Sage, Dark, OLED)"
            >
              {resolvedTheme === "amoled" ? (
                <Contrast className="h-4 w-4 text-primary" />
              ) : resolvedTheme === "dark" ? (
                <Moon className="h-4 w-4 text-foreground" />
              ) : resolvedTheme === "sepia" ? (
                <BookOpen className="h-4 w-4 text-primary" />
              ) : resolvedTheme === "sage" ? (
                <Leaf className="h-4 w-4 text-primary" />
              ) : (
                <Sun className="h-4 w-4 text-foreground" />
              )}
            </button>
          </div>

          {isArticlePage && (
            <div
              role="progressbar"
              aria-label="Article reading progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(readProgress)}
              className="pointer-events-none absolute bottom-0 left-0 right-0 h-1 bg-border/40 overflow-hidden"
            >
              <div
                className={`h-full transition-[width] duration-75 ease-out ${activeTierTheme.progressBar}`}
                style={{ width: `${readProgress}%` }}
              />
            </div>
          )}
        </header>
        )}

        <main
          className={`flex-1 px-3 py-4 sm:px-6 sm:py-6 lg:px-8 max-w-7xl w-full mx-auto min-w-0 ${
            focusActive ? "pb-12" : "pb-20 lg:pb-8"
          }`}
        >
          {children}
        </main>
      </div>

      {/* Sticky Mobile Bottom Navigation Bar (< lg, hidden in Focus Mode) */}
      {!focusActive && (
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur-md lg:hidden px-2 py-1.5 shadow-lg flex items-center justify-around pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        {[
          { href: "/", label: "Plan", icon: CalendarDays, exact: true },
          { href: "/problems", label: "Problems", icon: ListChecks },
          { href: "/flashcards", label: "Cards", icon: Layers },
          { href: "/projects", label: "Projects", icon: ShieldCheck },
          { href: "/highlights", label: "Notes", icon: Highlighter },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl text-center transition-all ${
                isActive
                  ? "text-primary font-bold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className={`h-4.5 w-4.5 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
              <span className="text-[11px] mt-0.5 leading-none">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex flex-col items-center justify-center py-1 px-2 rounded-xl text-center text-muted-foreground hover:text-foreground"
          aria-label="Open full menu"
        >
          <Menu className="h-4.5 w-4.5" />
          <span className="text-[11px] mt-0.5 leading-none">More</span>
        </button>
      </nav>
      )}

      {/* Global Command Palette Modal */}
      {commandPaletteOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 sm:pt-24 bg-background/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            {/* Search Input Bar */}
            <div className="relative flex items-center border-b border-border px-4 py-3">
              <Search className="h-4 w-4 text-primary shrink-0" />
              <input
                autoFocus
                type="text"
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                onKeyDown={handlePaletteKeyDown}
                placeholder="Search sessions (HNSW, GKE), projects, flashcards, or notes..."
                className="w-full bg-transparent px-3 text-sm text-foreground placeholder-muted-foreground focus:outline-none"
              />
              <kbd className="hidden sm:inline rounded bg-secondary px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                Esc
              </kbd>
            </div>

            {/* Results List */}
            <div className="max-h-96 overflow-y-auto p-2">
              {paletteResults.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  No matching sessions or formulas found. Try searching &ldquo;RAG&rdquo;, &ldquo;GKE&rdquo;, or &ldquo;Deloitte&rdquo;.
                </div>
              ) : (
                <div className="space-y-1">
                  {paletteResults.map((item, idx) => {
                    const isSelected = idx === selectedPaletteIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          item.onSelect();
                          setCommandPaletteOpen(false);
                        }}
                        onMouseEnter={() => setSelectedPaletteIndex(idx)}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-primary/10 text-primary font-semibold"
                            : "text-foreground hover:bg-muted"
                        }`}
                      >
                        <div className="min-w-0 flex-1 pr-3">
                          <div className="font-medium text-foreground">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {item.subtitle}
                          </div>
                        </div>
                        <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground shrink-0">
                          {item.category}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cross-Device Cloud Sync & Backup Modal */}
      <CloudSyncModal
        isOpen={showSyncModal}
        onClose={() => setShowSyncModal(false)}
      />
    </div>
  );
}
