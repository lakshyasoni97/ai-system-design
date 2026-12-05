# Content Authoring & Teaching Guidelines (3-Tier Blueprint)

Use this guide whenever authoring or upgrading **Fundamentals (`src/content/fundamentals/fund-XX.md`)** or **Study Sessions (`src/content/sessions/session-XX.md`)**.

---

## 1. Core Persona & Teaching Rules

Write every article for **a beginner who wants to go fast**, using plain, everyday language first while teaching **every technical term by the end**:

1. **Start From the Problem, Not a Term:** Open with a concrete scenario where the concept is missing and something visibly hurts. Never open with jargon or textbook definitions.
2. **Ask 3–5 Guiding Questions & Name It Last:** Walk the reader through 3–5 Socratic steps (`**🤔 Question N: ...**` → short plain answer) so they "discover" the fix before you reveal the official technical name at the end.
3. **Close the Beginner Section With 3 Explanations:**
   - **One Line (Explain to a 12-Year-Old):** Everyday words only; zero technical jargon.
   - **One Paragraph (Explain to a Non-Backend Engineer):** Plain flow with light terms explained inline.
   - **Engineer Version:** Precise architectural definition using accurate terminology.
4. **One Running Example Product for Every Number:** Pick **one concrete example product** at the top of the article (for example, *"an internal AI support assistant for a 50,000-employee bank"*) and derive **every single number** across Tiers 1, 2, and 3 from that same product so math compounds logically instead of shifting examples.
5. **Short Analogies + Where Each Analogy Breaks:** Keep every analogy to **1–2 crisp sentences**, never a sprawling multi-paragraph story. Immediately follow every analogy with a single line starting with `**Where the analogy breaks:**` explaining what the real system does differently.
6. **Define Every New Term on First Appearance in Each Section:** Define each technical term in plain English the first time it appears in **each tier** (use full plain-language definitions in Tier 1, and brief parenthetical reminders on first appearance in Tiers 2 and 3 so readers jumping directly to Deep Dive or Interview Mode never get lost).
7. **Never Invent Statistics:** Do not cite unverified percentages or claims like *"80% of teams fail at..."*. Use qualitative wording (*"most teams"*) or explicitly labeled back-of-the-envelope assumptions tied to your running example product.
8. **Interactive Formula-Synced Calculators (Wherever Applicable):** Whenever the topic has a core mathematical formula with competing constraints (such as compute vs. KV-cache memory, RPM vs. TPM, or shard RAM vs. shard QPS), include a `` ```calculator `` block in Tier 2 whose formulas and defaults match the runnable Python code 1:1 and explicitly highlight **which limit is binding**.
9. **Zero Placeholders:** Never write `# TODO`, `# ... rest of implementation`, or stub functions.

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
  * *Architecture:* Automated scraping and NLP pipeline ingesting `600+` articles daily from `12+` sources on an hourly schedule, extracting financial entities via a multilingual Transformer NER model (`80–90%` F1-score) with parallel processing and post-NER deduplication into BigQuery.
  * *Best fit for:* Batch vs. stream scheduling, burst worker sizing, multilingual token economics, encoder vs. decoder latency, and OLAP storage.
* **AI Video Repurposing Engine** *(Gemini API, Prompt Engineering, FastAPI, moviepy, Docker, Google Cloud Run, Streamlit)*
  * *Architecture:* Containerized LLM video processing pipeline on Cloud Run that analyzes long-form video, selects high-value segments (`~84%` precision), and cuts clips automatically—reducing manual editing effort by `~85%`.
  * *Best fit for:* Long-running async jobs, claim-check pattern, Cloud Run cold starts/autoscaling, and multimodal token budgeting.
* **Sales Intelligence RAG Platform** *(RAG, Web Scraping, Gemini, Streamlit, Docker, Cloud Run)*
  * *Architecture:* GenAI market intelligence tool combining live web scraping, PDF RAG chat, and financial summarization integrated into the internal CMS portal, cutting pre-call research from hours to minutes.
  * *Best fit for:* Low-latency RAG retrieval, singleflight coalescing, prompt prefix caching, and context-window management.
* **Enterprise Reporting Automation Pipeline** *(PySpark, Microsoft Fabric, BigQuery, Vertex AI, Selenium, BeautifulSoup, pywinauto)*
  * *Architecture:* End-to-end distributed data pipelines automating cross-department advertiser analysis, opportunity tracking, and KPI dashboards—saving `3,500+` man-hours annually.
  * *Best fit for:* Distributed partitioning, shuffle bottlenecks, fault-tolerant ETL, and warehouse schema design.

---

## 2. Standard 3-Tier Article Structure

Every Fundamental (`fund-XX.md`) or Session (`session-XX.md`) follows this exact **3-Tier structure**, mapping directly to the portal's **Blue / Teal / Purple** Reading Path Bar and left-side headings outline.

### Header: Title & Intro Callout (`> Blockquote`)
* Start with `# Title` (note: the web reader renders the page title separately, so follow `# Title` immediately with a `>` blockquote).
* Inside the `>` blockquote, include **3 crisp bullets**:
  * **Prerequisites:** `2–3` foundational ideas, each with a 1-line plain reminder.
  * **Plain-English Core:** What this topic solves in one jargon-free sentence.
  * **Running Example Product:** The single product used for every number in the article.

---

### Tier 1 · Fast Track (~10 min · Blue)
Use H2 heading: `## Tier 1 · Fast Track: <Short Topic Name>`

1. **Beginner Explanation (MUST stay under `900` words total, excluding the Jargon Table):**
   * `### The Problem` — Plain-English story showing why the naive approach hurts on your running example product. No technical jargon yet.
   * `### Socratic Ladder: Discovering <Concept>` — `3–5` bold guiding questions (`**🤔 Question 1: ...**`) followed by short plain answers.
   * `### Naming What You Just Invented` — Reveal the official technical terms mapped back to the steps the reader just discovered.
2. **`### Jargon Table`** — Placed immediately after `### Naming What You Just Invented` (and **before** `Explain It in Layers`, `3-Point Recap`, `Quick Check`, and `Visual Blueprint`) so every technical term and acronym is defined upfront. This table also powers the reader's inline hover/tap glossary tooltips. Every acronym or technical term used in `Explain It in Layers` (including `Engineer Version`), `3-Point Recap`, `Visual Blueprint`, or `60-Second Rapid Fire` **must** appear in this table or be defined inline on first appearance:
   ```markdown
   | Plain-English Idea | Technical Term | 1-Line Definition |
   | :--- | :--- | :--- |
   ```
3. **`### Explain It in Layers`** — Three bullets:
   * `- **One Line (Explain to a 12-Year-Old):** ...`
   * `- **One Paragraph (Explain to a Non-Backend Engineer):** ...`
   * `- **Engineer Version:** ...`
4. **`### 3-Point Recap`** — Exactly `3` crisp bullet points summarizing the core takeaway.
5. **`### Quick Check (2 Questions)`** — Include the interactive fenced block so the portal embeds the 2 Fast-Track questions inline with immediate per-option feedback and trap labels (backed by `src/data/quizzes.json` with `"tier": "fast-track"`):
   ````markdown
   ```quiz-check
   count: 2
   ```
   ````
6. **`### Visual Blueprint`** — Numbered steps (`1 → N`) directly above one clean `mermaid` diagram (`flowchart TD` or `flowchart LR`), using only concepts already introduced in Tier 1.
7. **`### 60-Second Rapid Fire`** — Exactly `3` ultra-short Q&As (`- **Q: ...**` / `  - **A:** ...`) to lock in retention before moving on.

---

### Tier 2 · Deep Dive (Optional, ~15–20 min · Teal)
Use H2 heading: `## Tier 2 · Deep Dive: <Short Topic Name>`

Remember: define any technical term briefly on first appearance inside Tier 2 for readers who jump straight here.

1. **`### The Numbers Behind Each Step`** — Walk through the mechanics and step-by-step math using **only the running example product**. Every concept uses a **short analogy (1–2 sentences)** followed immediately by `**Where the analogy breaks:** ...`. Include a brief timestamped trace if helpful to illustrate race conditions or burst failures.
2. **`### Live Calculator`** *(include wherever math/trade-off sizing applies)* — Embed the formula-synced calculator card:
   ````markdown
   ```calculator
   id: <calculator-id>
   ```
   ````
3. **`### Trade-Off Table`** — Markdown table comparing design choices with **`When to Pick / Winner`** and **`Watch Out For (The Trap)`** columns.
4. **`### Production Failure Stories`** — Exactly `2` production failures (`#### Failure 1: ...`, `#### Failure 2: ...`), each structured with:
   * What happens in production (concrete numbers on the running example product or realistic incident).
   * **Detection:** Exact metrics/alerts that catch it.
   * **Fixes:** Actionable engineering mitigations.
5. **`### Complete Runnable Code (Python)`** — **Between `25` and `45` lines** (strictly verified by the audit script). Zero placeholders, runnable standalone with `python3`, heavy inline comments explaining *why*, and **exact formula + default parity** with the Live Calculator above.

---

### Tier 3 · Interview Mode (Optional, ~5–10 min · Purple)
Use H2 heading: `## Tier 3 · Interview Mode: <Short Topic Name>`

1. **`### Why Interviewers Care`** — Open with a `>` blockquote containing:
   * **Why Interviewers Care:** What signal separates a senior/staff candidate here.
   * **The 10-Second Mental Model:** One memorable sentence to anchor under pressure.
2. **`### Real-World Project Tie-Ins`** — `1–2` genuinely relevant Deloitte or Network18 projects explaining how the exact pattern operated in production and how to defend it at `100×` scale.
3. **3 Practice Questions (`### Q1: ...`, `### Q2: ...`, `### Q3: ...`)** — 1 foundational, 1 failure/edge-case, 1 AI-scale trade-off. Each formatted as:
   * `- **What the interviewer is testing:**` 1 sentence on the hidden signal.
   * `- **How to answer simply:**` followed by a `> "..."` blockquote written in natural spoken English ready to say aloud.
   * `- **Likely Follow-Up Probe:**` the double-click question + crisp 2-sentence answer.

---

## 3. Formatting, Diagram & Audit Rules

1. **Mermaid Diagrams (`MermaidDiagram.tsx` & Android `WebView`):**
   * Use only `flowchart TD` or `flowchart LR`.
   * **Always wrap node labels in double quotes** if they contain parentheses, slashes, colons, or `\n`:
     * Good: `NodeA["1. Prefill\nCompute-Bound"]`
     * Bad: `NodeA[1. Prefill (Compute-Bound)]`
   * **Never use parentheses inside edge labels (`|...|`):** Use hyphens instead (`|Step 1 - Sync Write|`).
2. **Inline Code & Pills:** Wrap config keys, formulas, latencies, and commands in single backticks (e.g. `` `TTFT` ``, `` `R + W > N` ``, `` `SET NX EX` ``) so Active Recall cloze mode can mask them cleanly.
3. **Automated Audit:** Before committing any migrated article, run:
   ```bash
   node scripts/audit-articles.mjs src/content/fundamentals/fund-XX.md
   ```
   Confirm `0` errors: beginner explanation `< 900` words, code block `25–45` lines, all 3 tiers present, `2` Fast-Track quiz questions in `src/data/quizzes.json` with `"tier": "fast-track"`, and Python snippet executes cleanly with `python3`.
