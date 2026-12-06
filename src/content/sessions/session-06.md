# Hybrid Retrieval & Two-Stage Reranking: BM25 + Dense, RRF, Cross-Encoders

> - **Prerequisites:**
>   - **Embeddings (`session-24`):** Dense vector embeddings capture overall semantic meaning, yet often blur exact product codes, stock tickers, and rare acronyms.
>   - **Vector Indexes (`session-05`):** Fast ANN indexes (`HNSW`) pull top candidates from 100 million chunks in under 45 ms.
> - **Plain-English Core:** Pure vector search misses exact names and error codes while pure keyword search misses paraphrased meaning, so production RAG runs both in parallel, merges their rankings cleanly, and uses a slower precision judge to pick the final top chunks.
> - **Running Example Product:** A financial news and sales intelligence search engine querying 100 million documents under a 350 ms retrieval budget.

---

## Tier 1 · Fast Track: Hybrid Retrieval & Two-Stage Reranking

### The Problem

Your financial news and sales intelligence assistant searches 100 million articles and sales PDFs using pure vector embeddings. On conceptual questions like *"companies hurt by rising steel tariffs,"* it shines.

Then two everyday queries fail embarrassingly:

1. An analyst searches for an exact ticker or error code—`"Q3 EBITDA margin for INDUSINDBK"` or `"ERR_4092_TIMEOUT"`. Because dense vectors compress a whole paragraph into one smooth meaning coordinate, `"INDUSINDBK"` gets blurred with `"ICICIBANK"` and `"HDFCBANK"`, returning the wrong bank!
2. Even when the right document makes it into the top 50 vector hits, it lands at rank #28—so sending only the top 5 chunks to the LLM misses the answer completely. Yet sending all 100 chunks overflows the prompt, spikes latency, and confuses the LLM.

### How It Works: Step by Step

#### 1. Pair Keyword Search With Vector Search (Hybrid Retrieval)

No single search method wins on every query:

- **Sparse / Lexical Search (BM25):** Matches exact words, stock tickers (`INDUSINDBK`), contract IDs, and rare error codes—weighting rare words higher than common words like `"the"`. Its blind spot is synonyms: searching `"car"` misses `"automobile"`. *(A neural variant called SPLADE learns weighted keyword expansions automatically.)*
- **Dense Vector Search:** Matches paraphrased meaning and concepts (`"car"` matches `"vehicle"`), yet blurs exact single-word identifiers.

**Hybrid Retrieval** runs **both** BM25 and dense vector search **in parallel** at the exact same time. Because they run side by side, total wait time is just the slower of the two (say, `max(35 ms, 45 ms) = 45 ms`), not their sum!

#### 2. Merge Two Incompatible Score Lists Without Guesswork (RRF)

Now you have two ranked lists of 100 chunks each—one from BM25 and one from vector search. Why can't you just add their scores together?

Because their scales are completely unrelated! BM25 scores range from `0` to `40+` depending on document length, while cosine similarity sits tightly between `0.70` and `0.95`. Adding them raw lets BM25 drown out vectors completely.

**Reciprocal Rank Fusion (RRF)** solves this in one elegant line by ignoring raw scores and using **rank positions only**:

`RRF_score(doc) = 1 / (60 + rank_bm25) + 1 / (60 + rank_dense)`

Let's trace a tiny example with `k = 60`:
- **Doc A** ranks #2 in BM25 and #3 in dense search: `1/62 + 1/63 = 0.0161 + 0.0159 = 0.0320`.
- **Doc B** ranks #1 in BM25 and doesn't appear in dense top 100: `1/61 + 0 = 0.0164`.

Doc A wins easily because both engines agreed! The constant `60` smoothly dampens noisy rank-#1 outliers with zero fragile weight tuning.

#### 3. Separate Fast Recall From Deep Precision (Two-Stage Reranking)

Why did our dense bi-encoder put the exact right chunk at rank #28 instead of rank #2? Because a **Bi-Encoder** embeds the query and each document **separately**—the two texts never actually look at each other word by word!

A **Cross-Encoder** does the opposite: it reads the query and one candidate chunk **side by side together**, letting every query word attend directly to every document word. That joint reading is dramatically more accurate—but far too slow to run on 100 million chunks!

The solution is a **Two-Stage Retrieval Pipeline**:

- **Stage 1 (Broad Recall — Fast):** Parallel BM25 + Dense search fused with RRF pulls the **top 100 candidates** from 100 million chunks in ~50 ms. Goal: *make sure the right answer is somewhere inside the top 100.*
- **Stage 2 (Sharp Precision — Focused):** A **Cross-Encoder Reranker** scores *only* those 100 finalists in parallel GPU batches (~150 ms) and hands the **top 5–10 winners** to the LLM. Goal: *put the exact best evidence in slots #1–#5.*

*(A middle-ground architecture called ColBERT stores per-token vectors for finer matching without full Cross-Encoder cost, though it multiplies index storage significantly.)*

#### 4. Measure Retrieval Separately From the LLM (Recall@k, MRR, nDCG)

Never debug a bad RAG answer by guessing whether the search or the LLM failed. Measure retrieval directly on a labeled test set using three clear metrics:

- **`Recall@100` (Stage 1 goal):** Out of all true relevant docs, what percentage made it into the top 100? If `Recall@100` is low, fix Stage 1 (chunking, embeddings, or BM25)—a reranker cannot rescue a doc that Stage 1 never fetched!
- **MRR (Mean Reciprocal Rank):** Where did the *first* right answer land? Rank #1 scores `1.0`, rank #2 scores `0.5`, rank #10 scores `0.1`.
- **nDCG@10 (Stage 2 goal):** Rewards putting the *most* relevant documents at the very top of the final 10 slots sent to the LLM.

### Visual Blueprint

Trace one query in our 100-million-document search engine under a 350 ms retrieval budget:

1. **Step 1 (Parallel Stage 1):** Run BM25 (~35 ms) and Dense Vector search (~45 ms) side by side.
2. **Step 2 (RRF Fusion):** Merge both top-100 lists by rank position (~5 ms) into 100 fused finalists.
3. **Step 3 (Batched Stage 2 Rerank):** Send those 100 `(query, chunk)` pairs in batches of 32 to a GPU Cross-Encoder (~152 ms).
4. **Step 4 (Top-K Handoff):** Pass only the top 8–10 highest-precision chunks to the LLM (total retrieval ~202 ms, comfortably under 350 ms).

```mermaid
flowchart LR
    Q["User Query"] --> BM["1a. BM25 Lexical\nExact Tickers & Codes - 35 ms"]
    Q --> DEN["1b. Dense Vector\nSemantic Meaning - 45 ms"]
    BM -->|Top 100| RRF["2. RRF Rank Fusion\nk = 60 - 5 ms"]
    DEN -->|Top 100| RRF
    RRF -->|Top 100 Finalists| CE["3. Cross-Encoder Reranker\nBatched GPU Scoring - 152 ms"]
    CE -->|Top 8 to 10 Chunks| LLM["4. LLM Context\nTotal ~202 ms"]
```

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Exact keyword matcher | **BM25** | Classic lexical search scoring exact words, tickers, and error codes by rarity and term frequency. |
| Keyword + vector together | **Hybrid Retrieval** | Runs sparse (BM25) and dense vector search in parallel to catch both exact terms and paraphrased meaning. |
| Rank-only list merger | **RRF (Reciprocal Rank Fusion)** | Combines ranked lists via `sum(1 / (60 + rank))` without needing fragile score normalization. |
| Separate vs. joint scorer | **Bi-Encoder vs. Cross-Encoder** | Bi-encoders embed query and doc separately (fast recall); cross-encoders read both together (high precision). |
| Broad net then sharp filter | **Two-Stage Retrieval** | Fast Stage 1 fetches top 100 candidates for recall; slower Stage 2 reranks to top 5–10 for precision. |
| Learned sparse & token match | **SPLADE & ColBERT** | SPLADE predicts weighted synonym keywords; ColBERT scores per-token vectors for finer matching at higher RAM. |
| Did Stage 1 catch it? | **`Recall@k`** | Fraction of true relevant documents present anywhere in the top `k` retrieved candidates. |
| Are best hits at the top? | **MRR & `nDCG@k`** | Ranking precision metrics rewarding placing the right answers at rank #1–#3 rather than rank #10. |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** Ask both a keyword finder and a meaning finder to grab 100 promising pages together, then have a careful expert read those 100 pages and hand you the best 5.
- **One Paragraph (Explain to a Non-Backend Engineer):** Pure vector search misses exact product codes and tickers, while keyword search misses synonyms. Hybrid retrieval runs both in parallel and merges their rankings cleanly using Reciprocal Rank Fusion. A Cross-Encoder reranker then reads the top 100 finalists side-by-side with the user's question to pick the exact top 8–10 chunks for the LLM.
- **Engineer Version:** Two-stage retrieval decouples Stage 1 recall (parallel BM25 + dense ANN merged via RRF with `k = 60`) from Stage 2 precision (batched GPU Cross-Encoder reranking `top-100 -> top-10`). Optimizing `Recall@100` in Stage 1 and nDCG@10 in Stage 2 maximizes LLM groundedness while staying inside a strict retrieval latency budget.

### 3-Point Recap

- **Always combine lexical and semantic search:** Parallel BM25 + Dense retrieval fused with RRF (`k = 60`) catches both exact tickers/codes and conceptual paraphrases without brittle weight tuning.
- **Decouple recall from precision:** Use Stage 1 (`top-100`, ~50 ms) to capture every candidate and a batched Stage 2 Cross-Encoder (`top-10`, ~150 ms) to push exact evidence to the top.
- **Debug with the right metric per stage:** Low `Recall@100` means fix Stage 1 (chunking, embeddings, BM25); high `Recall@100` with low nDCG@10 means tune or upgrade the Stage 2 reranker.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

---

## Tier 2 · Deep Dive: Latency Budgets, Reranker GPU Sizing & Guardrails (Optional)

In Tier 1, we saw *why* two-stage hybrid retrieval beats single-stage search. Now let's budget the exact latency and GPU fleet for our **80 peak QPS** financial search engine under a **350 ms retrieval budget** (`100M` docs), starting from **1 query** and scaling to peak load.

### Mechanics & Numbers Behind Each Step

#### 1. Latency Waterfall for 1 Query — "Parallel Checkout Lanes + Express Inspector"

- *Analogy:* Running BM25 and dense search in parallel is like sending two shoppers down separate aisles at the same time—you wait only for whichever shopper returns second, not both trips added together.
- **Where the analogy breaks:** Unlike two shoppers who never slow each other down, reranking 100 finalists on a GPU runs in sequential mini-batches (`batch_size = 32`), so doubling `rerank_k` from 100 to 200 doubles both latency and GPU count!

Let's trace **1 query** (`bm25_p99 = 35 ms`, `dense_p99 = 45 ms`, `rrf = 5 ms`, `rerank_k = 100`, `batch_size = 32`, `38 ms/batch`):

1. **Stage 1 (Parallel Recall + Fusion):**
   - `stage1_ms = max(35, 45) + 5 = 50 ms`.
2. **Stage 2 (Batched Cross-Encoder Reranking):**
   - Batches per query: `ceil(100 ÷ 32) = 4` batches (3 full batches of 32 + 1 remainder batch of 4).
   - Rerank latency: `4 batches × 38 ms/batch = 152 ms`.
3. **Total Retrieval Latency:**
   - `total_retrieval_ms = 50 + 152 = 202 ms` (**57.7%** of our 350 ms budget—leaving 148 ms of cushion!).
   - *Watch what breaks if someone bumps `rerank_k` to `250`:* `ceil(250 ÷ 32) = 8` batches → `8 × 38 = 304 ms` → `50 + 304 = 354 ms`, immediately breaching the 350 ms P99 budget!

#### 2. Scaling to 80 Peak QPS — Reranker GPU Sizing & Cost Savers

Now multiply by **80 peak QPS**, assuming each GPU processes **26 batches/sec** (`1,000 ms ÷ 38 ms ≈ 26`):

- Total batch demand: `80 QPS × 4 batches/query = 320` batches/sec.
- GPUs needed (with 30% headroom): `ceil((320 ÷ 26) × 1.3) = ceil(12.31 × 1.3) = ceil(16.0) = 16 GPUs`.
- **Three practical tricks that cut reranker GPUs by 35–50%:**
  1. **Early-Exit Skipping:** When Stage 1's #1 hit has an overwhelmingly high margin (e.g., exact ticker match + top-1 in both BM25 and Dense), skip Stage 2 completely—saving 150 ms and ~30% GPU load.
  2. **Distilled Cross-Encoders (`BGE-reranker-v2-m3` / `MiniLM` in FP16/ONNX):** 4× faster than using a full LLM as a reranker, with nearly identical nDCG@10 on factual RAG.
  3. **Rerank Budget Circuit Breaker:** Enforce a hard 220 ms timeout on Stage 2—if reranker GPUs spike during breaking market news, gracefully return Stage 1 RRF top 10 instead of timing out the entire user request!

#### 3. Building a Labeled Retrieval Set Without Spending Months

You do not need 50,000 human labels to measure `Recall@100` and nDCG@10. Start with **200–300 real production queries** (mixing exact tickers, conceptual questions, and multi-entity questions). Pull top-50 candidates from BM25, Dense, and Hybrid together, and have domain experts (or a calibrated judge audited on 50 examples) grade each `(query, chunk)` pair `0` (irrelevant), `1` (partial), or `2` (exact answer). *(Week 7, Session 17 covers full offline eval pipelines and RAG Triad scoring.)*

### Live Calculator

Adjust `rerank_k`, `batch_size`, `ms_per_batch`, and `peak_qps` to see how Stage 2 dominates both retrieval P99 latency and GPU fleet size:

```calculator
id: session-06-hybrid-rerank
```

### Trade-Off Table

| Retrieval Component | Typical Latency | Precision vs. Recall Role | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **BM25 Only** | 15–35 ms | High exact-term recall; weak on synonyms | Keyword search over logs, SKUs, or exact code symbols. | Misses conceptually identical answers worded differently. |
| **Dense Vector Only** | 20–45 ms | Strong semantic recall; blurs exact codes | Broad conceptual discovery where exact IDs rarely appear. | Confuses similar tickers (`INDUSINDBK` vs. `ICICIBANK`) and error codes. |
| **Hybrid (BM25 + Dense + RRF)** | `max(BM25, Dense) + 5 ms` | **Best Stage 1 Recall (`top-100`)** | **#1 Default Stage 1 for almost every enterprise RAG.** | Requires maintaining synced lexical + vector indexes on every write/delete. |
| **Distilled Cross-Encoder (`top-100`)** | 80–160 ms (batched GPU) | **Best Stage 2 Precision (nDCG@10)** | **#1 Default Stage 2 reranker** under 350 ms retrieval SLO. | Silently truncates long chunks past its 512-token input limit! |
| **LLM Listwise Reranker** | 500–1,500 ms | Highest nuance on complex reasoning | Offline batch synthesis or deep research where latency > 2s is fine. | Too slow and expensive for interactive `< 350ms` search. |

### Production Failure Stories

#### Failure 1: Silent 512-Token Cross-Encoder Truncation Demotes True Answers
A team plugs a popular 512-token Cross-Encoder in front of their 800-token Parent-Child chunks. Surprisingly, nDCG@10 *drops* 11%! Why? The Cross-Encoder silently truncates every `(query + chunk)` pair at token 512—chopping off the bottom 300 tokens where the actual answer clause sat—and demotes the true chunk to rank #45!

- **Detection:** Log `pct_pairs_exceeding_reranker_max_tokens` and compare nDCG@10 before vs. after Stage 2 on chunks longer than 400 tokens.
- **Fixes:**
  1. Rerank on the **small child chunks** (250–350 tokens) first, *then* expand the top-10 winners to their full parent sections—never feed 1,000-token parents into a 512-token reranker!
  2. Or adopt a long-context reranker (1,024–8,192 tokens) while verifying `ms_per_batch` stays inside your 350 ms budget.

#### Failure 2: Reranker GPU Queue Meltdown During Breaking News Spike
During quarterly earnings hour, traffic jumps from 80 QPS to 200 QPS. Stage 1 (BM25 + Dense) holds steady at 50 ms, but the 16 reranker GPUs saturate, queues build to 3 seconds, and the entire search API times out with `504` errors.

- **Detection:** Alert when `reranker_queue_depth > 20` or `stage2_p99_ms > 220 ms` while `stage1_p99_ms` stays under 60 ms.
- **Fixes:**
  1. Add a **hard 200 ms Stage 2 timeout with graceful fallback**: if the reranker times out or its circuit breaker opens, return Stage 1 RRF top-10 immediately so search degrades gently instead of failing completely.
  2. Enable **early-exit skipping** on high-confidence exact Stage 1 hits and dynamic `rerank_k` shedding (`100 -> 50`) when GPU queue depth climbs.

### Complete Runnable Code (Python)

This standalone latency and GPU sizer matches the Live Calculator 1:1—comparing our 350 ms baseline against a `rerank_k = 250` overload scenario:

```python
import math
from dataclasses import dataclass


@dataclass(frozen=True)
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


def size_hybrid_rerank(cfg: HybridRerankConfig) -> dict:
    # Step 1: Parallel Stage 1 latency (max of BM25 and Dense) + RRF fusion
    stage1_ms = max(cfg.bm25_p99_ms, cfg.dense_p99_ms) + cfg.rrf_ms

    # Step 2: Batched Stage 2 Cross-Encoder latency
    batches_per_query = math.ceil(cfg.rerank_k / max(1, cfg.batch_size))
    stage2_ms = batches_per_query * cfg.ms_per_batch
    total_retrieval_ms = stage1_ms + stage2_ms
    latency_util_pct = (total_retrieval_ms / max(1.0, cfg.latency_budget_ms)) * 100.0

    # Step 3: Size GPU pool for Stage 2 batch throughput with 30% headroom
    total_batches_per_sec = cfg.peak_qps * batches_per_query
    rerank_gpus = math.ceil((total_batches_per_sec / max(1.0, cfg.gpu_batches_per_sec)) * 1.3)
    over_budget = total_retrieval_ms > cfg.latency_budget_ms

    return {
        "stage1_ms": round(stage1_ms, 1),
        "batches_per_query": batches_per_query,
        "stage2_ms": round(stage2_ms, 1),
        "total_retrieval_ms": round(total_retrieval_ms, 1),
        "latency_util_pct": round(latency_util_pct, 1),
        "rerank_gpus_needed": rerank_gpus,
        "budget_status": "Over P99 Budget" if over_budget else "Within P99 Budget",
    }


if __name__ == "__main__":
    print("Baseline Top-100:", size_hybrid_rerank(HybridRerankConfig()))
    print("Overloaded Top-250:", size_hybrid_rerank(HybridRerankConfig(rerank_k=250)))
```

---

## Tier 3 · Interview Mode: Hybrid Retrieval & Reranking (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Almost every RAG interview probes *"Why isn't vector search alone enough?"* and *"How do you fit reranking inside a 350 ms latency budget at 100M docs?"* Knowing RRF, two-stage recall-vs-precision metrics, and graceful Stage 2 degradation signals real production experience.
> - **The 10-Second Mental Model:** **"Run BM25 + Dense in parallel and fuse by rank with RRF (`k = 60`) for high Stage 1 `Recall@100`; then batch-score top 100 with a Cross-Encoder for Stage 2 nDCG@10, backed by a timeout fallback to Stage 1."**

### Real-World Project Tie-Ins

1. **Network18 Sales Intelligence RAG & Financial News (`Gemini`, `Cloud Run`, `Transformers`):**
   - Financial queries constantly mix exact stock tickers, client names, and SEBI codes with conceptual market questions. Pure dense search confused similar bank names; pairing BM25 lexical matching with dense vectors via RRF and a fast Cross-Encoder reranker kept exact entity recall sharp without hand-tuning fragile score weights.

### Q1: "Why use Reciprocal Rank Fusion (RRF) instead of a weighted average of BM25 and cosine similarity?"

- **What the interviewer is testing:** Practical awareness of incompatible score distributions across lexical and vector engines.
- **How to answer simply:**
  > "BM25 scores are unbounded (0 to 40+ depending on query and document length), whereas cosine similarity sits in a narrow 0.70–0.95 band. A weighted sum breaks across different query types unless you constantly recalibrate normalization constants. RRF ignores raw scores completely and sums `1 / (60 + rank)` across both lists—so any document ranking strongly in both BM25 and Dense rises naturally to the top with zero fragile calibration."
- **Likely Follow-Up Probe:** *When might you still add a small weight bias to RRF?*
  - **Answer:** When query classification detects an exact-ID or ticker lookup, you can slightly boost the BM25 rank weight (e.g., `1.5×`) while keeping rank-based stability.

### Q2: "Design the latency and GPU budget for two-stage retrieval over 100M documents at 80 QPS under a 350 ms budget."

- **What the interviewer is testing:** End-to-end latency decomposition and recognizing that Stage 2 batching drives GPU count.
- **How to answer simply:**
  > "In Stage 1, I run BM25 (~35 ms) and Dense ANN (~45 ms) in parallel, taking `max(35, 45) + 5 ms` for RRF = 50 ms to pull 100 finalists. In Stage 2, I batch those 100 `(query, chunk)` pairs in batches of 32 (4 batches) on a distilled GPU Cross-Encoder at 38 ms/batch = 152 ms—totaling ~202 ms, comfortably under 350 ms. At 80 QPS, that's 320 batches/sec; at 26 batches/sec per GPU with 30% headroom, we need 16 reranker GPUs. To protect P99 during spikes, I add early-exit skipping on clear exact matches and a 200 ms timeout that falls back to Stage 1 RRF top-10."
- **Likely Follow-Up Probe:** *What breaks if you feed 1,000-token parent chunks into a 512-token Cross-Encoder?*
  - **Answer:** The reranker silently truncates the second half of every chunk—dropping the actual answer clause and hurting nDCG@10. Always rerank small 250-token child chunks first, then expand winners to their parents.

### Q3: "Your RAG answers are still missing facts. How do you know whether to fix Stage 1, Stage 2, or the LLM prompt?"

- **What the interviewer is testing:** Metric-driven debugging discipline (`Recall@100` vs. nDCG@10 vs. generation faithfulness).
- **How to answer simply:**
  > "I isolate the pipeline stage by stage on a 250-query labeled set. First I check Stage 1 `Recall@100`: if the right chunk isn't even in the top 100, no reranker or prompt tweak can save it—I fix chunking, headers, embeddings, or BM25. If `Recall@100` is high (> 92%) but nDCG@10 is low, the answer is getting buried at rank #35—so I tune or upgrade the Stage 2 Cross-Encoder. Only when the right chunks sit in the top 5–8 and the LLM still hallucinates do I fix context engineering or the prompt."
- **Likely Follow-Up Probe:** *Where do SPLADE and ColBERT fit compared to BM25 + Dense?*
  - **Answer:** SPLADE replaces BM25 when you want learned synonym expansion inside an inverted index, while ColBERT stores per-token vectors for high-precision multi-vector matching on smaller collections (`< 5M` docs) where its 15–30× storage multiplier fits RAM.

### 60-Second Rapid Fire

- **Q: Why does parallel BM25 + Dense search NOT add their latencies together?**
  - **A:** They execute concurrently, so Stage 1 latency is `max(BM25_ms, Dense_ms) + RRF_ms` (~50 ms), not their sum.
- **Q: What does high `Recall@100` paired with low nDCG@10 tell you?**
  - **A:** Stage 1 is finding the right chunks, but Stage 2 ranking is failing to push them into the top 5–10 slots—fix the reranker.
- **Q: How do you protect search uptime if reranker GPUs saturate during a traffic spike?**
  - **A:** Enforce a strict Stage 2 timeout (~200 ms) that gracefully falls back to Stage 1 RRF top-10, plus early-exit skipping and dynamic `rerank_k` shedding.
