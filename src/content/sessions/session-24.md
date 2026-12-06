# Embeddings: Model Selection, Matryoshka, Fine-Tuning & Re-Embedding Migrations

> - **Prerequisites:**
>   - **Tokens & Multilingual Cost (`session-21`):** Non-English scripts like Hindi split into roughly twice as many tokens per sentence, so short model input limits can silently chop off Hindi text.
>   - **Chunking & Context Headers (`session-23`):** Embeddings only capture the text inside each chunk, so clean structural cuts and document breadcrumb headers must come first.
> - **Plain-English Core:** Embeddings turn chunks and queries into compact meaning coordinates—and running them in production means choosing models on your own bilingual data, shrinking vectors cleanly to fit memory budgets, tuning for company jargon, and upgrading across millions of chunks without mixing incompatible maps.
> - **Running Example Product:** A global multilingual enterprise search engine indexing 100 million English and Hindi document chunks.

---

## Tier 1 · Fast Track: Embeddings & Migrations

### The Problem

You are launching a multilingual search engine across 100 million English and Hindi document chunks. You pick the #1 model on a popular public leaderboard—it outputs 1,536 full-precision numbers per chunk.

Three painful surprises hit right away:

1. Storing 100 million full-precision vectors needs over 900 GB of memory—more than your entire 850 GB cluster RAM budget.
2. Hindi queries searching for English policies and internal project acronyms rank near the bottom despite that #1 public ranking.
3. Six months later, you roll out a better embedding model by updating the search server while background workers slowly overwrite old vectors—and search immediately starts returning total nonsense.

### How It Works: Step by Step

#### 1. What an Embedding Is—and Why Public Leaderboards Mislead You

An **Embedding** turns a piece of text into a list of numbers (coordinates on a meaning map) so passages with similar meaning land close together. Imagine a tiny 2-number map where `"home loan"` sits at `[0.9, 0.2]`, `"mortgage rate"` lands nearby at `[0.88, 0.25]`, and `"office lunch menu"` sits far away at `[-0.4, 0.8]`. Comparing the angle between two coordinate lists (**Cosine Similarity**) tells you how closely they match in meaning.

So why did the #1 model on the public **`MTEB`** (Massive Text Embedding Benchmark) leaderboard fail our company?

- Public leaderboards average generic English benchmarks—they do not know your internal acronyms or cross-lingual Hindi-to-English queries.
- Many leaderboard winners have short 512-token input limits, silently chopping off the second half of longer Hindi chunks.
- Short 3-word user queries look very different from 200-word document paragraphs. Many modern models fix this with **Asymmetric Instruction Prefixes**—prepending `"search_query: "` to questions and `"search_document: "` to chunks so they align on the same map.

Always benchmark 3–4 candidate models on ~250 real English and Hindi company queries before committing. *(In Week 3, Sessions 05 and 06, we will cover fast vector indexes like `HNSW` and pairing embeddings with keyword search and Cross-Encoder rerankers.)*

#### 2. Shrinking Vectors 12× Without Starting Over (Matryoshka & Quantization)

Every chunk stored as 1,536 full 4-byte decimals (`FP32`) takes 6.14 KB. Across 100 million chunks (including search-index overhead), that balloons to **921.6 GB**—already bursting past our 850 GB memory budget.

If you naively chop a normal 1,536-number vector down to 512 numbers, accuracy collapses because important meaning is scattered randomly across all 1,536 slots.

Two clean techniques solve this together:

1. **Matryoshka Embeddings (`MRL`):** Like Russian nesting dolls, the model is trained to pack the broadest, most important meaning into the **first 256 or 512 numbers** and finer details into later slots. You can slice `v[:512]` (cutting size 3×), then rescale the shortened vector's length back to `1.0` (**`L2` Renormalization**) so similarity scores stay accurate.
2. **Quantization (`FP32` → `INT8`):** Round each 4-byte decimal into a compact 1-byte integer (cutting size another 4×) with almost zero accuracy loss.

Together, `1,536-d FP32` → `512-d INT8` shrinks vector memory **12×**—dropping our 100 million chunks from **921.6 GB down to 76.8 GB**!

#### 3. Teaching the Model Your Company Jargon (Fine-Tuning)

What if even a strong multilingual model still confuses two lookalike internal products (`"Project Falcon"` vs. `"Falcon Billing API"`)?

You can **fine-tune** the embedding model on your own corpus in three intuitive steps:

1. Sample real English and Hindi chunks and have an LLM write realistic short questions for each chunk (**synthetic queries**).
2. Gather tricky near-miss wrong chunks that share similar words (**Hard Negatives**)—while filtering out any "negative" that is actually a valid duplicate answer!
3. Nudge the model's weights so each question pulls closer to its true chunk and pushes away from the tricky decoys.

#### 4. Upgrading Models Safely With Zero Downtime (Shadow Index & Versioning)

Why did mixing `v1` and `v2` vectors in one index break search—even if both models output the exact same dimension?

Because every embedding model invents its **own rotated coordinate map**. Comparing a `v2` query against a `v1` document is like looking up GPS coordinates on a street grid rotated by a random angle—the distances are pure noise!

To upgrade 100 million vectors cleanly:

1. Build a brand-new parallel **`Shadow Index` (`v2`)** while live users keep reading `v1`.
2. Turn on **Dual-Write** so live document edits update *both* `v1` and `v2` at the same time.
3. Backfill all 100 million historical chunks into `v2`, replay a sample of live queries to verify quality, and flip the search alias + query model together atomically—keeping `v1` warm briefly for instant rollback.
4. Stamp an explicit `model_id` on every index, query pod, and cache (**Model Versioning**) so mismatched maps fail loudly, and watch daily top-match similarity scores to catch **Embedding Drift** as new company slang emerges.

### Visual Blueprint

Trace our 100-million-chunk multilingual search engine upgrading safely from `v1` (`1,536-d FP32`) to `v2` (`Matryoshka 512-d INT8`):

1. **Step 1 (Create Shadow `v2`):** Provision `chunks_v2` locked to `model_id = mrl-512-v2` while live traffic stays on `chunks_v1`.
2. **Step 2 (Enable Dual-Write):** Live edits and deletes embed with both `v1` and `v2` so the new index stays current.
3. **Step 3 (GPU Backfill):** Workers embed all 100M cached chunks, slice `[:512]`, re-apply `L2` normalization, and quantize to `INT8`.
4. **Step 4 (Shadow Verification):** Replay 5% of live queries against `v2` to confirm bilingual accuracy meets target.
5. **Step 5 (Atomic Cutover):** Flip the search alias and query router's `model_id` together in one atomic step.
6. **Step 6 (Soak & Reclaim):** Keep `v1` warm briefly for rollback, then drop `v1` to reclaim over 840 GB of RAM.

```mermaid
flowchart TD
    ING["Live Doc Edits\nEnglish & Hindi"] -->|2. Dual-Write v1 & v2| E1["Embedder v1\n1536-d FP32"]
    ING -->|2. Dual-Write v1 & v2| E2["Embedder v2\n512-d INT8 + L2 Norm"]
    CACHE[("Cached Chunks\n100M Chunks")] -->|3. GPU Backfill| E2
    E1 --> IDX1[("Live Index v1\n921.6 GB RAM")]
    E2 --> IDX2[("1. Shadow Index v2\n76.8 GB RAM")]
    QRY["User Query\nWith Query Prefix"] --> RTR["Query Router\nVersion-Locked model_id"]
    RTR -->|Live Reads| IDX1
    RTR -.->|4. Dark-Read Eval| IDX2
    IDX2 -->|5 & 6. Atomic Flip + Drop v1| RTR
```

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Public embedding scoreboard | **`MTEB`** | Massive Text Embedding Benchmark averaging generic public tasks; often disagrees with private company search. |
| Question vs. passage label | **Asymmetric Instruction Prefix** | Distinct prefix (`search_query:` vs. `search_document:`) aligning short queries with longer chunks. |
| Nesting-doll dimensions | **Matryoshka Embeddings (`MRL`)** | Training style that packs core meaning into early slots (`[:512]`), allowing safe truncation with `L2` renormalization. |
| 1-byte number compression | **`INT8` Quantization** | Compresses 4-byte decimals (`FP32`) into 1-byte integers, shrinking memory 4× with tiny accuracy loss. |
| Tricky lookalike wrong chunks | **Hard Negatives** | Near-miss wrong chunks used during fine-tuning to sharpen domain boundaries—filtered to remove valid duplicates. |
| Parallel upgrade + double write | **Shadow Index / Dual-Write** | Builds `v2` alongside live `v1` while updating both, then flips the live read pointer with zero downtime. |
| Map-to-index safety tag | **Model Versioning** | Tagging `model_id` across indexes, query servers, and caches so two incompatible coordinate maps never mix. |
| Silent accuracy decay | **Embedding Drift** | Gradual drop in retrieval scores over time as new product names or regional slang diverge from training data. |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** An embedding places every paragraph on a meaning map—shrink the map cleanly to save memory, teach it your company's slang, and build the new map in the background before switching anyone over.
- **One Paragraph (Explain to a Non-Backend Engineer):** Instead of trusting public leaderboards, teams benchmark embedding models on real bilingual company queries and label questions differently from documents. Using Matryoshka truncation and 1-byte quantization cuts 100 million vectors from 921 GB down to 77 GB. When domain jargon still trips search, fine-tuning on synthetic pairs and filtered lookalikes sharpens recall, and Shadow Indexes with Dual-Writes let teams upgrade models with zero downtime.
- **Engineer Version:** Production embedding stacks select asymmetric multilingual models via domain evaluation, compress storage 12× via `MRL` truncation (with mandatory `L2` renormalization) plus `INT8` quantization, and adapt domain recall through teacher-filtered hard-negative fine-tuning. Upgrades enforce strict `model_id` versioning, drift monitoring, and dual-write shadow cutovers.

### 3-Point Recap

- **Domain eval beats leaderboards:** Benchmark multilingual models on real internal queries, verify context length on Hindi text, and lock asymmetric query/document prefixes in shared code.
- **Cut memory 12× cleanly:** Slice Matryoshka vectors (`1,536 → 512`), always re-apply `L2` renormalization, and quantize `FP32` to `INT8` (921.6 GB → 76.8 GB for 100M chunks).
- **Never mix `v1` and `v2` vector spaces:** Build a `Shadow Index` with `Dual-Write`, budget temporary peak RAM for both indexes together, flip aliases atomically with `Model Versioning`, and track `Embedding Drift`.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

---

## Tier 2 · Deep Dive: Compression Math, Fine-Tuning & Shadow Migration Economics (Optional)

In Tier 1, we saw how embeddings shrink 12× and upgrade without breaking live search. Now let's verify the math starting from **1 single chunk**, scale up to **100 million chunks**, and uncover the hidden memory spike during a zero-downtime migration.

### Mechanics & Numbers Behind Each Step

#### 1. From 1 Chunk to 100 Million — "Progressive JPEG + Compact Ruler"

- *Analogy:* A progressive JPEG loads a clear full picture in the first third of its bytes and adds crisp textures later; Matryoshka training packs core meaning into the first 512 numbers the same way.
- **Where the analogy breaks:** Truncating a unit-length 1,536-number vector to `v[:512]` shrinks its geometric length below `1.0`, which skews inner-product search scores until you explicitly divide by its new length (`v_short = v[:512] / ||v[:512]||_2`).

Let's start with **1 chunk** (using a `1.5×` multiplier to include search-index overhead; Week 3, Session 05 breaks down that overhead inside `HNSW` graphs):

- **Legacy `1,536-d FP32` (4 bytes per number):**
  - 1 chunk: `1,536 × 4 bytes × 1.5 = 9,216` bytes (~9.2 KB).
  - 100 million chunks: `100,000,000 × 9,216 ÷ 10^9 = 921.6 GB` (already 108.4% of our 850 GB budget!).
- **Target `Matryoshka 512-d INT8` (1 byte per number):**
  - 1 chunk: `512 × 1 byte × 1.5 = 768` bytes (~0.77 KB — **12× smaller**!).
  - 100 million chunks: `100,000,000 × 768 ÷ 10^9 = 76.8 GB` — a **91.7% steady-state RAM reduction**!
- *Keeping near-100% precision:* If you want under 1% recall gap versus full precision, search compact `512-d INT8` vectors in RAM to pull the top 200 candidates in ~4 ms, then read exact `1,536-d FP16` vectors from fast local SSD for just those 200 finalists (`200 × 3 KB = 600 KB`, under 0.5 ms). *(Week 3, Session 06 covers pairing fast bi-encoders with lexical search and slower Cross-Encoder rerankers.)*

#### 2. The Shadow Migration Trap — "Building a Parallel Highway Bridge"

- *Analogy:* You never demolish a busy river bridge before pouring concrete for the replacement; you build the parallel span beside it, test traffic across, and switch barriers in one atomic second.
- **Where the analogy breaks:** While both spans stand side by side, your search cluster must hold **both `v1` and `v2` in RAM at the same time**—creating a temporary memory spike larger than your steady-state budget!

Let's check **both** constraints for migrating 100 million chunks inside a **72-hour SLA** using **24 GPUs** running at **1,200 chunks/sec per GPU** on an **850 GB cluster**:

1. **Constraint A — Temporary Peak Memory During Overlap:**
   - `shadow_peak_ram = old_ram + new_ram = 921.6 + 76.8 = 998.4 GB`.
   - Utilization vs. 850 GB steady budget: `998.4 ÷ 850.0 = 117.5%` (exceeds steady cluster RAM by 148.4 GB!).
2. **Constraint B — GPU Backfill Time vs. 72-Hour SLA:**
   - Fleet speed: `24 GPUs × 1,200 chunks/sec = 28,800` chunks/sec (`103.68 million` chunks/hour).
   - Backfill duration: `100,000,000 ÷ 103,680,000 = 0.96 hours` (~58 minutes), or just **1.3%** of our 72-hour window!
3. **Binding Limit:** **Shadow Migration Peak RAM** (`117.5%` vs. `1.3%`). To migrate cleanly without crashing nodes, provision ~200 GB of temporary elastic memory during the shadow build and rollback soak, then scale back down to 76.8 GB! *(Conversely, throttle down to 2 GPUs at 300 chunks/sec inside a 24-hour window on a 1,200 GB cluster, and backfill takes 46.3 hours—flipping the binding limit to **Backfill GPU Time SLA**!)*

#### 3. Domain Fine-Tuning Without Corrupting Recall — "Counterfeit Currency Training"

- *Analogy:* Showing a fraud detector obvious Monopoly money teaches it nothing; showing it near-identical counterfeit bills forces it to learn watermarks—just as hard negatives sharpen embedding boundaries.
- **Where the analogy breaks:** Company wikis frequently repeat the exact same policy across 5 different documents, so naive "top-5 hard negatives" often include **valid duplicate answers** that corrupt training if pushed away!

Clean recipe for domain fine-tuning:

1. Sample 10,000–25,000 real English and Hindi chunks and generate realistic short/acronym queries with an LLM.
2. Mine top-30 close candidate chunks per query, then filter out false negatives using a frozen teacher scorer: drop any candidate whose score is within 95% of the true chunk's score.
3. Fine-tune using contrastive learning (`InfoNCE` loss) so each query pulls toward its true chunk and pushes away from verified wrong decoys.

### Live Calculator

Adjust `old_dims`/`new_dims`, `new_bytes`, GPU count, and RAM budget to see whether **Shadow Migration Peak RAM** or **Backfill GPU Time SLA** binds your upgrade:

```calculator
id: session-24-embeddings
```

### Trade-Off Table

| Embedding Decision | Memory / Speed Profile | Accuracy Strength | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **Compact Multilingual Bi-Encoder (300M–600M)** | Fast (~5 ms query), low GPU cost | Strong bilingual recall once domain-tested | **Default #1 winner for 100M-chunk production RAG.** | Picking a 512-token model silently truncates long Hindi chunks. |
| **Matryoshka (`512-d`) + `INT8`** | 12× less RAM (76.8 GB vs. 921.6 GB) | Retains ~97–99% of full-dimension recall | **Winner for any corpus above 10M chunks.** | Forgetting `L2` renormalization after slicing skews ranking scores. |
| **Asymmetric Prefixes (`query:` / `doc:`)** | Zero extra RAM or latency | +3–8% recall lift on short questions | **Always enable** whenever the model was trained asymmetrically. | Mismatching or omitting prefixes between ingest and query jobs silently drops recall. |
| **Domain Fine-Tuning (Filtered Hard Negatives)** | Same serving speed; 1-time GPU training | Big lift on internal jargon & acronyms | **Pick only after** fixing chunking, headers, and reranking. | Unfiltered duplicate chunks act as false negatives and *worsen* accuracy. |
| **Shadow Index + Dual-Write Upgrade** | Temporary `old + new` peak RAM | Zero downtime + instant rollback | **Mandatory for every production model upgrade.** | Forgetting to budget temporary peak RAM causes OOM crashes mid-backfill. |

### Production Failure Stories

#### Failure 1: Silent Coordinate Mismatch & Forgotten `L2` Normalization
A team upgrades from `embed-v1` (768-d) to `embed-v2` (also 768-d). Because both models have 768 dimensions, no schema error fires when the query server switches to `v2` before backfill completes—so search silently scores `v2` queries against `v1` vectors and returns irrelevant documents for 3 hours. Weeks later, another engineer slices a `1,536-d` Matryoshka vector to `v[:512]` without re-applying `L2` normalization, causing high-norm outlier chunks to dominate every query.

- **Detection:** Alert when median top-1 cosine similarity drops abruptly across live traffic, and run a startup assertion verifying `query_router.model_id == collection.metadata.model_id` plus `abs(||v||_2 - 1.0) < 1e-3`.
- **Fixes:**
  1. Stamp `model_id` on every index collection, query config, and cache key so mismatched spaces fail fast before serving traffic.
  2. Put slicing, `L2` renormalization, and asymmetric prefix formatting inside one shared embedding client library used by both ingestion and search.

#### Failure 2: False Hard Negatives Make Fine-Tuning Worse Than Baseline
To boost recall on internal banking acronyms, a team mines the top-5 closest non-matching chunks per training query as hard negatives and fine-tunes their encoder. On offline eval, recall *drops* 9% below the off-the-shelf model! Inspection reveals that the bank's wiki repeats identical leave and compliance clauses across HR PDFs and slide decks—so 40% of those "hard negatives" were actually valid duplicate answers that training forcefully pushed apart.

- **Detection:** Audit a 100-pair sample of mined hard negatives before training, and gate model promotion on a held-out bilingual `Recall@50` eval beating the baseline model.
- **Fixes:**
  1. Deduplicate near-identical chunks upfront (`session-22`) and filter mined negatives with a frozen teacher scorer—dropping any candidate scoring >= 95% as high as the positive chunk.
  2. Always verify simpler wins first (better chunk headers, asymmetric prefixes, and Week 3 hybrid + reranking) before investing in custom fine-tuning.

### Complete Runnable Code (Python)

This standalone migration sizer matches the Live Calculator 1:1—computing steady-state RAM savings, temporary shadow-overlap peak RAM, GPU backfill duration, and which limit binds first:

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class EmbeddingMigrationConfig:
    total_chunks: int = 100_000_000
    old_dims: int = 1536
    old_bytes: int = 4               # 4 = FP32
    new_dims: int = 512
    new_bytes: int = 1               # 1 = INT8
    ram_budget_gb: float = 850.0
    chunks_per_sec_per_gpu: float = 1200.0
    num_gpus: int = 24
    sla_hours: float = 72.0


def plan_embedding_migration(cfg: EmbeddingMigrationConfig) -> dict:
    # Step 1: Compute steady-state RAM for old vs. new vectors (with 1.5x index overhead)
    old_ram_gb = (cfg.total_chunks * cfg.old_dims * cfg.old_bytes * 1.5) / 1e9
    new_ram_gb = (cfg.total_chunks * cfg.new_dims * cfg.new_bytes * 1.5) / 1e9
    steady_savings_pct = ((old_ram_gb - new_ram_gb) / old_ram_gb) * 100.0 if old_ram_gb > 0 else 0.0

    # Step 2: Check temporary peak RAM while both v1 and v2 are live during shadow migration
    shadow_peak_ram_gb = old_ram_gb + new_ram_gb
    ram_util_pct = (shadow_peak_ram_gb / max(1.0, cfg.ram_budget_gb)) * 100.0

    # Step 3: Check GPU backfill time against the migration SLA window
    fleet_chunks_per_hr = cfg.chunks_per_sec_per_gpu * cfg.num_gpus * 3600.0
    backfill_hours = cfg.total_chunks / max(1.0, fleet_chunks_per_hr)
    sla_util_pct = (backfill_hours / max(1.0, cfg.sla_hours)) * 100.0

    binding = "Shadow Migration Peak RAM" if ram_util_pct >= sla_util_pct else "Backfill GPU Time SLA"
    over_limit = shadow_peak_ram_gb > cfg.ram_budget_gb or backfill_hours > cfg.sla_hours

    return {
        "old_ram_gb": round(old_ram_gb, 1),
        "new_ram_gb": round(new_ram_gb, 1),
        "steady_savings_pct": round(steady_savings_pct, 1),
        "shadow_peak_ram_gb": round(shadow_peak_ram_gb, 1),
        "backfill_hours": round(backfill_hours, 2),
        "binding_limit": binding,
        "over_limit": over_limit,
    }


if __name__ == "__main__":
    print("Default 24-GPU Migration:", plan_embedding_migration(EmbeddingMigrationConfig()))
    gpu_starved = EmbeddingMigrationConfig(
        num_gpus=2,
        chunks_per_sec_per_gpu=300.0,
        sla_hours=24.0,
        ram_budget_gb=1200.0,
    )
    print("2-GPU Tight-SLA Migration:", plan_embedding_migration(gpu_starved))
```

---

## Tier 3 · Interview Mode: Embeddings & Migrations (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Almost every candidate can name an embedding API, yet few know how to cut vector RAM 12× without losing recall, why public `MTEB` rankings fail multilingual apps, or how to upgrade 100 million vectors without taking search offline.
> - **The 10-Second Mental Model:** **"Pick embeddings via internal bilingual evals (never `MTEB`), cut RAM 12× with Matryoshka + `L2` norm + `INT8`, filter duplicates out of hard negatives before fine-tuning, and migrate across models strictly via a version-locked Shadow Index + Dual-Write."**

### Real-World Project Tie-Ins

1. **Deloitte Internal Asset Discovery Chatbot (`ChromaDB`, `LangGraph`, `Vision LLMs`):**
   - Indexing slide descriptions with internal consulting acronyms showed quickly that generic rankings don't predict internal recall. At 100× enterprise scale (100M chunks), locking `embedding_model_id` into collection metadata, migrating to `Matryoshka 512-d INT8` vectors (cutting RAM over 90%), and running Shadow Index upgrades prevents silent vector-space corruption whenever we adopt a newer model.
2. **Network18 Sales Intelligence RAG Platform (`Gemini`, `Cloud Run`):**
   - Mixed regional English/Hindi financial briefs highlighted how quickly short-context tokenizers truncate non-English chunks. Evaluating multilingual long-context encoders on real sales queries—and verifying asymmetric query/document prefixes in shared code—keeps cross-lingual recall dependable.

### Q1: "How do you pick an embedding model and cut 100 million `1,536-d FP32` vectors (~922 GB) to fit a much smaller memory budget?"

- **What the interviewer is testing:** Domain-driven evaluation, Matryoshka + `INT8` compression math, and remembering `L2` renormalization.
- **How to answer simply:**
  > "I never pick blindly from the `MTEB` leaderboard because it averages generic English tasks and hides Hindi token-truncation limits. I test 3–4 compact multilingual encoders on ~250 real English and Hindi company queries and enforce asymmetric query/document prefixes in shared code. To slash RAM from 921.6 GB down to 76.8 GB—a 12× reduction—I pick a Matryoshka-trained model, truncate vectors from 1,536 down to 512 dimensions, immediately re-apply `L2` renormalization so vector lengths stay `1.0`, and quantize from 4-byte `FP32` to 1-byte `INT8`. If we need sub-1% recall gap, we rescore the top 200 RAM hits against exact `FP16` vectors stored cheaply on SSD."
- **Likely Follow-Up Probe:** *What breaks if you slice `v[:512]` and forget `L2` renormalization?*
  - **Answer:** Truncated vectors lose unit length `1.0`, so inner-product search unfairly favors chunks whose leading 512 slots happen to have larger magnitudes instead of true semantic angle similarity.

### Q2: "Walk me through upgrading 100 million live vectors from `model_v1` to `model_v2` with zero downtime."

- **What the interviewer is testing:** Safe Shadow Index + Dual-Write cutover mechanics, peak RAM awareness, and rollback discipline.
- **How to answer simply:**
  > "Because `v1` and `v2` live in completely incompatible coordinate spaces, you can never overwrite chunks in place. First, I provision a version-locked Shadow Index `chunks_v2` alongside live `chunks_v1`—explicitly provisioning temporary elastic RAM since peak memory reaches `old + new` (~998 GB) during overlap. Second, I turn on Dual-Write so live edits and deletes update both indexes tagged by document version. Third, 24 GPUs backfill all 100 million cached chunks in about an hour, skipping any chunk already updated by Dual-Write. Fourth, we replay 5% shadow queries to confirm bilingual recall, flip the search alias and query router's `model_id` atomically, keep `v1` warm briefly for instant rollback, and then drop `v1` to reclaim 845 GB."
- **Likely Follow-Up Probe:** *How do you catch gradual accuracy decay months after launch?*
  - **Answer:** Monitor rolling daily top-1 similarity score distributions by language alongside user feedback; a steady downward shift signals **Embedding Drift** as new company products or regional slang diverge from the model's training map.

### Q3: "Your team fine-tuned an embedding model on internal data, and recall actually dropped. What went wrong?"

- **What the interviewer is testing:** Practical awareness of false hard negatives in enterprise corpora.
- **How to answer simply:**
  > "Almost always, false hard negatives poisoned training. Enterprise drives repeat the same policies across handbooks, FAQs, and slide decks—so when you blindly take the top-5 closest non-matching chunks as 'hard negatives', many are actually valid duplicate answers. Contrastive training then forces the model to push true synonyms apart! The fix is to deduplicate chunks first and filter candidate negatives through a frozen teacher scorer, dropping any candidate scoring near the positive chunk—and only fine-tune after exhausting cheaper wins like contextual headers and reranking."
- **Likely Follow-Up Probe:** *Even with identical 768 dimensions, why can't `v2` queries search a `v1` index?*
  - **Answer:** Independent model trainings learn arbitrarily rotated coordinate axes; cosine similarity across two unaligned spaces is random noise regardless of matching dimension count.

### 60-Second Rapid Fire

- **Q: Why does a 768-d query from `model_v2` return garbage against a 768-d index built by `model_v1`?**
  - **A:** Separate models learn unrelated coordinate maps—cosine similarity across two unaligned spaces is random noise even when dimensions match.
- **Q: What mandatory math step follows slicing a Matryoshka vector from 1,536-d to 512-d?**
  - **A:** `L2` renormalization (`v[:512] / ||v[:512]||_2`), because truncated vectors drop below length `1.0` and skew inner-product rankings.
- **Q: What hidden resource constraint often trips teams during a Shadow Index migration?**
  - **A:** Temporary peak RAM (`old_ram + new_ram`) while both indexes stay live simultaneously—you must provision elastic memory during backfill and rollback soak.
