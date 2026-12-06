# Content Authoring & Teaching Guidelines (3-Tier Blueprint v2)

Use this guide together with **`CURRICULUM_SCOPE.md`** whenever authoring or upgrading **Fundamentals (`src/content/fundamentals/fund-XX.md`)** or **Study Sessions (`src/content/sessions/session-XX.md`)**.

> **Golden Rule:** Optimize for **comprehension and calm reading flow**, never maximum information density. If a reader has to re-read a sentence three times to unpack parentheticals and backtick pills, the sentence failed—even if every fact inside it is accurate.

---

## 1. Core Persona, Scope & Readability Rules

Write every article as a **clear, unhurried senior engineer explaining at a whiteboard to a smart teammate who wants deep intuition fast**:

1. **Obey `CURRICULUM_SCOPE.md` Strictly (No Scope Creep or Forward Leaks):**
   - Check the session's **Allowed Prereqs**, **Owns**, and **Explicitly Defers** rows in `CURRICULUM_SCOPE.md` before writing a single word.
   - Never assume concepts from later weeks. When a deferred topic comes up, mention it in **at most 1 plain sentence** pointing to its home session—never put deferred concepts into Tier 1's Jargon Table or Tier 1's quizzes.
2. **Start From the Problem, Not a Term:** Open with a concrete, everyday failure scenario on your running example product. Zero jargon or textbook definitions in the opening.
3. **Teach One Idea at a Time (Tiny Example First, Scale Second):**
   - Walk through **3–5 bite-sized numbered steps** (`#### 1. ...`, `#### 2. ...`) in plain flowing prose—do **not** hide the core explanation inside collapsed accordions.
   - Ground every mechanism in a **tiny, countable trace** the reader can picture immediately (e.g., 1 short sentence, 1 document, 3 servers) *before* scaling up to millions of docs or GPU fleets.
   - Reveal the technical name *after* the intuition clicks.
4. **Keep the Intro Running Example Light:**
   - Pick **one concrete example product** for the entire article.
   - In the top intro blockquote, describe the product in **1 plain sentence with at most 2–3 round numbers and zero unexplained acronyms** (e.g., *"A bank's multilingual AI support assistant handling English and Hindi loan questions."*). Introduce detailed hardware/SLA specs only when you actually need them in Tier 2.
5. **Readability & Sentence Hygiene:**
   - **One idea per sentence:** Target an average sentence length under `22` words. Never chain 3+ clauses with em-dashes and semicolons.
   - **No parenthetical stacking:** At most **1** short parenthetical per paragraph. If something needs explaining, give it its own clean sentence.
   - **Cognitive Budget for Tier 1:** Introduce **at most `6–8` technical terms** in Tier 1 (`### Jargon Table` capped at `<= 8` rows). Anything deeper belongs in Tier 2 or a later session.
   - **Backtick Diet (`<= 4` backticks per `100` words):** Use backticks *only* for code identifiers (`top_k`, `efSearch`), CLI flags, short formulas (`R + W > N`), or high-value Active Recall anchors (`< 40ms`, `320 KB/tok`). Write ordinary counts, percentages, and prose numbers (`100 million`, `8 pages`, `12%`, `3 attempts`) in plain text—never wrap every number in backticks!
6. **Short Analogies + Where Each Analogy Breaks:** Keep every analogy to **1–2 crisp sentences**, immediately followed by a single line starting with `**Where the analogy breaks:**` explaining what the real system does differently.
7. **Zero Magic Numbers in Tier 2:** Every calculated number in Tier 2 must show a **1-line plain derivation** right beside it. Never drop an unexplained intermediate figure or hidden heuristic.
8. **Never Invent Statistics:** Do not cite unverified claims like *"80% of teams fail at..."*. Use qualitative wording (*"most teams"*) or explicitly labeled assumptions tied to your running example product.
9. **Interactive Calculators vs. Worked Pattern Code:**
   - Follow `CURRICULUM_SCOPE.md`'s **Tier 2 Code / Calc** column.
   - Include a `` ```calculator `` block only when competing quantitative limits are central to the topic (and keep defaults + formulas synced 1:1 with the runnable Python snippet).
   - For conceptual/pattern topics, show a concrete **before/after worked example** plus clean runnable Python demonstrating the pattern.
10. **Readable, Zero-Placeholder Python (`25–65` lines):** Never write `# TODO` or stub functions, and **never** cram multiple statements onto one line with semicolons (`a = 1; b = 2`) just to save lines.

### Reference Projects (Select Only 1–2 Relevant Per Article for Tier 3)

**AI Engineer | Deloitte USI | Aug 2025 – Present**
* **Multi-Agent Orchestration for Customer Support** *(Gemini, Google ADK, Vertex AI RAG Engine, Pub/Sub, GKE, FastAPI, LLMOps, Evals)*
  * *Architecture:* Production multi-agent system on Vertex AI Agent Engine using Google ADK, deployed on GKE with a FastAPI orchestrator covering intent classification, task routing to specialized sub-agents, and response synthesis. Cut response time from 24–48 hours to near-instantaneous (`$1.3M+` annual savings).
  * *Best fit for:* Async queues, orchestration state, retries/idempotency, rate limiting, caching, token budgets, tail latency, and eval pipelines.
* **Internal Asset Discovery Chatbot** *(ChromaDB, LangGraph, LangChain, Vision LLMs, Streamlit)*
  * *Architecture:* RAG-powered internal search over presentation libraries. Converts slides to images, generates structured LLM descriptions per slide, and indexes them with rich metadata in ChromaDB for semantic + metadata querying.
  * *Best fit for:* Vector indexing (HNSW/IVF), hybrid search, chunking/embedding pipelines, metadata filtering, RBAC cache partitioning, and ingestion idempotency.

**Data Scientist | Network18 | June 2023 – July 2025**
* **Real-Time Financial News Intelligence Pipeline** *(Hugging Face Transformers, Vertex AI Auto Scheduler, BeautifulSoup, BigQuery, Power BI, Python)*
  * *Architecture:* Automated scraping and NLP pipeline ingesting 600+ articles daily from 12+ sources on an hourly schedule, extracting financial entities via a multilingual Transformer NER model (80–90% F1-score) with parallel processing and post-NER deduplication into BigQuery.
  * *Best fit for:* Batch vs. stream scheduling, burst worker sizing, multilingual token economics, encoder vs. decoder latency, and OLAP storage.
* **AI Video Repurposing Engine** *(Gemini API, Prompt Engineering, FastAPI, moviepy, Docker, Google Cloud Run, Streamlit)*
  * *Architecture:* Containerized LLM video processing pipeline on Cloud Run that analyzes long-form video, selects high-value segments (~84% precision), and cuts clips automatically—reducing manual editing effort by ~85%.
  * *Best fit for:* Long-running async jobs, claim-check pattern, Cloud Run cold starts/autoscaling, and multimodal token budgeting.
* **Sales Intelligence RAG Platform** *(RAG, Web Scraping, Gemini, Streamlit, Docker, Cloud Run)*
  * *Architecture:* GenAI market intelligence tool combining live web scraping, PDF RAG chat, and financial summarization integrated into the internal CMS portal, cutting pre-call research from hours to minutes.
  * *Best fit for:* Low-latency RAG retrieval, singleflight coalescing, prompt prefix caching, and context-window management.
* **Enterprise Reporting Automation Pipeline** *(PySpark, Microsoft Fabric, BigQuery, Vertex AI, Selenium, BeautifulSoup, pywinauto)*
  * *Architecture:* End-to-end distributed data pipelines automating cross-department advertiser analysis, opportunity tracking, and KPI dashboards—saving 3,500+ man-hours annually.
  * *Best fit for:* Distributed partitioning, shuffle bottlenecks, fault-tolerant ETL, and warehouse schema design.

---

## 2. Standard 3-Tier Article Structure

Every Fundamental (`fund-XX.md`) or Session (`session-XX.md`) follows this **3-Tier structure**, mapping directly to the portal's **Blue / Teal / Purple** Reading Path Bar on both Web and Android.

### Header: Title & Intro Callout (`> Blockquote`)
* Start with `# Title`, followed immediately by a `>` blockquote with **3 crisp bullets**:
  * **Prerequisites:** 2–3 foundational ideas strictly from **earlier** weeks/sessions, each with a 1-line plain reminder.
  * **Plain-English Core:** What this topic solves in one jargon-free sentence.
  * **Running Example Product:** One plain sentence introducing the product (max 2–3 simple numbers, zero acronyms).

---

### Tier 1 · Fast Track (~10 min · Blue)
Use H2 heading: `## Tier 1 · Fast Track: <Short Topic Name>`

Goal: A reader with zero prior exposure to this topic finishes Tier 1 with a **rock-solid mental model** and zero overwhelm (`700–1,400` words total for the prose before `### 3-Point Recap`).

1. **`### The Problem`** — 1–2 short, plain-English paragraphs showing what visibly breaks with the naive approach on your running example product. Zero technical jargon.
2. **`### How It Works: Step by Step`** — **3 to 5 numbered subsections** (`#### 1. ...` through `#### 5. ...`), ~120–180 words each:
   * Start each step with the simple problem or question it solves.
   * Show one **tiny concrete example** (a short sentence, 1 page, 3 items) so the reader can trace it mentally.
   * Name the official technical term naturally at the end of the step once the idea is clear.
   * Keep paragraphs short (2–4 sentences max) and spacious.
3. **`### Visual Blueprint`** — Short numbered trace (`1 → N`) directly above one clean `mermaid` diagram (`5–8` nodes max, `flowchart TD` or `flowchart LR`), using only concepts already taught in Tier 1.
4. **`### Jargon Table`** — **Maximum `6–8` rows** (strictly the core terms introduced in Tier 1). Powers inline hover/tap glossary tooltips across Web and Android:
   ```markdown
   | Plain-English Idea | Technical Term | 1-Line Definition |
   | :--- | :--- | :--- |
   ```
5. **`### Explain It in Layers`** — Renders as one compact tabbed switcher (keep each tab crisp—never a 100-word wall of clauses!):
   * `- **One Line (Explain to a 12-Year-Old):**` 1 plain sentence, zero jargon.
   * `- **One Paragraph (Explain to a Non-Backend Engineer):**` 2–3 calm plain sentences.
   * `- **Engineer Version:**` 2 crisp, accurate sentences using only terms defined in this article.
6. **`### 3-Point Recap`** — Exactly `3` short, memorable bullet takeaways.
7. **`### Quick Check (2 Questions)`** — Inline interactive quiz block backed by `src/data/quizzes.json` (`"tier": "fast-track"`). **Zero forward leaks:** Both questions MUST be 100% answerable using only Tier 1!
   ````markdown
   ```quiz-check
   count: 2
   ```
   ````

---

### Tier 2 · Deep Dive (Optional, ~15 min · Teal)
Use H2 heading: `## Tier 2 · Deep Dive: <Short Topic Name>`

Goal: Explain **how the mechanics and numbers actually work in production**, starting from 1 unit and scaling up cleanly. Briefly remind any Tier 1 term on first appearance in Tier 2 for readers who jump straight here.

1. **`### Mechanics & Numbers Behind Each Step`** — 2 to 4 clearly numbered deep-dive sections:
   * Each core idea gets a **1–2 sentence analogy** followed immediately by `**Where the analogy breaks:** ...`.
   * Always work through **1 request / 1 document** first before multiplying to fleet scale.
   * Show a **1-line derivation** for every calculated number—never drop unexplained intermediate values.
   * Include concrete before/after worked examples (e.g., actual text split, actual version swap) where helpful.
2. **`### Live Calculator`** *(include when specified in `CURRICULUM_SCOPE.md`)* — Embed the formula-synced calculator card:
   ````markdown
   ```calculator
   id: <calculator-id>
   ```
   ````
3. **`### Trade-Off Table`** — Crisp Markdown table comparing 4–5 design options with **`When to Pick / Winner`** and **`Watch Out For (The Trap)`** columns. Keep cells scannable (1–2 short clauses each).
4. **`### Production Failure Stories`** — Exactly `2` realistic incidents (`#### Failure 1: ...`, `#### Failure 2: ...`), each with:
   * What breaks and why (clear cause → effect).
   * **Detection:** Exact signals/alerts that catch it.
   * **Fixes:** 2 actionable engineering fixes.
5. **`### Complete Runnable Code (Python)`** — **`25` to `65` lines** of clean, idiomatic, standalone Python (`python3`-runnable, zero placeholders, **one statement per line—no semicolon cramming**). Matches the Live Calculator 1:1 when a calculator is present, or demonstrates the core production pattern cleanly.

---

### Tier 3 · Interview Mode (Optional, ~5–10 min · Purple)
Use H2 heading: `## Tier 3 · Interview Mode: <Short Topic Name>`

1. **`### Why Interviewers Care`** — Open with a `>` blockquote containing:
   * **Why Interviewers Care:** What signal separates a strong senior candidate here.
   * **The 10-Second Mental Model:** One memorable sentence to anchor under pressure.
2. **`### Real-World Project Tie-Ins`** — `1–2` genuinely relevant Deloitte or Network18 projects explaining how this exact pattern operated in production and how to defend it at 100× scale.
3. **3 Practice Questions (`### Q1: ...`, `### Q2: ...`, `### Q3: ...`)** — 1 foundational, 1 failure/edge-case, 1 AI-scale trade-off. Each formatted as:
   * `- **What the interviewer is testing:**` 1 sentence on the hidden signal.
   * `- **How to answer simply:**` followed by a `> "..."` blockquote in natural spoken English ready to say aloud.
   * `- **Likely Follow-Up Probe:**` the double-click question + a crisp 2-sentence answer.
4. **`### 60-Second Rapid Fire`** — Exactly `3` lightning Q&As (`- **Q: ...**` / `  - **A:** ...`) for fast pre-interview recall.

---

## 3. Formatting, Diagram & Audit Rules

1. **Mermaid Diagrams (`MermaidDiagram.tsx` & Android `WebView`):**
   * Use only `flowchart TD` or `flowchart LR`.
   * Keep Tier 1 diagrams clean (`5–8` nodes max).
   * **Always wrap node labels in double quotes** if they contain parentheses, slashes, colons, or `\n`:
     * Good: `NodeA["1. Prefill\nRead Prompt in Parallel"]`
     * Bad: `NodeA[1. Prefill (Parallel)]`
   * **Never use parentheses inside edge labels (`|...|`):** Use hyphens instead (`|Step 1 - Sync Write|`).
2. **Inline Code & Pills (Backtick Diet):**
   * Target **`<= 4` backticks per `100` words** across prose.
   * Wrap real technical identifiers, formulas, CLI flags, and key numeric anchors (`TTFT`, `top_k`, `R + W > N`, `< 40ms`) in backticks; leave everyday counts and percentages (`100 million`, `3 retries`, `12%`) as clean plain text.
3. **Automated Audit:** Before committing any article, run:
   ```bash
   node scripts/audit-articles.mjs src/content/sessions/session-XX.md
   ```
   Confirm `0` errors: Tier 1 beginner prose under `1,500` words, Jargon Table `<= 8` rows (warning > 8, error > 10 for new v2 articles), backtick density clean, Python snippet `25–65` lines with no semicolon-crammed lines and executes cleanly with `python3`, all 3 tiers in monotonic order, and 2 Tier 1-aligned `"tier": "fast-track"` quiz questions in `src/data/quizzes.json`.
