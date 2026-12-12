import {
  CoreStudyTabId,
  parseStudyArticle,
  STUDY_TABS,
  StudyTabId,
} from "./parseStudyArticle";

export interface KokoroVoiceOption {
  id: string;
  label: string;
  accent: "US" | "UK";
  gender: "F" | "M";
  /** Matching speaker ID in sherpa-onnx kokoro-int8-en-v0_19 */
  sherpaSid: number;
}

export const KOKORO_VOICES: KokoroVoiceOption[] = [
  { id: "af_heart", label: "Heart (US · Warm)", accent: "US", gender: "F", sherpaSid: 0 },
  { id: "af_bella", label: "Bella (US · Expressive)", accent: "US", gender: "F", sherpaSid: 1 },
  { id: "af_nicole", label: "Nicole (US · Calm)", accent: "US", gender: "F", sherpaSid: 2 },
  { id: "af_sarah", label: "Sarah (US · Clear)", accent: "US", gender: "F", sherpaSid: 3 },
  { id: "am_michael", label: "Michael (US · Studio)", accent: "US", gender: "M", sherpaSid: 6 },
  { id: "am_adam", label: "Adam (US · Deep)", accent: "US", gender: "M", sherpaSid: 5 },
  { id: "bf_emma", label: "Emma (UK · Clear)", accent: "UK", gender: "F", sherpaSid: 7 },
  { id: "bm_george", label: "George (UK · Warm)", accent: "UK", gender: "M", sherpaSid: 9 },
];

export const DEFAULT_KOKORO_VOICE = "af_heart";

function convertMarkdownTablesToSpeech(md: string): string {
  const lines = md.split(/\r?\n/);
  const out: string[] = [];
  let i = 0;

  const parseRow = (line: string): string[] =>
    line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());

  const isSeparatorRow = (line: string): boolean =>
    /^\|?\s*:?-{2,}:?(?:\s*\|\s*:?-{2,}:?)+\s*\|?$/.test(line.trim());

  while (i < lines.length) {
    const line = lines[i];
    if (
      line.trim().startsWith("|") &&
      i + 1 < lines.length &&
      isSeparatorRow(lines[i + 1])
    ) {
      const headers = parseRow(line);
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const cells = parseRow(lines[i]);
        const parts: string[] = [];
        cells.forEach((cell, idx) => {
          if (!cell) return;
          const header = headers[idx];
          if (idx === 0) {
            parts.push(`${cell}:`);
          } else if (header) {
            parts.push(`${header} is ${cell}.`);
          } else {
            parts.push(`${cell}.`);
          }
        });
        if (parts.length > 0) {
          out.push(parts.join(" "));
        }
        i++;
      }
      continue;
    }
    out.push(line);
    i++;
  }

  return out.join("\n");
}

/**
 * Converts study-portal Markdown into clean, natural prose suitable for
 * neural phoneme synthesis (Kokoro-82M) without awkward punctuation or raw syntax.
 */
export function stripMarkdownForSpeech(markdown: string): string {
  if (!markdown) return "";

  let text = markdown;

  // 1. Strip fenced blocks (Mermaid, interactive calculators, inline quiz markers, code blocks)
  text = text.replace(/```(?:mermaid|calculator|quiz-check)\b[\s\S]*?```/gi, "\n");
  text = text.replace(/```[\s\S]*?```/g, "\n");
  text = text.replace(/~~~[\s\S]*?~~~/g, "\n");

  // 2. Turn Markdown tables into natural spoken key-value sentences
  text = convertMarkdownTablesToSpeech(text);

  // 3. Headings become clean spoken sentences ending with a pause
  text = text.replace(/^#{1,6}\s+(.+?)\s*$/gm, (_, heading: string) => {
    const trimmed = heading.replace(/[.?!:;]+$/, "").trim();
    return `\n${trimmed}.\n`;
  });

  // 4. Clean horizontal rules, checkboxes, blockquotes, list markers
  text = text.replace(/^\s*---+\s*$/gm, "\n");
  text = text.replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, "");
  text = text.replace(/^\s*>\s*/gm, "");
  text = text.replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, "");

  // 5. Links & images
  text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1");
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

  // 6. Technical shorthand expansions so neural TTS pronounces them smoothly
  text = text.replace(/\s*(?:-->|->|=>|→)\s*/g, " to ");
  text = text.replace(/\s*↔\s*/g, " and ");
  text = text.replace(/~(?=\d)/g, "about ");
  text = text.replace(/(^|\s)<(?=\s*\d)/g, "$1under ");
  text = text.replace(/(^|\s)>(?=\s*\d)/g, "$1over ");
  text = text.replace(/\b(\d+)\s*ms\b/g, "$1 milliseconds");
  text = text.replace(/\bQPS\b/g, "Q P S");
  text = text.replace(/\bRPS\b/g, "R P S");
  text = text.replace(/\bSLA\b/g, "S L A");
  text = text.replace(/\bSLO\b/g, "S L O");

  // 7. Strip inline markdown emphasis / code ticks & non-speech decorative emojis
  text = text.replace(/\*\*([^*]+)\*\*/g, "$1");
  text = text.replace(/__([^_]+)__/g, "$1");
  text = text.replace(/`([^`]+)`/g, "$1");
  text = text.replace(/\*([^*]+)\*/g, "$1");
  text = text.replace(/[\uD83C-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF]/g, " ");

  // 8. Collapse whitespace while keeping paragraph pauses
  text = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");

  return text.trim();
}

/**
 * Extracts speech text for a specific study tab ("fast-track", "deep-dive", "interview", or "all").
 */
export function buildArticleSpeechText(
  title: string,
  markdown: string,
  tab: StudyTabId = "all"
): string {
  const parsed = parseStudyArticle(markdown);
  if (parsed.sections.length === 0) {
    return stripMarkdownForSpeech(`${title}.\n\n${markdown}`);
  }

  const parts: string[] = [title];

  if (tab === "all") {
    if (parsed.introMarkdown) {
      parts.push(parsed.introMarkdown);
    }
    parsed.sections.forEach((sec) => {
      parts.push(`${sec.title}.\n${sec.markdown}`);
    });
  } else {
    const tabMeta = STUDY_TABS.find((t) => t.id === (tab as CoreStudyTabId));
    if (tabMeta) {
      parts.push(`${tabMeta.label}.`);
    }
    if (tab === "fast-track" && parsed.introMarkdown) {
      parts.push(parsed.introMarkdown);
    }
    parsed.sections
      .filter((sec) => sec.tab === tab)
      .forEach((sec) => {
        parts.push(`${sec.title}.\n${sec.markdown}`);
      });
  }

  return stripMarkdownForSpeech(parts.join("\n\n"));
}

/**
 * Splits cleaned speech text into natural sentence chunks (~160-280 chars).
 * Keeping the very first chunk shorter (~150 chars) gives sub-second time-to-first-audio
 * while subsequent chunks synthesize ahead in the worker queue.
 */
export function splitIntoSpeechChunks(
  cleanedText: string,
  targetMaxChars = 260
): string[] {
  if (!cleanedText.trim()) return [];

  const paragraphs = cleanedText
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const rawSentences: string[] = [];
  for (const para of paragraphs) {
    const matches = para.match(/[^.?!;]+[.?!;]+(?:\s|$)|[^.?!;]+$/g);
    if (matches) {
      for (const s of matches) {
        const trimmed = s.trim();
        if (trimmed) rawSentences.push(trimmed);
      }
    }
  }

  const chunks: string[] = [];
  let current = "";

  const pushLongSentence = (sentence: string, limit: number) => {
    let rest = sentence.trim();
    while (rest.length > limit) {
      let cut = rest.lastIndexOf(", ", limit);
      if (cut < limit * 0.4) cut = rest.lastIndexOf(" ", limit);
      if (cut <= 0) cut = limit;
      chunks.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) chunks.push(rest);
  };

  for (const sentence of rawSentences) {
    const maxForThisChunk = chunks.length === 0 ? 150 : targetMaxChars;

    if (!current) {
      if (sentence.length > maxForThisChunk) {
        pushLongSentence(sentence, maxForThisChunk);
      } else {
        current = sentence;
      }
      continue;
    }

    if (current.length + 1 + sentence.length <= maxForThisChunk) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = "";
      const nextLimit = targetMaxChars;
      if (sentence.length > nextLimit) {
        pushLongSentence(sentence, nextLimit);
      } else {
        current = sentence;
      }
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}
