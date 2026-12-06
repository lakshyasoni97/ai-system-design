# Document Parsing & Ingestion Pipelines at Scale

> - **Prerequisites:**
>   - **Queues, Idempotency & Dead Letter Queues (`fund-04`):** Decouple slow jobs with queues, make retries safe with version keys, and move repeat crashers into a side quarantine bin.
>   - **Object Storage & Claim-Check (`fund-03`, `fund-04`):** Keep large raw files in cheap cloud storage (`GCS` / `S3`) and send only small file links over your queue.
>   - **Tokens & Model Cost (`session-21`):** Sending images to a Vision-Language Model uses far more compute and money than reading native digital text, so routing every page blindly breaks budgets.
> - **Plain-English Core:** Before an AI assistant can search millions of company files, an ingestion pipeline must extract clean text, tables, and charts cheaply, drop duplicates, swap updated versions cleanly, hide deleted files fast, and quarantine broken documents.
> - **Running Example Product:** An enterprise legal and slide knowledge hub indexing 100 million mixed company PDFs, scanned contracts, financial tables, and presentation decks.

---

## Tier 1 · Fast Track: Document Parsing & Ingestion

### The Problem

Your company wants an AI assistant that can answer questions across 100 million internal files: typed legal PDFs, scanned wet-signed contracts, multi-column financial tables, and slide decks full of charts.

You start with a simple Python PDF text reader. On clean typed pages it finishes in milliseconds. Then real company data arrives, and everything breaks at once:

- Scanned contracts come out completely blank—with zero error thrown.
- Two-column financial tables scramble numbers across columns and silently drop negative parentheses.
- Slide charts vanish into thin air.
- Twelve percent of the archive is near-identical copies of the same boilerplate deck.
- When Legal deletes a confidential memo, old search hits keep showing up; and when one corrupted blueprint crashes a worker out of memory, the queue hands that exact file to every healthy server until the entire pipeline stalls.

### How It Works: Step by Step

#### 1. Route Every Page to the Cheapest Reader That Can Handle It

A tempting shortcut is to screenshot every single page and feed all 800 million pages to a Vision-Language Model (**`VLM`**). Vision models read scans, tables, and charts accurately—so why not use one everywhere?

Cost and speed. At 25 cents per 1,000 pages, sending all 800 million pages to a `VLM` costs **$200,000**—even though 60% of pages are plain digital text that a free CPU library reads in under 3 milliseconds.

Instead, inspect each page cheaply first (does it have real selectable text? large embedded images? multi-column boxes?) and route by difficulty:

1. **Digital text pages (60%):** Read directly on CPU via **Text-Layer Extraction** (`PyMuPDF` / `pdfium`).
2. **Scanned pages (25%):** Read pixels into text using **OCR** (Optical Character Recognition).
3. **Dense tables & multi-column layouts (10%):** Use a **Layout Model** (like `Docling`) to preserve reading order and export tables as clean Markdown or HTML rows.
4. **Slide decks & charts (5%):** Send *only* these visual pages to a **`VLM`** to extract structured chart values and slide takeaways.

This strategy—**Complexity-Routed Parsing**—cuts our visual AI spend from $200,000 down to under $9,000 while keeping tables and charts accurate.

#### 2. Skip Duplicate Work Before You Pay to Parse or Embed

Company drives are full of copies: the exact same PDF emailed to 40 folders, or a 30-slide deck where someone fixed one typo on Slide 12.

Handle both cases cleanly with two fingerprints:

- **Exact & Per-Page Fingerprints (`SHA-256`):** Compute a cryptographic hash of each page. When Slide 12 changes, Slides 1–11 and 13–30 match their saved hashes and get skipped completely.
- **Near-Duplicate Fingerprints (`MinHash` / `SimHash`):** Compute a fuzzy word-overlap signature per document. If a syndicated memo or copied boilerplate deck overlaps 85%+ with an already-indexed file, drop it before paying for parsing or storage.

At this same stage—before any text is indexed—the pipeline also plugs in two security hooks: masking sensitive secrets (`PII` scrubbing, covered in Week 7, Session 18) and recording each file's folder permissions (`ACL` capture, covered in Week 3, Session 08).

#### 3. Swap Versions Cleanly and Hide Deletes Instantly

Suppose Legal edits a 30-page contract down to 22 pages. If your pipeline simply overwrites chunk slots 1 through 22 in place, old chunks 23 through 30 survive forever as **zombie chunks**—leaking deleted clauses into AI answers.

To prevent ghost data, track every document in a central relational ledger called a **Document Manifest** (`doc_id → active_version, chunk_ids`):

1. Write all new chunks under a fresh version tag (`v2`) without touching `v1`.
2. Flip `active_version` from `v1` to `v2` in one atomic database update.
3. Delete the old `v1` chunk IDs cleanly in the background.

What if Legal *deletes* a confidential memo at noon? Purging vectors across search shards can take minutes. Instead, immediately add `doc_id` to a tiny, fast query-time blocklist called a **Tombstone** (hiding the document in under 50 ms) while background workers finish erasing the stored records.

#### 4. Survive Poison Files and Catch Silent Corruption

At 2 AM, a corrupted 600-DPI blueprint arrives. The worker tries to render it, runs out of RAM, and dies before acknowledging the queue message. Without protection, the queue immediately hands that same poison file to the next worker until your whole fleet crash-loops.

Three guardrails stop poison files cold:

- **Claim-Check & Idempotency:** Keep heavy files in object storage, pass only small file links on the queue, and key every job on `(doc_id, source_etag)` so retries never duplicate records.
- **Bounded Workers + `DLQ`:** Run each page inside strict memory and time limits; after 3 failed attempts, move the file into a **Dead Letter Queue (`DLQ`)** for human inspection so healthy files keep flowing.
- **Ingestion QA Sampling:** Zero crashes does not mean clean text—remember how naive extractors return empty strings on scans with zero error! Track simple health signals per page (characters per page, readable character ratio, empty-page rate) and audit a small daily sample (e.g., 0.5%) against rendered page images.

### Visual Blueprint

Follow one company document through the ingestion factory from source connector to verified index:

1. **Step 1 (Sync & Claim-Check):** Save raw bytes in cloud storage, record permissions, and enqueue a lightweight link (route delete events straight to the `Tombstone` blocklist).
2. **Step 2 (Dedup Check):** Skip unchanged versions via the `Document Manifest`, drop near-duplicate copies via `MinHash`, and skip unchanged pages via per-page `SHA-256`.
3. **Step 3 (Complexity Router):** Inspect cheap page metadata to send 85% of pages to fast CPU workers (`Text + OCR`) and only 15% to GPU/API workers (`Layout + VLM`).
4. **Step 4 (Poison Isolation):** Enforce per-page memory/time caps; quarantine files crashing 3 times into the `DLQ`.
5. **Step 5 (Atomic Version Swap):** Stage `v2` chunks, flip `active_version` in the `Document Manifest`, and purge old `v1` chunks.
6. **Step 6 (Quality Audit):** Emit per-page text health metrics and run daily image-vs-text QA sampling.

```mermaid
flowchart TD
    SRC["1. Source Sync\nStore Raw File in GCS or S3"] -->|Link to Queue| Q["Job Queue\nMax 3 Attempts"]
    SRC -->|Delete Event| TOMB[("Tombstone Blocklist\nInstant Hide + Async Purge")]
    Q -->|3x Crash| DLQ["4. Dead Letter Queue\nQuarantine Poison File"]
    Q --> DEDUP["2. Manifest + Dedup\nSHA-256 & MinHash"]
    DEDUP --> RTR{"3. Complexity Router\n85% CPU vs 15% GPU"}
    RTR -->|Text 60% + OCR 25%| CPU["CPU Pool\nText-Layer + OCR"]
    RTR -->|Tables 10% + Slides 5%| GPU["GPU Pool\nLayout Model + VLM"]
    CPU & GPU --> SWAP[("5. Document Manifest\nAtomic v2 Swap + Purge v1")]
    SWAP -.->|Daily Sample| QA["6. Ingestion QA\nBlank-Scan & Table Checks"]
```

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Pick cheapest accurate parser | **Complexity-Routed Parsing** | Inspects cheap page hints to route digital text to CPU, scans to `OCR`, tables to Layout Models, and charts to a `VLM`. |
| Reading digital vs. scanned text | **Text-Layer Extraction vs. `OCR`** | Fast CPU extraction for embedded text vs. Optical Character Recognition for scanned page pixels. |
| AI reader for charts and slides | **`VLM` (Vision-Language Model)** | Multimodal model that converts visual charts, diagrams, and slide layouts into structured text. |
| Spotting near-identical copies | **`MinHash` / `SimHash`** | Fuzzy word fingerprints that catch 85%+ overlapping documents without comparing every pair. |
| Version ledger for safe edits | **Document Manifest** | Relational table tracking `doc_id -> active_version, chunk_ids` for atomic updates with zero zombie chunks. |
| Instant hide on delete | **Tombstone** | Fast query-time deny-set that hides deleted documents in under 50 ms while async cleanup runs. |
| Quarantine bin for crashers | **`DLQ` (Dead Letter Queue)** | Side queue holding corrupt poison files after bounded retries so healthy documents never stall. |
| Catching silent blank parses | **Ingestion QA Sampling** | Automated text-health checks plus daily image-vs-output audits to catch silent extraction corruption. |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** Before filing 100 million messy folders into a smart library, send typed pages to a fast scanner, send charts to an art reader, toss duplicate copies, quarantine jammed pages, and shred outdated sheets cleanly.
- **One Paragraph (Explain to a Non-Backend Engineer):** Search quality starts with clean ingestion. Our pipeline stores raw files in cloud storage, drops duplicates with fingerprints, and routes each page to the cheapest accurate reader—CPU extraction for typed text, OCR for scans, layout models for tables, and Vision LLMs only for slides and charts. A version ledger swaps edited documents atomically, tombstones hide deleted files immediately, and a Dead Letter Queue isolates corrupt crashers.
- **Engineer Version:** Scalable ingestion is an idempotent, Claim-Check queue pipeline combining **Complexity-Routed Parsing** (`Text-Layer -> OCR -> Layout -> VLM`), `SHA-256` and `MinHash` deduplication, transactional **Document Manifest** version swaps with sub-50 ms **Tombstones**, bounded **`DLQ`** isolation, and stratified **Ingestion QA Sampling**.

### 3-Point Recap

- **Route by page complexity, not one parser for everything:** Send digital text and scans to CPU pools and reserve Vision LLMs strictly for charts and slides—cutting backfill cost by over 20×.
- **Track versions and deletes explicitly:** Pair a `Document Manifest` (atomic version swaps) with instant `Tombstones` so edits never leave zombie chunks and deletes vanish in milliseconds.
- **Isolate poison files and verify output quality:** Combine Claim-Check queues, idempotent version keys, bounded retries into a `DLQ`, and automated text-health QA so silent blank scans never slip through.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

---

## Tier 2 · Deep Dive: Parsing Economics, Capacity Math & Resilience (Optional)

In Tier 1, we designed the ingestion architecture. Now let's look at how to represent tricky non-prose content cleanly, walk through the **72-hour backfill math** for our **100-million-document Enterprise Legal & Slide Knowledge Hub**, and see how worker pools shift when your document mix changes.

### Mechanics & Numbers Behind Each Step

#### 1. Representing Non-Prose Content — "Airport Customs Lanes"

- *Analogy:* An airport does not unpack every suitcase by hand—digital passports breeze through a 2-second e-gate, regular bags hit an X-ray belt, and only unusual crates go to a specialist inspector.
- **Where the analogy breaks:** Unlike physical luggage checked once at the door, our router inspects cheap PDF/XML metadata (`char_count`, image area ratio, vector draw commands) in under 2 ms *before* rendering pixels—and for visual slides, passes **both** a rendered image and raw XML text into the `VLM` (**dual-input grounding**) so dense chart numbers never hallucinate.

How each tricky format should be extracted before chunking:

- **Tables:** Reconstruct merged headers and rows into Markdown or compact HTML `<table>` via a layout model (`Docling`), paired with a short plain-English summary for semantic search. For giant 50+ row financial spreadsheets, load typed rows into a SQL database (Postgres/DuckDB) and index only the schema plus summary card.
- **Charts & Images:** Render at 150 DPI (~1,200–1,600 px long edge—sharp enough for axis labels without wasting 4K vision tokens), extract structured data (`chart_type`, axes, units, values, takeaway) via `VLM`, and save the image link so the UI can show the source graphic.
- **Slides:** Unzip `.pptx` XML to hash each slide individually (`SHA-256` delta updates), skip repeated boilerplate cover/disclaimer slides, and use `VLM` + XML grounding to preserve 2×2 matrices and flow arrows.

#### 2. 72-Hour Backfill Math — Starting From 1 Document to 100 Million

- *Analogy:* Paving a highway before opening weekend depends on your slowest crew—if bridge builders lay 6 meters/hour while asphalt trucks lay 45 meters/hour, adding more asphalt trucks will not finish the road on time.
- **Where the analogy breaks:** Road crews are fixed, whereas ingestion runs independent `CPU Text/OCR` and `GPU Layout/VLM` worker pools behind separate queues—so either pool can become the binding bottleneck depending on your scan mix.

Let's start with **1 average document** (8 pages): 60% digital text (4.8 pages), 25% scans (2.0 pages), 10% tables (0.8 pages), and 5% slides/charts (0.4 pages). Now scale to **100 million documents** inside a **72-hour backfill window** (`72 × 3,600 = 259,200` seconds), assuming 12% near-duplicates dropped upfront:

1. **Effective pages after deduplication:**
   - Naive all-VLM cost: `100M docs × 8 pages = 800M pages`. At `$0.25 / 1,000 pages`, that costs **$200,000**.
   - After dropping 12% near-duplicates: `100M × 0.88 = 88M` unique docs → `88M × 8 = 704M` effective pages.
2. **CPU Pool (`Text 60% + OCR 25% = 85%` of pages):**
   - Total CPU pages: `704M × 0.85 = 598.4M` pages.
   - Required speed: `598.4M ÷ 259,200s ≈ 2,309` pages/sec.
   - At 45 pages/sec per CPU worker, raw count is `2,309 ÷ 45 = 51.3` workers. With 30% headroom (`× 1.3`, rounded up): **`67` CPU workers**.
3. **GPU Pool (`Layout 10% + VLM 5% = 15%` of pages):**
   - Total GPU pages: `704M × 0.15 = 105.6M` pages (of which `5% = 35.2M` call the `VLM` API).
   - Required speed: `105.6M ÷ 259,200s ≈ 407.4` pages/sec.
   - At 6 pages/sec per GPU worker, raw count is `407.4 ÷ 6 = 67.9` workers. With 30% headroom (`× 1.3`, rounded up): **`89` GPU workers**.
4. **Binding Limit & Cost:**
   - **GPU Layout/VLM Fleet** (`89 >= 67` workers) is the binding bottleneck.
   - `VLM` API spend: `(35.2M ÷ 1,000) × $0.25 = $8,800`—**22.7× cheaper** than $200,000!
   - *When the bottleneck flips:* On a scan-heavy legacy archive (55% OCR at 15 pages/sec/worker, 3% VLM), CPU demand jumps to **212 workers** vs. 59 GPU workers, flipping the binding limit to the **CPU Text/OCR Fleet**.

#### 3. Deduplication, Incremental Churn & Safe Retries — "Git Pointers"

- *Analogy:* Overwriting a live document chunk-by-chunk is like swapping pages in a library book while readers are quoting it; a `Document Manifest` works like a Git branch pointer—build the full new version first, then flip the pointer atomically.
- **Where the analogy breaks:** Git keeps old commits forever, whereas enterprise search must hide deleted files immediately via a `< 50ms` Redis/Postgres `Tombstone` deny-set and purge superseded `v1` chunk IDs so storage never bloats.

How near-duplicate detection and steady-state daily updates behave in production:

- **MinHash LSH vs. SHA-256:** Slice normalized text into 5-word shingles. `MinHash` hashes each document into compact bands so documents with 85%+ word overlap collide in constant time without comparing 100M files pairwise. Never use `MinHash` across versions of the *same* `doc_id`—it would miss a single changed dollar clause! Use per-page `SHA-256` for intra-document edits.
- **Steady-State Daily Churn:** After the 72-hour backfill finishes, 200,000 daily updates (`1.6M` raw pages/day, ~1.4M post-dedup) average only ~16 pages/sec (~49 pages/sec during 3× daytime spikes). That needs just 2 CPU and 2 GPU workers on a high-priority `ingest-realtime` queue, kept strictly isolated from bulk backfill traffic.
- **Security Integration Hooks:** Apply deterministic regex/entity scrubbing (`PII`, covered in Week 7, Session 18) *before* text is chunked or logged, and capture folder permission groups (`ACL`, covered in Week 3, Session 08) in the same connector sync using default-deny if permissions are missing.

### Live Calculator

Test how document mix (scans vs. slides), deduplication rate, and backfill deadlines shift worker demand between the CPU and GPU fleets:

```calculator
id: session-22-ingestion
```

### Trade-Off Table

| Design Choice | Typical Speed & Cost (1k pages) | Tables & Visuals | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **Native Text Layer** (`PyMuPDF` / `pdfium`) | ~1–3s CPU · ~$0.001 | Drops charts; scrambles multi-column tables | **Winner for clean digital single-column prose (60%).** | Returns an empty string on scanned PDFs with zero error thrown. |
| **OCR + Layout Model** (`PaddleOCR` + `Docling`) | ~60–160s CPU/GPU · ~$0.02–$0.05 | Preserves reading order and standard tables | **Winner for wet-signed scans (25%) and legal tables (10%).** | Cannot interpret arrows in diagrams or unlabeled stacked chart bars. |
| **Hybrid `VLM` Parse** (Vision + XML) | ~3–8 min API · ~$0.25 (Batch) | Preserves 2×2 slide matrices, charts, and flowcharts | **Winner for selective visual pages (5%) with XML grounding.** | Running all 800M pages costs $200,000; raw images without XML risk digit drift. |
| **Manifest Version Swap + Tombstones** | ~2 ms DB txn + <50 ms hide | Zero mixed-version or ghost reads | **#1 Winner for all production incremental indexing.** | In-place `doc_id:idx` overwrites leave orphaned zombie chunks when docs shrink. |

### Production Failure Stories

#### Failure 1: Silent Blank Scans & Mangled Accounting Tables (0% Crash Rate, Broken Search)
During onboarding of 25 million scanned vendor contracts and custom-font PDFs, a naive `pypdf` worker exits `0` (`HTTP 200 OK`) on every file. It emits zero chunks for scanned PDFs, outputs garbled characters on broken font maps, reads two-column fee tables horizontally across columns, and drops accounting parentheses—turning `(4.2M)` loss into `4.2M` profit. Alerts stay green while Legal misses a quarter of all contracts.

- **Detection:** Alert when `chars_per_page < 30` on pages larger than 25 KB, `alphanumeric_ratio < 0.65`, `zero_chunk_nonempty_docs` rises, or the daily 0.5% `VLM` QA audit drops below 95% numeric fidelity.
- **Fixes:**
  1. Auto-escalate low-character or garbled pages from CPU Text-Layer extraction to `OCR` / Layout / `VLM` instead of marking the file indexed.
  2. Parse multi-column layouts with bounding-box sorting, serialize tables to Markdown/HTML using dual-input (`150 DPI` image + XML) grounding, and quarantine zero-chunk non-empty files.

#### Failure 2: Poison CAD Blueprint Crash Loop & Zombie Chunks at 2 AM
At 2:15 AM, three 600-DPI scanned litigation exhibits hit the queue. Every worker that pulls one tries to render a massive uncompressed bitmap in RAM, crashes with `OOMKilled` (`Exit 137`) before sending an `ACK`, and the broker immediately redelivers the file to another healthy worker—stalling all 89 GPU workers. Meanwhile, an updated rate card shrinks from 30 chunks to 22 via in-place upsert, leaving chunks 22–29 alive with discontinued prices.

- **Detection:** Alert on `container_oom_kills`, `dlq_message_rate`, `oldest_unacked_message_age`, and daily reconciliation mismatches between Document Manifest chunk counts and live index counts.
- **Fixes:**
  1. Process Claim-Check files in single-concurrency subprocesses capped at 150 DPI and 30s/page, split huge 500-page files into page ranges, and send files crashing 3 attempts straight to a `DLQ`.
  2. Use versioned chunk IDs (`doc_id:v2:c0`), atomic `active_version` swaps followed by explicit `v1` purges, instant `< 50ms` `Tombstone` deny-sets, and a daily reconciliation crawl to catch dropped webhooks.

### Complete Runnable Code (Python)

This standalone ingestion fleet sizer matches the Live Calculator 1:1—computing deduplicated page volumes, CPU vs. GPU worker counts, the binding fleet, and `VLM` backfill spend:

```python
import math
from dataclasses import dataclass


@dataclass(frozen=True)
class IngestionConfig:
    total_docs: int = 100_000_000
    avg_pages: float = 8.0
    text_pct: float = 60.0
    ocr_pct: float = 25.0
    layout_pct: float = 10.0
    vlm_pct: float = 5.0
    dedup_drop_pct: float = 12.0
    backfill_hours: float = 72.0
    cpu_pages_per_sec: float = 45.0
    gpu_pages_per_sec: float = 6.0
    vlm_cost_per_1k_pages: float = 0.25


def size_ingestion_pipeline(cfg: IngestionConfig) -> dict:
    # Step 1: Drop near-duplicates before parsing
    eff_docs = cfg.total_docs * (1.0 - cfg.dedup_drop_pct / 100.0)
    total_pages = eff_docs * cfg.avg_pages

    # Step 2: Split pages between cheap CPU pool and GPU/VLM pool
    cpu_pages = total_pages * ((cfg.text_pct + cfg.ocr_pct) / 100.0)
    gpu_pages = total_pages * ((cfg.layout_pct + cfg.vlm_pct) / 100.0)
    vlm_pages = total_pages * (cfg.vlm_pct / 100.0)

    # Step 3: Size both pools for the backfill window with 30% headroom
    window_s = max(1.0, cfg.backfill_hours * 3600.0)
    cpu_workers = math.ceil((cpu_pages / (window_s * cfg.cpu_pages_per_sec)) * 1.3)
    gpu_workers = math.ceil((gpu_pages / (window_s * cfg.gpu_pages_per_sec)) * 1.3)

    binding = "GPU Layout/VLM Fleet" if gpu_workers >= cpu_workers else "CPU Text/OCR Fleet"
    vlm_cost_usd = (vlm_pages / 1000.0) * cfg.vlm_cost_per_1k_pages

    return {
        "effective_pages_m": round(total_pages / 1e6, 1),
        "cpu_workers": cpu_workers,
        "gpu_workers": gpu_workers,
        "binding_limit": binding,
        "vlm_cost_usd": round(vlm_cost_usd, 2),
    }


if __name__ == "__main__":
    print("Balanced Enterprise Mix:", size_ingestion_pipeline(IngestionConfig()))
    scan_heavy = IngestionConfig(
        text_pct=35.0,
        ocr_pct=55.0,
        layout_pct=7.0,
        vlm_pct=3.0,
        cpu_pages_per_sec=15.0,
    )
    print("Scan-Heavy Legacy Archive:", size_ingestion_pipeline(scan_heavy))
```

---

## Tier 3 · Interview Mode: Document Parsing & Ingestion (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Most candidates draw a single box labeled *"Parse PDFs"* and jump straight to vector search. Senior engineers know that bad ingestion—blank scans, scrambled tables, zombie chunks, and poison crash loops—causes most real-world RAG failures before search even runs.
> - **The 10-Second Mental Model:** **"Inspect pages cheaply first to route 85% to CPU and only 5% to `VLM`s; deduplicate via `SHA-256` and `MinHash`; swap versions atomically with a `Document Manifest` + `< 50ms` `Tombstones`; and isolate poison files in a `DLQ` with daily QA sampling."**

### Real-World Project Tie-Ins

1. **Deloitte Internal Asset Discovery Chatbot (`ChromaDB`, `Vision LLMs`, `LangGraph`):**
   - PowerPoint slides broke standard text extractors because critical numbers sat inside charts and 2×2 boxes. Rendering slides to images for structured Vision LLM descriptions solved visual recall. At 100× scale (100M docs), I'd add per-slide `SHA-256` delta hashing so editing one slide never re-parses the whole deck, and front-load a complexity router so plain prose PDFs bypass the `VLM` completely.
2. **Network18 Sales Intelligence RAG Platform (`Gemini`, `Cloud Run`, `Docker`):**
   - Ingesting live financial PDFs and scraped reports required separating clean born-digital PDFs from scanned filings and keeping updates idempotent. Scaling to 100M documents means replacing synchronous upload parsing with Claim-Check object storage, `Pub/Sub` queues with `max_delivery_attempts = 3 -> DLQ`, and a Postgres `Document Manifest` for zero-zombie version swaps.

### Q1: "Design the ingestion pipeline for 100 million mixed PDFs, scans, tables, and slides with a 72-hour backfill target."

- **What the interviewer is testing:** Cost-aware complexity routing, deduplication, and realistic worker sizing rather than throwing one parser at everything.
- **How to answer simply:**
  > "Running a Vision LLM on all 800 million pages would cost roughly $200,000, so the core design pattern is complexity-routed parsing. First, source connectors drop raw files in cloud storage and send Claim-Check links over a queue. Before parsing, we drop ~12% near-duplicates with `MinHash` and skip unchanged pages with `SHA-256`. A cheap metadata router sends 85% of pages—digital text and scans—to CPU workers (`Text-Layer` and `OCR`), and routes only the 10% complex tables to a layout model and 5% visual slides/charts to a `VLM` grounded with XML text. That cuts `VLM` spend over 20× to ~$8,800 and finishes inside 72 hours with about 67 CPU workers and 89 GPU workers."
- **Likely Follow-Up Probe:** *What breaks if an archive turns out to be 55% messy scans instead of 25%?*
  - **Answer:** Slow `OCR` on CPU flips the bottleneck from the GPU fleet to the CPU pool (jumping past 200 CPU workers). Because CPU and GPU tiers run behind independent queues, I can autoscale CPU `OCR` pods independently without paying for idle GPUs.

### Q2: "A user deletes a confidential contract and edits another from 30 pages down to 22. How do you guarantee zero stale answers?"

- **What the interviewer is testing:** Incremental indexing correctness (`Document Manifest` + `Tombstones`), not naive in-place overwrites.
- **How to answer simply:**
  > "In-place upserts leave orphaned zombie chunks 23 through 30 behind whenever a document shrinks. Instead, I keep a relational Document Manifest mapping each `doc_id` to its `active_version` and active `chunk_ids`. On an edit, workers write all 22 new chunks under `v2`, atomically flip `active_version` in one transaction, and delete the old `v1` chunk IDs afterward. On a delete, we immediately insert `doc_id` into a fast Redis Tombstone blocklist checked at query time—hiding the file in under 50 milliseconds while background workers purge the stored chunks."
- **Likely Follow-Up Probe:** *What if a webhook from SharePoint or Google Drive is silently dropped?*
  - **Answer:** Never rely solely on webhooks—pair real-time webhooks with a scheduled cursor reconciliation crawl that compares source ETags and deletion lists against the Document Manifest daily.

### Q3: "Your ingestion dashboard shows 0% errors and 100% completion, yet users complain that financial numbers are missing. What went wrong?"

- **What the interviewer is testing:** Awareness of silent extraction failure modes and data-quality observability.
- **How to answer simply:**
  > "Parser libraries rarely throw exceptions when they fail semantically—they return empty strings on scanned PDFs, produce garbled text on broken font tables, or scramble multi-column numbers while returning `HTTP 200`. I fix this with two quality layers: first, per-page sanity metrics (`chars_per_page`, `alphanumeric_ratio`, and empty-page alerts) that auto-escalate suspicious pages to `OCR` or a layout model; second, daily stratified Ingestion QA Sampling where a `VLM` judge compares extracted text and tables against rendered page images on 0.5% of documents."
- **Likely Follow-Up Probe:** *How do you keep one corrupt 600-DPI PDF from crashing every worker pod in a loop?*
  - **Answer:** Process each file inside a memory- and timeout-bounded subprocess (capped at 150 DPI and 30s/page) and configure `max_delivery_attempts = 3` on the queue so repeat crashers quarantine automatically into a `DLQ`.

### 60-Second Rapid Fire

- **Q: Why does a whole-file `SHA-256` hash fall short on edited slide decks and copied memos?**
  - **A:** Fixing one typo changes the whole-file hash; use per-page `SHA-256` to skip unchanged slides and `MinHash` / `SimHash` to drop near-duplicate copies.
- **Q: How do you hide a deleted file in under 50 ms when vector cleanup takes minutes?**
  - **A:** Add `doc_id` to a fast query-time `Tombstone` blocklist immediately while background jobs purge the chunk IDs recorded in the `Document Manifest`.
- **Q: Why is `0%` crash rate a dangerous metric for document parsing?**
  - **A:** Naive text extractors silently return empty strings on scans or scramble table columns without throwing an error—you must measure text-health metrics and sample-audit against page images.
