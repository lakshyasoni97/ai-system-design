# Hybrid Retrieval & Two-Stage Reranking: BM25 + Dense, RRF, Cross-Encoders

> - **Prerequisites:**
>   - **Bi-Encoder Embeddings (`session-24`):** Turning text into meaning-coordinate arrays lets similar ideas land close together, though exact codes and tickers blur.
>   - **Vector Index Internals (`session-05`):** Approximate neighbor search (`ANN`) pulls `100–1,000` semantic candidates out of `100M` chunks in under `50ms`.
>   - **LLM Context & Prefill Economics (`session-21`):** Stuffing `100` chunks into a language model (`LLM`) explodes latency and cost; sending only the `5–20` sharpest chunks protects answer speed.
> - **Plain-English Core:** Run an exact-word scout and a meaning scout side by side to gather `100` promising chunks, merge their rankings fairly by position, then use a focused deep-reader model on just those `100` finalists so the AI writer sees only the best `5–20` answers on time.
> - **Running Example Product:** A **Financial & Sales Intelligence Answer Engine** (`100M` indexed news/filing chunks, `80` peak QPS, `350ms` P99 retrieval+rerank latency budget inside a `1,500ms` total RAG budget; Stage 1 parallel `BM25` `35ms` + Dense `45ms` + `RRF` `5ms`; Stage 2 `Cross-Encoder` reranking `top_k = 100` candidates in batches of `32` at `38ms/batch` on L4 GPUs).

---

## Tier 1 · Fast Track: Hybrid Retrieval & Two-Stage Reranking

### The Problem

You launch a **Financial & Sales Intelligence Answer Engine** over `100M` news and regulatory filing chunks at `80` peak questions per second (`QPS`), targeting `1,500ms` total answer speed (`350ms` max to find and sort evidence).

First, you ship pure meaning-based search. On *"how fuel spikes hurt airline margins,"* it works great. Next, an analyst searches *"SEBI Reg 30 penalty for RELIANCE.NS clause 4b."* Meaning search returns generic governance essays and misses the exact filing! Switching to exact word-matching finds `RELIANCE.NS`, **but** misses *"rural soap ad slowdown"* when the article wrote *"village consumer goods marketing dip."*

### Socratic Ladder: Discovering Hybrid Retrieval & Reranking

**🤔 Question 1: Exact word search catches tickers (`RELIANCE.NS`), while meaning search catches synonyms (`rural` ↔ `village`). Why pick only one?**
Run **both at the same time**! Word search pulls `top 100` in `35ms`, and meaning search pulls `top 100` in `45ms`. Running both concurrently takes just `45ms`, gathering `100–1,000` promising chunks across exact codes and paraphrases.
→ **Run word and meaning search in parallel** so neither codes nor synonyms slip past.

**🤔 Question 2: Word search scored Document A `38.4` (`0..∞`), while meaning search scored Document B `0.83` (`-1..+1`). Adding them lets `38.4` crush `0.83`—how do you merge them fairly?**
Ignore mismatched raw numbers and combine **rank positions** (`#1, #2, #3`). Award `#1` `1 ÷ (60 + 1)` points, `#2` `1 ÷ (60 + 2)`, and add points across both lists. Chunks endorsed near the top by both scouts rise in `5ms` without weight tuning.
→ **Merge lists by rank position**, boosting chunks endorsed by both scouts.

**🤔 Question 3: Your merged top `100` now catches the right filing `95%` of the time—often at `#14` and `#27`. Why not send all `100` to the AI writer?**
Pasting `100` chunks (`~35,000` words) busts your `1,500ms` deadline, spikes AI cost, and buries real facts in noise. You want only the **best `5–20` chunks** (`top 8`), meaning `#14` and `#27` must climb to `#1` and `#2`.
→ Split retrieval into **wide candidate gathering** first, then **sharp top-`8` filtering**.

**🤔 Question 4: Why couldn't meaning search put `#14` at `#1`—and how can a deeper model check `100` chunks inside `350ms`?**
Fast meaning search squeezed each chunk into a static summary months ago without seeing today's question. For just `100` finalists (not `100M`!), feed `[question + chunk]` side-by-side through a deeper word-to-word reader in GPU batches of `32` (`4 × 38ms = 152ms`)—or train that fast reader offline from a smarter AI judge.
→ **Compare `[question + chunk]` side-by-side in GPU batches** over the `100` finalists.

**🤔 Question 5: What if a hot query repeats every second, or both scouts already agree on `#1`—and how do you measure both stages?**
Return saved rankings from cache on repeats, and skip GPU reading when `#1` dominates both lists (`early exit`). Measure Stage 1 on *"did the answer enter the `100`?"* and Stage 2 on *"did the best answers hit `#1..#8`?"*
→ **Cache repeats, skip obvious winners, and score each stage separately.**

### Naming What You Just Invented

1. Running **BM25** (or synonym-expanding **SPLADE**) beside **Dense Vector Search** is **Stage 1 Recall** (`top 100–1,000`).
2. Merging ranked lists via `1 / (60 + rank)` is **Reciprocal Rank Fusion (`RRF`, `k=60`)**.
3. Scoring `[question + chunk]` pairs in batches—or training a fast model from an **LLM Reranker** via **Distillation**—is **Stage 2 Precision** using a **Cross-Encoder** (`top 5–20`).
4. Skipping Stage 2 on repeated or obvious queries is **Rerank Caching** and **Early-Exit Reranking** inside a **P99 Latency Budget**.
5. Auditing both stages uses **`Recall@k`**, **`MRR`**, and **`nDCG`**.

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Exact rare-word scorer | **`BM25` (Sparse Lexical)** | Keyword formula weighting rare tokens (`RELIANCE.NS`) high and capping word-spam repeats. |
| Synonym-aware word index | **`SPLADE` (Learned Sparse)** | Neural model expanding chunks with weighted synonym keywords inside an inverted index. |
| Meaning-map search | **Dense Vector Search (`ANN`)** | Compares precomputed meaning-coordinate arrays to match paraphrases across `100M` chunks fast. |
| Fair rank-position merge | **Reciprocal Rank Fusion (`RRF`)** | Sums `1 / (k + rank)` (`k=60`) across lists so dual winners rise without normalizing raw scores. |
| Wide shortlist (`100–1,000`) | **Stage 1 Recall** | Fast parallel retrieval ensuring relevant chunks land inside the candidate shortlist. |
| Sharp final slice (`5–20`) | **Stage 2 Precision** | Deep scoring pass promoting the best `5–20` chunks to the top for the `RAG` (`LLM`) prompt. |
| Side-by-side deep reader | **Cross-Encoder** | Compact transformer running full query-to-chunk attention across batched `[query, chunk]` pairs. |
| Offline teacher to small model | **LLM Reranker / Distillation** | Using a frontier `LLM` offline to rank pairs and training a fast Cross-Encoder to match it. |
| Shortlist hit rate | **`Recall@k`** | Share of true relevant chunks present anywhere in the top `k` results (Stage 1 metric). |
| First-hit rank score | **Mean Reciprocal Rank (`MRR`)** | Average of `1 / rank` of the very first relevant chunk (`single-fact` lookup metric). |
| Graded podium quality | **`nDCG` (Normalized Discounted Cumulative Gain)** | Rewards putting `0–3` graded best matches nearest position `#1` (Stage 2 metric). |
| Skip obvious/repeat GPU work | **Early-Exit Reranking / Rerank Caching** | Bypassing Stage 2 on cached query scopes or overwhelming dual-`#1` Stage 1 agreement. |
| Tail latency & traffic rate | **`P99 Latency Budget` / `QPS`** | `99th`-percentile millisecond cap (`350ms` retrieval inside `1,500ms` total) at peak queries/sec (`80`). |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** Send two fast library scouts—one checking exact words and one checking ideas—blend their top-100 lists by rank, and let a speed-reader hand the AI only the best 8 pages.
- **One Paragraph (Explain to a Non-Backend Engineer):** Pure meaning search misses stock tickers, while pure keyword search misses paraphrases. Running **BM25** (or **SPLADE**) alongside **Dense Vector Search** (`45ms`), merging `top 100` candidates by rank with **RRF** (`5ms`), and scoring pairs through a **Cross-Encoder** (`152ms`) hands our `RAG` (`LLM`) writer only the sharpest `5–20` chunks. **Rerank Caching** and **Early-Exit Reranking** skip redundant GPU work, keeping retrieval inside a `350ms` **P99 Latency Budget** tracked via **`Recall@k`**, **`MRR`**, and **`nDCG`**.
- **Engineer Version:** At `100M` chunks and `80` peak `QPS`, **Stage 1 Recall** pairs parallel **BM25**/`SPLADE` (`35ms`) and **Dense Vector Search** (`45ms`) via calibration-free **`RRF`** (`k=60`, `5ms` → `50ms` total) optimizing **`Recall@k`** (`k = 100–1,000`). **Stage 2 Precision** runs a **Cross-Encoder** (or offline-distilled **LLM Reranker**) in `32`-pair GPU batches (`4 × 38ms = 152ms`) optimizing **`MRR`** and **`nDCG`**, bounded by **Rerank Caching**, **Early-Exit Reranking**, and a `350ms` **P99 Latency Budget** inside `1,500ms`.

### 3-Point Recap

- **Run Stage 1 in parallel and fuse by rank:** Pair `BM25`/`SPLADE` (`35ms`) with `Dense Vector Search` (`45ms`) via `RRF` (`k=60`, `5ms`) to maximize `Recall@k` (`top 100–1,000`) in `50ms`.
- **Spend GPU time only on Stage 2 Precision:** Batch `100` finalists through a distilled `Cross-Encoder` (`4 × 38ms = 152ms`) to promote `top 5–20` chunks inside the `350ms` `P99 Latency Budget`.
- **Cut GPU waste and isolate eval metrics:** Apply `Rerank Caching` and `Early-Exit Reranking` on easy/repeat queries, and track Stage 1 (`Recall@k`) separately from Stage 2 (`MRR`, `nDCG`).

### Quick Check (2 Questions)

```quiz-check
count: 2
```

### Visual Blueprint

Follow one request to the **Financial & Sales Intelligence Answer Engine** (`100M` chunks, `80` QPS, `350ms` retrieval cap inside `1,500ms` total):

1. **Step 1 (Rerank Cache Check):** Look up normalized query + access scope; return saved `top 8` chunks immediately on a hit.
2. **Step 2 (Stage 1 Parallel Recall):** Fire **BM25**/`SPLADE` (`35ms`) and **Dense Vector Search** (`45ms`) together (`45ms` wall time) for `top 100` candidates each.
3. **Step 3 (`RRF` Fusion, `k=60`):** Merge both lists by rank in `5ms` (`50ms` Stage 1 total), protecting **`Recall@k`**.
4. **Step 4 (Early-Exit Gate):** If `#1` tops both Stage-1 lists with a wide gap, bypass GPU reranking (`50ms` total).
5. **Step 5 (Stage 2 Batched Cross-Encoder):** Score `100` pairs in `4` batches of `32` (`152ms`) on L4 GPUs (or fail open to `RRF` on timeout), lifting **`MRR`** and **`nDCG`**.
6. **Step 6 (LLM Generation Handoff):** Send `top 8` chunks (`202ms` elapsed vs. `350ms` budget) to the LLM inside the `1,500ms` total budget.

```mermaid
flowchart TD
    Q["1. User Query\n350ms Retrieval Cap"] --> C{"Rerank Cache Hit?"}
    C -->|Yes - Skip Stage 1 and 2| LLM["6. Top 8 Chunks to LLM\n1,500ms Total RAG Budget"]
    C -->|No - Cache Miss| BM["2a. BM25 or SPLADE\nTop 100 Lexical · 35ms"]
    C -->|No - Cache Miss| DE["2b. Dense Vector Search\nTop 100 Semantic · 45ms"]
    BM --> RRF["3. RRF Fusion k=60\n5ms · Stage 1 = 50ms"]
    DE --> RRF
    RRF --> EX{"4. Early-Exit Gate\nStrong Dual #1 Margin?"}
    EX -->|Yes - Save 152ms| LLM
    EX -->|No - Score Top 100| CE["5. Cross-Encoder on L4 GPU\n4 Batches x 38ms = 152ms"]
    CE -->|Success · 202ms Total| LLM
    CE -.->|Timeout Fallback| FB["Fallback: RRF Top 8"]
    FB --> LLM
```

### 60-Second Rapid Fire

- **Q: Why does `RRF` (`1 / (60 + rank)`) beat adding raw `BM25` and cosine scores directly?**
  - **A:** `BM25` outputs unbounded numbers (`0..∞`) while cosine sits in `[-1, 1]`, so adding them lets raw `BM25` drown semantic matches; `RRF` uses rank order (`k=60`) with zero calibration.
- **Q: Which retrieval metrics separate Stage 1 debugging from Stage 2 debugging?**
  - **A:** Stage 1 owns **`Recall@k`** (`top 100–1,000`: did the answer enter the shortlist?); Stage 2 owns **`MRR`** and **`nDCG`** (`top 5–20`: did the sharpest facts reach `#1..#8`?).
- **Q: On our `80 QPS` engine, how much of the `350ms` retrieval budget does Stage 1 + Stage 2 consume?**
  - **A:** `50ms` Stage 1 (`max(35, 45) + 5`) + `152ms` Stage 2 (`4 × 38ms` batches) = **`202ms`** (`57.7%` of `350ms`), leaving `148ms` network slack and `~1,150ms` for LLM generation.

---

## Tier 2 · Deep Dive: Hybrid Retrieval & Rerank Math (Optional)

### The Numbers Behind Each Step

Every calculation below models our **Financial & Sales Intelligence Answer Engine** (`100M` indexed news/filing chunks, `80` peak queries/sec [`QPS`], `350ms` `P99` [99th-percentile] retrieval+rerank latency budget inside a `1,500ms` total RAG budget).

1. **Stage 1 Recall (`BM25` / `SPLADE` + Dense + `RRF`, `top 100–1,000`) — "The Serial-Number Scanner & Concept Scout":**
   - *Analogy:* **BM25** (exact keyword-rarity scoring) acts like a barcode scanner that never confuses `RELIANCE.NS` with `TATAMOTORS.NS`, **Dense Vector Search** (comparing embedding coordinates) acts like a bilingual librarian matching synonyms, and **RRF** (Reciprocal Rank Fusion, summing `1 / (k + rank)`) acts like an Olympic decathlon converting mismatched event units into rank points.
   - **Where the analogy breaks:** Unlike sequential human scouts, `BM25` uses `Block-Max WAND` inverted lists to skip `95%+` of postings in `35ms`, while **SPLADE** (a learned sparse encoder) predicts weighted synonym terms inside the inverted index itself (`~4ms` query encode) so exact-term indexes gain paraphrase recall.
   - **Why `RRF` Uses `k = 60`:**
     $$\text{RRF}(d) = \sum_{m \in \{\text{Sparse}, \text{Dense}\}} \frac{1}{k + \text{rank}_m(d)} \quad (k = 60)$$
     Suppose Chunk X ranks `#2` in `BM25` (`1/62 = 0.01613`) and `#3` in `Dense` (`1/63 = 0.01587`) → **`0.03200`**, beating Chunk Y ranked `#1` in `BM25` alone (`1/61 = 0.01639`). Setting `k = 60` dampens rank-1 spikes (whereas `k = 0` gives `#1` `10×` the weight of `#10`), letting dual-retriever consensus win cleanly over raw score sums (`BM25 = 38.4` vs. `cosine = 0.83`).
   - **Stage 1 Latency (`top_k = 100`, sweepable up to `1,000`):** Running `BM25` (`35ms`) and `Dense` (`45ms`) in parallel (`asyncio.gather`) yields:
     - `stage1_ms = max(35.0, 45.0) + 5.0 (RRF) = 50.0 ms`.

2. **Stage 2 Precision (`Cross-Encoder` vs. `LLM Rerankers`, Batching & Distillation, `top 5–20`) — "The Finalist Interview Panel":**
   - *Analogy:* Stage 1 screens `100M` resumes down to `100` finalists (`Recall@100`); Stage 2 puts those `100` finalists into `32`-seat interview rooms (**Cross-Encoder** GPU batches, scoring `[query + chunk]` side-by-side) to pick the top `8` hires for the LLM prompt.
   - **Where the analogy breaks:** Human interviewers fatigue and carry order bias, whereas an `FP16` Cross-Encoder evaluates every `(query, chunk)` pair independently via full token-level cross-attention in stateless GPU matrix passes—though naive padding wastes compute unless candidates are length-sorted.
   - **Batching & L4 GPU Fleet Math (`rerank_k = 100`, `batch_size = 32`, `38ms/batch`, `26.0` batches/sec per L4 GPU):**
     - `batches_per_query = ceil(100 / 32) = 4` batches.
     - `stage2_ms = 4 × 38.0ms = 152.0 ms`.
     - At `80` peak `QPS` (`320` batches/sec total) and `1.3×` `N+1` failover headroom: `rerank_gpus_needed = ceil(((80 × 4) / 26.0) × 1.3) = ceil(16.0) = 16` NVIDIA L4 GPUs.
   - **LLM Rerankers & Distillation:** Listwise LLM rerankers (scoring `20` chunks in one LLM prompt) excel on multi-constraint rules (*"Q3 filings excluding one-time tax credits"*), **but** cost `400–900ms` and `~15,000` tokens live—shattering our `350ms` cap. Instead, run a frontier LLM offline as a **teacher** over `50,000` query-candidate sets and **distill** its rankings into a `110M–300M` Cross-Encoder (`~95%` teacher quality at `38ms/batch`). Passing `top 8` (`~2,500` tokens) instead of `top 100` (`~35,000` tokens) slashes LLM input cost `14×` and avoids mid-prompt attention loss.

3. **Latency Budget Allocation, Rerank Caching & Early-Exit (`350ms` inside `1,500ms`) — "The Boarding Cutoff Gate":**
   - *Analogy:* Even with a `1,500ms` total flight time (**end-to-end RAG**), retrieval + reranking gets a strict `350ms` boarding gate so security scans never delay takeoff (**LLM generation**).
   - **Where the analogy breaks:** Flights pause for missing luggage, whereas Stage 2 can **fail open** on timeout—handing `RRF top-8` directly to the LLM so P99 availability stays `100%`.
   - **Budget Allocation (`1,500ms` Total RAG Envelope):**
     - Retrieval + Rerank: `total_retrieval_ms = 50.0 + 152.0 = 202.0 ms` → `202.0 / 350.0 = 57.7%` (`"Within P99 Budget"`), leaving `148ms` for chunk text `MGET`/auth and `~1,150ms` for LLM prefill + first token (`TTFT`).
     - Raise `rerank_k` to `300` (`10` batches × `38ms = 380ms`): `total_retrieval_ms = 430.0 ms` (`122.9%` → `"Over P99 Budget"`, needing `40` L4 GPUs).
   - **Stage 2 Caching & Early-Exit:**
     - *Query-Scope Rerank Cache:* Cache `(normalized_query_hash, acl_scope, kb_version) -> top_8_ids` in Redis (`5–15 min` TTL) for hot market alerts (`<1ms` hit).
     - *Score-Margin Early Exit:* If candidate `#1` ranks `#1` in *both* BM25 and Dense with `RRF(#1) - RRF(#2) >= 0.004`, skip the Cross-Encoder (`saves 152ms` and cuts L4 GPU demand `~25–35%` on unambiguous ticker queries).

4. **Retrieval Metrics (`Recall@k`, `MRR`, `nDCG`) & Labelled Eval Set — "Net vs. Podium":**
   - *Analogy:* `Recall@100` (fraction of true chunks entering the shortlist) checks whether the right athletes got on the team bus; `MRR` (reciprocal rank of the first right chunk) checks how early the first winner finishes; `nDCG@10` (graded rank gain normalized against ideal order) checks if Gold, Silver, and Bronze stand on the exact right podium steps.
   - **Where the analogy breaks:** Human judges score all athletes fairly, whereas RAG evals suffer **pooling bias** if you only grade chunks from your current retriever—newly discovered `BM25` or `SPLADE` winners get falsely marked wrong unless included in the grading pool.
   - **How to Build a `300-Query` Golden Eval Set:** Sample `150` real anonymized queries + `150` synthetic ticker/code/paraphrase queries; pool `top-20` chunks from `BM25`, `SPLADE`, `Dense`, and `Hybrid` (`~35` unique chunks/query); grade `(query, chunk)` `0–3` (`0 = irrelevant, 1 = partial, 2 = relevant, 3 = authoritative primary`) via LLM-as-judge plus `20%` human spot-check (`Cohen's κ > 0.80`).

### Live Calculator

```calculator
id: session-06-hybrid-rerank
```

### Trade-Off Table

| Retrieval / Rerank Choice | Latency & Compute Profile | Retrieval Signal | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **`BM25`** *(Block-Max WAND)* | `~15–35ms` CPU RAM/SSD | Exact tickers, IDs, rare tokens | **Mandatory Stage-1 lexical half** for financial codes, SKUs, and names. | Zero recall on pure paraphrases (`"car"` vs. `"automobile"`); over-stemming conflates domain acronyms. |
| **`SPLADE`** *(Learned Sparse)* | `~20–40ms` + `~4ms` query encode | Exact terms + learned neural synonyms | **Winner when you want one inverted index** with built-in synonym expansion. | Higher index size/posting density than raw BM25; can hallucinate noisy expansion terms out-of-domain. |
| **Dense Bi-Encoder (`ANN`)** | `~20–45ms` (`HNSW` + embed) | Conceptual & cross-lingual meaning | **Mandatory Stage-1 semantic half** for broad intent and paraphrased queries. | Blurs digits, years, and tickers (`RELIANCE.NS` vs. sector peers); raw cosine scores cluster tightly (`0.68–0.86`). |
| **Hybrid + `RRF` (`k=60`)** | `max(BM25, Dense) + 5ms` | Uncalibrated dual-signal consensus | **Default Stage-1 winner (`top 100–1,000`)** across nearly all enterprise RAG. | Summing raw `BM25 + cosine` lets unbounded BM25 (`42.0`) drown Dense (`0.84`); `RRF` drops confidence gaps. |
| **Distilled Cross-Encoder** | `~38ms` per `32`-pair L4 batch | Full `[query + chunk]` cross-attention | **Default Stage-2 precision winner (`top 100 -> top 8`)** lifting `nDCG@10` sharply. | Padding short chunks to `512` tokens wastes `2×` GPU FLOPs; `512`-token models silently truncate long parents. |
| **LLM Listwise Reranker** | `400–900ms`, high token bill | Complex temporal & negation logic | **Winner as offline teacher** to distill a fast Cross-Encoder, or low-QPS deep research. | Way too slow for `350ms` live SLAs; untrusted chunks can inject prompts into unhardened listwise prompts. |
| **Early-Exit + Rerank Cache** | `<1ms` cache hit / `0ms` Stage 2 | Skips Stage 2 when Stage 1 is certain | **Essential cost/latency shield** above `50 QPS` and during breaking-news bursts. | Setting early-exit margin too loose bypasses Stage 2 on multi-clause comparisons that need reranking. |

### Production Failure Stories

#### Failure 1: Market-Open Burst Saturates Cross-Encoder GPUs While Stage 1 Holds Steady
At 9:15 AM market open on our **Financial & Sales Intelligence Answer Engine**, breaking earnings news pushes traffic `3×` from `80` QPS (`320` batches/sec across `16` L4 GPUs) to `240` QPS (`960` batches/sec against `416` batches/sec max capacity). Stage 1 `BM25` (`35ms`) and `Dense` (`45ms`) absorb the burst easily, **but** unbounded reranker request queues balloon to `4.6 seconds`—exceeding the `350ms` retrieval cap `13×` and breaking the `1,500ms` total RAG budget with `504` timeouts even though `RRF` already held accurate answers in RAM.

- **Detection:** Alert when `reranker_queue_wait_ms > 40ms` or `pending_rerank_batches` climbs vertically while `stage1_hybrid_p99_ms` stays flat near `50ms`.
- **Fixes:**
  1. Enforce a strict **`200ms` Stage-2 timeout + concurrency bulkhead that fails open to `RRF top-8`** (`nDCG@10` dips slightly, while availability stays `100%` and P99 stays under `260ms`).
  2. Pair **Rerank Caching** (`5–15 min` Redis TTL per query + ACL scope) with **Score-Margin Early Exit**, and autoscale L4 pods on **in-flight batch queue depth**, not GPU memory (`weights are static`).

#### Failure 2: 512-Token Cross-Encoder Silently Truncates Long Filing Chunks
To preserve context on annual SEC/SEBI filings, the team switches from `250`-token chunks to `1,200`-token parent chunks and passes `[query (60 tokens) + full_parent (1,200 tokens)]` into a `512`-max-token Cross-Encoder over `top 100`. Whenever the exact clause sits around token `900`, the tokenizer silently truncates tokens `513..1,260`—so the Cross-Encoder scores the true filing `-5.2` and drops it from `#9` to `#84`. Offline eval shows Stage 2 `nDCG@10` **below** un-reranked Stage 1 `RRF`!

- **Detection:** Log `reranker_truncated_pair_ratio` (`> 0` triggers warning) and run CI regression gates comparing `Stage-2 nDCG@10` directly against `Stage-1 RRF nDCG@10` on long-doc slices.
- **Fixes:**
  1. Rerank matched **`<=256`-token child spans** (length-sorted into `32`-pair batches to avoid padding waste), aggregate each `parent_id` via `max(child_score)`, and hydrate full `1,200`-token parents **only for the final `top 8`**.
  2. Or deploy an `8,192`-context distilled Cross-Encoder (`bge-reranker-v2-m3`) while capping per-batch padded sequence length.

### Complete Runnable Code (Python)

This standalone capacity and P99 budget simulator matches the Live Calculator above 1:1—computing Stage 1 parallel latency, Stage 2 batched Cross-Encoder time, `350ms` budget utilization, and L4 GPU fleet sizing:

```python
import math
from dataclasses import dataclass

@dataclass
class HybridRerankConfig:
    peak_qps: float = 80.0
    bm25_p99_ms: float = 35.0
    dense_p99_ms: float = 45.0
    rrf_ms: float = 5.0
    rerank_k: int = 100
    batch_size: int = 32
    ms_per_batch: float = 38.0
    latency_budget_ms: float = 350.0
    gpu_batches_per_sec: float = 26.0

def evaluate_hybrid_rerank(cfg: HybridRerankConfig) -> dict:
    # Stage 1 runs BM25 and Dense concurrently, so latency is max() + RRF merge
    stage1_ms = max(cfg.bm25_p99_ms, cfg.dense_p99_ms) + cfg.rrf_ms
    # Stage 2 cross-encoder latency and GPU fleet scale with query batch count
    batches_per_query = math.ceil(cfg.rerank_k / cfg.batch_size)
    stage2_ms = batches_per_query * cfg.ms_per_batch
    total_retrieval_ms = stage1_ms + stage2_ms
    latency_util_pct = (total_retrieval_ms / cfg.latency_budget_ms) * 100.0
    # Size L4 rerank GPUs on peak batch throughput with 1.3x N+1 failover headroom
    rerank_gpus_needed = math.ceil(((cfg.peak_qps * batches_per_query) / cfg.gpu_batches_per_sec) * 1.3)
    budget_status = "Over P99 Budget" if total_retrieval_ms > cfg.latency_budget_ms else "Within P99 Budget"
    return {
        "stage1_ms": round(stage1_ms, 1),
        "batches_per_query": batches_per_query,
        "stage2_ms": round(stage2_ms, 1),
        "total_retrieval_ms": round(total_retrieval_ms, 1),
        "latency_util_pct": round(latency_util_pct, 1),
        "rerank_gpus_needed": rerank_gpus_needed,
        "budget_status": budget_status,
    }

if __name__ == "__main__":
    print("Default Top-100:", evaluate_hybrid_rerank(HybridRerankConfig()))
    print("Over-Budget Top-300:", evaluate_hybrid_rerank(HybridRerankConfig(rerank_k=300)))
    print("Distilled 15ms:", evaluate_hybrid_rerank(HybridRerankConfig(ms_per_batch=15.0)))
```

---

## Tier 3 · Interview Mode: Hybrid Retrieval & Reranking (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Almost every enterprise RAG loop probes *"Why not dense vectors alone?"*, *"How do you merge BM25 and cosine without fragile weights?"*, and *"How do you afford a Cross-Encoder under a tight P99 budget?"* Senior candidates isolate Stage 1 recall from Stage 2 precision and defend exact batching, GPU counts, and fail-open fallbacks.
> - **The 10-Second Mental Model:** **"Stage 1 runs sparse `BM25`/`SPLADE` + `Dense` in parallel (`45ms`) fused via calibration-free `RRF` (`k=60`, `5ms`) to maximize `Recall@100`; Stage 2 batches `100` pairs (`32/batch` × `38ms = 152ms`) through a distilled `Cross-Encoder` to maximize `nDCG@10` inside `350ms`—protected by caching, early exits, and fail-open `RRF` fallback."**

### Real-World Project Tie-Ins

1. **Network18 Sales Intelligence RAG & Real-Time Financial News Intelligence Pipeline (`Hugging Face Transformers`, `Gemini`, `Cloud Run`, `BigQuery`):**
   - **Production Reality:** Financial reporters and ad-sales teams searched live news and advertiser PDFs with mixed queries combining **exact lexical anchors** (`RELIANCE.NS`, `SEBI LODR Reg 30`, `Q3FY25`, NER-tagged companies from our `80–90% F1` multilingual Transformer NER pipeline) and **semantic concepts** (*"rural FMCG ad spend slowdown"*). Pure dense embeddings confused peer tickers within the same industry.
   - **Architecture & 100× Scale Defense (`100M` chunks, `80` peak QPS, `350ms` retrieval cap inside `1,500ms` total):** Parallel `BM25` (with exact unstemmed field boost on NER-extracted tickers/entities, `35ms`) + `Dense` (`45ms`) fused via `RRF` (`k=60`, `5ms` → `50ms` Stage 1) captures both literal tickers and paraphrases. A batched `Cross-Encoder` (`100` candidates in `4 × 32`-pair batches at `38ms/batch` = `152ms` across `16` L4 GPUs) promotes the top `8` grounded passages (`202ms` total, `57.7%` of the `350ms` retrieval cap), while **Rerank Caching** on hot advertisers and **Score-Margin Early Exit** cut GPU demand `~30%` and fail open to `RRF` during breaking-news spikes.

### Q1: "Design hybrid retrieval + reranking for 100M chunks at 80 peak QPS inside a 1,500ms total RAG budget (350ms retrieval+rerank cap). Walk through your fusion and GPU math."

- **What the interviewer is testing:** Ability to justify `BM25`/`SPLADE` + `Dense` + `RRF (k=60)` over linear score addition and decompose a strict millisecond and GPU fleet budget.
- **How to answer simply:**
  > "Pure dense embeddings blur exact stock tickers and regulatory codes like `RELIANCE.NS` or `SEBI Reg 30`, while pure BM25 misses paraphrases. So Stage 1 runs `BM25` at `35ms`—or `SPLADE` when we need learned synonym expansion—in parallel with `Dense` vector search at `45ms`, keeping Stage 1 wall-clock time at `45ms`. Because `BM25` outputs unbounded scores like `38.4` while cosine sits in `[-1, 1]`, we fuse via `Reciprocal Rank Fusion` (`1 / (60 + rank)`) in `5ms` (`50ms` total Stage 1) to maximize `Recall@100` without per-query score calibration.
  > For Stage 2 precision, we pass those `100` candidates through a distilled `Cross-Encoder` in batches of `32` (`4` batches × `38ms/batch = 152ms`) on L4 GPUs, handing only the top `8` chunks (`202ms` total—well inside our `350ms` cap, leaving `~1,150ms` for LLM generation). At `80` peak QPS × `4` batches = `320` batches/sec, dividing by `26` batches/sec per L4 GPU and multiplying by `1.3×` headroom gives `16` L4 GPUs."
- **Likely Follow-Up Probe:** *When does `RRF` lose useful signal, and why not tune a linear weight `α · dense + (1 - α) · bm25`?*
  - **Answer:** Linear weights break whenever query length shifts `BM25` scale (`2`-word vs. `10`-word queries) or one outlier document spikes min-max normalization. `RRF` trades away raw confidence gaps—treating a tight `0.81 vs. 0.80` tie the same as `0.95 vs. 0.62`—which is harmless because our Stage 2 Cross-Encoder re-scores the full text directly.

### Q2: "During market-open spikes your Cross-Encoder queues blow past 350ms, AND long regulatory filings score worse after reranking. What two bugs hit you?"

- **What the interviewer is testing:** Production resilience (early exit, caching, fail-open circuit breaking) and awareness of Cross-Encoder `512`-token truncation.
- **How to answer simply:**
  > "First, queue saturation: when QPS triples at market open, Stage 1 stays near `50ms`, but an unbounded Cross-Encoder GPU queue backs up to seconds. I fix baseline load with two levers—a Redis **Rerank Cache** keyed by normalized query and ACL scope for repeated breaking queries, and a **Score-Margin Early Exit** skipping Stage 2 whenever Rank `#1` tops both BM25 and Dense with a wide `RRF` gap—and wrap Stage 2 in a hard `200ms` timeout bulkhead that **fails open to `RRF top-8`** so P99 never stalls.
  > Second, accuracy regression on long filings almost always means **silent tokenizer truncation**: feeding `1,200`-token parent chunks into a `512`-token Cross-Encoder slices off matching clauses past token `512`. We fix that by reranking `<=256`-token child chunks first (sorted by length across `32`-pair batches) and hydrating full parents only for the top `8` winners."
- **Likely Follow-Up Probe:** *Why not run an LLM listwise reranker live for better reasoning on complex filings, or run the Cross-Encoder over all `100M` chunks?*
  - **Answer:** A Cross-Encoder can't precompute document vectors independently of the query, so `100M` live pairs per query is computationally impossible (`O(N)` GPU forward passes), and live LLM rerankers burn `400–900ms` (blowing the `350ms` budget). Instead, use the frontier LLM offline over `50k` queries to **distill** a compact `38ms/batch` Cross-Encoder.

### Q3: "How do you measure Stage 1 separately from Stage 2 using `Recall@k`, `MRR`, and `nDCG`, and build a reliable labelled eval set?"

- **What the interviewer is testing:** Clean funnel attribution (`Recall@100` ceiling vs. `MRR`/`nDCG@10` ranking quality) and unbiased golden dataset construction.
- **How to answer simply:**
  > "I assign each stage one clear owner metric on a `300`-query golden eval set. **Stage 1 (`BM25`/`SPLADE`, `Dense`, `RRF`) owns `Recall@100`**—did the true evidence enter the `100`-chunk pool handed to Stage 2? If `Recall@100` is `78%`, tuning the reranker cannot fix the missing `22%`; we fix chunking, embeddings, or `SPLADE` expansion. **Stage 2 (`Cross-Encoder`) owns `MRR`** (for single-fact ticker questions where only rank-1 matters) and **`nDCG@10`** (for multi-chunk synthesis with `0–3` graded relevance rewarding top-3 placement).
  > To build that eval set without retriever bias, I combine `150` real anonymized logs with `150` adversarial synthetic ticker/paraphrase queries, **pool** top-`20` candidates from BM25, Dense, and Hybrid (`~35` chunks/query), and grade pairs `0–3` using an LLM judge calibrated on `20%` human analyst labels (`Cohen's κ > 0.80`)."
- **Likely Follow-Up Probe:** *If Stage 1 hits `96% Recall@100` and Stage 2 hits `0.91 nDCG@10`, why could the final RAG answer still be wrong?*
  - **Answer:** Retrieval succeeded—the bottleneck moved to **Generation or Context Engineering** (`Session 26`): lost-in-the-middle chunk ordering, clipped tables, or an ungrounded LLM synthesizing beyond the retrieved top `8`.
