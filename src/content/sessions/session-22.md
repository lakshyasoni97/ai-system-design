# Document Parsing & Ingestion Pipelines at Scale

> - **Prerequisites:**
>   - **Message Queues, Idempotency & Dead Letter Queues (`fund-04`):** Decouple slow background processing with queues, deduplicate retries using unique version keys, and isolate crash-inducing inputs after bounded attempts.
>   - **Object Storage & Claim-Check (`fund-03`, `fund-04`):** Keep multi-megabyte raw files in cheap cloud storage (`GCS`/`S3`) and pass only lightweight file URIs across queue messages.
>   - **Multimodal Token & Compute Cost (`session-21`):** Running a Vision-Language Model on a page costs `~50–200×` more compute than reading native embedded text, so routing every page blindly breaks backfill budgets.
> - **Plain-English Core:** Before an AI assistant can answer questions across 100 million messy files, an ingestion factory must extract clean text, tables, and charts cheaply, strip duplicates and sensitive secrets, record access permissions, and keep the search index fresh when documents change or get deleted.
> - **Running Example Product:** **Enterprise Legal & Slide Knowledge Hub** (`100M` mixed documents averaging `8` pages each: `60%` native text PDFs, `25%` scanned PDFs needing OCR, `10%` complex multi-column layouts/tables, `5%` slide decks/charts needing VLM parsing; `12%` near-duplicate rate caught by `MinHash`/`SimHash`; `200,000` daily updates + `2%` daily deletes; `72-hour` backfill target).

---

## Tier 1 · Fast Track: Document Parsing & Ingestion

### The Problem

You are building an **Enterprise Legal & Slide Knowledge Hub** across **`100M` mixed company files** averaging `8` pages each (`800M` pages total) under a **`72-hour` load deadline**, plus **`200,000` daily updates and `2%` daily deletions**. Your archive mixes typed legal PDFs (`60%`), scanned contracts (`25%`), multi-column financial tables (`10%`), and slide decks full of charts (`5%`).

A quick text-reading script works on clean typed pages, then fails everywhere: scanned contracts come out blank, two-column tables scramble numbers, slide charts vanish, `12%` near-identical copies bloat storage, private secrets leak into search, deleted memos keep appearing, and one corrupt file crashes every worker on repeat.

### Socratic Ladder: Discovering Scalable Document Ingestion

**🤔 Question 1: Reading all 800 million pages as pictures with a visual AI handles scans, tables, and charts cleanly. Why not do that everywhere?**
At `$0.25 per 1,000 pages`, feeding all `800M` pages to a visual AI costs **`$200,000`**, even though `60%` are plain typed pages a free CPU reader finishes in milliseconds! Inspect each page cheaply first and route by difficulty: read typed streams directly, run optical reading on `25%` scans, use structure readers on `10%` multi-column tables (keeping rows and columns intact), and send *only* the `5%` slides and charts to the visual AI (`$8,800` after filtering duplicates).
→ **Route pages by complexity** and represent tables and charts in structured form.

**🤔 Question 2: Twelve percent of files are near-identical copies or revised slide decks, and some hold personal numbers or restricted folders. How do you stop bloat and leaks?**
Compute a fuzzy word fingerprint per document to drop near-duplicates before indexing, scrub personal numbers and API keys *before* storing searchable text, and record who may open each file at ingest time. For revised decks, fingerprint each page separately so fixing one slide only re-reads that slide.
→ **Deduplicate, mask secrets, and capture permissions** before text enters search.

**🤔 Question 3: Legal deletes a confidential memo at noon, or shrinks a 30-page contract down to 22 pages. How do you hide deleted or leftover old pages?**
Overwriting slots `1–22` in place leaves old chunks `23–30` alive forever as ghost answers! Track every document's active version and chunk IDs in a central ledger: write new chunks under a fresh version tag, swap the active pointer atomically, and purge old IDs. On delete, add the file ID to an instant query-time blocklist while background workers erase stored records.
→ **Version every document in a ledger** and **block deleted files immediately**.

**🤔 Question 4: At 2 AM, one giant corrupt blueprint runs a worker out of memory before finishing, so the queue hands that same file to every worker until the fleet stalls. How do you survive?**
Keep heavy files in cloud storage and pass only lightweight links on the queue. Key work on file version so retries never duplicate records, cap per-page memory and timeouts, and quarantine any file crashing three times into a separate side bin so healthy documents keep moving.
→ **Pass lightweight links, sandbox pages, and quarantine repeat crashers.**

**🤔 Question 5: Your dashboard shows zero crashes and 100% completion, yet lawyers spot missing minus signs in financial tables. Why did alerts stay silent?**
Zero crashes only means no exception fired—parsers can still output blank strings on scans or drop parentheses `(4.2M)` quietly. Measure text health per page (`readable character ratio`, `empty-page rate`) and verify a small daily sample against original page pictures.
→ **Measure extraction quality directly**, not just server uptime.

### Naming What You Just Invented

1. Routing pages across **Text-Layer Extraction**, **OCR**, a **Layout Model**, and a **VLM** is **Complexity-Routed Parsing** (representing tables as Markdown/HTML and charts/slides as captions plus image links).
2. Dropping `12%` redundant files via **`MinHash` / `SimHash`** and skipping unchanged pages via **`SHA-256`** is **Exact + Near-Duplicate Deduplication**.
3. Masking sensitive data and saving group permissions upfront is **Ingest-Time `PII` Scrubbing & `ACL` Capture**.
4. Swapping version pointers in a **Document Manifest** and hiding deletes immediately is **Incremental Indexing & Tombstones**.
5. Queue workers using **Claim-Check** links, **Idempotency**, a **`DLQ`**, and **Ingestion QA Sampling** keep pipelines resilient and accurate.

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Reading embedded digital text | **Text-Layer Extraction** | Fast CPU reader (`pdfium`/`PyMuPDF`) extracting native UTF-8 characters in `<3ms/page`. |
| Reading pixels on scanned pages | **OCR (Optical Character Recognition)** | Converts scanned page images (`PaddleOCR`/`Tesseract`) into raw character strings. |
| Rebuilding columns and tables | **Layout Model** | Detects bounding boxes (`Docling`) to preserve reading order and reconstruct structured tables. |
| AI reader for charts and slides | **VLM (Vision-Language Model)** | Multimodal model (`Gemini Vision`) turning charts, diagrams, and slides into structured Markdown. |
| Spotting near-identical text | **`MinHash` / `SimHash`** | Fuzzy shingle fingerprints detecting `85%+` overlapping documents without pairwise scans. |
| Exact file or page fingerprint | **`SHA-256` Hash** | Cryptographic checksum catching identical files or unchanged pages inside revised documents. |
| Redacting secrets pre-indexing | **`PII` / Secret Scrubbing** | Pattern + entity masking (`[REDACTED_SSN]`) applied *before* chunking, embedding, or logging. |
| Recording who may read a file | **`ACL` (Access Control List)** | Group/user permissions captured at ingest time and enforced on every retrieval query. |
| Instant hide + async cleanup | **Tombstone & Document Manifest** | Relational registry (`doc_id -> active_version, chunk_ids`) paired with a `<50ms` delete deny-set. |
| Safe retries with zero duplicates | **Idempotency** | Keying tasks on `(doc_id, source_etag)` so redelivered queue messages never double-write chunks. |
| Queue links instead of huge files | **Claim-Check Pattern** | Storing large raw PDFs in object storage (`GCS`/`S3`) and passing only URIs on the queue. |
| Quarantine bin for poison files | **`DLQ` (Dead Letter Queue)** | Overflow topic isolating files that crash workers after bounded retries (`max_attempts = 3`). |
| Checking silent parse corruption | **Ingestion QA Sampling** | Per-page text sanity metrics (`alphanumeric_ratio`) plus stratified VLM/human image audits. |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** Before filing 100 million messy folders into a smart library, send typed pages to a fast scanner, send charts to an art reader, toss duplicate handouts, hide private numbers, and shred outdated sheets cleanly.
- **One Paragraph (Explain to a Non-Backend Engineer):** Enterprise search only works if messy files become clean, safe text first. Our pipeline keeps raw files in cloud storage, queues lightweight links, and routes each page to the cheapest accurate reader—CPU text extraction for typed PDFs, OCR for scans, layout models for tables, and Vision LLMs only for charts and slides. It drops near-duplicates (`12%`), redacts secrets, stamps permissions, swaps versions safely, hides deletes immediately, quarantines crashers into a `DLQ`, and audits a daily sample.
- **Engineer Version:** Production ingestion is an idempotent, queue-driven **DAG** (directed processing graph) pairing **Claim-Check** storage with **Complexity-Routed Parsing** (`Text-Layer Extraction` → `OCR` → `Layout Model` → `VLM`), **MinHash/SimHash** dedup, pre-index **`PII` scrubbing** and **`ACL` capture**, transactional **Document Manifest** version swaps with `<50ms` **Tombstones**, bounded **`DLQ`** isolation, and stratified **Ingestion QA Sampling**.

### 3-Point Recap

- **Route by page complexity, not one-size-fits-all:** Use `Text-Layer Extraction` (`60%`) and `OCR` (`25%`) on CPU, `Layout Models` (`10%`) and `VLM` parsing (`5%`) on GPU/API—cutting our `800M`-page backfill VLM cost from `$200,000` to `$8,800`.
- **Track versions, duplicates, and deletes explicitly:** Pair `MinHash`/`SimHash` dedup, pre-index `PII` scrubbing, and `ACL` capture with a **Document Manifest** (`doc_id -> active_version, chunk_ids`) and instant **Tombstones** so edits never leave zombie chunks.
- **Isolate poison files and measure quality:** Use **Claim-Check** queues, idempotent `(doc_id, source_etag)` keys, bounded page timeouts feeding a **`DLQ`**, and **Ingestion QA Sampling** so silent blank scans or broken tables never pass unnoticed.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

### Visual Blueprint

Follow one document in the **Enterprise Legal & Slide Knowledge Hub** from cloud connector to verified, permission-safe index:

1. **Step 1 (Connectors & Claim-Check):** Source sync writes raw bytes to object storage (`GCS`/`S3`), captures `ACL` groups, and publishes metadata URIs to the queue; delete events go straight to **Tombstones**.
2. **Step 2 (Idempotency Check):** Workers verify `(doc_id, source_etag)` in the **Document Manifest**, skipping already-indexed versions cleanly.
3. **Step 3 (Dedup & Page Split):** Compute document **`MinHash`/`SimHash`** (`12%` near-duplicates dropped) and per-page **`SHA-256`** hashes to skip unchanged pages on edits.
4. **Step 4 (Complexity Router):** Inspect cheap page metadata (`char_count`, image ratio, drawing ops) to split `85%` CPU (`Text-Layer Extraction` + `OCR`) from `15%` GPU (`Layout Model` + `VLM`).
5. **Step 5 (Poison Isolation):** Run each page inside memory/time bounds; files crashing `3` attempts drop into the **`DLQ`**.
6. **Step 6 (Scrub, Stage & Swap):** Redact **`PII`**, stage `v_new` chunks with `ACL` tags, flip `active_version` atomically in the manifest, and purge `v_old` chunk IDs.
7. **Step 7 (Quality Audit):** Emit per-page text health metrics and run stratified **Ingestion QA Sampling** (`0.5%`) against rendered page images.

```mermaid
flowchart TD
    SRC["1. Source Connectors\nWebhooks + Daily Crawl + ACLs"] -->|Claim-Check URI to Queue| Q[["2. Job Queue\nmax_attempts = 3"]]
    SRC -->|Delete or Revoke| TOMB[("6b. Tombstone Deny-Set\nSub-50ms Hide + Async Purge")]
    Q -->|3x Crash or Timeout| DLQ[["5. Dead Letter Queue\nQuarantine Poison Docs"]]
    Q --> IDEM{"2. Manifest Check\nNew doc_id + etag?"}
    IDEM -->|Already Indexed| SKIP["Ack and Skip"]
    IDEM -->|New or Changed| DEDUP["3. Page SHA-256 + MinHash/SimHash\nDrop 12% Near-Duplicates"]
    DEDUP --> ROUTER{"4. Page Complexity Router\n85% CPU vs 15% GPU"}
    ROUTER -->|Text Layer 60% or OCR 25%| CPU["CPU Fleet: Text + OCR\n45 pages/sec/worker"]
    ROUTER -->|Layout Tables 10% or Slides 5%| GPU["GPU Fleet: Layout + VLM\n6 pages/sec/worker"]
    CPU --> SCRUB["6. PII Scrub + Stage v_new\nAttach ACL Metadata"]
    GPU --> SCRUB
    SCRUB --> MAN[("6a. Manifest Commit\nSwap Version + Purge v_old")]
    MAN -->|Old chunk_ids| TOMB
    SCRUB -.->|0.5% Stratified Sample| QA["7. Ingestion QA Judge\nTable & OCR Drift Checks"]
```

### 60-Second Rapid Fire

- **Q: Why does a whole-file `SHA-256` hash fail on edited slide decks and syndicated memos?**
  - **A:** Editing one typo changes the whole file hash; you need per-page `SHA-256` hashes for incremental edits and `MinHash`/`SimHash` to catch `12%` near-duplicate copies.
- **Q: How do you hide a deleted confidential file in under `50ms` when vector index cleanup takes minutes?**
  - **A:** Write `doc_id` to a strongly consistent **Tombstone** deny-set checked at query time, while background workers purge the old chunk IDs listed in the **Document Manifest**.
- **Q: What happens when a corrupt PDF causes out-of-memory (`OOMKilled`) crashes inside a queue worker without a `DLQ`?**
  - **A:** The unacknowledged message redelivers endlessly across healthy pods, stalling the queue; bounded subprocess limits plus `max_delivery_attempts = 3` isolate poison files in a **`DLQ`**.

---

## Tier 2 · Deep Dive: Document Parsing & Ingestion (Optional)

### The Numbers Behind Each Step

Every figure below models our **Enterprise Legal & Slide Knowledge Hub** (`100M` mixed documents averaging `8` pages each = `800M` raw pages: `60%` native text PDFs, `25%` scanned PDFs needing `OCR`, `10%` complex multi-column layouts/tables, `5%` slide decks/charts needing `VLM` parsing; `12%` near-duplicate rate caught by `MinHash`/`SimHash`; `200,000` daily updates + `2%` daily deletes; `72-hour` backfill target).

1. **Tiered Complexity Routing & Non-Prose Representation — "Airport Customs Lanes":**
   - *Analogy:* An airport does not unpack every passenger's suitcase by hand—digital passport holders walk through a `2-second` e-gate, tagged bags hit an X-ray belt, and only unusual crates go to a specialist inspector.
   - **Where the analogy breaks:** Unlike physical luggage checked once at the door, an ingestion router runs `<2ms` PDF/XML tree inspections (`char_count`, `image_area_ratio`, `vector_draw_ops`, and horizontal X-coordinate column histograms) *before* rasterizing pixels, and sends **both** the rendered `150 DPI` PNG and deterministic XML strings to the `VLM` (**dual-input grounding**) so dense chart numbers never hallucinate.
   - **How to extract and represent non-prose content:**
     - **Tables:** Reconstruct multi-column/merged headers into Markdown or compact HTML `<table>` via a layout model (`Docling`), paired with a 2-sentence natural-language summary for dense embedding recall. For giant `50+`-row spreadsheets, store typed rows in Postgres/DuckDB for SQL tool queries and index only the schema + summary card in the vector DB.
     - **Charts & Images:** Render at `150 DPI` (`~1,200–1,600px` long edge—sharp enough for axis labels without wasting 4K vision tokens), extract structured JSON/Markdown (`chart_type`, axes, units, series values, takeaway) via `VLM`, and save a signed object-storage URI so the UI shows the original visual alongside answers.
     - **Slides:** Unzip `.pptx` XML (`ppt/slides/slideN.xml` + linked media) for per-slide `SHA-256` delta checks, deduplicate boilerplate cover/disclaimer slides with `64-bit` perceptual `pHash`, and preserve `2×2` matrices and box arrows via `VLM` + raw XML text grounding.

2. **72-Hour Backfill Capacity & Cost Math (`100M` Docs / `800M` Raw Pages):**
   - *Analogy:* Paving an 8-lane highway for opening weekend traffic means sizing your slowest bottleneck crew—if bridge builders lay `6` meters/hour while asphalt trucks pave `45` meters/hour, adding more asphalt trucks will not finish the highway on time.
   - **Where the analogy breaks:** Road crews stay fixed, whereas ingestion splits cleanly into independent `CPU Text/OCR` and `GPU Layout/VLM` worker pools behind separate routing queues—and either pool can become the **binding limit** depending on scan ratio and OCR speed.
   - **Exact Backfill Arithmetic (synced 1:1 with Live Calculator & Python below):**
     - **Naive Baseline (No Dedup, All-VLM):** `800M` pages × `$0.25 / 1,000 pages` = **`$200,000`**.
     - **After `12%` Near-Dedup (`MinHash`/`SimHash`):** `eff_docs = 100,000,000 × (1 - 0.12) = 88,000,000` docs → `total_pages = 88M × 8 = 704,000,000` effective pages.
     - **CPU Text/OCR Pool (`60% + 25% = 85%`):** `cpu_pages = 704M × 0.85 = 598,400,000` pages. Over `window_s = 72 × 3,600 = 259,200s` at `45 pages/sec/worker` (`2,308.6 pages/sec` required) with `1.3×` headroom:
       `cpu_workers = ceil((598,400,000 ÷ (259,200 × 45)) × 1.3) = ceil(51.30 × 1.3) = 67 CPU workers`.
     - **GPU Layout/VLM Pool (`10% + 5% = 15%`):** `gpu_pages = 704M × 0.15 = 105,600,000` pages (`5%` = `35.2M` pages invoke the VLM API; `10%` = `70.4M` run layout/table models). Over `259,200s` at `6 pages/sec/worker` (`407.4 pages/sec` required) with `1.3×` headroom:
       `gpu_workers = ceil((105,600,000 ÷ (259,200 × 6)) × 1.3) = ceil(67.90 × 1.3) = 89 GPU workers`.
     - **Binding Limit & VLM Spend:** **`GPU Layout/VLM Fleet`** (`89 >= 67` workers) is binding; `vlm_cost_usd = (35,200,000 ÷ 1,000) × $0.25 = $8,800` (**`22.7×` cheaper** than `$200,000`). Flip the mix to heavy scans (`35%` text, `55%` OCR at `15 pages/sec/worker`, `7%` layout, `3%` VLM) and **`CPU Text/OCR Fleet`** jumps to `212` workers vs. `59` GPU workers (`$5,280` VLM spend), flipping the binding constraint!

3. **Near-Duplicate Detection, `PII` Scrubbing & `ACL` Capture — "DNA Barcodes & Security Stamping":**
   - *Analogy:* Comparing every new contract word-by-word against `100M` existing files is like reading two entire libraries aloud to spot copies; `MinHash` and `SimHash` compare compact fingerprints in constant-time buckets instead.
   - **Where the analogy breaks:** Fuzzy fingerprints intentionally ignore minor edits so boilerplate decks collapse together across *different* documents—meaning you cannot use `MinHash` alone inside versions of the *same* `doc_id` without missing a single modified dollar clause (`per-page SHA-256` handles intra-document diffs).
   - **MinHash LSH vs. SimHash:** Slice normalized text into `5-word` shingles. **MinHash** (`128` hash permutations split into `b = 16` bands × `r = 8` rows) collides pairs with Jaccard similarity `s` at probability `P = 1 - (1 - s^r)^b` (`>96%` recall at `s = 0.85`, `<1%` false match at `s = 0.40`). **`64-bit SimHash`** catches syndicated or boilerplate text within `Hamming distance <= 3`.
   - **PII & ACL Hygiene:** Before chunking or embedding (once PII enters vectors or logs, purging is painful), run deterministic regex/checksum scanners (`API keys`, `SSN`, `credit cards`) plus lightweight NER (`Presidio`) to mask (`[REDACTED_SSN]`) or tokenize via a PII vault. Simultaneously capture `acl_principals`, folder `inherit_chain`, and `source_updated_at` in the same connector sync—enforcing **default-deny** (`acl_groups = []` matches nobody) until permissions resolve.

4. **Incremental Indexing, Tombstones, Queue Resilience & QA — "Git Pointers & Quarantine Bins":**
   - *Analogy:* Overwriting a live document chunk-by-chunk is like swapping pages in a library book while readers are quoting it; a **Document Manifest** acts like a Git branch pointer—you write the entire new version first, then flip the active pointer in one atomic transaction.
   - **Where the analogy breaks:** Git preserves old commits forever, whereas enterprise RAG must immediately **tombstone** deletes (`<50ms` Redis/Postgres deny-set checked at query time while async jobs purge HNSW/BM25 segments) and explicitly delete superseded `v_old` chunk IDs.
   - **Steady-State Daily Churn & Re-Index Cost:** `200,000` daily updates (`1.6M` raw pages/day → `1.408M` post-`12%` dedup pages/day, shrinking further via per-page `SHA-256` skipping unchanged pages) average `~16.3 pages/sec` (`~49 pages/sec` at `3×` daytime burst)—needing just `~2` CPU workers and `~2` GPU workers on a priority `ingest-realtime` queue (`<2 min` SLO), isolated from bulk `ingest-backfill` jobs. Assuming `2%` daily deletes apply to the `200,000` daily churn stream (`4,000` deletes/day, scaling smoothly up to `2M`/day during bulk legal retention purges), delete events route directly to the Tombstone deny-set, paired with a daily cursor reconciliation crawl catching dropped webhooks and folder-level ACL inheritance edits.
   - **Queue Resilience & QA:** Enforce Claim-Check URIs (`Pub/Sub`/`Kafka`), idempotency key `(doc_id, source_etag, parser_version)`, `concurrency = 1` memory/DPI-capped subprocesses (`150 DPI`, `30s/page` timeout, lease heartbeating or page-range splitting for 500-page PDFs), and `max_delivery_attempts = 3 → DLQ`. Track `chars_per_page`, `alphanumeric_ratio`, `zero_chunk_nonempty_docs`, and run `0.5%` stratified **Ingestion QA Sampling** with a high-tier VLM judge (`>= 95%` numeric & reading-order accuracy target).

### Live Calculator

```calculator
id: session-22-ingestion
```

### Trade-Off Table

| Design Choice | Typical Speed & Cost (`1k` pages) | Layout, Tables & Charts | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **Native Text Layer** *(`pdfium`, `PyMuPDF`, `python-pptx`)* | `~1–3s` CPU · `~$0.001` | Drops charts; scrambles multi-column tables | **Winner for clean born-digital single-column prose (`60%`).** | Returns `""` on scanned PDFs with zero error thrown, silently indexing blank docs. |
| **OCR + Layout Model** *(`PaddleOCR`, `Docling`)* | `~60–160s` CPU/GPU · `~$0.02–$0.05` | Preserves reading order & standard bordered tables | **Winner for wet-signed scans (`25%`) and multi-column legal tables (`10%`).** | Cannot interpret arrows in architecture diagrams or unlabeled stacked chart bars. |
| **Hybrid VLM Parse** *(`Gemini Flash Vision` + XML)* | `~3–8 min` API/GPU · `~$0.25` *(Batch API)* | Preserves `2×2` slide matrices, charts & flowcharts | **Winner for selective visual pages (`5%`) grounded with XML text.** | Running all `800M` pages costs `$200,000`, and raw images without XML risk digit drift. |
| **Visual Patch Retrieval** *(`ColPali` / `ColQwen2`)* | Skip parse · `128–1024` vectors/page | Direct visual layout search without chunking | **Niche winner for `<1M`-page purely visual design catalogs.** | Multi-vector storage inflates RAM **`20×–50×`** at `800M` pages and still needs VLM reading. |
| **Manifest Version Swap + Tombstones** *(vs. In-Place Upsert)* | `~2ms` Postgres txn + `<50ms` Redis hide | Zero stale/mixed version reads | **#1 Winner for all production incremental indexing.** | In-place `doc_id:idx` overwrites leave orphaned **zombie chunks** whenever docs shrink. |

### Production Failure Stories

#### Failure 1: Silent Blank Scans & Mangled Multi-Column Legal Tables (`0%` Crash Rate, Broken Search)
During onboarding of `25M` scanned vendor agreements and legacy custom-font PDFs on the Knowledge Hub, a naive `pypdf` worker exits `0` (`HTTP 200 OK`) on every file—emitting `0` chunks on wet-signed PDFs, `\ufffd\x00` mojibake on broken `ToUnicode` font tables, and reading two-column fee tables horizontally across column boundaries while stripping negative accounting parentheses `(4.2M)` → `4.2M`. Legal searches miss `25%` of contracts silently and the QA bot quotes negative losses as positive revenue.

- **Detection:** Emit per-page ingestion health signals: alert when `chars_per_page < 30` on pages `> 25 KB`, `alphanumeric_ratio < 0.65`, `zero_chunk_nonempty_docs` spikes, or the daily `0.5%` stratified VLM QA audit drops below `95%` numerical fidelity.
- **Fixes:**
  1. Auto-escalate low-character or low-alphanumeric pages from CPU Text-Layer Extraction to `OCR` / `Layout Model` / `VLM` instead of marking `status = INDEXED`.
  2. Parse multi-column layouts using X-coordinate box sorting, serialize tables to Markdown/HTML with dual-input (`150 DPI` PNG + XML strings) VLM grounding, and quarantine `0`-chunk non-empty documents for inspection.

#### Failure 2: Poison CAD PDF Fleet Crash Loop & Orphaned "Zombie Chunks" at 2 AM
At 2:15 AM, three `600-DPI` scanned litigation exhibits enter `Pub/Sub`. Each worker that pulls one tries rendering a giant uncompressed bitmap in RAM, dies with `OOMKilled (Exit 137)` before sending an `ACK`, and Pub/Sub immediately redelivers those three messages—crashing all `89` GPU/CPU workers in a loop while `200,000` daily updates back up. Meanwhile, an edited `Master_Rate_Card.pdf` shrinks from `30` to `22` chunks via in-place upsert, leaving `chunk_22..29` orphaned with discontinued prices, and a dropped delete webhook leaves a `2%`-daily deleted memo searchable.

- **Detection:** Alert on `container_oom_kills`, `dlq_message_rate`, `pubsub_oldest_unacked_message_age`, and daily Manifest-vs-Vector-DB count reconciliation mismatches (`SUM(cardinality(chunk_ids)) != live_vector_count`).
- **Fixes:**
  1. Stream Claim-Check files into `concurrency = 1` subprocesses capped at `150 DPI` and `30s/page`, use lease heartbeating (or split `>50`-page files into page ranges), and set `max_delivery_attempts = 3 → DLQ` to quarantine poison docs automatically.
  2. Enforce versioned chunk IDs (`doc_id:v_new:c*`), atomic Postgres `active_version` swaps followed by explicit `v_old` deletion, instant `<50ms` Redis Tombstone deny-sets, and a daily cursor reconciliation crawl catching missed deletes and ACL changes.

### Complete Runnable Code (Python)

This standalone capacity & cost sizer matches the Live Calculator (`session-22-ingestion`) 1:1—computing deduplicated page volume, CPU vs. GPU fleet sizing with `1.3×` headroom, the binding worker limit, and VLM API cost:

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
    # Drop near-duplicates (MinHash/SimHash) before paying CPU/GPU/VLM parse costs
    eff_docs = cfg.total_docs * (1.0 - cfg.dedup_drop_pct / 100.0)
    total_pages = eff_docs * cfg.avg_pages
    # Route clean text + OCR to CPU pool; layout models + VLM prep to GPU pool
    cpu_pages = total_pages * ((cfg.text_pct + cfg.ocr_pct) / 100.0)
    gpu_pages = total_pages * ((cfg.layout_pct + cfg.vlm_pct) / 100.0)
    vlm_pages = total_pages * (cfg.vlm_pct / 100.0)
    window_s = cfg.backfill_hours * 3600.0
    # Apply 1.3x headroom for bursty page sizes and worker restarts
    cpu_workers = math.ceil((cpu_pages / (window_s * cfg.cpu_pages_per_sec)) * 1.3)
    gpu_workers = math.ceil((gpu_pages / (window_s * cfg.gpu_pages_per_sec)) * 1.3)
    binding = "GPU Layout/VLM Fleet" if gpu_workers >= cpu_workers else "CPU Text/OCR Fleet"
    vlm_cost_usd = (vlm_pages / 1000.0) * cfg.vlm_cost_per_1k_pages
    return {
        "eff_docs": round(eff_docs),
        "total_pages": round(total_pages),
        "cpu_workers": cpu_workers,
        "gpu_workers": gpu_workers,
        "binding_limit": binding,
        "vlm_cost_usd": round(vlm_cost_usd, 2),
    }

if __name__ == "__main__":
    print("Legal & Slide Hub (72h):", size_ingestion_pipeline(IngestionConfig()))
    print("OCR-Heavy Legal Scan:", size_ingestion_pipeline(IngestionConfig(text_pct=35.0, ocr_pct=55.0, layout_pct=7.0, vlm_pct=3.0, cpu_pages_per_sec=15.0)))
```

---

## Tier 3 · Interview Mode: Document Parsing & Ingestion (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** "Garbage in, garbage out" causes most production RAG quality failures. Any candidate can draw `PDF -> Chunk -> Vector DB`; senior candidates immediately address **table/chart representation**, **complexity-routed cost control**, **incremental versions & tombstones**, **`PII`/`ACL` hygiene**, and **poison-document isolation (`DLQ`)**.
> - **The 10-Second Mental Model:** **"Route each page by complexity (don't VLM plain prose; don't plain-text charts). Deduplicate via `MinHash`/`SimHash`, scrub `PII`, and capture `ACL`s pre-embedding. Commit versions atomically in a Manifest DB, hide deletes via instant Tombstones, and isolate poison files in a `DLQ`."**

### Real-World Project Tie-Ins

1. **Deloitte Internal Asset Discovery Chatbot (`ChromaDB`, `LangGraph`, `LangChain`, `Vision LLMs`, `Streamlit`):**
   - **What Operated in Production:** Consulting presentation libraries rely heavily on `2×2` grids, architecture diagrams, and visual tables where naive text extraction loses layout order. Converting slides to images, generating structured **Vision LLM** slide descriptions, and indexing them with rich metadata in `ChromaDB` enabled combined semantic + metadata retrieval across slide libraries.
   - **Defending at `100×` Scale (`100M` Docs / `72h` Backfill):** Move slide rendering behind **Claim-Check** object storage (`GCS`) and `Pub/Sub` worker pools, hash per-slide `.pptx` XML (`SHA-256`) so 1-slide edits skip unchanged slides, filter recurring corporate boilerplate slides via perceptual hashing/`MinHash`, ground VLM prompts with extracted XML strings so chart numbers stay exact, and replace single-node ChromaDB with a distributed vector store backed by a Postgres **Document Manifest**, Redis **Tombstones**, and strict **ACL** metadata filters.
2. **Network18 Sales Intelligence RAG Platform (`Gemini`, `RAG`, `Web Scraping`, `Docker`, `Cloud Run`, `Streamlit`):**
   - **What Operated in Production:** Integrated live web scraping, PDF RAG chat, and financial summarization into the internal CMS portal on `Cloud Run`, compressing pre-call advertiser research from hours to minutes across dense PDF reports and financial tables.
   - **Defending at `100×` Scale (`200k+` Daily Updates):** Decouple interactive CMS requests from heavy PDF ingestion using priority queues (`ingest-realtime` for breaking research vs. `ingest-backfill` using Spot workers + Batch APIs), route digital prose to CPU text extractors while reserving layout models and Gemini Vision for financial balance tables and charts, collapse syndicated wire/filing duplicates with `64-bit SimHash` (`Hamming <= 3`), scrub sensitive secrets pre-embedding, and enforce `0.5%` stratified VLM QA sampling to catch silent table or OCR regressions.

### Q1: "Design an ingestion pipeline for 100M mixed enterprise documents (PDFs, scans, tables, and slides) within 72 hours. How do you preserve accuracy without spending $200,000 on Vision LLMs?"

- **What the interviewer is testing:** Complexity-routed parsing, non-prose representation, deduplication ROI, and capacity sizing math.
- **How to answer simply:**
  > "Running all 800 million pages through a Vision LLM at $0.25 per 1,000 pages costs $200,000 and blows past API quotas—even though 60% are clean digital PDFs. First, I run exact page SHA-256 and fuzzy MinHash or SimHash deduplication to drop our 12% near-duplicate boilerplate down to 704 million effective pages. Next, a sub-2-millisecond page router inspects text density, image area, and vector drawing ops to split traffic into four tiers: 60% native text extraction and 25% OCR run on a 67-worker CPU pool at 45 pages/sec; 10% complex multi-column tables go to GPU layout models reconstructing Markdown/HTML tables; and only the 5% visual charts and slides hit the Vision LLM on an 89-worker GPU/orchestration pool—dropping VLM spend 22× to $8,800 within 72 hours."
- **Likely Follow-Up Probe:** *How do you keep a Vision LLM from misreading digits in a dense chart, and how do you handle a 50-row spreadsheet?*
  - **Answer:** For charts and slides, use **dual-input grounding**—send *both* the `150 DPI` PNG and raw deterministic XML/OCR text tokens so the VLM maps spatial layout from pixels while copying exact numbers from text. For wide multi-row spreadsheets, store typed rows in Postgres/DuckDB for exact SQL lookup and embed only a natural-language schema + summary card in the vector DB.

### Q2: "At 2 AM, an edited contract shrinks from 30 chunks to 22 leaving stale prices in search, and three giant corrupt PDFs crash-loop your entire worker fleet. What broke and how do you fix both?"

- **What the interviewer is testing:** Manifest-driven incremental consistency, zombie-chunk/tombstone handling, and poison-document (`DLQ`) isolation.
- **How to answer simply:**
  > "Two bugs hit at once. First, overwriting chunks in place by document ID and index leaves chunks 23 through 30 orphaned as zombie vectors whenever a document shrinks. Instead, I keep a transactional Document Manifest in Postgres mapping each `doc_id` to its `active_version` and `chunk_ids`. On edit, workers stage versioned chunks (`doc:v2:*`), flip `active_version` atomically, and purge `v1`'s chunk list—while delete events write immediately to a sub-50ms Redis Tombstone deny-set ahead of async vector cleanup. Second, giant corrupt PDFs triggered OOM kills before acking the queue, causing infinite redelivery. I use Claim-Check URIs in GCS, process single pages in memory/DPI-capped subprocesses (`150 DPI`, 30s timeout) with `concurrency = 1`, and set `max_delivery_attempts = 3` wired to a Dead Letter Queue."
- **Likely Follow-Up Probe:** *What if a valid 600-page filing legitimately takes 4 minutes (exceeding a 60s ack deadline), or a source system drops a delete webhook?*
  - **Answer:** Split oversized PDFs (`>50` pages) into page-range subtasks and run a background lease heartbeater that extends queue ack deadlines while pages progress. Never rely on webhooks alone for deletes—pair push events with a daily cursor reconciliation crawl that diffs source IDs and `etag`s against the Manifest DB.

### Q3: "How do you prevent confidential PII or cross-team documents from leaking through search, and how do you detect silent parsing bugs when workers report `HTTP 200 OK`?"

- **What the interviewer is testing:** Ingest-time security (`PII` scrubbing + `ACL` capture) and semantic extraction observability beyond infrastructure `5xx` metrics.
- **How to answer simply:**
  > "Once raw PII or an unauthorized file enters vector embeddings or caches, scrubbing it retroactively is painful. So before chunking or embedding, every page passes through deterministic secret/checksum regexes plus lightweight NER to mask or vault PII, and connectors capture `ACL` group lists atomically with the file—using default-deny (`[]`) if permissions are unresolved. To catch silent parsing bugs when crashes are zero, I emit per-page sanity signals—characters per page, alphanumeric-to-garbage ratio, and zero-chunk alerts on non-empty files—plus an async stratified QA sampler that renders 0.5% of daily pages and scores reading order and numerical accuracy with a high-tier VLM judge."
- **Likely Follow-Up Probe:** *A manager revokes an employee's folder access in SharePoint without editing any file inside it. Why does your incremental content pipeline miss this, and how do you fix it?*
  - **Answer:** Folder-level ACL inheritance changes do not alter child files' content hashes or `modified_at` timestamps, so content-delta crawls skip them. Subscribe to directory permission-change events and run a fast metadata-only ACL reconciliation sweep that updates the Manifest and retrieval ACL filter without re-parsing document bytes.
