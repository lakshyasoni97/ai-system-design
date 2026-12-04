export interface TopicExportInput {
  title: string;
  moduleTitle: string;
  itemLabel: string;
  tieIn?: string;
  markdown: string;
}

export interface ProblemExportInput {
  title: string;
  difficulty: string;
  tier?: string;
  week?: number;
  prompt: string;
  clarifying?: string[];
  estimation?: string[];
  architecture?: string[];
  mermaid?: string;
  deepDives?: Array<{ q: string; a: string }>;
  tradeoffs?: string[];
  failureModes?: string[];
  resumeTie?: string;
  relatedSessions?: string[];
  followUps?: string[];
}

export interface ProjectExportInput {
  tag?: string;
  company: string;
  title: string;
  subtitle: string;
  elevatorPitch: string;
  impactMetrics?: Array<{ label: string; value: string; delta: string }>;
  techStack?: string[];
  currentArchitectureMermaid?: string;
  scale100xArchitectureMermaid?: string;
  hardNumbers?: {
    qps: string;
    dailyVolume: string;
    latency: string;
    costPer1k: string;
    evalMetrics: string;
  };
  hostileQuestions?: Array<{ question: string; answer: string }>;
}

const moduleExportCache = new Map<string, string>();
const moduleExportInflight = new Map<string, Promise<string>>();

function getBasePath(): string {
  return process.env.NODE_ENV === "production" ? "/ai-system-design" : "";
}

/**
 * Removes interactive-only markdown fences (quiz-check, calculator) and empty
 * subsections that exist solely to host them, while keeping all study prose,
 * tables, diagrams, code snippets, and Q&As intact for NotebookLM.
 */
export function cleanArticleForNotebookLm(markdown: string): string {
  let text = markdown.replace(/\r\n/g, "\n");
  text = text.replace(
    /(?:^|\n)###[^\n]*\n+```(?:quiz-check|calculator)[^\n]*\n[\s\S]*?```\s*(?=\n#{1,6}\s|\n---|\s*$)/gi,
    "\n"
  );
  text = text.replace(
    /(?:^|\n)```(?:quiz-check|calculator)[^\n]*\n[\s\S]*?```\s*(?=\n|$)/gi,
    "\n"
  );
  return text.replace(/\n{3,}/g, "\n\n").trim();
}

function splitLeadingH1(cleanedMarkdown: string): {
  heading: string | null;
  body: string;
} {
  const match = cleanedMarkdown.match(/^#\s+([^\n]+)\n*([\s\S]*)$/);
  if (match) {
    return {
      heading: match[1].trim(),
      body: match[2].trim(),
    };
  }
  return {
    heading: null,
    body: cleanedMarkdown.trim(),
  };
}

export function formatTopicForNotebookLm({
  title,
  moduleTitle,
  itemLabel,
  tieIn,
  markdown,
}: TopicExportInput): string {
  const cleaned = cleanArticleForNotebookLm(markdown);
  const { heading, body } = splitLeadingH1(cleaned);
  const resolvedTitle = heading || title;

  const lines = [
    `# ${resolvedTitle}`,
    "",
    `> Source: AI System Design Study Portal | ${moduleTitle} | ${itemLabel}`,
  ];
  if (tieIn && tieIn.trim()) {
    lines.push(`> Tie-In: ${tieIn.trim()}`);
  }
  if (body) {
    lines.push("", body);
  }
  return lines.join("\n").trim() + "\n";
}

export function formatProblemForNotebookLm(problem: ProblemExportInput): string {
  const lines: string[] = [
    `# ${problem.title}`,
    "",
    `> Source: AI System Design Study Portal | Case Study (${problem.difficulty}${
      problem.tier ? ` · ${problem.tier}` : ""
    }${problem.week ? ` · Week ${problem.week}` : ""})`,
    "",
    "## Interview Prompt",
    "",
    problem.prompt,
  ];

  if (problem.resumeTie?.trim()) {
    lines.push("", "## Resume Bridge", "", problem.resumeTie.trim());
  }

  if (problem.clarifying && problem.clarifying.length > 0) {
    lines.push("", "## 1. Clarifying Questions to Ask", "");
    problem.clarifying.forEach((item) => lines.push(`- ${item}`));
  }

  if (problem.estimation && problem.estimation.length > 0) {
    lines.push("", "## 2. Back-of-the-Envelope Estimation", "");
    problem.estimation.forEach((item) => lines.push(`- ${item}`));
  }

  if (problem.architecture && problem.architecture.length > 0) {
    lines.push("", "## 3. Reference Architecture", "");
    problem.architecture.forEach((item, idx) => lines.push(`${idx + 1}. ${item}`));
  }

  if (problem.mermaid?.trim()) {
    lines.push(
      "",
      "## Architecture Blueprint (Mermaid)",
      "",
      "```mermaid",
      problem.mermaid.trim(),
      "```"
    );
  }

  if (problem.deepDives && problem.deepDives.length > 0) {
    lines.push("", "## 4. Hostile Interviewer Deep Dives", "");
    problem.deepDives.forEach((qa, idx) => {
      lines.push(`### Q${idx + 1}: ${qa.q}`, "", qa.a, "");
    });
  }

  if (problem.tradeoffs && problem.tradeoffs.length > 0) {
    lines.push("## 5. Key Trade-Offs", "");
    problem.tradeoffs.forEach((item) => lines.push(`- ${item}`));
  }

  if (problem.failureModes && problem.failureModes.length > 0) {
    lines.push("", "## 6. Failure Modes", "");
    problem.failureModes.forEach((item) => lines.push(`- ${item}`));
  }

  if (problem.followUps && problem.followUps.length > 0) {
    lines.push("", "## Follow-Up Extensions", "");
    problem.followUps.forEach((item) => lines.push(`- ${item}`));
  }

  if (problem.relatedSessions && problem.relatedSessions.length > 0) {
    lines.push(
      "",
      `Related Curriculum Sessions: ${problem.relatedSessions.join(", ")}`
    );
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export function formatProjectForNotebookLm(project: ProjectExportInput): string {
  const lines: string[] = [
    `# ${project.company}: ${project.title}`,
    "",
    `> Source: AI System Design Study Portal | 100x Scale Resume Defense`,
    `> Stack Summary: ${project.subtitle}`,
    "",
    "## 30-Second Elevator Pitch",
    "",
    project.elevatorPitch,
  ];

  if (project.impactMetrics && project.impactMetrics.length > 0) {
    lines.push("", "## Verified Impact Metrics", "");
    project.impactMetrics.forEach((m) =>
      lines.push(`- **${m.label}:** ${m.value} (${m.delta})`)
    );
  }

  if (project.techStack && project.techStack.length > 0) {
    lines.push("", "## Tech Stack", "", project.techStack.join(", "));
  }

  if (project.hardNumbers) {
    lines.push(
      "",
      "## Hard Numbers Cheat Sheet",
      "",
      `- **QPS Target:** ${project.hardNumbers.qps}`,
      `- **Daily Volume:** ${project.hardNumbers.dailyVolume}`,
      `- **Latency:** ${project.hardNumbers.latency}`,
      `- **Unit Economics:** ${project.hardNumbers.costPer1k}`,
      `- **Eval Metrics:** ${project.hardNumbers.evalMetrics}`
    );
  }

  if (project.currentArchitectureMermaid?.trim()) {
    lines.push(
      "",
      "## Deployed Production Architecture (Mermaid)",
      "",
      "```mermaid",
      project.currentArchitectureMermaid.trim(),
      "```"
    );
  }

  if (project.scale100xArchitectureMermaid?.trim()) {
    lines.push(
      "",
      "## 100x Scale Defense Architecture (Mermaid)",
      "",
      "```mermaid",
      project.scale100xArchitectureMermaid.trim(),
      "```"
    );
  }

  if (project.hostileQuestions && project.hostileQuestions.length > 0) {
    lines.push("", "## Hostile Interviewer Questions & Answers", "");
    project.hostileQuestions.forEach((hq, idx) => {
      lines.push(`### Q${idx + 1}: ${hq.question}`, "", hq.answer, "");
    });
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export function countExportWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function legacyCopyText(text: string): boolean {
  if (typeof document === "undefined") return false;
  const previousFocus = document.activeElement as HTMLElement | null;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText =
    "position:fixed;inset-block-start:0;inset-inline-start:0;opacity:0;pointer-events:none;";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    if (previousFocus && typeof previousFocus.focus === "function") {
      previousFocus.focus({ preventScroll: true });
    }
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text.trim()) return false;
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy when Clipboard API is blocked
    }
  }
  return legacyCopyText(text);
}

async function fetchModuleExportText(moduleId: string): Promise<string> {
  const cached = moduleExportCache.get(moduleId);
  if (cached) return cached;

  const inflight = moduleExportInflight.get(moduleId);
  if (inflight) return inflight;

  const url = `${getBasePath()}/exports/modules/${encodeURIComponent(moduleId)}.txt`;
  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to load module export (${res.status})`);
      }
      const text = await res.text();
      moduleExportCache.set(moduleId, text);
      return text;
    })
    .finally(() => {
      moduleExportInflight.delete(moduleId);
    });

  moduleExportInflight.set(moduleId, promise);
  return promise;
}

export function prefetchModuleExport(moduleId: string): void {
  if (typeof window === "undefined") return;
  if (moduleExportCache.has(moduleId) || moduleExportInflight.has(moduleId)) {
    return;
  }
  void fetchModuleExportText(moduleId).catch(() => {
    // Ignore background prefetch errors; explicit copy surfaces failure state
  });
}

export async function copyModuleExportToClipboard(
  moduleId: string
): Promise<{ ok: boolean; words?: number }> {
  const cached = moduleExportCache.get(moduleId);
  if (cached) {
    const ok = await copyTextToClipboard(cached);
    return ok ? { ok: true, words: countExportWords(cached) } : { ok: false };
  }

  const loadPromise = fetchModuleExportText(moduleId);

  // Use ClipboardItem with a Promise<Blob> so Safari preserves user-gesture activation during async fetch
  if (
    typeof navigator !== "undefined" &&
    typeof ClipboardItem !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.write === "function"
  ) {
    try {
      const blobPromise = loadPromise.then(
        (text) => new Blob([text], { type: "text/plain" })
      );
      await navigator.clipboard.write([
        new ClipboardItem({ "text/plain": blobPromise }),
      ]);
      const resolved = await loadPromise;
      return { ok: true, words: countExportWords(resolved) };
    } catch {
      // Fall back to regular writeText / execCommand below
    }
  }

  try {
    const text = await loadPromise;
    const ok = await copyTextToClipboard(text);
    return ok ? { ok: true, words: countExportWords(text) } : { ok: false };
  } catch {
    return { ok: false };
  }
}
