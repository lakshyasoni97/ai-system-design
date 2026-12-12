"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown, { Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowRight, ChevronRight, List, RotateCcw, X } from "lucide-react";
import MermaidDiagram from "./MermaidDiagram";
import TradeoffTable from "./TradeoffTable";
import HighlightableArticle from "./HighlightableArticle";
import CodeBlock from "./CodeBlock";
import ReadingPathBar from "./ReadingPathBar";
import { KokoroListenButton } from "./KokoroTtsContext";
import { buildArticleSpeechText } from "@/lib/speechText";
import ArticleCalculatorBlock from "./ArticleCalculators";
import GlossaryTerm from "./GlossaryTerm";
import { useFocusMode } from "./FocusModeContext";
import { useReaderPreferences } from "./ReaderPreferencesContext";
import {
  ActiveRecallProvider,
  ClozeCodePill,
  RecallBlockquote,
} from "./ActiveRecallContext";
import {
  buildGlossaryIndex,
  extractArticleJargon,
  GlossaryIndex,
  lookupGlossaryExact,
} from "@/lib/glossary";
import {
  CoreStudyTabId,
  parseSectionBlocks,
  parseStudyArticle,
  slugifyHeading,
  STUDY_TABS,
  StudyTabId,
} from "@/lib/parseStudyArticle";
import { TIER_THEME } from "@/lib/tierTheme";
import type { QuizQuestion } from "./ScenarioQuiz";
import {
  ExplainInLayersBlock,
  InlineFastTrackQuiz,
  InterviewQAGroup,
  JargonTableBlock,
  RapidFireBlock,
  RecapBlock,
  SocraticLadderBlock,
  TimestampedTimelineBlock,
} from "./StudyMicroBlocks";

export interface TocQuickJump {
  id: string;
  label: string;
  badge?: string;
  dot?: boolean;
  tone?: "emerald" | "amber" | "primary";
}

interface MarkdownArticleProps {
  content: string;
  diagramTitle?: string;
  sourceType?: "session" | "fundamental";
  sourceId?: string;
  sourceTitle?: string;
  articleTitle?: string;
  href?: string;
  showToc?: boolean;
  tocQuickJumps?: TocQuickJump[];
  quizzes?: QuizQuestion[];
  footerContent?: React.ReactNode;
}

function getChildrenText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(getChildrenText).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return getChildrenText(node.props.children);
  }
  return "";
}

function StrongInline({ children }: { children?: React.ReactNode }) {
  return <strong className="font-semibold text-foreground">{children}</strong>;
}

function annotateGlossaryText(
  text: string,
  index: GlossaryIndex,
  seenInBlock: Set<string>,
  keyPrefix: string
): React.ReactNode {
  if (!index.regex || !text) return text;

  const regex = new RegExp(index.regex.source, index.regex.flags);
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let matchCounter = 0;

  while ((match = regex.exec(text)) !== null) {
    const prefixChar = match[1] || "";
    const matchedTerm = match[2];
    const termStart = match.index + prefixChar.length;
    const termEnd = termStart + matchedTerm.length;

    const lower = matchedTerm.toLowerCase();
    const entry = index.byKey.get(lower);

    if (!entry) continue;
    // Prevent matching lowercase everyday words (e.g. "cap") as uppercase acronyms (e.g. "CAP")
    if (index.shortUppercaseKeys.has(lower) && matchedTerm === lower) {
      continue;
    }
    if (seenInBlock.has(entry.term)) {
      continue;
    }

    seenInBlock.add(entry.term);
    if (termStart > lastIdx) {
      parts.push(text.slice(lastIdx, termStart));
    }
    parts.push(
      <GlossaryTerm key={`${keyPrefix}-g-${matchCounter++}`} entry={entry}>
        {matchedTerm}
      </GlossaryTerm>
    );
    lastIdx = termEnd;
  }

  if (parts.length === 0) return text;
  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }
  return parts;
}

function annotateGlossaryNodes(
  node: React.ReactNode,
  index: GlossaryIndex,
  seenInBlock: Set<string>,
  keyPrefix = "n"
): React.ReactNode {
  if (!index.regex) return node;

  if (typeof node === "string") {
    return annotateGlossaryText(node, index, seenInBlock, keyPrefix);
  }

  if (Array.isArray(node)) {
    return node.map((child, idx) =>
      annotateGlossaryNodes(child, index, seenInBlock, `${keyPrefix}-${idx}`)
    );
  }

  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    const isSafeInlineFormatting =
      node.type === StrongInline ||
      node.type === "strong" ||
      node.type === "em" ||
      node.type === "del";

    if (isSafeInlineFormatting && node.props.children !== undefined) {
      return React.cloneElement(node, {
        ...node.props,
        children: annotateGlossaryNodes(
          node.props.children,
          index,
          seenInBlock,
          `${keyPrefix}-el`
        ),
      });
    }
  }

  return node;
}

const SCROLL_POS_STORAGE_KEY = "antigravity_scroll_positions_v1";

interface SavedScrollEntry {
  y: number;
  pct: number;
  tab?: StudyTabId;
}

function applyBionicText(text: string, keyPrefix: string): React.ReactNode {
  if (!text) return text;
  const parts = text.split(/([A-Za-z]{3,})/g);
  if (parts.length <= 1) return text;
  return parts.map((part, idx) => {
    if (idx % 2 === 1 && /^[A-Za-z]{3,}$/.test(part)) {
      const splitAt = Math.ceil(part.length * 0.42);
      return (
        <React.Fragment key={`${keyPrefix}-b-${idx}`}>
          <b className="bionic-stem">{part.slice(0, splitAt)}</b>
          {part.slice(splitAt)}
        </React.Fragment>
      );
    }
    return part;
  });
}

function applyBionicNodes(
  node: React.ReactNode,
  keyPrefix = "bio"
): React.ReactNode {
  if (typeof node === "string") {
    return applyBionicText(node, keyPrefix);
  }
  if (Array.isArray(node)) {
    return node.map((child, idx) =>
      applyBionicNodes(child, `${keyPrefix}-${idx}`)
    );
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    if (
      node.type === GlossaryTerm ||
      node.type === StrongInline ||
      node.type === ClozeCodePill ||
      node.type === "code" ||
      node.type === "pre" ||
      node.type === "strong" ||
      node.type === "b"
    ) {
      return node;
    }
    if (node.props.children !== undefined) {
      return React.cloneElement(node, {
        ...node.props,
        children: applyBionicNodes(node.props.children, `${keyPrefix}-el`),
      });
    }
  }
  return node;
}

export default function MarkdownArticle({
  content,
  diagramTitle = "Diagram",
  sourceType = "fundamental",
  sourceId = "fund-01",
  sourceTitle = "Fundamentals Topic",
  articleTitle,
  href = "/fundamentals",
  showToc = true,
  tocQuickJumps = [],
  quizzes = [],
  footerContent,
}: MarkdownArticleProps) {
  const parsed = useMemo(() => parseStudyArticle(content), [content]);
  const glossaryIndex = useMemo(
    () => buildGlossaryIndex(extractArticleJargon(parsed)),
    [parsed]
  );
  const { isFocusMode, setActiveTier, setArticleTitle, setActiveMinutes } =
    useFocusMode();
  const { bionicReading } = useReaderPreferences();

  const defaultTab: StudyTabId =
    parsed.availableTabs.length > 0 ? parsed.availableTabs[0] : "all";

  const [activeTab, setActiveTab] = useState<StudyTabId>(defaultTab);
  const [activeSectionId, setActiveSectionId] = useState<string>("");
  const [pendingScrollId, setPendingScrollId] = useState<string | null>(null);
  const [pendingRestoreY, setPendingRestoreY] = useState<number | null>(null);
  const [resumeToastPct, setResumeToastPct] = useState<number | null>(null);
  const [mobileTocOpen, setMobileTocOpen] = useState<boolean>(false);
  const isRestoringRef = useRef<boolean>(false);

  // Sync active tier, title & active reading minutes into FocusModeContext
  useEffect(() => {
    setActiveTier(activeTab);
    if (articleTitle || sourceTitle) {
      setArticleTitle(articleTitle || sourceTitle);
    }
    const mins =
      activeTab === "all"
        ? parsed.totalMinutes
        : parsed.tierMinutes[activeTab] || parsed.totalMinutes;
    setActiveMinutes(mins);
  }, [
    activeTab,
    articleTitle,
    sourceTitle,
    parsed.totalMinutes,
    parsed.tierMinutes,
    setActiveTier,
    setArticleTitle,
    setActiveMinutes,
  ]);

  useEffect(() => {
    return () => {
      setActiveTier(null);
      setArticleTitle("");
      setActiveMinutes(0);
    };
  }, [setActiveTier, setArticleTitle, setActiveMinutes]);

  // Reset to first tab when navigating to a different article, respecting deep-links or saved scroll position
  useEffect(() => {
    setResumeToastPct(null);
    setPendingRestoreY(null);
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("highlight")) {
        setActiveTab("all");
        return;
      }
      const hash = window.location.hash.replace(/^#/, "");
      if (hash) {
        const targetSection = parsed.sections.find(
          (s) =>
            s.id === hash || s.subHeadings.some((sub) => sub.id === hash)
        );
        if (targetSection) {
          setActiveTab(targetSection.tab);
          setPendingScrollId(hash);
          return;
        }
      }

      try {
        const raw = localStorage.getItem(SCROLL_POS_STORAGE_KEY);
        if (raw) {
          const map = JSON.parse(raw) as Record<string, SavedScrollEntry>;
          const saved = map[sourceId];
          if (saved && saved.y > 220 && saved.pct < 96) {
            isRestoringRef.current = true;
            if (
              saved.tab &&
              (saved.tab === "all" || parsed.availableTabs.includes(saved.tab))
            ) {
              setActiveTab(saved.tab);
            } else {
              setActiveTab(defaultTab);
            }
            setPendingRestoreY(saved.y);
            setResumeToastPct(Math.round(saved.pct));
            return;
          }
        }
      } catch {
        // ignore storage errors
      }
    }
    setActiveTab(defaultTab);
  }, [sourceId, defaultTab, parsed.sections, parsed.availableTabs]);

  // Execute deferred scroll restoration after tab & layout settle
  useEffect(() => {
    if (pendingRestoreY === null) return;
    const t = setTimeout(() => {
      window.scrollTo({ top: pendingRestoreY, behavior: "smooth" });
      setPendingRestoreY(null);
      setTimeout(() => {
        isRestoringRef.current = false;
      }, 450);
    }, 120);
    return () => clearTimeout(t);
  }, [pendingRestoreY, activeTab]);

  // Auto-dismiss resume toast after 5 seconds
  useEffect(() => {
    if (resumeToastPct === null) return;
    const t = setTimeout(() => setResumeToastPct(null), 5000);
    return () => clearTimeout(t);
  }, [resumeToastPct]);

  // Persist scroll progress per article (throttled ~500ms)
  useEffect(() => {
    if (typeof window === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const savePosition = () => {
      if (isRestoringRef.current) return;
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const article = document.querySelector("article");
      let totalScroll =
        document.documentElement.scrollHeight - window.innerHeight;
      if (article) {
        const rect = article.getBoundingClientRect();
        const articleBottom = rect.bottom + scrollTop;
        if (articleBottom - window.innerHeight > 0) {
          totalScroll = articleBottom - window.innerHeight;
        }
      }
      const pct =
        totalScroll > 0
          ? Math.min(100, Math.max(0, (scrollTop / totalScroll) * 100))
          : 0;
      try {
        const raw = localStorage.getItem(SCROLL_POS_STORAGE_KEY);
        const map: Record<string, SavedScrollEntry> = raw
          ? JSON.parse(raw)
          : {};
        map[sourceId] = {
          y: Math.round(scrollTop),
          pct: Math.round(pct),
          tab: activeTab,
        };
        localStorage.setItem(SCROLL_POS_STORAGE_KEY, JSON.stringify(map));
      } catch {
        // ignore
      }
    };

    const onScroll = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        savePosition();
      }, 500);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (timer) clearTimeout(timer);
    };
  }, [sourceId, activeTab]);

  // Smooth-scroll after tab switch if needed
  useEffect(() => {
    if (!pendingScrollId) return;
    const t = setTimeout(() => {
      const el = document.getElementById(pendingScrollId);
      if (el) {
        const top = el.getBoundingClientRect().top + window.scrollY - 88;
        window.scrollTo({ top, behavior: "smooth" });
      }
      setPendingScrollId(null);
    }, 80);
    return () => clearTimeout(t);
  }, [pendingScrollId, activeTab]);

  // Build flat TOC list with tier metadata
  const tocItems = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      level: 2 | 3;
      tab: CoreStudyTabId;
    }> = [];
    parsed.sections.forEach((sec) => {
      items.push({ id: sec.id, title: sec.title, level: 2, tab: sec.tab });
      sec.subHeadings.forEach((sub) => {
        items.push({ id: sub.id, title: sub.title, level: 3, tab: sec.tab });
      });
    });
    return items;
  }, [parsed.sections]);

  // Group TOC items by tier for clean side content list rendering
  const groupedToc = useMemo(() => {
    return STUDY_TABS.map((tier) => ({
      tier,
      items: tocItems.filter((item) => item.tab === tier.id),
    })).filter((g) => g.items.length > 0);
  }, [tocItems]);

  // Track active heading on scroll
  useEffect(() => {
    const handleScroll = () => {
      const headings = document.querySelectorAll<HTMLElement>(
        "article h2, article h3"
      );
      let currentActive = "";
      headings.forEach((h) => {
        const rect = h.getBoundingClientRect();
        if (rect.top <= 150) {
          currentActive = h.id;
        }
      });
      if (currentActive) {
        setActiveSectionId(currentActive);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [activeTab, parsed.sections]);

  const scrollToElement = (id: string, tab?: CoreStudyTabId) => {
    setMobileTocOpen(false);
    if (tab && activeTab !== "all" && activeTab !== tab) {
      setActiveTab(tab);
      setPendingScrollId(id);
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 88;
      window.scrollTo({ top, behavior: "smooth" });
    }
  };

  const resolveInlineQuizzes = useCallback(
    (count: number) => {
      const fastTrack = quizzes.filter((q) => q.tier === "fast-track");
      const pool = fastTrack.length > 0 ? fastTrack : quizzes;
      return pool.slice(0, count);
    },
    [quizzes]
  );

  const createMarkdownComponents = useCallback(
    (seenGlossaryTerms: Set<string>): Components => ({
      h1: () => null,
      h2: ({ children }) => (
        <h2
          id={slugifyHeading(getChildrenText(children))}
          className="reader-h2 reader-heading mt-8 mb-3 border-b border-border pb-2 font-bold tracking-tight text-foreground scroll-mt-24"
        >
          {children}
        </h2>
      ),
      h3: ({ children }) => (
        <h3
          id={slugifyHeading(getChildrenText(children))}
          className="reader-h3 reader-heading mt-6 mb-2 font-semibold text-foreground scroll-mt-24"
        >
          {children}
        </h3>
      ),
      h4: ({ children }) => (
        <h4
          id={slugifyHeading(getChildrenText(children))}
          className="reader-h4 reader-heading mt-5 mb-1.5 font-semibold text-foreground scroll-mt-24"
        >
          {children}
        </h4>
      ),
      p: ({ children }) => {
        const plain = getChildrenText(children).trim();
        const annotated = annotateGlossaryNodes(
          children,
          glossaryIndex,
          seenGlossaryTerms,
          "p"
        );
        const body = bionicReading ? applyBionicNodes(annotated, "p") : annotated;
        if (/^where\s+the\s+analogy\s+breaks:/i.test(plain)) {
          return (
            <p className="reader-measure my-2.5 rounded-r-xl border-l-2 border-amber-500/70 bg-amber-500/[0.06] px-3.5 py-2 text-xs sm:text-sm leading-relaxed text-foreground/90 font-[var(--reader-font-family)]">
              {body}
            </p>
          );
        }
        return (
          <p className="reader-p text-foreground/95">
            {body}
          </p>
        );
      },
      ul: ({ children }) => (
        <ul className="reader-list list-disc space-y-2 pl-5 sm:pl-6 text-foreground/95">
          {children}
        </ul>
      ),
      ol: ({ children }) => (
        <ol className="reader-list list-decimal space-y-2 pl-5 sm:pl-6 text-foreground/95">
          {children}
        </ol>
      ),
      li: ({ children }) => {
        const annotated = annotateGlossaryNodes(
          children,
          glossaryIndex,
          seenGlossaryTerms,
          "li"
        );
        return (
          <li>{bionicReading ? applyBionicNodes(annotated, "li") : annotated}</li>
        );
      },
      strong: StrongInline,
      blockquote: ({ children }) => <RecallBlockquote>{children}</RecallBlockquote>,
      hr: () => <hr className="my-6 border-border" />,
      pre: ({ children }) => <>{children}</>,
      table: ({ children }) => <TradeoffTable>{children}</TradeoffTable>,
      thead: ({ children }) => (
        <thead className="border-b border-border bg-muted/60 font-mono text-xs uppercase tracking-wider text-foreground">
          {children}
        </thead>
      ),
      tbody: ({ children }) => (
        <tbody className="divide-y divide-border/80">{children}</tbody>
      ),
      tr: ({ children }) => (
        <tr className="transition-colors hover:bg-muted/30">{children}</tr>
      ),
      th: ({ children }) => (
        <th className="px-3.5 py-2.5 sm:px-4 sm:py-3 font-semibold text-left text-xs sm:text-sm">
          {children}
        </th>
      ),
      td: ({ children }) => (
        <td className="px-3.5 py-2.5 sm:px-4 sm:py-3 text-xs sm:text-sm text-foreground/90 leading-relaxed">
          {annotateGlossaryNodes(children, glossaryIndex, seenGlossaryTerms, "td")}
        </td>
      ),
      code: ({ className, children, ...props }) => {
        const match = /language-([\w-]+)/.exec(className || "");
        const lang = match?.[1] || "";
        const rawCode = String(children).replace(/\n$/, "");
        if (lang === "mermaid") {
          return <MermaidDiagram chart={rawCode} title={diagramTitle} />;
        }
        if (lang === "calculator") {
          const idMatch = rawCode.match(/id\s*:\s*([a-z0-9_-]+)/i);
          const calcId = idMatch ? idMatch[1] : rawCode.trim();
          return <ArticleCalculatorBlock calculatorId={calcId} />;
        }
        if (lang === "quiz-check") {
          const countMatch = rawCode.match(/count\s*:\s*(\d+)/i);
          const count = countMatch ? Number(countMatch[1]) : 2;
          return (
            <InlineFastTrackQuiz
              id="inline-quick-check"
              heading="Quick Check"
              questions={resolveInlineQuizzes(count)}
              tier="fast-track"
            />
          );
        }
        const isBlock = rawCode.includes("\n") || Boolean(lang);
        if (isBlock) {
          return <CodeBlock language={lang} rawCode={rawCode} />;
        }
        const matchedEntry = lookupGlossaryExact(rawCode, glossaryIndex);
        const pill = (
          <ClozeCodePill rawText={rawCode} {...props}>
            {children}
          </ClozeCodePill>
        );
        return matchedEntry ? (
          <GlossaryTerm entry={matchedEntry} isCode>
            {pill}
          </GlossaryTerm>
        ) : (
          pill
        );
      },
    }),
    [diagramTitle, glossaryIndex, resolveInlineQuizzes, bionicReading]
  );

  const renderMarkdown = useCallback(
    (md: string) => {
      const seenGlossaryTerms = new Set<string>();
      const components = createMarkdownComponents(seenGlossaryTerms);
      return (
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {md}
        </ReactMarkdown>
      );
    },
    [createMarkdownComponents]
  );

  const visibleSections = useMemo(() => {
    if (activeTab === "all" || parsed.availableTabs.length === 0) {
      return parsed.sections;
    }
    return parsed.sections.filter((s) => s.tab === activeTab);
  }, [activeTab, parsed.sections, parsed.availableTabs.length]);

  const showIntro =
    Boolean(parsed.introMarkdown) &&
    (activeTab === "all" || activeTab === defaultTab);

  const currentTabIdx =
    activeTab === "all" ? -1 : parsed.availableTabs.indexOf(activeTab);
  const nextTabId =
    currentTabIdx >= 0 && currentTabIdx < parsed.availableTabs.length - 1
      ? parsed.availableTabs[currentTabIdx + 1]
      : null;
  const nextTabMeta = nextTabId
    ? STUDY_TABS.find((t) => t.id === nextTabId)
    : null;
  const nextTabTheme = nextTabId ? TIER_THEME[nextTabId] : null;

  const sideContentListInner = (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-border pb-2.5">
        <span className="flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
          <List className="h-3.5 w-3.5 text-primary" />
          <span>Contents</span>
        </span>
        <span className="font-mono text-[10px] text-muted-foreground">
          ~{parsed.totalMinutes}m
        </span>
      </div>

      <nav
        aria-label="Article headings"
        className="max-h-[calc(100vh-260px)] overflow-y-auto space-y-3 pr-1 text-xs"
      >
        {groupedToc.map(({ tier, items }) => {
          const style = TIER_THEME[tier.id];
          const isCurrentTier =
            activeTab === "all" || activeTab === tier.id;
          return (
            <div key={tier.id} className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMobileTocOpen(false);
                  setActiveTab(tier.id);
                }}
                className="flex w-full items-center justify-between px-1.5 py-0.5 text-left cursor-pointer"
              >
                <span className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider ${style.text}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                  {tier.shortLabel}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {parsed.tierMinutes[tier.id] || tier.defaultMinutes}m
                </span>
              </button>

              <div className="space-y-0.5">
                {items.map((item) => {
                  const isActive = activeSectionId === item.id;
                  return (
                    <button
                      key={`${item.id}-${item.level}`}
                      type="button"
                      onClick={() => scrollToElement(item.id, item.tab)}
                      className={`block w-full text-left truncate transition-colors py-1 cursor-pointer border-l-2 ${
                        item.level === 3 ? "pl-3.5 text-[11px]" : "pl-2 font-medium"
                      } ${
                        isActive
                          ? `${style.text} ${style.borderLeft} font-semibold`
                          : isCurrentTier
                          ? "text-foreground/80 hover:text-foreground border-l-transparent"
                          : "text-muted-foreground/60 hover:text-foreground border-l-transparent"
                      }`}
                    >
                      {item.title}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {!isFocusMode && tocQuickJumps.length > 0 && (
        <div className="border-t border-border pt-3 space-y-1.5 font-mono text-[11px]">
          {tocQuickJumps.map((jump) => {
            const colorClass =
              jump.tone === "emerald"
                ? "text-emerald-500"
                : jump.tone === "amber"
                ? "text-amber-500"
                : "text-primary";
            const badgeBg =
              jump.tone === "emerald"
                ? "bg-emerald-500/15 text-emerald-500"
                : jump.tone === "amber"
                ? "bg-amber-500/15 text-amber-500"
                : "bg-primary/15 text-primary";
            return (
              <button
                key={jump.id}
                type="button"
                onClick={() => scrollToElement(jump.id)}
                className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <span>{jump.label}</span>
                  {jump.badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${badgeBg}`}
                    >
                      {jump.badge}
                    </span>
                  )}
                  {jump.dot && (
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  )}
                </span>
                <ChevronRight className={`h-3 w-3 ${colorClass}`} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const mainColumn = (
    <div
      className={`space-y-5 min-w-0 ${
        isFocusMode ? "reader-focus-column mx-auto w-full" : ""
      }`}
    >
      <ActiveRecallProvider>
        <div className="space-y-4">
          {/* Proportional Reading Path Bar */}
          <ReadingPathBar
            availableTabs={parsed.availableTabs}
            tierMinutes={parsed.tierMinutes}
            totalMinutes={parsed.totalMinutes}
            activeTab={activeTab}
            onSelectTab={(tab) => setActiveTab(tab)}
            listenConfig={{
              id: `${sourceId || articleTitle || "article"}:${activeTab}`,
              title: articleTitle || sourceTitle || "Study Topic",
              subtitle:
                activeTab === "all"
                  ? "Full View"
                  : STUDY_TABS.find((t) => t.id === activeTab)?.label || "Study Tier",
              getText: () =>
                buildArticleSpeechText(
                  articleTitle || sourceTitle || "",
                  content,
                  activeTab
                ),
            }}
          />

          {/* Compact Mobile Quick Headings Trigger right above content */}
          {showToc && tocItems.length > 0 && (
            <div className="lg:hidden flex items-center justify-between rounded-xl border border-border bg-card px-3.5 py-2 shadow-sm">
              <button
                type="button"
                onClick={() => setMobileTocOpen(true)}
                className="flex w-full items-center justify-between text-xs font-mono font-semibold text-foreground cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <List className="h-4 w-4 text-primary" />
                  <span>Headings &amp; Contents ({tocItems.length})</span>
                </span>
                <span className="text-muted-foreground">Jump ▾</span>
              </button>
            </div>
          )}

          <HighlightableArticle
            sourceType={sourceType}
            sourceId={sourceId}
            sourceTitle={sourceTitle}
            href={href}
            refreshKey={activeTab}
          >
            <article className="reader-article space-y-6">
              {/* Welcome Summary Card */}
              {showIntro && (
                <section
                  className={
                    isFocusMode
                      ? "rounded-2xl border border-border/75 bg-card px-5 py-6 sm:px-9 sm:py-8 shadow-sm [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
                      : "rounded-2xl border border-border bg-card p-5 sm:p-6 md:p-7 shadow-sm [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
                  }
                >
                  {renderMarkdown(parsed.introMarkdown)}
                </section>
              )}

              {/* Section Cards / Clean Focus Sections */}
              {visibleSections.length > 0 ? (
                visibleSections.map((section) => {
                  const blocks = parseSectionBlocks(section);
                  const tierStyle = TIER_THEME[section.tab];
                  const tierMeta = STUDY_TABS.find((t) => t.id === section.tab);

                  return (
                    <section
                      key={section.id}
                      className={
                        isFocusMode
                          ? `rounded-2xl border border-border/75 bg-card px-5 py-6 sm:px-9 sm:py-8 shadow-sm ${tierStyle.cardAccentBorder}`
                          : `rounded-2xl border border-border bg-card p-5 sm:p-7 md:p-8 shadow-sm ${tierStyle.cardAccentBorder}`
                      }
                    >
                      <div className="mb-4 border-b border-border pb-3 flex flex-wrap items-center justify-between gap-2">
                        <h2
                          id={section.id}
                          className="reader-h2 reader-heading font-bold tracking-tight text-foreground scroll-mt-24"
                        >
                          {section.title}
                        </h2>
                        <div className="flex flex-wrap items-center gap-2">
                          <KokoroListenButton
                            compact
                            id={`${sourceId || "article"}:sec:${section.id}`}
                            title={section.title}
                            subtitle={articleTitle || sourceTitle}
                            getText={() => `${section.title}.\n\n${section.markdown}`}
                            label="Listen"
                          />
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-mono text-[11px] font-semibold ${tierStyle.badge}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${tierStyle.dot}`} />
                            <span>{tierMeta?.shortLabel}</span>
                            {tierMeta?.optional && <span>· Optional</span>}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                        {blocks.map((block, bIdx) => {
                          if (block.type === "socratic") {
                            return (
                              <SocraticLadderBlock
                                key={bIdx}
                                id={block.id}
                                heading={block.heading}
                                steps={block.steps}
                                tier={section.tab}
                                renderMarkdown={renderMarkdown}
                              />
                            );
                          }
                          if (block.type === "layers") {
                            return (
                              <ExplainInLayersBlock
                                key={bIdx}
                                id={block.id}
                                heading={block.heading}
                                layers={block.layers}
                                tier={section.tab}
                                renderMarkdown={renderMarkdown}
                              />
                            );
                          }
                          if (block.type === "recap") {
                            return (
                              <RecapBlock
                                key={bIdx}
                                id={block.id}
                                heading={block.heading}
                                items={block.items}
                                tier={section.tab}
                                renderMarkdown={renderMarkdown}
                              />
                            );
                          }
                          if (block.type === "jargon-table") {
                            return (
                              <JargonTableBlock
                                key={bIdx}
                                id={block.id}
                                heading={block.heading}
                                headers={block.headers}
                                rows={block.rows}
                                tier={section.tab}
                              />
                            );
                          }
                          if (block.type === "inline-quiz") {
                            return (
                              <InlineFastTrackQuiz
                                key={bIdx}
                                id={block.id}
                                heading={block.heading}
                                questions={resolveInlineQuizzes(block.count)}
                                tier={section.tab}
                              />
                            );
                          }
                          if (block.type === "calculator") {
                            return (
                              <div key={bIdx} id={block.id} className="scroll-mt-24">
                                <ArticleCalculatorBlock
                                  calculatorId={block.calculatorId}
                                  heading={block.heading}
                                />
                              </div>
                            );
                          }
                          if (block.type === "timeline") {
                            return (
                              <TimestampedTimelineBlock
                                key={bIdx}
                                id={block.id}
                                heading={block.heading}
                                events={block.events}
                                takeawayMarkdown={block.takeawayMarkdown}
                                tier={section.tab}
                                renderMarkdown={renderMarkdown}
                              />
                            );
                          }
                          if (block.type === "interview-qa-group") {
                            return (
                              <InterviewQAGroup
                                key={bIdx}
                                items={block.items}
                                tier={section.tab}
                                renderMarkdown={renderMarkdown}
                              />
                            );
                          }
                          if (block.type === "rapid-fire") {
                            return (
                              <RapidFireBlock
                                key={bIdx}
                                id={block.id}
                                heading={block.heading}
                                items={block.items}
                                tier={section.tab}
                                renderMarkdown={renderMarkdown}
                              />
                            );
                          }
                          return (
                            <div
                              key={bIdx}
                              className="[&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
                            >
                              {renderMarkdown(block.markdown)}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })
              ) : (
                !showIntro && (
                  <section
                    className={
                      isFocusMode
                        ? "rounded-2xl border border-border/75 bg-card px-5 py-6 sm:px-9 sm:py-8 shadow-sm"
                        : "rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm"
                    }
                  >
                    {renderMarkdown(content)}
                  </section>
                )
              )}

              {/* Guided Next-Tier Stepper */}
              {nextTabMeta && nextTabTheme && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-muted/25 px-4 py-3">
                  <span className="text-xs text-muted-foreground">
                    Finished this tier? Continue to{" "}
                    <strong className="text-foreground">
                      {nextTabMeta.label}
                      {nextTabMeta.optional ? " (Optional)" : ""}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab(nextTabMeta.id);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${nextTabTheme.activePill}`}
                  >
                    <span>Next: {nextTabMeta.shortLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </article>
          </HighlightableArticle>
        </div>
      </ActiveRecallProvider>

      {footerContent}
    </div>
  );

  return (
    <>
      {!showToc ? (
        mainColumn
      ) : isFocusMode ? (
        /* Focus Mode: Clean left headings outline + centered uncluttered prose */
        <div className="mx-auto flex max-w-6xl items-start gap-10">
          <aside className="hidden lg:block w-60 shrink-0 sticky top-20 py-2">
            {sideContentListInner}
          </aside>
          <div className="min-w-0 flex-1">{mainColumn}</div>
        </div>
      ) : (
        /* Standard Mode: Left Side Content List + Main Reader Column */
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <aside className="hidden lg:block lg:col-span-3">
            <div className="sticky top-20 rounded-2xl border border-border bg-card p-4 shadow-sm">
              {sideContentListInner}
            </div>
          </aside>
          <div className="lg:col-span-9 min-w-0">{mainColumn}</div>
        </div>
      )}

      {/* Floating Mobile Headings Trigger (< lg) */}
      {showToc && tocItems.length > 0 && (
        <button
          type="button"
          onClick={() => setMobileTocOpen(true)}
          className={`fixed right-4 z-30 inline-flex items-center gap-1.5 rounded-full border border-border bg-card/95 px-3.5 py-2 font-mono text-xs font-semibold text-foreground shadow-lg backdrop-blur-md lg:hidden cursor-pointer ${
            isFocusMode ? "bottom-5" : "bottom-[4.75rem]"
          }`}
          aria-label="Open headings list"
        >
          <List className="h-3.5 w-3.5 text-primary" />
          <span>Headings</span>
        </button>
      )}

      {/* Auto-Resume Scroll Position Toast */}
      {resumeToastPct !== null && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 rounded-full border border-border bg-popover/95 px-3.5 py-2 text-xs shadow-xl backdrop-blur-md">
          <span className="font-mono font-medium text-foreground">
            Resumed at {resumeToastPct}%
          </span>
          <button
            type="button"
            onClick={() => {
              setResumeToastPct(null);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2 py-0.5 font-mono text-[11px] font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Start from top</span>
          </button>
          <button
            type="button"
            onClick={() => setResumeToastPct(null)}
            className="rounded-full p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
            aria-label="Dismiss resume notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Mobile Headings Drawer / Bottom Sheet */}
      {mobileTocOpen && (
        <div className="fixed inset-0 z-50 flex items-end lg:hidden">
          <div
            className="fixed inset-0 bg-background/75 backdrop-blur-sm"
            onClick={() => setMobileTocOpen(false)}
          />
          <div className="relative z-10 w-full max-h-[75vh] overflow-y-auto rounded-t-3xl border-t border-border bg-card p-5 pb-8 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <span className="font-mono text-xs font-bold text-foreground">
                Side Content List · ~{parsed.totalMinutes} min total
              </span>
              <button
                type="button"
                onClick={() => setMobileTocOpen(false)}
                className="rounded-lg p-1 text-muted-foreground hover:text-foreground"
                aria-label="Close headings"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {sideContentListInner}
          </div>
        </div>
      )}
    </>
  );
}
