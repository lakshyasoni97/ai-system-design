#!/usr/bin/env node
import fs from "fs";
import path from "path";

const root = process.cwd();
const outDir = path.join(root, "public", "exports", "modules");

function cleanArticleForNotebookLm(markdown) {
  let text = markdown.replace(/\r\n/g, "\n");
  // Remove ### heading + sole quiz-check/calculator fence block
  text = text.replace(
    /(?:^|\n)###[^\n]*\n+```(?:quiz-check|calculator)[^\n]*\n[\s\S]*?```\s*(?=\n#{1,6}\s|\n---|\s*$)/gi,
    "\n"
  );
  // Remove any remaining standalone quiz-check or calculator fences
  text = text.replace(
    /(?:^|\n)```(?:quiz-check|calculator)[^\n]*\n[\s\S]*?```\s*(?=\n|$)/gi,
    "\n"
  );
  // Collapse 3+ consecutive newlines to 2
  text = text.replace(/\n{3,}/g, "\n\n").trim();
  return text;
}

function stripLeadingH1(cleanedMarkdown) {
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

function formatModuleForNotebookLm({ moduleTitle, moduleFocus, items }) {
  const lines = [`# ${moduleTitle}`];
  if (moduleFocus && moduleFocus.trim()) {
    lines.push("", `> ${moduleFocus.trim()}`);
  }
  lines.push("", `Contains ${items.length} topics:`, "");
  items.forEach((item, idx) => {
    lines.push(`${idx + 1}. ${item.label}: ${item.title}`);
  });

  const separator = "\n\n" + "=".repeat(80) + "\n\n";
  const parts = items.map((item, idx) => {
    const cleaned = cleanArticleForNotebookLm(item.markdown);
    const { body } = stripLeadingH1(cleaned);
    const partHeader = [`## Part ${idx + 1} of ${items.length}: ${item.label} — ${item.title}`];
    if (item.tieIn && item.tieIn.trim()) {
      partHeader.push(`> Tie-In: ${item.tieIn.trim()}`);
    }
    if (body) {
      partHeader.push("", body);
    }
    return partHeader.join("\n");
  });

  return lines.join("\n") + separator + parts.join(separator) + "\n";
}

function readMarkdownSafe(filePath, fallbackTitle) {
  try {
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return `# ${fallbackTitle}\n\nContent not found.`;
  }
}

function main() {
  const fundamentals = JSON.parse(
    fs.readFileSync(path.join(root, "src", "data", "fundamentals.json"), "utf8")
  );
  const curriculum = JSON.parse(
    fs.readFileSync(path.join(root, "src", "data", "curriculum.json"), "utf8")
  );

  fs.mkdirSync(outDir, { recursive: true });

  const exportsToWrite = [];

  // Module 0: Fundamentals
  const mod0Items = fundamentals.topics.map((topic) => ({
    label: `Topic ${topic.number}`,
    title: topic.title,
    tieIn: topic.aiTieIn || "",
    markdown: readMarkdownSafe(
      path.join(root, "src", "content", "fundamentals", `${topic.id}.md`),
      topic.title
    ),
  }));
  exportsToWrite.push({
    id: "mod-0",
    content: formatModuleForNotebookLm({
      moduleTitle: fundamentals.title,
      moduleFocus: fundamentals.focus,
      items: mod0Items,
    }),
    count: mod0Items.length,
  });

  // Modules 1..5
  for (const mod of curriculum.modules) {
    const items = mod.sessions.map((session) => ({
      label: `Session ${String(session.number).padStart(2, "0")}`,
      title: session.title,
      tieIn: session.projectTieIn || "",
      markdown: readMarkdownSafe(
        path.join(root, "src", "content", "sessions", `${session.id}.md`),
        session.title
      ),
    }));
    exportsToWrite.push({
      id: mod.id,
      content: formatModuleForNotebookLm({
        moduleTitle: mod.title,
        moduleFocus: mod.focus,
        items,
      }),
      count: items.length,
    });
  }

  for (const exp of exportsToWrite) {
    const target = path.join(outDir, `${exp.id}.txt`);
    fs.writeFileSync(target, exp.content, "utf8");
    const kb = (Buffer.byteLength(exp.content, "utf8") / 1024).toFixed(1);
    console.log(`[notebooklm-exports] ${exp.id}.txt (${exp.count} items, ${kb} KB)`);
  }
}

main();
