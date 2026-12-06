# Chunking Strategies: Fixed, Recursive, Semantic & Structure-Aware

> - **Prerequisites:**
>   - **Tokens & Context Limits (`session-21`):** Every word-piece sent to an LLM costs money and read time, while noisy filler crowds out the real answer inside a fixed prompt budget.
>   - **Document Parsing (`session-22`):** Clean ingestion turns raw PDFs, code files, and slide decks into structured text, tables, and per-slide descriptions before slicing begins.
> - **Plain-English Core:** Chunking cuts long documents into focused, self-contained pieces so search finds the exact answer without slicing sentences, code functions, or table headers in half.
> - **Running Example Product:** An enterprise search platform indexing 10 million legal contracts, code files, and slide decks under an 8,000-token context budget.

---

## Tier 1 · Fast Track: Chunking Strategies

### The Problem

Your company's search assistant holds 10 million contracts, code repositories, and presentation decks, averaging around 3,200 tokens per file. A lawyer asks: *"What is Acme Corp's liability cap in the 2025 agreement?"*

If search pulls 10 full documents, you try to cram 32,000 tokens into an 8,000-token context budget—overflowing by 4× while burying one $2,000,000 sentence under 40 pages of legal boilerplate.

So you take the obvious shortcut and slice every file strictly every 512 tokens. Immediately, four things break: sentences get chopped mid-thought, Python `if` checks get separated from their `return` lines, rows 40–80 of a financial table lose their column headers on row 1, and a clean slice reading `"Its cap is $2,000,000"` floats around with zero mention of `"Acme Corp"`.

### How It Works: Step by Step

#### 1. Respect Natural Document Seams Instead of Blind Cuts

Slicing strictly every 512 tokens (**Fixed-Size Chunking**) is fast to code, yet blind to meaning. Even adding a small repeating border between neighboring slices (**Chunk Overlap**, usually 10–15%) only repairs split sentences—it cannot save broken tables or half-cut code.

Instead, match your splitting rule to the format of each document:

- **Prose & contracts → Recursive Splitting:** Try splitting on major section headings first. If a section is still too large, split on paragraphs, then sentences, and only fall back to word boundaries as a last resort—adding ~15% overlap so ideas near a boundary stay intact.
- **Source code → Structure-Aware (`AST`) Splitting:** Parse the code into an Abstract Syntax Tree (`AST`, e.g., with `Tree-sitter`) so every chunk contains a complete class or function rather than half a loop.
- **Tables & slides → Structure-Aware Units:** Keep each slide as one intact unit. When a tall table must split across chunks, copy its title and column header row onto the top of every slice.
- **Unformatted transcripts & chat logs → Semantic Chunking:** When there are no headings or paragraphs at all, watch where the topic shifts between consecutive sentences and place cuts at those natural topic drops.

#### 2. Search Small Pieces, Hand the AI Bigger Context (Parent-Child)

Here is the classic tension in chunking:

- **Small chunks (200–256 tokens)** match search queries with laser precision because each chunk focuses on one exact fact.
- **Larger sections (800–1,000 tokens)** give the LLM enough surrounding context (exceptions, definitions, next steps) to write an accurate answer.

You do not have to choose one or the other. Index the tiny **child chunks** for search, and save a link from each child back to its larger **parent section** stored on fast disk. When search matches a crisp 250-token child, fetch its surrounding 1,000-token parent and pass that fuller section to the LLM.

This **"search small, read big"** pattern is called **Parent-Child Retrieval** (a lighter variant called **Sentence-Window Retrieval** indexes individual sentences and expands a few neighboring sentences on a hit).

#### 3. Stamp Every Chunk With Its Breadcrumb (Contextual Headers)

Picture a clean paragraph cut from page 14 of a contract:

> *"Its maximum aggregate liability under this agreement shall not exceed $2,000,000."*

Even though the sentence is unbroken, search has no idea *whose* liability cap this is! The company name `"Acme Corp"` appeared back on page 1, and `"Section 4.2: Liability"` appeared three paragraphs earlier.

Fix this before indexing by prepending a short breadcrumb line (**Contextual Chunk Header**) to every slice:

> `[Doc: Acme Corp 2025 MSA | Section: 4.2 Liability]`
> *"Its maximum aggregate liability under this agreement shall not exceed $2,000,000."*

That 15-token header costs $0 to generate and instantly makes `"Acme Corp"` searchable in both semantic and keyword search. For ultra-high-value legal or financial corpora where pronouns span pages, teams can upgrade to **Contextual Retrieval** (having a fast LLM write a 1-sentence situating summary per chunk at ingest). Every chunk also carries structured metadata (`source`, `section_path`, permissions, and `timestamp`) for filtering and citations.

#### 4. Test Fairly and Upgrade Without Downtime (Blue-Green Re-Chunking)

Suppose you want to test whether 256-token chunks beat 512-token chunks. Watch out for the #1 evaluation mistake: comparing both at a fixed `top_k = 10`! Fetching 10 chunks of 512 tokens hands the LLM **twice as much text** as 10 chunks of 256 tokens, so 512 looks artificially better. Always hold **total retrieved tokens constant** (for example, 20 × 256 tokens vs. 10 × 512 tokens) and score whether the exact answer text span was retrieved.

Once an experiment proves a new chunk size wins, never overwrite live chunks in place—1 old chunk becomes 2 new chunks with brand-new IDs. Instead, build a parallel `v2` index from your cached parsed files while sending live updates to both `v1` and `v2`, verify quality, and flip the live search alias atomically (**Blue-Green Re-Chunking**).

### Visual Blueprint

Follow one parsed document from content-type splitting to query-time parent expansion and safe `v2` rollout:

1. **Step 1 (Dispatch by Format):** Route prose, source code, tables, and slides/transcripts to structure-aware splitters.
2. **Step 2 (Parent-Child Split):** Store full parent sections on disk and slice focused child chunks for search.
3. **Step 3 (Stamp Breadcrumbs):** Prepend a `[Doc | Section Path]` header and attach `source`, `timestamp`, and permission tags.
4. **Step 4 (Build Shadow Index `v2`):** Index the new child chunks alongside live index `v1` (zero downtime).
5. **Step 5 (Verify & Flip Alias):** Confirm fixed-budget span recall passes, then switch the live read pointer from `v1` to `v2`.
6. **Step 6 (Search & Expand):** Match sharp child chunks, deduplicate `parent_id`, and hand unique parent sections to the LLM within the 8,000-token budget.

```mermaid
flowchart TD
    DOC["1. Parsed Document\nContracts, Code, Tables, Slides"] --> DISP{"Format Router"}
    DISP -->|Prose| REC["Recursive Split\nHeadings to Paragraphs"]
    DISP -->|Code| AST["AST Split\nWhole Functions"]
    DISP -->|Tables| TBL["Row Batches\nClone Header Row"]
    DISP -->|Slides or Audio| SLD["1 Slide Unit or\nSemantic Cuts"]
    REC & AST & TBL & SLD --> SPLIT["2. Parent-Child Split\nParents on Disk, Children in Search"]
    SPLIT --> CTX["3. Add Context Header\nDoc Title, Path, Metadata"]
    CTX --> IDX["4. Build Parallel Index v2"]
    IDX -->|Eval Passes| ALIAS["5. Atomic Alias Flip\nprod_index to v2"]
    ALIAS --> QRY["6. Query Time\nMatch Child, Dedup parent_id\nReturn Unique Parents"]
```

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Cut blindly every N tokens | **Fixed-Size Chunking** | Splits text strictly at a fixed token count regardless of sentence, code, or table boundaries. |
| Try big seams then smaller | **Recursive Splitting** | Splits on headings, then paragraphs, then sentences (with ~10–15% overlap) until pieces fit. |
| Cut using format rules | **Structure-Aware Chunking** | Dispatches by content type—complete code functions (`AST`), cloned table headers, or intact slides. |
| Cut where topics shift | **Semantic Chunking** | Splits unformatted transcripts or chat logs where meaning shifts sharply between neighboring sentences. |
| Search small, read big | **Parent-Child Retrieval** | Indexes small child chunks for sharp matching and returns their larger parent section to the LLM. |
| Breadcrumb on every card | **Contextual Chunk Header** | Deterministic `[Doc Title \| Section Path]` prefix prepended to each chunk before indexing. |
| AI-written card summary | **Contextual Retrieval** | Uses a fast LLM at ingest time to prepend a short situating sentence explaining a chunk's role. |
| Zero-downtime re-slicing | **Blue-Green Re-Chunking** | Builds a parallel `v2` index with dual-writes, validates evals, then flips the live read pointer atomically. |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** Cut books at chapter and paragraph breaks instead of slicing sentences in half, write the book and chapter name at the top of every index card, and hand the helper the whole page once the right card matches.
- **One Paragraph (Explain to a Non-Backend Engineer):** Whole files blur search and overflow prompt budgets, while blind fixed cuts shatter tables, code functions, and pronouns. Instead, we match splitting to document format—headings for prose, complete functions for code, intact slides, and repeated headers for tall tables—prepend document breadcrumbs before indexing, expand small search hits into fuller parent sections, and roll out new chunk sizes via parallel shadow indexes.
- **Engineer Version:** Production chunking balances index memory against retrieval context precision by dispatching prose to Recursive Splitting, code to `AST` nodes, tables to header-replicated batches, and transcripts to Semantic Chunking. Enriching child units with Contextual Chunk Headers (or Contextual Retrieval) before Parent-Child deduplication and Blue-Green alias swaps keeps precision high without downtime.

### 3-Point Recap

- **Match the splitter to the format:** Use Recursive Splitting for prose, `AST` blocks for code, intact 1-slide units for decks, header-cloned slices for tables, and Semantic Chunking only for unformatted transcripts.
- **Search small, add breadcrumbs, read whole:** Prepend `[Doc | Section]` headers so pronouns never lose their subject, then expand small child matches into deduplicated parent sections within your token budget.
- **Test on equal tokens and migrate safely:** Benchmark chunk sizes under a fixed total retrieved-token budget (never fixed `top_k`), and ship changes via Blue-Green Re-Chunking.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

---

## Tier 2 · Deep Dive: Chunking Trade-Offs, Budget Math & Worked Examples (Optional)

In Tier 1, we saw *how* to split documents cleanly without breaking structure. Now let's look at a concrete before/after transformation and walk through the hidden trade-off between **storage memory** and **prompt context budget** on our **10-million-document platform**.

*(Note: Deep vector index internals like `HNSW` graph links and `INT8` compression live in Week 3, Session 05. Here we only use one simple storage fact: every chunk becomes one vector in memory, so cutting chunk size in half roughly doubles the number of vectors you must store.)*

### Mechanics & Numbers Behind Each Step

#### 1. Worked Before/After Example — Saving a Decapitated Table & Orphaned Pronoun

Look at what happens to a single 3-row vendor fee table under naive 512-token slicing versus structure-aware chunking with headers:

- **Before (Naive Fixed Cut):**
  > `| Enterprise | $48,000 | 99.9% |`
  > `Its early-exit penalty drops to 0% after Month 18.`
  *Why search fails:* No company name, no column headers (`Plan | Annual Fee | SLA`), and `"Its"` could match any of 10 million contracts!
- **After (Header-Cloned Table + Breadcrumb):**
  > `[Doc: Acme Corp 2025 MSA | Sec: 6.1 Pricing & Termination]`
  > `| Plan Tier | Annual Fee | Uptime SLA |`
  > `| Enterprise | $48,000 | 99.9% |`
  > `Acme Corp early-exit penalty drops to 0% after Month 18.`

#### 2. Index Memory vs. Prompt Context Budget — "Filing Cabinet vs. Desk Tray"

- *Analogy:* Your search cluster RAM (300 GB) is a filing cabinet holding index cards, while your LLM's 8,000-token context budget is your desk tray—only so many pages fit on the desk per question.
- **Where the analogy breaks:** Cutting cards in half does not keep the filing cabinet the same size—halving chunk size from 512 to 256 tokens nearly **doubles** the number of vectors stored in RAM even though the underlying text never grew!

Let's start with **1 average document** (3,200 tokens) and then multiply to **10 million documents** (`300 GB` search RAM budget, `8,000`-token retrieval context budget, assuming 1,536-dimensional 1-byte vectors with a `1.5×` search-index overhead factor = `1,536 × 1 × 1.5 = 2,304` bytes per chunk):

1. **Baseline (`512`-token chunks, 15% overlap, `top_k = 10`, `2.0×` parent expansion):**
   - **Net new tokens per chunk (stride):** `floor(512 × (1 - 0.15)) = 435` tokens.
   - **Chunks for 1 document:** `ceil(3,200 ÷ 435) = 8` chunks/doc.
   - **Across 10M documents:** `10M × 8 = 80 million` chunks.
   - **Index RAM needed:** `80,000,000 × 2,304 bytes ÷ 10^9 = 184.3 GB` (**61.4%** of our 300 GB budget—plenty of room!).
   - **Retrieved context per query:** `10 hits × 512 tokens × 2.0 parent expansion = 10,240` tokens (**128.0%** of our 8,000-token budget—overflow!).
   - **Binding Limit:** **Context Token Budget** (`128.0%` vs. `61.4%`).
2. **Switch to Smaller Children (`256`-token chunks, 15% overlap, `top_k = 10`, `2.0×` parent expansion):**
   - **Stride:** `floor(256 × 0.85) = 217` tokens → `ceil(3,200 ÷ 217) = 15` chunks/doc → `150 million` chunks total.
   - **Index RAM needed:** `150,000,000 × 2,304 bytes ÷ 10^9 = 345.6 GB` (**115.2%** of our 300 GB budget—now RAM overflows!).
   - **Retrieved context per query:** `10 × 256 × 2.0 = 5,120` tokens (**64.0%** of our 8,000-token budget—comfortably under limit).
   - **Binding Limit flips to Index RAM Budget** (`115.2%` vs. `64.0%`). You now clearly see why chunk size is never a free lunch: shrinking chunks saves prompt tokens and sharpens precision, while expanding storage memory!

#### 3. Parent-Child Deduplication & Contextual Enrichment Options

- *Analogy:* A map pin marks one exact doorway (the child chunk), and tapping it opens the whole street block (the parent section).
- **Where the analogy breaks:** Two pins on the same block share one street view, whereas naive retrieval code maps 10 child hits to 10 separate parent fetches—stuffing duplicate copies of the exact same 1,000-token parent into the prompt unless you deduplicate by `parent_id`!

Practical rules for choosing enrichment and expansion:

- **Parent-Child Deduplication:** Over-fetch `top_k = 30` child chunks, group by `parent_id` keeping each parent's highest child score, and feed the top 7–8 unique parents into the 8,000-token prompt.
- **Deterministic Header vs. Contextual Retrieval vs. Late Chunking:**
  - *Contextual Chunk Header ($0):* Always turn on by default (`[Doc | Section Path]`, ~20 tokens).
  - *Contextual Retrieval (~$1–$2 per 1M doc tokens with prompt caching):* Worth it for dense legal/finance corpora with heavy cross-page pronouns.
  - *Late Chunking:* Passes a whole document through a long-context embedding model before slicing token spans into chunk vectors—fixing pronoun vectors with zero LLM cost, though it adds no literal keywords for exact-match search (so still pair it with a deterministic header).

### Live Calculator

Slide `chunk_tokens`, `overlap_pct`, `top_k`, and `parent_mult` to watch the binding bottleneck flip live between **Context Token Budget** and **Index RAM Budget**:

```calculator
id: session-23-chunking
```

### Trade-Off Table

| Chunking Strategy | Best Content Types | Index RAM Cost | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **Fixed-Size + Overlap** | Homogeneous plain text logs | Low & predictable | Only for fast throwaway prototypes or raw uniform logs. | Slices mid-sentence, breaks code blocks, and detaches table headers. |
| **Recursive Character / Token** | Articles, wikis, policies, contracts | Low–Medium | **Default #1 starting point for general prose** (300–600 tokens, 10–15% overlap). | Still splits tall tables without repeating row-1 column headers. |
| **Structure-Aware (`AST` / Tables / Slides)** | Code repos, financial tables, slide decks | Medium | **Mandatory winner for mixed enterprise corpora.** | Requires maintaining a small per-format dispatcher and fallback when an `AST` parse fails. |
| **Semantic Chunking** | Unformatted transcripts, chat logs | Medium (slower ingest) | **Only for streams with zero headings or punctuation breaks.** | Slow and inconsistent on structured docs; tiny 2-sentence drifts inflate chunk count. |
| **Parent-Child (`Small-to-Big`)** | Long contracts, technical manuals | Medium–High (more children) | **#1 Winner when exact facts need broad surrounding context.** | Forgetting to deduplicate `parent_id` fills the prompt with identical copies of the same section. |

### Production Failure Stories

#### Failure 1: Duplicate Parents Crowd Out the Real Answer
A team launches Parent-Child retrieval with 256-token children and 1,024-token parents under an 8,000-token context budget (`top_k = 8`). When a lawyer asks a two-part question covering *both* Termination and Indemnification, 6 of the top 8 child matches come from the exact same Termination clause. Because the retrieval wrapper maps each child straight to its parent without deduplicating `parent_id`, the prompt receives **6 identical copies** of Termination (`6,144` tokens), truncating Indemnification completely—and the LLM replies *"No indemnification clause found."*

- **Detection:** Log `unique_parents_returned ÷ top_k` per query and alert when parent duplication exceeds 25% or context truncation rate rises.
- **Fixes:**
  1. Over-fetch child candidates (`3×` target count), deduplicate by `parent_id` preserving `max(child_score)`, and fill the prompt with unique parents until the token budget is reached.
  2. Cap chunks returned per single document (`max_per_doc = 3`) on broad multi-document questions so one verbose file never monopolizes the context window.

#### Failure 2: Flawed Chunk-Size Benchmark Picks the Wrong Strategy
An engineer benchmarks 256-token vs. 512-token vs. 1,024-token chunks using fixed `top_k = 5` on 200 golden questions. The 1,024-token setup wins recall by 14% because `5 × 1,024 = 5,120` tokens gives the LLM **4× more text** than `5 × 256 = 1,280` tokens. Shipped to production, 1,024-token chunks double LLM prompt latency and bury specific clause numbers inside noisy filler.

- **Detection:** Check whether offline eval sweeps hold `total_retrieved_tokens` equal across variants, and compare both **span recall** and **LLM answer faithfulness** together.
- **Fixes:**
  1. Fix the total retrieved token budget across all chunk sizes (e.g., 4,000 tokens: `top_k = 16` at 256 tokens vs. `top_k = 8` at 512 vs. `top_k = 4` at 1,024).
  2. Evaluate using **character-span overlap** against the source document rather than chunk-ID matching, since chunk IDs change across every splitting configuration.

### Complete Runnable Code (Python)

This standalone chunking budget sizer matches the Live Calculator 1:1—comparing a 512-token baseline against a 256-token small-child configuration and reporting whether **Context Token Budget** or **Index RAM Budget** binds first:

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
    bytes_per_dim: int = 1        # 1 = 1-byte compressed, 4 = full 32-bit float
    ram_budget_gb: float = 300.0
    context_budget_tokens: int = 8000


def evaluate_chunking(cfg: ChunkingConfig) -> dict:
    # Step 1: Compute net new tokens per chunk (stride) and total vector count
    stride = max(64, int(cfg.chunk_tokens * (1.0 - cfg.overlap_pct / 100.0)))
    chunks_per_doc = math.ceil(cfg.avg_doc_tokens / stride)
    total_chunks = cfg.num_docs * chunks_per_doc

    # Step 2: Estimate index RAM (with 1.5x search-graph overhead) vs. prompt context
    bytes_per_chunk = cfg.vector_dims * cfg.bytes_per_dim * 1.5
    index_ram_gb = (total_chunks * bytes_per_chunk) / 1e9
    retrieved_tokens = int(cfg.top_k * cfg.chunk_tokens * cfg.parent_mult)

    ram_util_pct = (index_ram_gb / max(1.0, cfg.ram_budget_gb)) * 100.0
    ctx_util_pct = (retrieved_tokens / max(1, cfg.context_budget_tokens)) * 100.0

    binding = "Context Token Budget" if ctx_util_pct >= ram_util_pct else "Index RAM Budget"
    over_budget = index_ram_gb > cfg.ram_budget_gb or retrieved_tokens > cfg.context_budget_tokens

    return {
        "stride": stride,
        "chunks_per_doc": chunks_per_doc,
        "total_chunks_m": round(total_chunks / 1e6, 1),
        "index_ram_gb": round(index_ram_gb, 1),
        "retrieved_tokens": retrieved_tokens,
        "ram_util_pct": round(ram_util_pct, 1),
        "ctx_util_pct": round(ctx_util_pct, 1),
        "binding_limit": binding,
        "over_budget": over_budget,
    }


if __name__ == "__main__":
    print("Baseline 512t:", evaluate_chunking(ChunkingConfig()))
    print("Small-Child 256t:", evaluate_chunking(ChunkingConfig(chunk_tokens=256)))
```

---

## Tier 3 · Interview Mode: Chunking Strategies (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Poor chunking is the #1 silent killer of RAG accuracy—no reranker or frontier LLM can reconstruct a table whose column headers were sliced off or guess which company `"Its cap"` refers to. Interviewers love testing whether you tailor chunking by content type and design fair offline experiments.
> - **The 10-Second Mental Model:** **"Match the splitter to document structure (`Recursive` for prose, `AST` for code, cloned headers for tables, intact slides), stamp every chunk with a `[Doc | Section]` header, search small and expand to deduplicated parents, and benchmark under a fixed retrieved-token budget."**

### Real-World Project Tie-Ins

1. **Deloitte Internal Asset Discovery Chatbot (`ChromaDB`, `Vision LLMs`, `LangGraph`):**
   - Naive text chunking shredded PowerPoint decks by mixing titles from Slide 4 with bullet points from Slide 5. Treating each slide as one atomic structure-aware unit—generating a structured Vision LLM description prepended with `[Deck Title | Slide N | Client/Domain]` metadata—made slide search accurate immediately. At 100× scale, pairing per-slide units with Blue-Green alias swaps lets us re-chunk safely without downtime.
2. **Network18 Sales Intelligence RAG Platform (`Gemini`, `Cloud Run`):**
   - Financial PDFs mixed multi-page prose with tall advertiser revenue tables. Switching from fixed token splits to recursive prose splitting plus header-cloned table blocks stopped the assistant from confusing FY24 and FY25 columns during pre-call research.

### Q1: "How would you choose chunking strategies for legal contracts, source code, slide decks, and customer support tickets?"

- **What the interviewer is testing:** Practical format-specific engineering instead of a one-size-fits-all `chunk_size = 500` answer.
- **How to answer simply:**
  > "I build a small content-type dispatcher rather than one global splitter. For legal contracts, I use Parent-Child retrieval with recursive splitting—roughly 256-token child chunks for sharp matching expanding to 1,000-token clause parents—stamped with a `[Contract | Section]` breadcrumb so pronouns like 'the Party' never lose context. For source code, I use `AST` splitting via `Tree-sitter` so functions and classes stay intact with their imports. For slide decks, each slide is one atomic unit. For support tickets, short tickets stay whole as single chunks with ticket metadata, while long multi-message threads split per turn with the original issue summary prepended."
- **Likely Follow-Up Probe:** *What about a 100-row financial table inside a legal contract?*
  - **Answer:** Never let a recursive text splitter chop a table mid-row—detect tables during parsing, split them into row batches that fit the chunk limit, and clone the table caption and row-1 column headers onto the top of every slice.

### Q2: "How would you prove experimentally that 256-token chunks beat 512-token chunks?"

- **What the interviewer is testing:** Experimental rigor—specifically catching the fixed-`top_k` trap and chunk-ID mismatch trap.
- **How to answer simply:**
  > "Two rules make a chunk-size experiment valid. First, I hold total retrieved tokens constant instead of holding `top_k` constant—for example, comparing `top_k = 16` at 256 tokens against `top_k = 8` at 512 tokens (both 4,096 tokens)—otherwise larger chunks unfairly get twice as much context. Second, because chunk IDs change across configurations, I evaluate retrieval using character-span recall against labeled answer spans in the source documents, paired with end-to-end groundedness and latency checks, while verifying the doubled vector count still fits our RAM budget."
- **Likely Follow-Up Probe:** *Your experiment proves 256 tokens wins. How do you migrate 10 million live documents with zero downtime?*
  - **Answer:** Run a Blue-Green Re-Chunking migration: build a parallel `v2` index from cached parsed text while dual-writing live document edits to both `v1` and `v2`, verify eval scores on `v2`, then flip the read alias atomically and keep `v1` warm briefly for instant rollback.

### Q3: "In Parent-Child retrieval, why might an answer suddenly miss half the facts on a multi-part question?"

- **What the interviewer is testing:** Production debugging instinct around parent deduplication and document diversity.
- **How to answer simply:**
  > "Because multiple small child chunks from the same long section often rank at the top together. If you naively expand the top 8 children straight to their parents without deduplicating by `parent_id`, you can end up sending 5 identical copies of the same 1,000-token parent into the context window—crowding out the second half of the user's question. The fix is to over-fetch children (`top_k = 24–30`), deduplicate by `parent_id` keeping the highest child score, and cap chunks per document so every part of the question gets representation."
- **Likely Follow-Up Probe:** *When is Sentence-Window retrieval a bad idea at 10 million documents?*
  - **Answer:** Indexing every individual sentence multiplies vector count roughly 10× to 15× over 512-token chunks—turning 80 million vectors into over 1 billion vectors and blowing right past a 300 GB RAM budget.

### 60-Second Rapid Fire

- **Q: Why does a recursive splitter still fail on a 100-row financial table?**
  - **A:** Rows 40–100 land in later chunks without row 1's column headers and units, so you must detect tables and clone the caption and header row onto every slice.
- **Q: Why must chunk-size experiments hold total retrieved tokens equal instead of `top_k`?**
  - **A:** At fixed `top_k = 10`, 512-token chunks hand the LLM twice as much text as 256-token chunks, mistaking raw context volume for better chunking.
- **Q: How do Contextual Chunk Headers differ from Contextual Retrieval?**
  - **A:** Headers prepend a deterministic `[Doc | Section]` path for $0; Contextual Retrieval calls a fast LLM (using prompt caching) to write a custom situating sentence per chunk for roughly $1–$2 per million doc tokens.
