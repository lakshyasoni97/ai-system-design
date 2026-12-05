# Chunking Strategies: Fixed, Recursive, Semantic & Structure-Aware

> - **Prerequisites:**
>   - **Tokens & Context Cost (`session-21`):** Every word-piece (`token`) sent to the AI costs money and read time, while noisy filler crowds out real facts in the answer window.
>   - **Document Parsing (`session-22`):** Parsers turn raw PDFs, code files, and slide decks into clean headings, tables, syntax trees, and slide descriptions.
>   - **Vector Similarity & Keyword Search (`BM25`):** Embeddings map overall meaning to coordinates, while keyword search matches exact names, codes, and numbers.
> - **Plain-English Core:** Chunking slices long documents into focused, self-contained pieces so search finds exact facts quickly without cutting sentences, code blocks, or table headers in half.
> - **Running Example Product:** An **Enterprise Contract, Code & Slide RAG Platform** (`10M` documents averaging `3,200` tokens each, `50` peak QPS, `8,000`-token retrieval context budget, baseline `512`-token chunks with `15%` overlap, `top_k = 10` retrieved chunks, `2.0×` parent-child expansion, `1,536-d` `INT8` vectors with `300 GB` index RAM budget).

---

## Tier 1 · Fast Track: Chunking Strategies

### The Problem

You launch an **Enterprise Contract, Code & Slide RAG Platform** holding `10M` contracts, code repositories, and slide decks averaging `3,200` tokens each. A lawyer asks: *"What is Acme Corp's liability cap in the 2025 agreement?"*

If search pulls `10` whole documents, that sends `32,000` tokens into an `8,000`-token AI window—failing `4×` over budget—while one `$2,000,000` sentence gets drowned out by 40 pages of boilerplate.

So you slice every file blindly every `512` tokens. Immediately, cuts land mid-sentence, separate Python `if` checks from their `return` lines, detach table rows from column headers on row 1, and isolate `"Its cap is $2,000,000"` with zero clue which company `"Its"` names.

### Socratic Ladder: Discovering Smart Chunking

**🤔 Question 1: Why can't we embed whole 3,200-token documents and send 10 full files to the AI?**
One vector averages dozens of unrelated paragraphs together, hiding specific facts—and `10` whole files (`32,000` tokens) blow past our `8,000`-token prompt budget.
→ Slice documents into **smaller units** so each piece focuses on one topic and fits the budget.

**🤔 Question 2: When cutting every 512 tokens breaks code, tables, slides, and sentences, how should we slice instead?**
Respect each format's natural seams: split prose on headings and paragraphs with a small repeating edge, cut code along complete functions, keep one slide intact per piece, clone column headers onto split table slices, and break unformatted transcripts where topics shift.
→ Cut along **document structure** per content type and repeat small **edges** across prose cuts.

**🤔 Question 3: Tiny `256`-token slices match search queries sharply, while `1,000`-token sections give the AI full context. How do we get both?**
Index tiny focused slices for search, store their pointer to the bigger surrounding section (or neighboring sentences), and hand that fuller section to the AI on a match.
→ Search **small units**, then expand to **larger context** for reading.

**🤔 Question 4: Even a clean slice reading `"Its cap is $2,000,000"` misses `"Acme Corp"`. How does search know who `"Its"` is?**
Stamp a short breadcrumb like `[Doc: Acme 2025 Contract | Sec: 4.2 Liability]` (or a short AI summary) onto every slice before indexing—or read the whole document first before pooling slice vectors—and tag each slice with source, section path, access rules, and timestamp.
→ Attach **document context and access tags** to every slice *before* indexing.

**🤔 Question 5: Months later, an experiment proves `256`-token slices beat `512`-token slices. How do you re-slice `10M` files with zero downtime?**
You cannot mutate live slices in place because `1` old slice becomes `2` new slices with different IDs. Build a parallel second index from cached parsed files while copying live edits to both, verify quality, and flip the live search pointer atomically.
→ Upgrade via a **parallel shadow index and instant pointer swap**.

### Naming What You Just Invented

1. Cutting every `N` tokens is **Fixed-Size Chunking** (with **Chunk Overlap**); trying heading → paragraph → sentence seams in order is **Recursive Splitting**; cutting unformatted audio/chat streams by topic drops is **Semantic Chunking**; and splitting by Markdown headings, cloned table headers, intact slides, or code syntax trees (**`AST`**) is **Structure-Aware Chunking**.
2. Searching small child slices and returning their bigger parent section is **Parent-Child Retrieval** (`Small-to-Big`), while expanding `±N` neighbor sentences is **Sentence-Window Retrieval**.
3. Prepending `[Doc | Section]` breadcrumbs or brief LLM situating lines before dense + **`BM25`** indexing is **Contextual Chunk Headers / Contextual Retrieval**; pooling vectors after encoding the full doc is **Late Chunking**; and tagging `source`, `section_path`, **`ACL`**, and `timestamp` enables secure filtering.
4. Building `v2` alongside `v1` and swapping aliases is a **Blue-Green Re-Chunking Migration**.

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Cut blindly every N tokens | **Fixed-Size Chunking** | Splits text strictly at a fixed token count regardless of sentence or structure bounds. |
| Repeated edge across cuts | **Chunk Overlap** | Copies trailing tokens (`e.g., 15%`) into the next chunk so ideas across boundaries stay intact. |
| Try big seams then smaller | **Recursive Splitting** | Splits along headings, paragraphs, sentences, then words until pieces fit the target token size. |
| Cut where topic meaning shifts | **Semantic Chunking** | Splits unformatted transcripts or logs when embedding similarity drops between adjacent sentences. |
| Cut using format rules | **Structure-Aware Chunking** | Dispatches by content type—cloning table headers, keeping slides whole, or parsing code trees. |
| Code grammar blueprint | **Abstract Syntax Tree (`AST`)** | Parsed tree of classes, functions, and imports (`Tree-sitter`) so code never splits mid-loop. |
| Search small, read big | **Parent-Child Retrieval** | Indexes small child chunks in vector search (`HNSW`) and fetches larger parent sections for the AI. |
| Expand neighboring lines | **Sentence-Window Retrieval** | Indexes single sentences for pinpoint matching and returns `±N` surrounding sentences on hit. |
| Folder label on each card | **Contextual Chunk Header** | Deterministic `[Doc Title \| Section Path]` prefix added before dense and keyword indexing. |
| AI-written card summary | **Contextual Retrieval** | Prompts an LLM (with cached full doc) at ingest to prepend a short situating sentence per chunk. |
| Read whole page then slice | **Late Chunking** | Runs a long-context encoder over the entire document before mean-pooling each chunk span. |
| Exact keyword matcher | **`BM25`** | Lexical ranking score matching exact company names, error codes, and numbers alongside vectors. |
| Fast neighbor vector graph | **`HNSW`** | In-memory vector graph index trading RAM for millisecond similarity search. |
| Compact 8-bit numbers | **`INT8` Quantization** | Shrinks each vector coordinate from 4 bytes to 1 byte so 4× more chunks fit in RAM. |
| Who can see this chunk | **Access Control List (`ACL`)** | Group/role permissions stored in chunk metadata to block unauthorized search results before ranking. |
| Swap `v1` to `v2` cleanly | **Blue-Green Re-Chunking** | Backfills a parallel `v2` index with dual-writes, checks evals, then flips the read alias atomically. |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** Cut books at chapter and paragraph breaks instead of slicing sentences in half, write the book and chapter name on every index card, and hand the helper the whole page once the right card matches.
- **One Paragraph (Explain to a Non-Backend Engineer):** Whole files blur search vectors and overflow our `8,000`-token AI window, while blind cuts shatter tables, code functions, and pronouns. Instead, we match splitting to content type—headings for prose, complete functions for code, intact pages for slides, repeated headers for tall tables, and topic breaks for transcripts—prepend document breadcrumbs and access tags before indexing, optionally pair tiny search chunks with bigger parent sections, and upgrade chunk sizes safely via parallel shadow indexes.
- **Engineer Version:** Production chunking optimizes the Pareto frontier between **`HNSW` index RAM** (`INT8`) and **`8,000`-token context precision**: dispatching prose to **Recursive Splitting**, code to **`AST`** nodes, decks to atomic slides, tables to header-replicated slices, and transcripts to **Semantic Chunking**; enriching units via **Contextual Chunk Headers**, **Contextual Retrieval**, or **Late Chunking** with **`ACL`** metadata before hybrid **`HNSW` + `BM25`** indexing; expanding hits via **Parent-Child Retrieval** or **Sentence-Window Retrieval**; and migrating via **Blue-Green Re-Chunking**.

### 3-Point Recap

- **Match strategy to content structure:** Use **Recursive Splitting** for prose, **`AST`** blocks for code, `1-slide` atomic units for decks, header-cloned batches for tables, and **Semantic Chunking** only for unheaded transcripts or chat logs.
- **Search small, enrich context, read whole:** Prepend **Contextual Chunk Headers** (or **Contextual Retrieval** / **Late Chunking**) plus `source`, `section_path`, **`ACL`**, and `timestamp`, then expand via **Parent-Child Retrieval** within your token budget.
- **Experiment fairly and migrate without downtime:** Benchmark chunk sizes under a fixed retrieved-token budget using character-span recall, and roll out changes via **Blue-Green Re-Chunking**.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

### Visual Blueprint

Follow `1 → 6` as one document on the **Enterprise Contract, Code & Slide RAG Platform** (`10M` docs) flows from content-type chunking to query-time expansion and zero-downtime `v2` rollout:

1. **Step 1 (Dispatch by Format):** Route prose, source code, tables, and slides/transcripts to structure-aware splitters.
2. **Step 2 (Parent-Child Split):** Store full parent sections on fast disk (`SSD`) and slice focused child search units with `15%` prose overlap.
3. **Step 3 (Contextualize & Tag):** Prepend `[Doc | Section Path]` headers and attach `source`, `section_path`, `ACL`, and `timestamp`.
4. **Step 4 (Hybrid Index Build):** Write child vectors to `HNSW` (`INT8`) and lexical tokens to `BM25` inside shadow index `v2`.
5. **Step 5 (Eval & Alias Swap):** Verify fixed-budget character-span recall, then flip `prod_chunks -> v2` atomically.
6. **Step 6 (Search & Expand):** Filter by `ACL`, match sharp child chunks, deduplicate `parent_id`, and fetch unique parents within `8,000` tokens.

```mermaid
flowchart TD
    DOC["1. Parsed Document\nContracts, Code, Slides, Tables"] --> DISP{"Content-Type\nDispatcher"}
    DISP -->|Prose Clauses| REC["Recursive Split\nHeadings to Paragraphs"]
    DISP -->|Source Code| AST["AST Split\nClass and Function Nodes"]
    DISP -->|Tables| TBL["Row Batches\nClone Caption and Header Row"]
    DISP -->|Slides or Audio| SLD["1 Slide Unit or\nSemantic Transcript Cuts"]
    REC --> SPLIT["2. Parent on Fast Disk\nSmall Child for Search"]
    AST --> SPLIT
    TBL --> SPLIT
    SLD --> SPLIT
    SPLIT --> CTX["3. Add Context Header\nPlus Source, Path, ACL, Time"]
    CTX --> IDX["4. Build Index v2\nHNSW Vectors + BM25"]
    IDX -->|Span Eval Passes - Swap| ALIAS["5. Atomic Alias Flip\nprod_chunks to v2"]
    ALIAS --> QRY["6. Query: ACL Filter\nMatch Child, Dedup parent_id\nFetch Unique Parents"]
```

### 60-Second Rapid Fire

- **Q: Why does a recursive splitter still break a 100-row financial table?**
  - **A:** Rows `40–100` land in later chunks without row 1's column headers and units, so you must detect tables and clone the caption and header row onto every slice.
- **Q: How do Contextual Chunk Headers, Contextual Retrieval, and Late Chunking differ?**
  - **A:** Headers prepend static `[Doc | Path]` text for `$0`; Contextual Retrieval uses a cached LLM summary for `$1–$2/1M` tokens (helping both vectors and `BM25`); Late Chunking encodes the full doc before pooling chunk vectors (no literal `BM25` keywords added).
- **Q: Why must offline chunk-size experiments hold total retrieved tokens constant instead of `top_k`?**
  - **A:** At fixed `top_k = 10`, `512`-token chunks hand the AI `2×` more text than `256`-token chunks, confusing raw text volume with better chunk quality.

---

## Tier 2 · Deep Dive: Chunking Mechanics & Trade-Offs (Optional)

### The Numbers Behind Each Step

All calculations below model the **Enterprise Contract, Code & Slide RAG Platform**: `10M` (`10,000,000`) documents averaging `3,200` tokens (`32B` corpus tokens), `50` peak queries/sec (`QPS`), an `8,000`-token retrieval context budget, baseline `512`-token chunks with `15%` overlap, `top_k = 10` retrieved hits, `2.0×` parent-child expansion, and `1,536-d` `INT8` (`1 byte/dim`) vectors in an `HNSW` (in-memory graph) index with a `300 GB` RAM budget.

1. **Index RAM vs. Context Token Budget — "The Filing Cabinet vs. Desk Tray":**
   - *Analogy:* Your `300 GB` vector RAM is a filing cabinet holding index cards, while your `8,000`-token prompt budget is your desk tray—only so many pages fit on the desk per question.
   - **Where the analogy breaks:** Halving chunk size from `512` to `256` tokens does not keep total card count constant—it nearly doubles the vector count (`N`) inside `HNSW` RAM even though the underlying `32B` document tokens never changed.
   - **Baseline (`512` tokens, `15%` overlap, `top_k = 10`, `2.0×` parent expansion):**
     - `stride = max(64, int(512 × (1 - 0.15))) = 435` net new tokens per chunk.
     - `chunks_per_doc = ceil(3,200 ÷ 435) = 8` chunks/doc → `total_chunks = 10M × 8 = 80M` vectors.
     - `index_ram_gb = (80,000,000 × 1,536 × 1 byte × 1.5 HNSW overhead) ÷ 10^9 = 184.32 GB` (`61.4%` of `300 GB`).
     - `retrieved_tokens = 10 × 512 × 2.0 = 10,240` tokens (`128.0%` of `8,000`!).
     - **Binding Limit:** **`Context Token Budget`** (`128.0%` vs `61.4%`). At `50` peak QPS, passing `10,240` retrieved tokens pushes prompt intake to `512,000` tokens/sec—`28%` above budget (`400,000` tokens/sec max).
   - **Small-Child Shift (`256` tokens, `15%` overlap, `top_k = 10`, `2.0×` parent expansion):**
     - `stride = int(256 × 0.85) = 217` tokens → `ceil(3,200 ÷ 217) = 15` chunks/doc → `150M` vectors.
     - `index_ram_gb = 345.6 GB` (`115.2%` of `300 GB`!), while `retrieved_tokens = 5,120` tokens (`64.0%` of `8,000`).
     - **Binding Limit flips to `Index RAM Budget`** (`115.2%` vs `64.0%`). Dropping overlap to `10%` (`stride = 230`, `14` chunks/doc → `322.6 GB`) still tightens RAM unless you deduplicate to `8` parents or use `Binary`/Product Quantization (`PQ`).

2. **Parent-Child vs. Sentence-Window Retrieval — "Map Pin vs. Street Block":**
   - *Analogy:* A GPS pin marks one exact doorway (`child chunk` or `sentence`), and tapping it expands the surrounding street block (`parent section` or `±N` neighbor sentences).
   - **Where the analogy breaks:** Two pins on the same block share one street view, whereas naive RAG code maps `10` child hits to `10` separate parent fetches—stuffing duplicate copies of the exact same `1,024`-token section into the prompt unless you deduplicate by `parent_id`.
   - **Parent-Child (`Small-to-Big`):** Keep `512–1,024` token structural parents on cheap NVMe SSD (`Postgres`/`RocksDB`, `0 GB` HNSW RAM). Index `200–256` token children in `HNSW`, over-fetch `top_k = 30`, **deduplicate by `parent_id` keeping `max(child_score)`**, and feed top `7–8` unique parents (`<= 8,000` tokens).
   - **Sentence-Window Retrieval:** Index individual `~25–35` token sentences and store `±3` neighbor sentence IDs in metadata. Great for single-fact lookup, but `10M × ~110` sentences = `1.1B` vectors (`2.5 TB` `INT8` RAM—`8.5×` over our `300 GB` ceiling).

3. **Contextual Headers vs. Contextual Retrieval vs. Late Chunking — "Stamped Folders":**
   - *Analogy:* Loose notes saying `"renews automatically"` mean nothing unless the folder name is stamped across the top before filing.
   - **Where the analogy breaks:** **Late Chunking** stamps nothing into text—it passes an entire `<= 8,192`-token document through a long-context bi-encoder first so token embeddings absorb `"Acme Corp"` via self-attention before mean-pooling each `[start:end]` span. That fixes vector pronouns (`"it"`) without LLM calls, yet adds **zero literal keywords for `BM25`**, so always pair it with a deterministic header.
   - **Deterministic Contextual Chunk Header (`$0`):** Prepend `[Doc: Acme 2025 MSA | Path: 4.2 Liability | Type: Contract]` (`~20` tokens, subtracted from chunk body budget) before dense + `BM25` indexing.
   - **Contextual Retrieval (Anthropic pattern):** Prompt a fast model (`Gemini Flash`/`Haiku`) using **provider prompt caching** on the full `3,200`-token document once across all `8–15` chunks (`~50` output tokens/chunk) for `~$1–$2` per `1M` doc tokens. Reserve it for high-value legal/financial docs where implicit pronouns cross pages.

4. **Special Content Dispatch, Metadata Hygiene, Experiment Protocol & Zero-Downtime Migrations:**
   - **Modality Dispatch Rules:**
     - **Tables:** Keep tables `< 700` tokens whole; split larger tables every `20–30` rows while cloning caption, unit note (`$ Millions`), and Markdown `| Header |` + `|---|` rows onto every slice.
     - **Code (`Tree-sitter` AST):** Split along `class` / `def` / method nodes; prepend `file_path`, module `import` block, and enclosing `class` signature. Fall back to statement-block splitting on `500+`-line God-functions.
     - **Slides:** `1 slide = 1 atomic unit` (Vision LLM structured summary + chart values + `[Deck | Client | Slide N/M]` header).
     - **Transcripts:** Group speaker-diarized turns (`[00:14:10 AE]: ...`) into `~250`-token windows with `1–2` turn overlap; **Semantic Chunking** (`cosine` drop across sentence windows) only earns its `5–10×` ingest embed cost on unheaded audio streams.
     - **Chat Logs / Support Tickets:** Keep short tickets (`< 500` tokens) intact; chunk long multi-day threads into chronological `(symptom + resolution)` windows so early troubleshooting chatter doesn't outrank the fix.
   - **Metadata Attached to Chunks:** Embed human terms (`source_title`, `section_path`) into the header string; store exact pre-filters (`source`, `section_path`, `acl_groups`, `effective_ts`, `chunker_version`) in indexed payload fields; push heavy UI blobs (`slide_png_url`, `bboxes_json`) into the SSD Parent Doc Store so HNSW RAM stays tight.
   - **How to Run the Chunk-Size Experiment:** Evaluate `{128, 256, 512, 1024}` × `{recursive, structure+headers, parent_child}` on a `200`-query golden dataset **holding retrieved prompt tokens constant** (e.g., `8,000` budget → `31 × 256` vs `15 × 512` vs `7 × 1024`—never constant `top_k`!). Label ground truth by **character-span (`doc_id, start_char..end_char`)**, never brittle `chunk_id`s that vanish when sizes change, and plot **Span Recall, Context Precision, Faithfulness, and `index_ram_gb`**.
   - **Zero-Downtime Re-Chunking Migration:** Treat `chunker_version` as immutable. Spin up `chunks_v2`, backfill from **cached parsed Markdown in object storage** (avoiding re-running OCR/VLM parsing on `10M` docs), enable **dual-writes** on the live ingestion queue, validate offline span-recall + `5%` shadow query parity, flip read alias `prod_chunks -> chunks_v2` in `<1ms`, keep `v1` warm `48h` for rollback, and key semantic/RAG caches with `index_version`.

### Live Calculator

```calculator
id: session-23-chunking
```

### Trade-Off Table

| Strategy | Vector RAM & Ingest Cost | Recall vs. Context Quality | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **Fixed-Size (`512` + `15%` overlap)** | Lowest (`80M` vecs = `184.3 GB`, zero parse logic) | Weak; cuts mid-clause, mid-code, and drops table headers | **Raw uniform server logs** lacking punctuation or structure. | Splits `"shall NOT exceed $2M"` and loses table column meanings. |
| **Recursive + Contextual Headers** | Low (`~184 GB`, `$0` LLM cost, `<0.2ms`/page CPU) | Strong dense + `BM25` recall on clean paragraphs | **Default winner for prose, wikis & contracts** with clear headings. | Still fails on tall multi-page tables and minified code without modality dispatch. |
| **Structure-Aware (`AST` / Cloned Tables / Slides)** | Low–moderate (`~1×` per semantic block) | Preserves function scope, slide unity & column alignment | **Mandatory winner for mixed code, tables & slide decks.** | Giant `600-line` functions or `200-row` tables still overflow model limits without sub-splitting. |
| **Parent-Child (`256 -> 512–1024`)** | Higher vector RAM (`150M` vecs = `345.6 GB` at `256`); cheap SSD parents | **Sharpest child search + complete parent synthesis** | **Winner for long contracts & tech docs** when RAM allows (or with `PQ`/sharding). | Duplicate child hits inflate prompt tokens unless deduplicated by `parent_id` (`max(score)`). |
| **Sentence-Window (`±3` sents)** | Highest vector RAM (`~1.1B` vecs = `2.5 TB` `INT8`) | Pinpoint fact match + narrow context window | **Small, ultra-dense FAQ/reference corpora** (`<1M` docs). | Vector count explodes `8–10×`, busting `300 GB` RAM budgets quickly. |
| **Contextual Retrieval / Late Chunking** | `+$1–$2 / 1M` doc tok (LLM) or `1` long-context pass (Late) | Highest recall on cross-page pronouns (`"it"`, `"the Seller"`) | **High-stakes legal/M&A contracts** (`Contextual Retrieval` + `BM25`). | Late Chunking skips literal text headers—pair with breadcrumb headers for `BM25`. |
| **Semantic Chunking (Embed Valleys)** | Expensive (`5–10×` embed calls at ingest) | Smooth cuts on unheaded monologue streams | **Unstructured 2-hour ASR call transcripts & chat logs.** | Erratic chunk sizes (`40` to `3,000` tokens) unless min/max clamped; loses to Markdown headings on formatted docs. |

### Production Failure Stories

#### Failure 1: Decapitated Financial Tables & Silent Tokenizer Truncation
On the **Enterprise Contract, Code & Slide RAG Platform** (`50` peak QPS), a `120`-row SaaS pricing table in a `3,200`-token MSA gets sliced by a character-based recursive splitter (`2,000` chars). Rows `45–120` lose column headers (`| Tier | FY24 | FY25 |`), and because dense pipe-tables tokenize at `~2.2` chars/token, the `2,000`-char slice hits `~900` tokens—causing our `512`-token bi-encoder (`truncation=True`) to silently discard tokens `513..900` at ingest! Queries on rows `70–120` return zero hits, while queries on row `45` pull bare numbers and hallucinate FY24 prices as FY25.

- **Detection:** Alert when `truncated_chunks_total > 0` measured against the **exact embedding tokenizer** (`p99_chunk_tokens > max_seq_length - header_tokens`), and monitor table-slice citation accuracy in nightly golden evals.
- **Fixes:**
  1. Count chunk sizes strictly in the target embedder's tokenizer (`truncation=False` in staging), reserving `60–80` tokens for the prepended `[Doc | Section Path]` header.
  2. Route all Markdown/HTML tables through a structure-aware table chunker that batches every `20–30` rows and clones caption, units, and `| Header |` + `|---|` rows onto every slice.

#### Failure 2: Parent-Child Duplicate Explosion & Torn In-Place Re-Chunking
After enabling `2.0×` Parent-Child expansion (`512 -> 1,024` tokens, `top_k = 10`) on the `80M`-chunk cluster, focused queries match `7` children from the **exact same** indemnity clause. Naive expansion fetches that `1,024`-token parent `7` times—burning `10,240+` tokens against our `8,000`-token context budget (`128%` overflow) and dropping secondary exhibits. Days later, an engineer re-chunks `10M` docs from `512` to `256` tokens by overwriting `chunks_prod` in place over `18` hours; live queries at `50` QPS mix `v1` vectors with overwritten `v2` parent rows, throwing `parent_id not found` errors.

- **Detection:** Track `unique_parents / retrieved_children` (`< 0.4` indicates duplicate flooding), `context_budget_overflow_count`, and `missing_parent_id_rate`.
- **Fixes:**
  1. Over-fetch children (`top_k = 30–40`), **deduplicate by `parent_id` using `max(child_score)`**, and enforce a hard `8,000`-token context packer.
  2. Treat `chunker_version` as immutable: backfill `chunks_v2` from cached parsed Markdown with live dual-writes, validate shadow recall, and flip `prod_chunks -> v2` atomically.

### Complete Runnable Code (Python)

This standalone capacity and context-budget simulator matches the Live Calculator above 1:1—computing net stride, total index vectors, `INT8` `HNSW` RAM, retrieved prompt tokens, and the binding bottleneck (`Context Token Budget` vs. `Index RAM Budget`):

```python
import math
from dataclasses import dataclass

@dataclass(frozen=True)
class ChunkingConfig:
    num_docs: int = 10_000_000
    avg_doc_tokens: int = 3200
    chunk_tokens: int = 512
    overlap_pct: float = 15.0
    top_k: int = 10
    parent_mult: float = 2.0
    vector_dims: int = 1536
    bytes_per_dim: int = 1
    ram_budget_gb: float = 300.0
    context_budget_tokens: int = 8000

def evaluate_chunking(cfg: ChunkingConfig) -> dict:
    # Overlap repeats trailing tokens, shrinking net new tokens (stride) per chunk
    stride = max(64, int(cfg.chunk_tokens * (1.0 - cfg.overlap_pct / 100.0)))
    chunks_per_doc = math.ceil(cfg.avg_doc_tokens / stride)
    total_chunks = cfg.num_docs * chunks_per_doc
    # 1.5x accounts for HNSW graph links alongside INT8 quantized vectors
    index_ram_gb = (total_chunks * cfg.vector_dims * cfg.bytes_per_dim * 1.5) / 1e9
    retrieved_tokens = int(cfg.top_k * cfg.chunk_tokens * cfg.parent_mult)

    ram_util_pct = (index_ram_gb / cfg.ram_budget_gb) * 100.0
    ctx_util_pct = (retrieved_tokens / cfg.context_budget_tokens) * 100.0
    binding = "Context Token Budget" if ctx_util_pct >= ram_util_pct else "Index RAM Budget"
    return {
        "stride": stride, "chunks_per_doc": chunks_per_doc,
        "total_chunks_m": round(total_chunks / 1e6, 1),
        "index_ram_gb": round(index_ram_gb, 2), "retrieved_tokens": retrieved_tokens,
        "ram_util_pct": round(ram_util_pct, 1), "ctx_util_pct": round(ctx_util_pct, 1),
        "binding_limit": binding, "over_budget": ram_util_pct > 100.0 or ctx_util_pct > 100.0,
    }

if __name__ == "__main__":
    print("Baseline (512 tok, 2x parent):", evaluate_chunking(ChunkingConfig()))
    print("Small Child (256 tok, 2x):", evaluate_chunking(ChunkingConfig(chunk_tokens=256)))
    print("Balanced (256 tok, top_k=8):", evaluate_chunking(ChunkingConfig(chunk_tokens=256, top_k=8)))
```

---

## Tier 3 · Interview Mode: Chunking Strategies (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Saying *"512 tokens with 50 overlap because that's the framework default"* is an immediate mid-level red flag. Senior candidates dispatch **by content structure**, solve **orphaned pronouns and split tables**, prove chunk size via **constant-token-budget character-span experiments**, and migrate **millions of chunks with zero downtime**.
> - **The 10-Second Mental Model:** **"Chunk by content structure (AST for code, atomic slides, header-cloned tables, recursive prose). Contextualize before indexing (headers, LLM context, or late chunking) + tag `ACL`/time/path. Search small children, deduplicate `parent_id`, test at fixed token budgets, and migrate via blue-green alias."**

### Real-World Project Tie-Ins

1. **Deloitte Internal Asset Discovery Chatbot (`ChromaDB`, `LangGraph`, `Vision LLMs`, `Streamlit`):**
   - Arbitrary `500`-token text splits shattered consulting slide decks—merging unrelated client case studies or separating a chart's numbers from its slide title. Treating **1 slide = 1 atomic unit** via Vision LLM structured descriptions enriched with deck metadata (`practice`, `client_sector`, `deck_title`, `slide_num`, `ACL`) kept every slide self-contained.
   - **Defending at `100×` scale (`10M` docs):** Store full slide payloads and image pointers in SSD/object storage, keep only `INT8` child vectors (`~184–300 GB` budget) + indexed `ACL`/metadata filters in `HNSW`, and swap VLM/chunker updates via blue-green index aliases.
2. **Network18 Sales Intelligence RAG Platform (`RAG`, `Web Scraping`, `Gemini`, `Cloud Run`):**
   - Combining scraped advertiser news with multi-page PDF media kits and rate cards failed when table rows lost currency units (`₹ Lakhs` vs `₹ Crores`) or column years. Structure-aware table slicing (cloning headers per batch) paired with Parent-Child retrieval kept retrieved evidence accurate inside Gemini's latency and context budget on Cloud Run.
   - **Defending at `100×` scale:** Persist parsed Markdown per `doc_hash` in GCS/S3 so re-chunking never re-pays PDF parsing, deduplicate child hits by `parent_id` before context packing, and shard `HNSW` + `BM25` with versioned cache keys.

### Q1: "How do you choose chunking strategies for contracts, code, slides, tables, and transcripts—and prove your chunk size?"

- **What the interviewer is testing:** Modality-driven architecture and unbiased offline experiment design.
- **How to answer simply:**
  > "I dispatch chunking by document structure rather than using one global token count. For contracts, I use heading-aware recursive splitting with Parent-Child mapping so clauses stay whole. For code, I parse `Tree-sitter` AST nodes along class and function boundaries, prepending file paths and imports. For slide decks, one slide equals one atomic chunk. For tall tables, I clone the caption, units, and column header row onto every 25-row slice. Only on unheaded ASR transcripts or long chat logs do I use speaker-turn windows with semantic similarity cuts. To prove the chunk size on a 200-query golden set, I hold total retrieved prompt tokens constant—for instance, comparing 15 chunks at 512 tokens against 30 chunks at 256 tokens within an 8,000-token budget—and score character-span overlap (`IoU`) plus final answer faithfulness against index RAM."
- **Likely Follow-Up Probe:** *Why hold total retrieved tokens constant instead of holding `top_k = 10` constant?*
  - **Answer:** At fixed `top_k = 10`, `512`-token chunks feed the LLM `2×` more text than `256`-token chunks (`5,120` vs `2,560` tokens), making larger chunks win recall unfairly from raw text volume rather than retrieval precision per token.

### Q2: "Users ask about Acme Corp's liability cap, yet RAG retrieves Globex's `$5M` cap from an orphaned chunk saying `'Its cap is $5M.'` How do you fix this?"

- **What the interviewer is testing:** Fixing de-contextualized chunks at ingest (Contextual Headers, Contextual Retrieval, Late Chunking) and metadata hygiene.
- **How to answer simply:**
  > "Once sliced out of page 19, the sentence loses `'Acme Corp'` from the title and section header, so both vector similarity and `BM25` confuse Acme with Globex. My zero-cost first fix is Deterministic Contextual Chunk Headers—prepending `[Doc: Acme 2025 MSA | Path: 4.2 Liability]` right into the chunk text before embedding and `BM25` indexing, alongside indexed metadata for `source`, `section_path`, `ACL` groups, and `timestamp`. For implicit legal references where headings aren't enough, I run Anthropic-style Contextual Retrieval using prompt caching on the full document to prepend a 50-token situating sentence for roughly `$1–$2` per million corpus tokens."
- **Likely Follow-Up Probe:** *When would you pick Late Chunking instead of Contextual Retrieval?*
  - **Answer:** Late Chunking encodes an `<= 8K` document in one bi-encoder pass before pooling chunk spans—saving LLM generation cost and fixing pronouns in dense vector space—but because it adds no literal words to text, I still pair it with deterministic breadcrumb headers so `BM25` matches exact entity names.

### Q3: "How do you run Parent-Child retrieval inside an `8,000`-token budget and migrate `10M` docs to a new chunk size with zero downtime?"

- **What the interviewer is testing:** Avoiding query-time parent duplication and executing immutable blue-green index migrations.
- **How to answer simply:**
  > "On our 10M-document platform, `top_k = 10` at 512 tokens with `2×` parent expansion equals `10,240` tokens—already `28%` over an `8,000`-token budget—and multiple child hits from the same section can fill the prompt with duplicates. So I index 256-token children in `HNSW`, keep parents on SSD, over-fetch `top_k = 30`, deduplicate by `parent_id` using `max(child_score)`, and pack unique parents up to `8,000` tokens. To re-chunk all 10M docs from 512 to 256 tokens with zero downtime, I never mutate live chunk IDs in place: I backfill a shadow `chunks_v2` index from cached parsed Markdown in object storage, dual-write live updates to `v1` and `v2`, pass offline span-recall and shadow checks, and atomically flip the read alias while keeping `v1` warm for 48 hours."
- **Likely Follow-Up Probe:** *What happens if cached RAG answers still cite deleted `v1` chunk IDs after the alias swap?*
  - **Answer:** Include `chunker_version` inside the L1/L2 response cache key namespace so `v2` queries never serve cached answers pointing to `v1` chunk citations.
