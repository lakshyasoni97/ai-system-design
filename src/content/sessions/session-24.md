# Embeddings: Model Selection, Matryoshka, Fine-Tuning & Re-Embedding Migrations

> - **Prerequisites:**
>   - **Chunking & Context Enrichment (`session-23`):** Embeddings only capture the text inside each chunk, so clean structural cuts and document breadcrumb headers come before vector math.
>   - **Vector Index RAM Formula (`fund-07`, `session-05`):** Memory scales as `N_chunks × Dimensions × Bytes × 1.5`, so halving dimensions or rounding precision immediately halves cluster memory bills.
>   - **Two-Stage Retrieval (`session-06`):** Fast first-stage vector search pulls top candidates for recall, and slower second-stage rerankers sharpen final precision.
> - **Plain-English Core:** Production embeddings turn text into compact meaning coordinates tested on your real bilingual data, shrink cleanly to fit tight memory budgets, adapt to company jargon via targeted training, and upgrade across millions of documents without mixing incompatible maps.
> - **Running Example Product:** **Global Multilingual Enterprise Search** (`100M` chunks across English and Hindi/regional documents; migrating from legacy `1,536-d FP32` vectors to fine-tuned `Matryoshka 512-d INT8`; `72-hour` zero-downtime shadow-index migration window; `1,200` chunks/sec per embedding GPU across `24` GPUs; `850 GB` cluster RAM budget).

---

## Tier 1 · Fast Track: Embeddings & Migrations

### The Problem

You run **Global Multilingual Enterprise Search** across `100 million` chunks in English and Hindi. You start with the #1 model on a public leaderboard, outputting `1,536` full decimal numbers per chunk. Three headaches strike immediately:

1. Storing `100M` full-precision vectors demands `921.6 GB` of RAM—already over your `850 GB` cluster RAM budget.
2. Hindi queries for English policies and internal project acronyms rank poorly despite that #1 public rank.
3. Six months later, you update the search server to a better model while background workers slowly overwrite old vectors—and search returns random garbage!

### Socratic Ladder: Discovering Production Embeddings

**🤔 Question 1: Why did the #1 public-leaderboard model miss our Hindi queries and jargon—and why shouldn't a 3-word search look like a 200-word chunk?**
Public leaderboards average generic English tasks, and short length limits silently chop off longer Hindi passages—so benchmark candidates on `250` real bilingual company queries first. Also, tagging short questions differently from long passages aligns them on the map, and when one whole-chunk vector blurs exact codes, you can combine fast single-vector search with keyword expansion, per-word matching, or a slower final pair judge.
→ Pick models via **internal bilingual tests**, label **queries vs. documents**, and match **scoring stages**.

**🤔 Question 2: Storing 1,536 full decimals per chunk takes 921.6 GB—over our 850 GB limit. How do we shrink vectors without losing accuracy?**
Chopping standard vectors destroys meaning because information sits everywhere. Instead, train a "nesting-doll" model packing main ideas into the first `512` numbers (rescaling vector length back to `1.0` after slicing) and round 4-byte decimals into `1-byte` integers—cutting RAM `12×` to `76.8 GB`.
→ Pack core meaning upfront (**truncatable coordinates**) and compress numbers (**quantization**) to cut RAM `12×`.

**🤔 Question 3: What if our compact model still confuses lookalike internal terms across English and Hindi?**
Teach the model your vocabulary! Have an AI generate realistic bilingual questions from real chunks, mine tricky near-miss decoys, and nudge model weights so true matches pull closer while tricky decoys push away—removing any decoy that is actually a valid duplicate answer.
→ Fine-tune on **synthetic questions** and **filtered lookalike decoys** to sharpen domain recall.

**🤔 Question 4: Why did updating the search server before finishing the 100M-chunk re-index break search—and how do we upgrade safely?**
Each model builds its own rotated coordinate map, so comparing new queries against old vectors yields pure noise. Keep live users on `index_v1`, send live edits to **both** `v1` and a parallel `index_v2`, backfill `100M` chunks on `24` GPUs (`~1 hour` inside our `72-hour` window), verify quality, then switch atomically while keeping `v1` warm for rollback.
→ Never mix maps; build a **shadow index with dual-writes**, flip atomically, and keep `v1` for **rollback**.

**🤔 Question 5: Months after launch, accuracy quietly drops as new products and Hindi slang emerge. How do we catch this early?**
Lock every index, query pod, and cache to an explicit **model version** so incompatible maps never touch, and monitor daily top-match similarity scores plus shifts in query topics. Sliding scores signal that new terms have drifted past the model's map.
→ Enforce **version locking** and monitor daily similarity scores for **vocabulary drift**.

### Naming What You Just Invented

1. Benchmarking internal bilingual queries over public **`MTEB`** rankings is **Domain Eval Selection**.
2. Tagging `"search_query:"` vs. `"search_document:"` is an **Asymmetric Instruction Prefix**, across **Bi-Encoder**, **`SPLADE`**, **`ColBERT`**, and **Cross-Encoder** models.
3. Slicing nested slots (`1,536 -> 512` with `L2` renormalization) and shrinking `FP32` to `1-byte` integers is **Matryoshka Embeddings (`MRL`) & `INT8` Quantization**.
4. Training on synthetic pairs plus filtered decoys is **Contrastive Loss (`InfoNCE`) Fine-Tuning with Hard Negatives**.
5. Isolating `v1`/`v2` upgrades and tracking score decay is **Shadow Index / Dual-Write Migration**, **Model Versioning**, and **Embedding Drift**.

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Public embedding scoreboard | **`MTEB`** | Massive Text Embedding Benchmark averaging public tasks; often diverges from private bilingual enterprise search. |
| Fast one-vector summary | **`Bi-Encoder`** | Encodes query and chunk independently into single vectors for fast (`~5ms`) lookup across `100M` chunks. |
| Deep pair-scoring judge | **`Cross-Encoder`** | Reads query and candidate chunk together for top precision; too slow for `100M` items, ideal for top-50 reranking. |
| Per-word multi-vector match | **`ColBERT` (Late Interaction)** | Stores compressed vectors per token and sums best token matches (`MaxSim`) at much higher storage cost. |
| Learned keyword expansion | **`SPLADE`** | Sparse encoder predicting weighted synonym expansions stored in an inverted keyword index. |
| Nesting-doll dimensions | **`Matryoshka Embeddings` (`MRL`)** | Training objective packing coarsest meaning into early slots (`512-d` of `1,536-d`), needing **`L2` renormalization** (rescaling length to `1.0`) after slicing. |
| 1-byte decimal compression | **`INT8` Quantization (`FP32` → `INT8`)** | Compresses 4-byte **`FP32`** floats into 1-byte integers, shrinking index RAM `4×` with minimal recall loss. |
| Question vs. answer label | **`Asymmetric Instruction Prefix`** | Distinct prefix (`search_query:` vs. `search_document:`) aligning short queries with longer passages. |
| Tricky lookalike wrong chunks | **`Hard Negatives`** | Near-miss wrong chunks mined to teach domain nuances—filtered to remove unlabeled valid answers. |
| Pull-close / push-apart loss | **`Contrastive Loss` (`InfoNCE`)** | Training loss pulling `(query, positive)` pairs together while pushing hard and in-batch negatives apart. |
| Parallel upgrade + double write | **`Shadow Index / Dual-Write`** | Builds `index_v2` in parallel while live edits update both `v1` and `v2` before atomic alias cutover and rollback. |
| Map-to-index safety tag | **`Model Versioning`** | Stamping `model_id` across indexes, query pods, and cache keys so different coordinate spaces never mix. |
| Silent accuracy decay | **`Embedding Drift`** | Gradual drop in retrieval similarity as new company jargon or languages diverge from the model's training map. |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** An embedding puts every paragraph on a meaning map—shrink the map cleanly to save space, teach it your company's slang, and build the new map in the background before switching anyone over.
- **One Paragraph (Explain to a Non-Backend Engineer):** Teams benchmark embedding models on real English and regional queries rather than public leaderboards, tag questions differently from passages, and use Matryoshka compression (`512-d INT8`) to cut `921.6 GB` of RAM down to `76.8 GB`. When jargon causes misses, they fine-tune on synthetic questions and filtered lookalikes, then upgrade `100M` vectors safely via a shadow index with dual-writes and version checks.
- **Engineer Version:** Production systems benchmark **asymmetric bi-encoders** (paired with **`SPLADE`**, **`ColBERT`**, or **`Cross-Encoder`** rerankers) on domain `Recall@50` across target scripts and context lengths; compress **`MRL`** slices with **`L2` renormalization** (unit length `1.0`) and **`INT8` quantization** inside **`HNSW`** (graph vector index); fine-tune via teacher-denoised **`InfoNCE` contrastive loss** over **hard negatives**; and enforce **`model_id` versioning**, **embedding drift** alerts, and **dual-write shadow migrations**.

### 3-Point Recap

- **Eval beats leaderboards, and prefixes matter:** Select multilingual long-context models on real internal queries, lock **asymmetric instruction prefixes** in shared code, and pair fast **`Bi-Encoder`** recall with **`Cross-Encoder`** reranking before custom training.
- **Shrink RAM `12×` without losing precision:** Slice **`Matryoshka Embeddings` (`MRL`)** (`1,536-d -> 512-d`), always re-apply **`L2` renormalization**, and quantize from **`FP32`** to **`INT8`** (`921.6 GB -> 76.8 GB` for `100M` chunks).
- **Never mix `v1` and `v2` vector spaces:** Build a **`Shadow Index`** with **`Dual-Write`** version guards, monitor peak RAM (`old + new`), flip aliases atomically with **`Model Versioning`**, and watch daily scores for **`Embedding Drift`**.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

### Visual Blueprint

Trace **Global Multilingual Enterprise Search** (`100M` chunks) during its zero-downtime migration from `1,536-d FP32` (`v1`) to fine-tuned `Matryoshka 512-d INT8` (`v2`):

1. **Step 1 (Provision Shadow `v2`):** Create `chunks_v2` locked to `model_id = mrl-512-v2` while live traffic reads `chunks_v1` (`921.6 GB`).
2. **Step 2 (Enable Dual-Write):** Live edits and deletes embed with both `v1` and `v2` (tagged with `doc_version`) so live updates stay synced.
3. **Step 3 (24-GPU Backfill):** `24` GPUs (`1,200` chunks/sec/GPU) embed all `100M` cached chunks in `~0.96h`, slicing `512-d`, `L2`-renormalizing, quantizing to `INT8` (`76.8 GB`), and skipping stale versions.
4. **Step 4 (Peak RAM & Dark-Read Gate):** Hold temporary elastic RAM (`998.4 GB` combined peak across `v1 + v2`) while replaying `5%` shadow queries and verifying `Recall@50`.
5. **Step 5 (Atomic Alias + Router Cutover):** Flip `search_alias` and query `model_id` together in lockstep while tracking **`Embedding Drift`**.
6. **Step 6 (Soak & Reclaim):** Dual-write to `v1` during rollback soak inside the `72h` window, then drop `chunks_v1` to reclaim `844.8 GB` (`91.7%`).

```mermaid
flowchart TD
    ING["Live Doc Edits\nEnglish & Hindi"] -->|Step 2 - Dual-Write v1 and v2| E1["Embedder v1\n1536-d FP32"]
    ING -->|Step 2 - Dual-Write v1 and v2| E2["Fine-Tuned MRL v2\n512-d INT8 + L2 Norm"]
    DOC[("Cached Chunks\n100M Chunks")] -->|Step 3 - 24-GPU Backfill 0.96h| GPU["24 GPUs x 1200/s\nSkip If doc_version Newer"]
    GPU --> IDX2[("1. Shadow Index v2\n76.8 GB RAM")]
    E1 --> IDX1[("Live Index v1\n921.6 GB RAM")]
    E2 --> IDX2
    QRY["User Query\nWith Asymmetric Prefix"] --> GW["Query Router\nVersion-Locked model_id"]
    GW -->|Live Traffic| IDX1
    GW -.->|Step 4 - 5 Percent Dark-Read Eval| IDX2
    IDX2 -->|Steps 5 and 6 - Alias Flip & Drop v1| GW
```

### 60-Second Rapid Fire

- **Q: Why does a `768-d` query from `model_v2` return garbage against a `768-d` index built by `model_v1`?**
  - **A:** Separate model trainings rotate coordinates independently—cosine similarity across two unaligned spaces is random noise, even at identical dimensions.
- **Q: What mandatory math step follows slicing a `Matryoshka` vector from `1,536-d` to `512-d`?**
  - **A:** **`L2` renormalization** (`v[:512] / ||v[:512]||_2`), because truncated prefixes lose unit norm `1.0` and skew inner-product rankings.
- **Q: What destroys accuracy when you fine-tune embeddings with top-5 mined `Hard Negatives`?**
  - **A:** Unlabeled true duplicates in enterprise docs get pushed apart by **`InfoNCE`** loss—filter candidates using a frozen **`Cross-Encoder`** teacher margin first.

---

## Tier 2 · Deep Dive: Embedding Economics & Migrations (Optional)

### The Numbers Behind Each Step

Every number below scales directly on **Global Multilingual Enterprise Search** (`100M` chunks across English + Hindi/regional docs; migrating from legacy `1,536-d FP32` to fine-tuned `Matryoshka 512-d INT8`; `72-hour` zero-downtime shadow-index migration window; `1,200` chunks/sec per GPU across `24` GPUs; `850 GB` cluster RAM budget).

1. **Model Selection, Asymmetric Prefixes & Retrieval Families — "The Librarian vs. Word-by-Word Judge":**
   - *Analogy:* A **Bi-Encoder** (fast single-vector encoder) files every book under one catalog number for instant shelf lookup, whereas a **Cross-Encoder** (joint query-document scorer) sits down and reads both pages together—far too slow for `100M` books, ideal for the top `50` finalists.
   - **Where the analogy breaks:** Unlike physical books sitting in fixed aisles, Hindi text produces roughly `2×` more subword tokens than English—so a `512-token` model silently cuts off the bottom half of Hindi passages unless you select an `8,192-token` multilingual encoder.
   - **Why Domain Eval Beats `MTEB`:** `MTEB` (Massive Text Embedding Benchmark, a public leaderboard across generic tasks) averages unrelated benchmarks and favors `7B`-parameter `4,096-d` models that burn `10×` more query latency and `8×` more RAM than compact `300M–600M` multilingual encoders. Benchmark `3–4` candidates on `250` real English + Hindi queries (including cross-lingual Hindi-query-to-English-policy pairs) measuring `Recall@50` (share of true docs in top 50) and `nDCG@10` (ranking quality weighted toward top 10).
   - **Asymmetric Prefixes & Full Family:** Short queries and dense paragraphs occupy different regions of text space, so wrapping **asymmetric instruction prefixes** (`"search_query: ..."` at search time and `"search_document: ..."` at ingest) in one shared library class prevents silent `3–8%` recall drops. Pair single-vector dense search with **`SPLADE`** (learned sparse encoder predicting weighted synonyms for exact codes/acronyms) or use **`ColBERT`** (late interaction storing compressed per-token vectors for `MaxSim` scoring) only on smaller high-precision collections (`<5M` docs) where its `15–30×` token-vector storage multiplier fits RAM.

2. **Matryoshka (`MRL`) Slicing + `INT8` Quantization — "Progressive JPEG + Compact Ruler":**
   - *Analogy:* A progressive JPEG loads a recognizable full picture in the first third of bytes and adds sharp textures later; **Matryoshka Representation Learning (`MRL`)** trains nested prefixes (`128`, `256`, `512`, `1,536`) simultaneously so the first `512` slots carry coarse meaning.
   - **Where the analogy breaks:** Simply truncating a unit-norm `1,536-d` vector to `v[:512]` drops its Euclidean length below `1.0`, breaking inner-product (`IP`) indexes until you explicitly recompute `v_short = v[:512] / ||v[:512]||_2`.
   - **Memory Math (`100M` Chunks, `1.5×` `HNSW` graph vector index overhead):**
     - Legacy `1,536-d FP32` (`4-byte` floats): `(100,000,000 × 1,536 × 4 × 1.5) ÷ 10^9 = 921.6 GB` RAM—already `108.4%` of our `850 GB` cluster RAM budget!
     - Target `Matryoshka 512-d INT8` (`1-byte` quantized integers): `(100,000,000 × 512 × 1 × 1.5) ÷ 10^9 = 76.8 GB` RAM—a **`91.7%` steady-state RAM reduction (`12×` smaller)**!
     - Need `<1%` recall gap vs. full `FP32`? Search `512-d INT8` in RAM to pull `top-200` candidates (`~4ms`), then rescore exact `1,536-d FP16` (`2-byte` float) vectors stored cheaply on NVMe SSD (`200 × 3 KB = 600 KB` read in `<0.5ms`).

3. **Domain Fine-Tuning (`Synthetic Queries + Hard Negatives + InfoNCE`) — "Counterfeit Currency Training":**
   - *Analogy:* Training a fraud detector on Monopoly bills teaches it nothing; showing it near-identical counterfeit notes forces it to inspect watermarks—just as **hard negatives** (high-similarity wrong chunks) sharpen embedding boundaries.
   - **Where the analogy breaks:** Real corporate wikis repeat identical leave and compliance policies across decks and FAQs, so naive top-5 "hard negatives" often turn out to be valid duplicate answers that corrupt training if not filtered out.
   - **Clean Fine-Tuning Recipe:** Sample `10,000–25,000` English and Hindi chunks `d^+`, prompt an LLM for realistic short/acronym queries `q`, mine top-30 dense/BM25 neighbors `d^-`, and apply **relative teacher-margin filtering** with a frozen cross-encoder: drop any candidate where `score(q, d^-) >= 0.95 × score(q, d^+)`. Train with `InfoNCE` (a contrastive loss pushing true pairs together and negatives apart, `temperature ≈ 0.03`).

4. **Shadow Migration Math, Dual-Write & Drift Versioning — "The Parallel Highway Bridge":**
   - *Analogy:* You never demolish a busy river bridge while pouring concrete for the replacement; you build the parallel span beside it, route test cars across first, and switch traffic barriers in one atomic second.
   - **Where the analogy breaks:** During the parallel overlap, our search cluster must hold **both** indexes in memory simultaneously (`921.6 + 76.8 = 998.4 GB`), temporarily exceeding the `850 GB` steady-state cluster RAM budget by `148.4 GB` (`117.5%` utilization).
   - **Dual-Constraint Migration Math:**
     - `shadow_peak_ram_gb = 921.6 + 76.8 = 998.4 GB` → `ram_util_pct = (998.4 ÷ 850.0) × 100 = 117.5%`.
     - `backfill_hours = 100,000,000 ÷ (1,200 chunks/sec/GPU × 24 GPUs × 3,600 s/hr) = 100,000,000 ÷ 103,680,000 = 0.96 hours` (`~58 minutes`) → `sla_util_pct = (0.96 ÷ 72.0) × 100 = 1.3%`.
     - **Binding Limit:** **`Shadow Migration Peak RAM`** (`117.5%` vs. `1.3%`). To migrate with zero OOM risk, burst in `200 GB` of temporary elastic memory nodes for the shadow build + rollback soak, then reclaim down to `76.8 GB`. (Throttle down to `2` GPUs at `300 chunks/sec` inside a `24h` window on a `1,200 GB` cluster, and the binding limit flips to **`Backfill GPU Time SLA`** at `46.3 hours` / `192.9%`!).
   - **Versioning & Drift Control:** Stamp `embedding_model_id` in vector collection metadata, query router config, and semantic cache keys (**model versioning**, ensuring `v1` and `v2` coordinate maps never mix) so mismatches fail fast at startup. Track rolling `P10`/`P50` top-1 cosine similarity by language plus centroid shift (`MMD`, Maximum Mean Discrepancy) from baseline queries to catch **embedding drift** (silent accuracy decay as new jargon emerges) early.

### Live Calculator

```calculator
id: session-24-embeddings
```

### Trade-Off Table

| Embedding / Retrieval Choice | RAM (`100M` Chunks, `1.5×` HNSW) | Query Latency | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **Fine-Tuned `MRL 512-d INT8` Bi-Encoder** | **`76.8 GB`** (`91.7%` saved) | `~4ms` GPU + `5ms` ANN | **#1 Winner for `100M+` multilingual enterprise search** under tight RAM. | Forgetting `L2` renormalization after slicing `v[:512]` breaks `IP` rankings. |
| **Legacy `1,536-d FP32` Bi-Encoder** | `921.6 GB` (exceeds `850 GB`!) | `~8ms` GPU + `14ms` ANN | Short-lived prototypes (`<5M` chunks) before optimizing RAM. | Wastes `12×` RAM and leaves zero headroom for shadow migrations. |
| **Learned Sparse (`SPLADE`)** | `~35–60 GB` inverted index | `~8–15ms` pruning | **Winner alongside dense search** for exact SKUs, tickers, and error codes. | Needs native sparse-vector engine support and struggles on cross-lingual Hindi-to-English matching alone. |
| **Late Interaction (`ColBERT`, 2-bit)** | `~1.8–3.5 TB` (token vectors) | `~25–60ms` `MaxSim` | **Precision legal/patent subsets (`<5M` docs)** or Stage-1.5 rescoring. | `~20×` vector expansion blows past `850 GB` budgets at `100M` chunks. |
| **Cross-Encoder Reranker (`Top-50`)** | `0 GB` extra index RAM | `+25–50ms` batched GPU | **Always add before fine-tuning** to boost precision on top candidates. | Cannot rescue documents missed by Stage-1 `Recall@50` (`0` recall rescue). |
| **Domain Fine-Tuned Bi-Encoder (`InfoNCE`)** | Same as target (`76.8 GB`) | Same (`~4ms`) | **Winner when Stage-1 `Recall@50` misses** internal acronyms and bilingual idioms. | Operational tax: you host the custom weights and must run shadow migrations per retrain. |

### Production Failure Stories

#### Failure 1: Backfill Race & Unversioned Query Pods During `100M`-Chunk Upgrade
During a Friday migration on **Global Multilingual Enterprise Search**, an engineer deploys `embed-v2` to half of the query pods while `chunks_v1` is still live, and later runs a `24`-GPU backfill into `chunks_v2` without version checks. First, `v2` queries hitting `v1` vectors return unrelated Hindi and English pages at random cosine scores; second, a slow backfill batch reading `doc_409 (ver=4)` finishes `4 minutes` after a live dual-write worker already inserted `doc_409 (ver=5)`, silently overwriting the newest policy update with stale text.

- **Detection:** Alert immediately on `query_model_id != index_model_id` startup checks, sudden `P50` top-1 cosine similarity drops (`0.79 -> 0.24`), and pre-cutover manifest audits (`stale_version_mismatch_count > 0`).
- **Fixes:**
  1. Lock `(collection_alias, required_model_id, required_dim, prefix_codec_version)` in atomic control-plane metadata so mismatched query pods refuse to boot.
  2. Stamp monotonic `doc_version` on dual-writes and conditional backfill upserts (`insert_if_version_ge`), followed by a delta catch-up sweep (`updated_at >= backfill_start`) before flipping the alias.

#### Failure 2: Unfiltered Hard Negatives Collapse Bilingual Recall After Fine-Tuning
To fix internal acronym misses, a team mines top-5 dense matches (`chunk != pos_chunk`) as hard negatives across `20,000` synthetic English and Hindi query pairs and fine-tunes with `InfoNCE`. Because enterprise handbooks repeat identical benefits and travel rules across regional translations and slide decks, `~65%` of mined "negatives" actually answer the query—forcing `InfoNCE` to tear equivalent meanings apart and dropping `Recall@50` `11%` below the untuned baseline.

- **Detection:** Hold out a human-verified multi-positive bilingual golden set (`Recall@50` by language) and gate every checkpoint in CI; inspect high gradient norms on near-duplicate pairs.
- **Fixes:**
  1. Score candidate negatives with a frozen cross-encoder teacher and drop any decoy with `score(q, d^-) >= 0.95 × score(q, d^+)` before training.
  2. Mix `50%` denoised hard negatives (ranks `15..60`) with `50%` in-batch negatives, and verify `L2` renormalization across every `MRL` slice (`256`, `512`, `1,536`) during eval.

### Complete Runnable Code (Python)

This standalone capacity and migration evaluator matches the Live Calculator above 1:1—computing legacy vs. Matryoshka `INT8` RAM, shadow-migration peak memory, `24`-GPU backfill duration, and which constraint binds:

```python
from dataclasses import dataclass

@dataclass
class EmbeddingMigrationConfig:
    total_chunks: int = 100_000_000
    old_dims: int = 1536
    old_bytes: int = 4
    new_dims: int = 512
    new_bytes: int = 1
    ram_budget_gb: float = 850.0
    chunks_per_sec_per_gpu: float = 1200.0
    num_gpus: int = 24
    sla_hours: float = 72.0

def evaluate_migration(cfg: EmbeddingMigrationConfig) -> dict:
    # 1.5x accounts for HNSW graph links + metadata alongside raw vectors
    old_ram_gb = (cfg.total_chunks * cfg.old_dims * cfg.old_bytes * 1.5) / 1e9
    new_ram_gb = (cfg.total_chunks * cfg.new_dims * cfg.new_bytes * 1.5) / 1e9
    # Both indexes coexist in RAM during shadow backfill and rollback soak
    shadow_peak_ram_gb = old_ram_gb + new_ram_gb
    ram_util_pct = (shadow_peak_ram_gb / cfg.ram_budget_gb) * 100.0

    # GPU backfill duration across elastic embedding workers vs migration SLA
    backfill_hours = cfg.total_chunks / (cfg.chunks_per_sec_per_gpu * cfg.num_gpus * 3600.0)
    sla_util_pct = (backfill_hours / cfg.sla_hours) * 100.0
    binding = "Shadow Migration Peak RAM" if ram_util_pct >= sla_util_pct else "Backfill GPU Time SLA"
    steady_savings_pct = ((old_ram_gb - new_ram_gb) / old_ram_gb) * 100.0
    return {
        "old_ram_gb": round(old_ram_gb, 1),
        "new_ram_gb": round(new_ram_gb, 1),
        "shadow_peak_ram_gb": round(shadow_peak_ram_gb, 1),
        "ram_util_pct": round(ram_util_pct, 1),
        "backfill_hours": round(backfill_hours, 2),
        "sla_util_pct": round(sla_util_pct, 1),
        "binding_limit": binding,
        "over_budget": ram_util_pct > 100.0 or sla_util_pct > 100.0,
        "steady_savings_pct": round(steady_savings_pct, 1),
    }

if __name__ == "__main__":
    print("Global Search MRL 512d INT8:", evaluate_migration(EmbeddingMigrationConfig()))
    print("2-GPU Tight SLA:", evaluate_migration(EmbeddingMigrationConfig(ram_budget_gb=1200.0, chunks_per_sec_per_gpu=300.0, num_gpus=2, sla_hours=24.0)))
```

---

## Tier 3 · Interview Mode: Embeddings & Migrations (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Embedding decisions lock in your vector RAM bill, multilingual recall ceiling (rerankers cannot rescue documents missing from Stage-1), and operational safety during upgrades. Senior candidates justify choices with domain evals, memory math, and zero-downtime migration mechanics rather than quoting **`MTEB`** (Massive Text Embedding Benchmark) leaderboard ranks.
> - **The 10-Second Mental Model:** **"Domain eval beats `MTEB`; lock asymmetric prefixes in code; slice Matryoshka (`MRL` nested dims) + `L2`-norm + `INT8` (`1-byte` ints) to cut RAM `12×`; add hybrid + reranking before teacher-denoised `InfoNCE` (contrastive) fine-tuning; never mix `v1`/`v2` spaces—dual-write to a version-locked shadow index."**

### Real-World Project Tie-Ins

1. **ChromaDB Indexing Across Deloitte & Network18 (`Internal Asset Discovery` & `Sales Intelligence RAG`):**
   - Indexing presentation slides with structured LLM descriptions at Deloitte and advertiser PDFs on Cloud Run at Network18 both relied on **asymmetric query vs. document embeddings** (attaching document/deck titles at ingest) and strict metadata filtering (`tenant`, `practice`, `date`).
   - At `100×` enterprise scale (`100M` chunks), staying on unquantized `1,536-d FP32` (`4-byte` float) ChromaDB nodes would require `921.6 GB` of RAM; migrating via a versioned shadow collection to `Matryoshka 512-d INT8` compresses the index to `76.8 GB` (`91.7%` savings) while keeping sub-10ms `ANN` (approximate nearest neighbor) latency.
2. **Network18 Multilingual Transformer NER Fine-Tuning (`600+` Daily Articles, `12+` Sources, `80–90%` F1-Score):**
   - Fine-tuning a multilingual Transformer encoder on noisy regional financial feeds proved two lessons that carry directly to embedding fine-tuning: first, **tokenizer fertility and sequence length** on regional scripts silently break models unless checked with the exact tokenizer; second, **near-duplicate news syndication** creates false negatives unless deduplicated or margin-filtered before training.
   - Scaling that experience to `100×` retrieval pipelines means pairing multilingual `8K`-context bi-encoders with synthetic bilingual queries, teacher-filtered hard negatives, and rolling `P10`/`P50` cosine drift alerts as new financial entities emerge.

### Q1: "How do you choose an embedding stack for 100M multilingual documents—why not just take #1 on MTEB, and where do Bi-Encoders, SPLADE, ColBERT, and Cross-Encoders fit?"

- **What the interviewer is testing:** Eval-driven model selection (domain, multilingual fertility, context window) and architectural placement across sparse, dense, late-interaction, and cross-encoder families.
- **How to answer simply:**
  > "MTEB averages generic public tasks and rewards massive 4,096-dimension models that burn huge RAM and latency at 100M chunks. Instead, I shortlist 3–4 multilingual encoders with 8K context windows—so Hindi text with 2× higher token counts never truncates silently—and benchmark `Recall@50` on 250 real cross-lingual and jargon queries. In production, I pair a fast asymmetric **Bi-Encoder** (single vector per chunk, `~5ms`) with **SPLADE** (learned sparse term expansion) or BM25 for exact codes and acronyms, then apply a **Cross-Encoder** (joint query-doc scorer) reranker on only the top 50 candidates (`~30ms`) for high precision. I reserve **ColBERT** (token-level late interaction) for smaller, ultra-high-precision legal or patent subsets under 5M docs, because storing per-token vectors multiplies storage 15–30×."
- **Likely Follow-Up Probe:** *Why do query and document embeddings need different instruction prefixes on modern asymmetric models?*
  - **Answer:** A 3-word user search and a 250-word passage have completely different structure; prefixes like `search_query:` vs. `search_document:` (wrapped inside one shared versioned codec class) align questions directly with their answers, and dropping them silently costs `3–8%` recall.

### Q2: "Walk me through upgrading 100M vectors to a new embedding model with zero downtime, no stale overwrites, and protection against future drift."

- **What the interviewer is testing:** End-to-end migration runbook (`shadow index`, `dual-write`, race safety, RAM sizing, atomic cutover, rollback) plus ongoing `versioning` and `drift` governance.
- **How to answer simply:**
  > "Because `v1` and `v2` trainings create rotated, incompatible vector spaces—even at identical dimensions—we never update vectors in place. First, I provision a shadow collection `chunks_v2` stamped with `model_id = v2` in metadata while the production alias still serves 100% of reads from `chunks_v1`. Second, I turn on dual-writes in the live ingestion queue with monotonic `doc_version` stamps so edits update both indexes. Third, 24 GPUs backfill all 100M cached chunks in about an hour, using conditional upserts (`insert_if_version_ge`) so backfill never clobbers fresher live edits, while temporarily bursting elastic RAM to cover the `998.4 GB` combined `v1 + v2` peak. Fourth, after dark-read eval gates pass, I atomically flip the alias and router `model_id` together, keep `v1` warm during a rollback soak, and then drop `v1` to reclaim 91.7% RAM."
- **Likely Follow-Up Probe:** *How do you detect embedding drift months later without waiting for users to complain?*
  - **Answer:** Track the rolling `P10`/`P50` top-1 cosine similarity distribution by language alongside query centroid distance (`MMD`, Maximum Mean Discrepancy) against your golden query set; when new products or regional slang pull scores downward (**embedding drift**), run a fresh synthetic hard-negative fine-tune and shadow cutover.

### Q3: "How do Matryoshka (`MRL`) embeddings + quantization cut RAM 12× cleanly, and when should you actually fine-tune your embedding model?"

- **What the interviewer is testing:** Practical `MRL` mechanics (`L2` renormalization, oversample-and-rescore) and ROI discipline on fine-tuning (`InfoNCE` + false-negative denoising vs. hybrid/reranking).
- **How to answer simply:**
  > "Matryoshka models apply contrastive loss across nested prefixes—like 128, 256, 512, and 1,536 dimensions—forcing coarse meaning into early slots. Slicing `1,536-d FP32` (`921.6 GB`) down to `512-d INT8` (`76.8 GB`) cuts RAM 12×, provided you **L2-renormalize** after slicing because truncated prefixes lose unit norm and skew inner-product search—and you can pull top-200 in RAM and rescore `1,536-d FP16` from NVMe SSD in under a millisecond. As for fine-tuning, I always deploy hybrid retrieval plus a Cross-Encoder reranker first. I only fine-tune when Stage-1 `Recall@50` itself misses domain mappings—generating synthetic bilingual queries, mining hard negatives, and dropping any decoy scoring above `95%` of the positive under a frozen Cross-Encoder teacher before running `InfoNCE`."
- **Likely Follow-Up Probe:** *What happens if you skip teacher-margin filtering when mining top-5 hard negatives on enterprise docs?*
  - **Answer:** Duplicate FAQs and translated policy docs appear inside top-5 results as unlabeled positives, so `InfoNCE` pushes equivalent meanings apart and frequently drops recall `10%+` below the untuned base model.
