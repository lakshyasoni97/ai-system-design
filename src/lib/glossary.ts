import globalGlossaryRaw from "@/data/glossary.json";
import { parseSectionBlocks, ParsedArticle } from "./parseStudyArticle";

export interface GlossaryEntry {
  term: string;
  aliases?: string[];
  plain: string;
  definition: string;
  source: "article" | "global";
}

export interface GlossaryIndex {
  byKey: Map<string, GlossaryEntry>;
  regex: RegExp | null;
  shortUppercaseKeys: Set<string>;
}

const GLOBAL_GLOSSARY: GlossaryEntry[] = (
  globalGlossaryRaw as Array<{
    term: string;
    aliases?: string[];
    plain: string;
    definition: string;
  }>
).map((item) => ({
  ...item,
  source: "global" as const,
}));

function stripMarkdownMarkup(raw: string): string {
  return raw
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .trim();
}

function splitTermAndAliases(rawTerm: string): {
  primary: string;
  aliases: string[];
} {
  const clean = stripMarkdownMarkup(rawTerm);
  const parenMatch = clean.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (!parenMatch) {
    // Also handle slash-separated terms like "TPOT / ITL"
    const slashParts = clean
      .split(/\s*\/\s*/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    if (slashParts.length > 1) {
      return { primary: clean, aliases: slashParts };
    }
    return { primary: clean, aliases: [] };
  }

  const before = parenMatch[1].trim();
  const inside = parenMatch[2].trim();
  const aliases: string[] = [];

  if (inside.length >= 2 && !/^\d/.test(inside) && !/^with\s+/i.test(inside)) {
    // Ignore descriptive parentheticals like "RPM + TPM" if too composite, keep clean acronyms/phrases
    if (!inside.includes("+") && !inside.includes(",")) {
      aliases.push(inside);
    }
  }
  if (before.length >= 2) {
    aliases.push(before);
  }

  return { primary: clean, aliases };
}

export function extractArticleJargon(parsed: ParsedArticle): GlossaryEntry[] {
  const entries: GlossaryEntry[] = [];

  for (const sec of parsed.sections) {
    const blocks = parseSectionBlocks(sec);
    for (const block of blocks) {
      if (block.type !== "jargon-table") continue;
      for (const row of block.rows) {
        if (row.length < 3) continue;
        const plain = stripMarkdownMarkup(row[0] || "");
        const rawTerm = row[1] || "";
        const definition = stripMarkdownMarkup(row[2] || "");
        if (!rawTerm || !definition) continue;

        const { primary, aliases } = splitTermAndAliases(rawTerm);
        if (primary.length < 2) continue;

        entries.push({
          term: primary,
          aliases,
          plain,
          definition,
          source: "article",
        });
      }
    }
  }

  return entries;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isShortUppercaseKey(key: string): boolean {
  return key.length <= 5 && /^[A-Z0-9@._-]+$/.test(key) && /[A-Z]/.test(key);
}

export function buildGlossaryIndex(
  articleEntries: GlossaryEntry[]
): GlossaryIndex {
  const byKey = new Map<string, GlossaryEntry>();
  const allKeys = new Set<string>();
  const shortUppercaseKeys = new Set<string>();

  const registerKey = (rawKey: string, entry: GlossaryEntry, overwrite: boolean) => {
    const key = rawKey.trim();
    if (key.length < 2) return;
    // Skip overly noisy formulas or pure numbers
    if (/^\d+(\.\d+)?[%x×]?$/i.test(key) || key.includes("×")) return;

    const lower = key.toLowerCase();
    if (!overwrite && byKey.has(lower)) return;

    byKey.set(lower, entry);
    allKeys.add(key);

    if (isShortUppercaseKey(key)) {
      shortUppercaseKeys.add(lower);
    } else {
      shortUppercaseKeys.delete(lower);
    }
  };

  // Register global glossary first
  for (const entry of GLOBAL_GLOSSARY) {
    registerKey(entry.term, entry, false);
    entry.aliases?.forEach((a) => registerKey(a, entry, false));
  }

  // Article Jargon Table entries override global entries
  for (const entry of articleEntries) {
    registerKey(entry.term, entry, true);
    entry.aliases?.forEach((a) => registerKey(a, entry, true));
  }

  const sortedKeys = Array.from(allKeys).sort((a, b) => b.length - a.length);
  if (sortedKeys.length === 0) {
    return { byKey, regex: null, shortUppercaseKeys };
  }

  // Match longest keys first without lookbehind so all browsers support it
  const pattern = sortedKeys.map(escapeRegExp).join("|");
  const regex = new RegExp(
    `(^|[^A-Za-z0-9_])(${pattern})(?![A-Za-z0-9_])`,
    "gi"
  );

  return { byKey, regex, shortUppercaseKeys };
}

export function lookupGlossaryExact(
  rawText: string,
  index: GlossaryIndex
): GlossaryEntry | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const entry = index.byKey.get(lower);
  if (!entry) return null;
  if (index.shortUppercaseKeys.has(lower) && trimmed === lower) {
    return null;
  }
  return entry;
}
