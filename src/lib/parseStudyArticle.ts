export type StudyTabId = "fast-track" | "deep-dive" | "interview" | "all";

export type CoreStudyTabId = Exclude<StudyTabId, "all">;

export type TierColorKey = "blue" | "teal" | "purple";

export interface StudyTabMeta {
  id: CoreStudyTabId;
  label: string;
  shortLabel: string;
  description: string;
  optional: boolean;
  defaultMinutes: number;
  color: TierColorKey;
}

export const STUDY_TABS: StudyTabMeta[] = [
  {
    id: "fast-track",
    label: "Fast Track",
    shortLabel: "Fast Track",
    description:
      "Plain-English explanation, 3-point recap, 2-question check, diagram, jargon table & rapid fire",
    optional: false,
    defaultMinutes: 10,
    color: "blue",
  },
  {
    id: "deep-dive",
    label: "Deep Dive",
    shortLabel: "Deep Dive",
    description:
      "Numbers behind each step, live calculator, trade-off table, failure stories & runnable code",
    optional: true,
    defaultMinutes: 18,
    color: "teal",
  },
  {
    id: "interview",
    label: "Interview Mode",
    shortLabel: "Interview",
    description:
      "Why interviewers care, real-world project tie-ins & spoken Q&A practice drills",
    optional: true,
    defaultMinutes: 7,
    color: "purple",
  },
];

export interface ArticleSubHeading {
  id: string;
  title: string;
}

export interface ArticleSection {
  id: string;
  title: string;
  markdown: string;
  tab: CoreStudyTabId;
  subHeadings: ArticleSubHeading[];
  minutes: number;
}

export interface ParsedArticle {
  introMarkdown: string;
  sections: ArticleSection[];
  availableTabs: CoreStudyTabId[];
  tierMinutes: Record<CoreStudyTabId, number>;
  totalMinutes: number;
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-");
}

function stripTrailingRule(md: string): string {
  return md.replace(/(?:\r?\n\s*---\s*)+$/g, "").trim();
}

function isFenceLine(line: string): boolean {
  return /^\s*(```|~~~)/.test(line);
}

function countReadableWords(md: string): number {
  const clean = md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_~>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

function estimateSectionMinutes(
  markdown: string,
  tab: CoreStudyTabId
): number {
  const words = countReadableWords(markdown);
  const fenceRegex = /```([a-z0-9_-]*)\r?\n[\s\S]*?```/gi;
  let codeBlocks = 0;
  let mermaidBlocks = 0;
  let calcBlocks = 0;
  let quizBlocks = 0;
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(markdown)) !== null) {
    const lang = (match[1] || "").toLowerCase();
    if (lang === "mermaid") mermaidBlocks++;
    else if (lang === "calculator") calcBlocks++;
    else if (lang === "quiz-check") quizBlocks++;
    else codeBlocks++;
  }
  const tableCount = (markdown.match(/^\|.+\|\s*\r?\n\|[\s:|-]+\|/gm) || []).length;

  // Fast Track reads quickly (~220 wpm); Deep Dive & Interview take slower analytical reading
  const wpm = tab === "deep-dive" ? 130 : tab === "interview" ? 160 : 220;
  const qaBonus =
    tab === "interview"
      ? (markdown.match(/^###\s+Q\d+\s*:/gm) || []).length * 0.75
      : 0;
  const rapidFireBonus = /###\s+60-Second\s+Rapid\s+Fire/i.test(markdown) ? 1.0 : 0;

  return Math.max(
    1,
    Math.round(
      words / wpm +
        codeBlocks * 3.0 +
        mermaidBlocks * 1.0 +
        calcBlocks * 3.0 +
        quizBlocks * 1.5 +
        tableCount * 1.0 +
        qaBonus +
        rapidFireBonus
    )
  );
}

function classifyHeading(
  rawHeading: string,
  index: number,
  total: number
): CoreStudyTabId {
  const h = rawHeading.toLowerCase();

  // Explicit 3-tier headings
  if (/\btier\s*1\b|fast[-\s]?track/.test(h)) {
    return "fast-track";
  }
  if (/\btier\s*2\b/.test(h)) {
    return "deep-dive";
  }
  if (/\btier\s*3\b/.test(h)) {
    return "interview";
  }

  // Legacy article fallback mapping into the 3 tiers
  if (
    /build\s*it\s*from\s*zero|first\s*principles|analogies|quick\s*summary|topics\s*to\s*cover|why\s*do\s*we\s*copy|jargon\s*translated|\bsection\s*[abcd]\b|\bpart\s*[12345]\b|capacity|visual|blueprint|architecture|diagram|comparison|trade[-\s]?off|decision|choose\s*your|topologies|synchronous|consistency|\bcap\b|pacelc|consistent\s*hashing|row[-\s]?oriented|b-tree|how\s*databases/.test(
      h
    )
  ) {
    return "fast-track";
  }

  if (
    /interview\s*(question|mode|prep|drill|probe|answer)|common\s*interview|rapid\s*fire|quick\s*recall|canonical\s*problems|deliverable|socratic\s*study\s*prompt|\bsection\s*[fg]\b|\bpart\s*8\b/.test(
      h
    )
  ) {
    return "interview";
  }

  if (
    /deep[-\s]?dive|failure|production\s*ai|resume|\bcode\b|\bmechanics\b|\bsection\s*e\b|\bpart\s*[67]\b/.test(
      h
    )
  ) {
    return "deep-dive";
  }

  if (index < Math.ceil(total / 2)) return "fast-track";
  return "deep-dive";
}

function extractSubHeadings(markdown: string): ArticleSubHeading[] {
  const lines = markdown.split(/\r?\n/);
  const result: ArticleSubHeading[] = [];
  let inFence = false;

  for (const line of lines) {
    if (isFenceLine(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = line.match(/^###\s+(.+)$/);
    if (match) {
      const title = match[1].trim();
      result.push({ id: slugifyHeading(title), title });
    }
  }

  return result;
}

export function parseStudyArticle(content: string): ParsedArticle {
  const lines = content.split(/\r?\n/);
  let startIdx = 0;

  // Skip leading H1 (page header renders title)
  while (startIdx < lines.length && lines[startIdx].trim() === "") {
    startIdx++;
  }
  if (startIdx < lines.length && /^#\s+/.test(lines[startIdx])) {
    startIdx++;
  }

  const introLines: string[] = [];
  const rawSections: Array<{ title: string; lines: string[] }> = [];
  let currentSection: { title: string; lines: string[] } | null = null;
  let inFence = false;

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i];
    if (isFenceLine(line)) {
      inFence = !inFence;
    }

    if (!inFence) {
      const h2Match = line.match(/^##\s+(.+)$/);
      if (h2Match) {
        if (currentSection) {
          rawSections.push(currentSection);
        }
        currentSection = { title: h2Match[1].trim(), lines: [] };
        continue;
      }
    }

    if (currentSection) {
      currentSection.lines.push(line);
    } else {
      introLines.push(line);
    }
  }

  if (currentSection) {
    rawSections.push(currentSection);
  }

  const introMarkdown = stripTrailingRule(introLines.join("\n"));

  const sections: ArticleSection[] = rawSections.map((sec, idx) => {
    const markdown = stripTrailingRule(sec.lines.join("\n"));
    const tab = classifyHeading(sec.title, idx, rawSections.length);
    return {
      id: slugifyHeading(sec.title),
      title: sec.title,
      markdown,
      tab,
      subHeadings: extractSubHeadings(markdown),
      minutes: estimateSectionMinutes(markdown, tab),
    };
  });

  const presentTabs = new Set(sections.map((s) => s.tab));
  const availableTabs = STUDY_TABS.map((t) => t.id).filter((id) =>
    presentTabs.has(id)
  );

  const tierMinutes: Record<CoreStudyTabId, number> = {
    "fast-track": 0,
    "deep-dive": 0,
    interview: 0,
  };
  sections.forEach((sec) => {
    tierMinutes[sec.tab] += sec.minutes;
  });
  if (introMarkdown && tierMinutes["fast-track"] > 0) {
    tierMinutes["fast-track"] += Math.round(countReadableWords(introMarkdown) / 220);
  }

  const totalMinutes =
    tierMinutes["fast-track"] +
    tierMinutes["deep-dive"] +
    tierMinutes.interview;

  return {
    introMarkdown,
    sections,
    availableTabs,
    tierMinutes,
    totalMinutes,
  };
}

// --- Sub-block parsing for interactive micro-UI ---

export interface SocraticStep {
  question: string;
  answerMarkdown: string;
}

export interface ExplainLayer {
  label: string;
  shortLabel: string;
  bodyMarkdown: string;
}

export interface TimelineEvent {
  time: string;
  bodyMarkdown: string;
}

export interface InterviewQAItem {
  id: string;
  title: string;
  bodyMarkdown: string;
}

export interface RapidFireItem {
  prompt: string;
  answer: string;
}

export type SectionBlock =
  | { type: "markdown"; markdown: string }
  | {
      type: "socratic";
      id: string;
      heading: string;
      steps: SocraticStep[];
    }
  | {
      type: "layers";
      id: string;
      heading: string;
      layers: ExplainLayer[];
    }
  | {
      type: "timeline";
      id: string;
      heading: string;
      events: TimelineEvent[];
      takeawayMarkdown?: string;
    }
  | {
      type: "recap";
      id: string;
      heading: string;
      items: string[];
    }
  | {
      type: "jargon-table";
      id: string;
      heading: string;
      headers: string[];
      rows: string[][];
    }
  | {
      type: "inline-quiz";
      id: string;
      heading: string;
      count: number;
    }
  | {
      type: "calculator";
      id: string;
      heading: string;
      calculatorId: string;
    }
  | {
      type: "interview-qa-group";
      items: InterviewQAItem[];
    }
  | {
      type: "rapid-fire";
      id: string;
      heading: string;
      items: RapidFireItem[];
    };

function splitByH3(markdown: string): Array<{
  heading: string | null;
  body: string;
}> {
  const lines = markdown.split(/\r?\n/);
  const parts: Array<{ heading: string | null; lines: string[] }> = [];
  let current: { heading: string | null; lines: string[] } = {
    heading: null,
    lines: [],
  };
  let inFence = false;

  for (const line of lines) {
    if (isFenceLine(line)) {
      inFence = !inFence;
    }
    if (!inFence) {
      const m = line.match(/^###\s+(.+)$/);
      if (m) {
        if (current.heading !== null || current.lines.join("\n").trim() !== "") {
          parts.push(current);
        }
        current = { heading: m[1].trim(), lines: [] };
        continue;
      }
    }
    current.lines.push(line);
  }
  if (current.heading !== null || current.lines.join("\n").trim() !== "") {
    parts.push(current);
  }

  return parts.map((p) => ({
    heading: p.heading,
    body: p.lines.join("\n").trim(),
  }));
}

function tryParseSocraticLadder(
  heading: string,
  body: string
): SocraticStep[] | null {
  if (!/socratic\s*ladder/i.test(heading)) return null;

  const lines = body.split(/\r?\n/);
  const steps: SocraticStep[] = [];
  let currentQ: string | null = null;
  let answerLines: string[] = [];

  for (const line of lines) {
    const qMatch = line.match(/^\*\*🤔\s*(.+?)\*\*\s*$/);
    if (qMatch) {
      if (currentQ) {
        steps.push({
          question: currentQ,
          answerMarkdown: answerLines.join("\n").trim(),
        });
      }
      currentQ = qMatch[1].trim();
      answerLines = [];
    } else if (currentQ) {
      answerLines.push(line);
    }
  }

  if (currentQ) {
    steps.push({
      question: currentQ,
      answerMarkdown: answerLines.join("\n").trim(),
    });
  }

  return steps.length >= 2 ? steps : null;
}

function shortenLayerLabel(label: string): string {
  const lower = label.toLowerCase();
  if (lower.includes("12-year")) return "12-Year-Old";
  if (lower.includes("non-backend") || lower.includes("non-tech"))
    return "Non-Backend";
  if (lower.includes("engineer")) return "Engineer";
  return label.replace(/\s*\([^)]*\)/g, "").trim() || label;
}

function tryParseExplainInLayers(
  heading: string,
  body: string
): ExplainLayer[] | null {
  if (!/explain\s*it\s*in\s*layers/i.test(heading)) return null;

  const lines = body.split(/\r?\n/);
  const layers: ExplainLayer[] = [];
  let current: { label: string; lines: string[] } | null = null;

  for (const line of lines) {
    const m = line.match(/^-\s+\*\*([^*:]+):?\*\*:?\s*(.*)$/);
    if (m) {
      if (current) {
        layers.push({
          label: current.label,
          shortLabel: shortenLayerLabel(current.label),
          bodyMarkdown: current.lines.join("\n").trim(),
        });
      }
      const cleanLabel = m[1].replace(/:$/, "").trim();
      current = {
        label: cleanLabel,
        lines: m[2] ? [m[2].trim()] : [],
      };
    } else if (current && line.trim()) {
      current.lines.push(line.trim());
    }
  }

  if (current) {
    layers.push({
      label: current.label,
      shortLabel: shortenLayerLabel(current.label),
      bodyMarkdown: current.lines.join("\n").trim(),
    });
  }

  return layers.length >= 2 ? layers : null;
}

function tryParseTimestampedStory(
  heading: string,
  body: string
): { events: TimelineEvent[]; takeawayMarkdown?: string } | null {
  if (!/timestamped|alice\s*&\s*bob/i.test(heading)) return null;

  const lines = body.split(/\r?\n/);
  const events: TimelineEvent[] = [];
  const trailingLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const timeMatch = line.match(/^-\s+`([^`]+)`\s*[—–-]\s*(.+)$/);
    if (timeMatch) {
      events.push({
        time: timeMatch[1].trim(),
        bodyMarkdown: timeMatch[2].trim(),
      });
    } else if (events.length > 0) {
      trailingLines.push(line);
    } else {
      return null;
    }
  }

  if (events.length < 2) return null;

  return {
    events,
    takeawayMarkdown: trailingLines.length
      ? trailingLines.join("\n").trim()
      : undefined,
  };
}

function tryParseRecap(heading: string, body: string): string[] | null {
  if (!/3-point\s*recap|\brecap\b/i.test(heading)) return null;
  const items: string[] = [];
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(/^(?:-|\d+\.)\s+(.+)$/);
    if (m) {
      items.push(m[1].trim());
    }
  }
  return items.length >= 2 ? items : null;
}

function tryParseJargonTable(
  heading: string,
  body: string
): { headers: string[]; rows: string[][] } | null {
  if (!/jargon\s*table/i.test(heading)) return null;
  const lines = body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith("|"));
  if (lines.length < 3) return null;

  const splitRow = (row: string) =>
    row
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());

  const headers = splitRow(lines[0]);
  const rows = lines.slice(2).map(splitRow);
  return rows.length >= 1 ? { headers, rows } : null;
}

function tryParseInlineQuiz(
  heading: string,
  body: string
): { count: number } | null {
  const m = body.match(/```quiz-check\r?\n([\s\S]*?)```/);
  if (!m && !/quick\s*check/i.test(heading)) return null;
  if (!m) return { count: 2 };
  const countMatch = m[1].match(/count\s*:\s*(\d+)/i);
  return { count: countMatch ? Number(countMatch[1]) : 2 };
}

function tryParseCalculator(
  heading: string,
  body: string
): { calculatorId: string } | null {
  const m = body.match(/```calculator\r?\n([\s\S]*?)```/);
  if (!m) return null;
  const raw = m[1].trim();
  const idMatch = raw.match(/id\s*:\s*([a-z0-9_-]+)/i);
  const calculatorId = idMatch ? idMatch[1] : raw.split(/\s+/)[0];
  if (!calculatorId) return null;
  return { calculatorId };
}

function tryParseRapidFire(
  heading: string,
  body: string
): RapidFireItem[] | null {
  if (!/rapid\s*fire/i.test(heading)) return null;

  const lines = body.split(/\r?\n/);
  const items: RapidFireItem[] = [];
  let currentPrompt: string | null = null;
  let answerLines: string[] = [];

  for (const line of lines) {
    const qLine = line.match(/^-\s+\*\*Q:\s*(.+?)\*\*\s*(.*)$/i);
    if (qLine) {
      if (currentPrompt) {
        items.push({
          prompt: currentPrompt,
          answer: answerLines.join(" ").trim(),
        });
      }
      currentPrompt = qLine[1].trim();
      answerLines = qLine[2]?.trim() ? [qLine[2].trim()] : [];
      continue;
    }

    const aLine = line.match(/^\s*-\s+\*\*A:\*\*\s*(.+)$/i);
    if (aLine && currentPrompt) {
      answerLines.push(aLine[1].trim());
      continue;
    }

    const singleBullet = line.match(/^-\s+(.+)$/);
    if (singleBullet && !currentPrompt) {
      const raw = singleBullet[1].trim();
      const splitDash = raw.split(/\s+[—–]\s+/);
      if (splitDash.length >= 2) {
        items.push({
          prompt: splitDash[0].replace(/\*\*/g, "").trim(),
          answer: splitDash.slice(1).join(" — ").trim(),
        });
      }
    } else if (currentPrompt && line.trim()) {
      answerLines.push(line.trim());
    }
  }

  if (currentPrompt) {
    items.push({
      prompt: currentPrompt,
      answer: answerLines.join(" ").trim(),
    });
  }

  return items.length >= 2 ? items : null;
}

function isInterviewQuestionHeading(heading: string): boolean {
  return /^(Q\d+|Question\s*\d+)\s*[:.—–-]/i.test(heading);
}

export function parseSectionBlocks(section: ArticleSection): SectionBlock[] {
  const parts = splitByH3(section.markdown);
  const blocks: SectionBlock[] = [];
  let pendingQAItems: InterviewQAItem[] = [];

  const flushQAItems = () => {
    if (pendingQAItems.length > 0) {
      blocks.push({
        type: "interview-qa-group",
        items: pendingQAItems,
      });
      pendingQAItems = [];
    }
  };

  for (const part of parts) {
    if (!part.heading) {
      flushQAItems();
      if (part.body) {
        blocks.push({ type: "markdown", markdown: part.body });
      }
      continue;
    }

    const socratic = tryParseSocraticLadder(part.heading, part.body);
    if (socratic) {
      flushQAItems();
      blocks.push({
        type: "socratic",
        id: slugifyHeading(part.heading),
        heading: part.heading,
        steps: socratic,
      });
      continue;
    }

    const layers = tryParseExplainInLayers(part.heading, part.body);
    if (layers) {
      flushQAItems();
      blocks.push({
        type: "layers",
        id: slugifyHeading(part.heading),
        heading: part.heading,
        layers,
      });
      continue;
    }

    const timeline = tryParseTimestampedStory(part.heading, part.body);
    if (timeline) {
      flushQAItems();
      blocks.push({
        type: "timeline",
        id: slugifyHeading(part.heading),
        heading: part.heading,
        events: timeline.events,
        takeawayMarkdown: timeline.takeawayMarkdown,
      });
      continue;
    }

    const recap = tryParseRecap(part.heading, part.body);
    if (recap) {
      flushQAItems();
      blocks.push({
        type: "recap",
        id: slugifyHeading(part.heading),
        heading: part.heading,
        items: recap,
      });
      continue;
    }

    const jargon = tryParseJargonTable(part.heading, part.body);
    if (jargon) {
      flushQAItems();
      blocks.push({
        type: "jargon-table",
        id: slugifyHeading(part.heading),
        heading: part.heading,
        headers: jargon.headers,
        rows: jargon.rows,
      });
      continue;
    }

    const inlineQuiz = tryParseInlineQuiz(part.heading, part.body);
    if (inlineQuiz) {
      flushQAItems();
      blocks.push({
        type: "inline-quiz",
        id: slugifyHeading(part.heading),
        heading: part.heading,
        count: inlineQuiz.count,
      });
      continue;
    }

    const calc = tryParseCalculator(part.heading, part.body);
    if (calc) {
      flushQAItems();
      blocks.push({
        type: "calculator",
        id: slugifyHeading(part.heading),
        heading: part.heading,
        calculatorId: calc.calculatorId,
      });
      continue;
    }

    const rapidFire = tryParseRapidFire(part.heading, part.body);
    if (rapidFire) {
      flushQAItems();
      blocks.push({
        type: "rapid-fire",
        id: slugifyHeading(part.heading),
        heading: part.heading,
        items: rapidFire,
      });
      continue;
    }

    if (
      section.tab === "interview" &&
      isInterviewQuestionHeading(part.heading) &&
      part.body
    ) {
      pendingQAItems.push({
        id: slugifyHeading(part.heading),
        title: part.heading,
        bodyMarkdown: part.body,
      });
      continue;
    }

    flushQAItems();
    const md = `### ${part.heading}\n\n${part.body}`.trim();
    blocks.push({ type: "markdown", markdown: md });
  }

  flushQAItems();
  return blocks;
}
