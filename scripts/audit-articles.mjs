#!/usr/bin/env node
import fs from "fs";
import path from "path";

const args = process.argv.slice(2);
const root = process.cwd();

function collectTargetFiles() {
  if (args.length > 0 && !args.includes("--migrated")) {
    return args.map((p) => path.resolve(root, p));
  }
  const dirs = [
    path.join(root, "src", "content", "fundamentals"),
    path.join(root, "src", "content", "sessions"),
  ];
  const files = [];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir).sort()) {
      if (!name.endsWith(".md")) continue;
      const full = path.join(dir, name);
      const text = fs.readFileSync(full, "utf8");
      if (/^##\s+Tier\s*1\b/im.test(text)) {
        files.push(full);
      }
    }
  }
  return files;
}

function stripMarkdownForWords(md) {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_~>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function countWords(md) {
  const clean = stripMarkdownForWords(md);
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

function classifyHeading(rawHeading, index, total) {
  const h = rawHeading.toLowerCase();
  if (/\btier\s*1\b|fast[-\s]?track/.test(h)) return "fast-track";
  if (/\btier\s*2\b/.test(h)) return "deep-dive";
  if (/\btier\s*3\b/.test(h)) return "interview";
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

function checkMonotonicOrder(content) {
  const sections = splitH2Sections(content);
  const order = { "fast-track": 1, "deep-dive": 2, interview: 3 };
  let prev = 0;
  const outOfOrder = [];
  sections.forEach((sec, idx) => {
    const tab = classifyHeading(sec.title, idx, sections.length);
    if (order[tab] < prev) {
      outOfOrder.push(`${sec.title} (${tab})`);
    }
    prev = order[tab];
  });
  return outOfOrder;
}

function splitH2Sections(content) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const sections = [];
  let current = null;
  let inFence = false;

  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
    }
    if (!inFence) {
      const m = line.match(/^##\s+(.+)$/);
      if (m) {
        if (current) sections.push(current);
        current = { title: m[1].trim(), lines: [] };
        continue;
      }
    }
    if (current) current.lines.push(line);
  }
  if (current) sections.push(current);
  return sections.map((s) => ({ title: s.title, body: s.lines.join("\n") }));
}

function estimateTierMinutes(body, tierName) {
  const words = countWords(body);
  const fences = [...body.matchAll(/```([a-z0-9_-]*)\r?\n[\s\S]*?```/gi)];
  let codeBlocks = 0;
  let mermaidBlocks = 0;
  let calcBlocks = 0;
  let quizBlocks = 0;
  for (const m of fences) {
    const lang = (m[1] || "").toLowerCase();
    if (lang === "mermaid") mermaidBlocks++;
    else if (lang === "calculator") calcBlocks++;
    else if (lang === "quiz-check") quizBlocks++;
    else codeBlocks++;
  }
  const tableCount = (body.match(/^\|.+\|\s*\r?\n\|[\s:|-]+\|/gm) || []).length;
  const wpm = tierName === "deep-dive" ? 130 : tierName === "interview" ? 160 : 220;
  const qaBonus =
    tierName === "interview"
      ? (body.match(/^###\s+Q\d+\s*:/gm) || []).length * 0.75
      : 0;
  const rapidFireBonus = /###\s+60-Second\s+Rapid\s+Fire/i.test(body) ? 1.0 : 0;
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

function auditFile(filePath, quizzesBySource) {
  const rel = path.relative(root, filePath);
  const errors = [];
  const warnings = [];
  const raw = fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n");
  const sourceId = path.basename(filePath, ".md");

  // Intro checks
  const firstH2Idx = raw.search(/^##\s+/m);
  const intro = firstH2Idx === -1 ? raw : raw.slice(0, firstH2Idx);
  if (!/^#\s+/m.test(intro)) errors.push("Missing top-level # Title");
  if (!/\*\*Prerequisites:\*\*/i.test(intro)) errors.push("Intro missing **Prerequisites:**");
  if (!/\*\*Plain-English Core:\*\*/i.test(intro)) errors.push("Intro missing **Plain-English Core:**");
  if (!/\*\*Running Example Product:\*\*/i.test(intro)) errors.push("Intro missing **Running Example Product:**");

  const sections = splitH2Sections(raw);
  const outOfOrder = checkMonotonicOrder(raw);
  if (outOfOrder.length > 0) {
    errors.push(`Out-of-order H2 section(s): ${outOfOrder.join(", ")}`);
  }

  const tier1 = sections.find((s) => /^Tier\s*1\b/i.test(s.title));
  const tier2 = sections.find((s) => /^Tier\s*2\b/i.test(s.title));
  const tier3 = sections.find((s) => /^Tier\s*3\b/i.test(s.title));

  if (!tier1) errors.push("Missing `## Tier 1 · Fast Track` heading");
  if (!tier2) errors.push("Missing `## Tier 2 · Deep Dive` heading");
  if (!tier3) errors.push("Missing `## Tier 3 · Interview Mode` heading");

  let beginnerWords = 0;
  let codeLinesCount = 0;
  let jargonRowsCount = 0;

  // Measure backtick density in prose (excluding fenced code blocks)
  const proseWithoutFences = raw.replace(/```[\s\S]*?```/g, " ");
  const totalProseWords = Math.max(1, countWords(proseWithoutFences));
  const inlineBackticks = (proseWithoutFences.match(/`[^`\n]+`/g) || []).length;
  const backticksPer100 = Number(((inlineBackticks / totalProseWords) * 100).toFixed(1));

  const isV2StepByStep = Boolean(
    tier1 && /###\s+How\s+It\s+Works\b/i.test(tier1.body)
  );

  if (tier1) {
    const recapMatch = tier1.body.match(/^###\s+3-Point\s+Recap\b/im);
    if (!recapMatch) {
      errors.push("Tier 1 missing `### 3-Point Recap`");
    } else {
      const beginnerPart = tier1.body.slice(0, recapMatch.index);
      const beginnerProse = beginnerPart
        .replace(/###\s+Jargon\s+Table[\s\S]*?(?=\n###\s+|$)/i, "")
        .replace(/###\s+Visual\s+Blueprint[\s\S]*?(?=\n###\s+|$)/i, "");
      beginnerWords = countWords(beginnerProse);

      if (isV2StepByStep) {
        if (beginnerWords > 1500) {
          errors.push(`Tier 1 beginner explanation has ${beginnerWords} words (must be <= 1500)`);
        }
        const howItWorksMatch = beginnerPart.match(
          /###\s+How\s+It\s+Works[\s\S]*?(?=\n###\s+|$)/i
        );
        const stepHeadings = howItWorksMatch
          ? (howItWorksMatch[0].match(/^####\s+/gm) || []).length
          : 0;
        if (stepHeadings < 3 || stepHeadings > 5) {
          errors.push(
            `Tier 1 '### How It Works' should have 3-5 numbered '####' steps, found ${stepHeadings}`
          );
        }
      } else {
        // Legacy v1 Socratic format compatibility
        if (beginnerWords >= 900) {
          errors.push(`Tier 1 beginner explanation has ${beginnerWords} words (must be < 900)`);
        }
        const socraticQs = (beginnerPart.match(/^\*\*🤔/gm) || []).length;
        if (socraticQs < 3 || socraticQs > 5) {
          errors.push(`Tier 1 should have 3-5 Socratic questions (**🤔 ...), found ${socraticQs}`);
        }
        if (!/###\s+Naming What You Just Invented/i.test(beginnerPart)) {
          errors.push("Tier 1 missing `### Naming What You Just Invented`");
        }
      }

      if (!/###\s+Explain It in Layers/i.test(beginnerPart)) {
        errors.push("Tier 1 missing `### Explain It in Layers`");
      } else {
        const layersPart = beginnerPart.slice(beginnerPart.search(/###\s+Explain It in Layers/i));
        if (!/12-Year-Old/i.test(layersPart)) errors.push("Missing 12-Year-Old explanation layer");
        if (!/Non-Backend/i.test(layersPart)) errors.push("Missing Non-Backend Engineer explanation layer");
        if (!/Engineer Version/i.test(layersPart)) errors.push("Missing Engineer Version explanation layer");
      }
    }

    // Recap count
    const recapSection = tier1.body.match(/###\s+3-Point\s+Recap[\s\S]*?(?=\n###\s+|$)/i);
    if (recapSection) {
      const bullets = (recapSection[0].match(/^(?:-|\d+\.)\s+/gm) || []).length;
      if (bullets !== 3) {
        errors.push(`3-Point Recap should have 3 items, found ${bullets}`);
      }
    }

    if (!/```quiz-check[\s\S]*?```/m.test(tier1.body)) {
      errors.push("Tier 1 missing ```quiz-check block for inline 2-question quiz");
    }

    const sourceQuizzes = quizzesBySource.get(sourceId) || [];
    const fastTrackQuizzes = sourceQuizzes.filter((q) => q.tier === "fast-track");
    if (fastTrackQuizzes.length < 2) {
      errors.push(
        `quizzes.json needs at least 2 questions with "tier": "fast-track" for ${sourceId} (found ${fastTrackQuizzes.length})`
      );
    }

    const mermaidMatches = [...tier1.body.matchAll(/```mermaid\n([\s\S]*?)```/g)];
    if (mermaidMatches.length === 0) {
      errors.push("Tier 1 missing ```mermaid diagram");
    } else {
      for (const m of mermaidMatches) {
        const chart = m[1];
        if (!/^\s*flowchart\s+(TD|LR)\b/m.test(chart)) {
          errors.push("Mermaid diagram must start with `flowchart TD` or `flowchart LR`");
        }
        const edgeLabels = [...chart.matchAll(/\|([^|\n]+)\|/g)];
        for (const el of edgeLabels) {
          if (/[()]/.test(el[1])) {
            errors.push(`Mermaid edge label contains parentheses: |${el[1]}|`);
          }
        }
      }
    }

    const jargonSection = tier1.body.match(/###\s+Jargon\s+Table[\s\S]*?(?=\n###\s+|$)/i);
    if (!jargonSection) {
      errors.push("Tier 1 missing `### Jargon Table`");
    } else {
      const tableLines = jargonSection[0]
        .split("\n")
        .filter((l) => l.trim().startsWith("|"));
      jargonRowsCount = Math.max(0, tableLines.length - 2);
      if (isV2StepByStep && jargonRowsCount > 10) {
        errors.push(
          `Tier 1 Jargon Table has ${jargonRowsCount} rows (v2 cognitive cap is <= 8, hard max 10)`
        );
      } else if (isV2StepByStep && jargonRowsCount > 8) {
        warnings.push(
          `Tier 1 Jargon Table has ${jargonRowsCount} rows (target <= 8 for fast comprehension)`
        );
      }
    }

    // Rapid Fire may live in Tier 1 (legacy v1) or Tier 3 (v2)
    const rapidSource =
      tier1.body.match(/###\s+60-Second\s+Rapid\s+Fire[\s\S]*?(?=\n###\s+|$)/i) ||
      (tier3 && tier3.body.match(/###\s+60-Second\s+Rapid\s+Fire[\s\S]*?(?=\n###\s+|$)/i));
    if (!rapidSource) {
      errors.push("Article missing `### 60-Second Rapid Fire` (in Tier 1 or Tier 3)");
    } else {
      const qCount = (rapidSource[0].match(/^-\s+\*\*Q:/gm) || []).length;
      if (qCount !== 3) {
        errors.push(`Rapid Fire should have 3 questions, found ${qCount}`);
      }
    }
  }

  if (isV2StepByStep) {
    if (backticksPer100 > 6.5) {
      errors.push(
        `Backtick density is ${backticksPer100}/100w (must be <= 6.5; target <= 4.0 for clean reading)`
      );
    } else if (backticksPer100 > 4.5) {
      warnings.push(
        `Backtick density is ${backticksPer100}/100w (target <= 4.0 — avoid wrapping ordinary prose numbers in backticks)`
      );
    }
  }

  if (tier2) {
    if (!/Where the analogy breaks:/i.test(tier2.body)) {
      errors.push("Tier 2 missing `**Where the analogy breaks:**` line(s)");
    }
    if (!/^\|.+\|\s*\n\|[\s:|-]+\|/m.test(tier2.body)) {
      errors.push("Tier 2 missing Trade-Off Markdown table");
    }
    const failures = (tier2.body.match(/^####\s+Failure\s+\d+/gim) || []).length;
    if (failures < 2) {
      errors.push(`Tier 2 should have 2 failure stories (#### Failure 1/2), found ${failures}`);
    }
    const detections = (tier2.body.match(/\*\*Detection:\*\*/gi) || []).length;
    const fixes = (tier2.body.match(/\*\*Fixes?:\*\*/gi) || []).length;
    if (detections < 2 || fixes < 2) {
      errors.push(`Tier 2 failure stories need **Detection:** and **Fixes:** on both (found ${detections} detection, ${fixes} fixes)`);
    }

    const codeMatches = [...tier2.body.matchAll(/```python\n([\s\S]*?)```/g)];
    if (codeMatches.length === 0) {
      errors.push("Tier 2 missing complete runnable ```python code block");
    } else {
      const code = codeMatches[0][1].replace(/\n$/, "");
      codeLinesCount = code.split("\n").length;
      const maxCodeLines = isV2StepByStep ? 65 : 45;
      if (codeLinesCount < 25 || codeLinesCount > maxCodeLines) {
        errors.push(`Tier 2 Python code must be 25-${maxCodeLines} lines, found ${codeLinesCount}`);
      }
      if (/TODO|FIXME|rest of implementation|\.\.\.\s*$/im.test(code)) {
        errors.push("Tier 2 Python code contains placeholder text (TODO/...)");
      }
      if (isV2StepByStep) {
        const semiLines = code
          .split("\n")
          .filter((l) => !l.trim().startsWith("#") && /;\s*[a-zA-Z_]/.test(l));
        if (semiLines.length > 0) {
          errors.push("Tier 2 Python code crams multiple statements on one line with `;` — write one statement per line");
        }
      }
    }
  }

  if (tier3) {
    if (!/###\s+Why\s+Interviewers\s+Care/i.test(tier3.body)) {
      errors.push("Tier 3 missing `### Why Interviewers Care`");
    }
    if (!/###\s+Real-World\s+Project\s+Tie-Ins/i.test(tier3.body)) {
      errors.push("Tier 3 missing `### Real-World Project Tie-Ins`");
    }
    const iqCount = (tier3.body.match(/^###\s+Q\d+\s*:/gm) || []).length;
    if (iqCount < 3) {
      errors.push(`Tier 3 should have 3 interview practice questions (### Q1/Q2/Q3), found ${iqCount}`);
    }
    const followUps = (tier3.body.match(/Likely\s+Follow-Up\s+Probe/gi) || []).length;
    if (followUps < 3) {
      errors.push(`Tier 3 should have follow-up probes on all 3 questions, found ${followUps}`);
    }
  }

  const m1 = tier1 ? estimateTierMinutes(tier1.body, "fast-track") : 0;
  const m2 = tier2 ? estimateTierMinutes(tier2.body, "deep-dive") : 0;
  const m3 = tier3 ? estimateTierMinutes(tier3.body, "interview") : 0;

  return {
    rel,
    errors,
    warnings,
    stats: {
      beginnerWords,
      codeLinesCount,
      jargonRowsCount,
      backticksPer100,
      minutes: { fastTrack: m1, deepDive: m2, interview: m3, total: m1 + m2 + m3 },
    },
  };
}

const quizzesRaw = JSON.parse(
  fs.readFileSync(path.join(root, "src", "data", "quizzes.json"), "utf8")
);
const quizzesBySource = new Map();
for (const q of quizzesRaw) {
  if (!quizzesBySource.has(q.sourceId)) quizzesBySource.set(q.sourceId, []);
  quizzesBySource.get(q.sourceId).push(q);
}

const files = collectTargetFiles();
if (files.length === 0) {
  console.log("No migrated articles found to audit.");
  process.exit(0);
}

let failed = false;
for (const file of files) {
  const res = auditFile(file, quizzesBySource);
  const { beginnerWords, codeLinesCount, jargonRowsCount, backticksPer100, minutes } = res.stats;
  const status = res.errors.length === 0 ? "PASS" : "FAIL";
  console.log(
    `[${status}] ${res.rel} | beginner=${beginnerWords}w | jargon=${jargonRowsCount} | bt/100w=${backticksPer100} | code=${codeLinesCount}L | time=${minutes.fastTrack}m/${minutes.deepDive}m/${minutes.interview}m (total ${minutes.total}m)`
  );
  for (const w of res.warnings) console.log(`  WARN: ${w}`);
  for (const e of res.errors) {
    failed = true;
    console.log(`  ERROR: ${e}`);
  }
}

// Check monotonic section order across ALL markdown articles in repo when running default audit
if (args.length === 0 || args.includes("--check-order")) {
  let orderErrors = 0;
  for (const dir of [
    path.join(root, "src", "content", "fundamentals"),
    path.join(root, "src", "content", "sessions"),
  ]) {
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir).sort()) {
      if (!name.endsWith(".md")) continue;
      const full = path.join(dir, name);
      const raw = fs.readFileSync(full, "utf8").replace(/\r\n/g, "\n");
      const outOfOrder = checkMonotonicOrder(raw);
      if (outOfOrder.length > 0) {
        orderErrors++;
        failed = true;
        console.log(`[ORDER FAIL] ${path.relative(root, full)}: ${outOfOrder.join(", ")}`);
      }
    }
  }
  console.log(`Monotonic tier-order check: ${orderErrors} failure(s) across all articles.`);
}

process.exit(failed ? 1 : 0);
