# Vector Index Internals: HNSW, IVF-PQ, Quantization & Filtered Search

> - **Prerequisites:**
>   - **Embeddings (`session-24`):** Every text chunk and user query becomes a list of numbers (a vector) where similar meanings sit close together.
>   - **Sharding & Tail Latency (`fund-02`):** Splitting data across multiple servers and waiting on all of them forces your slowest 1% response (P99) to wait on the slowest shard.
>   - **RAM vs. SSD Speed (`fund-03`):** RAM reads take nanoseconds while local NVMe SSD reads take microseconds (roughly 500× slower)—great for reading 80 finalists, too slow for millions of random jumps.
> - **Plain-English Core:** Comparing a query against 100 million vectors one by one takes seconds, so vector indexes organize points into shortcut maps or clusters, compress numbers to fit cheaply in RAM, and weave metadata filters directly into the search path.
> - **Running Example Product:** A multi-tenant enterprise knowledge base searching 100 million document vectors under a 40 ms latency target.

---

## Tier 1 · Fast Track: Vector Index Internals

### The Problem

You run a company knowledge base holding 100 million document chunks, each stored as a 1,536-number embedding vector (over 600 GB of raw numbers).

When a user asks a question, comparing their query vector against all 100 million chunks one by one takes several seconds—completely missing your 40 ms latency target. Keeping 600+ GB of raw vectors in RAM requires 10 expensive memory servers before you even add backups. Worse still, when an analyst adds a filter like `department = "Legal"` (matching only 1% of documents), simple search shortcuts start returning **zero results** even though a million matching legal chunks exist!

### How It Works: Step by Step

#### 1. Skip 99.99% of Vectors Using a Layered Map (ANN & HNSW)

Exact brute-force search checks every single vector in the database. Past roughly 100,000 vectors, brute force is far too slow. Instead, vector databases use **Approximate Nearest Neighbor (ANN)** search: trading a tiny 1–2% chance of missing a borderline result in exchange for **1,000× faster search**.

The most popular RAM index is **HNSW** (Hierarchical Navigable Small World). Picture a multi-layer transit map:

- **Top express layer:** Only a handful of landmark vectors with long-distance jumps—like flying between major hub cities to get into the right region in 3 hops.
- **Middle layers:** Regional links narrowing down to the right neighborhood.
- **Bottom layer (`Layer 0`):** Every vector linked to its closest local neighbors (typically `M = 16` links per node).

To find the 20 closest chunks among 100 million, HNSW hops greedily down the layers and checks only ~100–150 vectors instead of 100 million—finishing in a few milliseconds. You tune it with three knobs: `M` (links per vector, sets RAM), `efConstruction` (build-time effort, costs zero query time), and `efSearch` (live search effort, lets you dial recall up or down per query with no rebuild).

#### 2. When Vectors Won't Fit in RAM (IVF-PQ & DiskANN)

HNSW is blazingly fast, but it expects the graph and vectors to sit in expensive RAM. What if you have 500 million vectors and a tight hardware budget?

Two disk- and cluster-friendly alternatives trade a few extra milliseconds for massive RAM savings:

- **IVF / IVF-PQ (Inverted File):** Group vectors into neighborhoods around central pins (centroids), like ZIP codes. At query time, score the pins first and open only the nearest few neighborhoods instead of storing a giant link graph.
- **DiskANN:** Keep tiny compressed hints in RAM while storing the full vectors and neighbor links together on fast local NVMe SSD—reading contiguous blocks in parallel to stay around 10–15 ms.

#### 3. Shrink Vectors in RAM, Then Double-Check Finalists (Quantization)

Even with an HNSW map, 100 million full 4-byte decimal vectors (FP32) take 614 GB of RAM. **Quantization** compresses each coordinate so far more vectors fit in memory:

- **Scalar Quantization (INT8):** Round each 4-byte float into a 1-byte integer (**4× smaller**, ~1% raw recall drop).
- **Product Quantization (PQ):** Split each vector into slices and replace each slice with a 1-byte codebook ID (**32–64× smaller**, larger recall drop alone).
- **Binary Quantization (BQ):** Keep only each number's `+` or `-` sign as a single bit (**32× smaller**, ultra-fast bitwise scoring).

Here is the secret that makes compression almost lossless: **Oversample-and-Rescore**. Use the tiny compressed vectors in RAM to shortlist `4 × top_k` finalists (say, 80 candidates) in 3 ms, then read the exact full-precision vectors from local SSD for *just those 80 finalists* (< 0.5 ms) to pick the true top 20 at ~98–99% recall!

#### 4. Why Naive Metadata Filtering Breaks—and How Filtered HNSW Fixes It

Suppose a user wants `top_k = 20` chunks restricted to `department = "Legal"`, which matches 10% (or 1%) of the database. Both naive approaches fail:

- **Post-Filtering** (search globally for top 20, *then* drop non-Legal hits): At 10% selectivity, only `20 × 0.10 = 2` hits survive. At 1% selectivity, you average `0.2` hits—returning **zero results** most of the time!
- **Naive Pre-Filtering** (hide all 99% non-Legal nodes *before* walking the HNSW graph): Deleting 99% of nodes tears down the bridges between Legal chunks, stranding the graph walk in dead ends.

The production fix is **Filtered HNSW with Roaring Bitmaps**: before walking the graph, compute a compact bit-set of allowed chunk IDs in under 0.5 ms. During traversal, the walker can still *step across* blocked nodes as bridges while only collecting allowed nodes into the finalist heap. And if the bitmap shows fewer than ~1% of chunks match, skip the graph completely and run a direct vectorized CPU scan over just those matching IDs!

#### 5. Scaling Past One Machine (Shards vs. Replicas)

Once your index grows past one server's 64 GB RAM limit, split it across **Shards** (each shard holds a slice of the vectors). Whenever possible, route queries by `tenant_id` to a single shard instead of scattering across every shard—otherwise P99 latency degrades to the slowest shard. When data already fits in RAM and traffic (QPS) is the bottleneck, add **Read Replicas** (copies of existing shards) instead of more shards. *(Week 3, Session 08 dives deeper into full multi-tenant isolation and RBAC.)*

### Visual Blueprint

Trace one filtered query on our 100-million-vector knowledge base (`top_k = 20`, `10%` selectivity):

1. **Step 1 (Shard Routing):** Route single-tenant queries to one shard (avoiding scatter-gather tail latency).
2. **Step 2 (Bitmap Check):** Evaluate the metadata filter in under 0.5 ms using a Roaring Bitmap to measure selectivity.
3. **Step 3 (Selectivity Planner):** If selectivity is `<= 1%`, run a direct CPU flat scan; otherwise walk Filtered HNSW using compressed INT8 vectors in RAM.
4. **Step 4 (Oversample Finalists):** Shortlist `4 × top_k = 80` candidate IDs in ~3–4 ms.
5. **Step 5 (SSD Rescore):** Read those 80 exact FP16 vectors from local NVMe SSD (< 0.5 ms) and return the true top 20 under 40 ms P99.

```mermaid
flowchart TD
    Q["1. Query Vector + Filter"] --> RT["Shard Router\nPin by tenant_id"]
    RT --> BM["2. Roaring Bitmap\nCount Allowed IDs"]
    BM --> PLN{"3. Selectivity <= 1%?"}
    PLN -->|Yes - Tiny Slice| FLAT["Direct Flat Scan\nExact Vectorized Check"]
    PLN -->|No - Medium or High| HNSW["Filtered HNSW in RAM\nINT8 + Bridge Blocked Nodes"]
    FLAT & HNSW --> TOP["4. Shortlist Top 80\n4x Oversample"]
    TOP --> SSD[("5. Local NVMe SSD\nRescore 80 Exact FP16")]
    SSD --> OUT["Return Top 20\nUnder 40 ms P99"]
```

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Fast ~98% accurate search | **ANN (Approximate Nearest Neighbor)** | Search method trading tiny borderline recall loss for millisecond speed across 100M+ vectors. |
| Layered shortcut graph | **HNSW** | Multi-layer RAM proximity graph tuned by `M` (links), `efConstruction` (build), and `efSearch` (query). |
| Cluster & SSD alternatives | **IVF-PQ & DiskANN** | Centroid clustering (IVF-PQ) and NVMe-backed graphs (DiskANN) that slash RAM at slight latency cost. |
| Compressing vector numbers | **Quantization (INT8 / PQ / BQ)** | Shrinks 4-byte floats to 1-byte integers, codebook IDs, or 1-bit signs to cut RAM 4× to 32×. |
| Shortlist fast, verify exact | **Oversample-and-Rescore** | Fetches `4 × top_k` compressed finalists from RAM, then re-ranks exact FP16 vectors from SSD. |
| Filter after vs. hide before | **Post-Filter vs. Pre-Filter** | Post-filtering starves low-selectivity queries; naive pre-filtering breaks HNSW graph bridges. |
| Filter check during hops | **Filtered HNSW & Roaring Bitmap** | Compact allowed-ID bit-set evaluated during graph hops (bridging blocked nodes) with flat-scan fallback `<= 1%`. |
| Split RAM vs. multiply QPS | **Shards vs. Read Replicas** | Shards divide index RAM across nodes; replicas copy shards to scale QPS and survive crashes. |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** Instead of checking 100 million books one by one, ride an express train to the right shelf, check pocket-sized summaries first, and only pull full books that match your filter.
- **One Paragraph (Explain to a Non-Backend Engineer):** Brute-force vector search stalls past 100,000 items, so databases build shortcut maps like HNSW in RAM (or clustered/SSD indexes like IVF-PQ and DiskANN). Storing compressed 1-byte or 1-bit sketches in RAM and rescoring the top 80 finalists from SSD cuts memory bills 4× to 32× with almost no accuracy loss. Evaluating metadata filters during traversal via bitmaps prevents empty search results.
- **Engineer Version:** Production ANN engines pair memory-resident HNSW (or IVF-PQ / DiskANN) with INT8/BQ quantization and `4×` oversampled FP16 NVMe rescoring to hold `P99 < 40ms` at ~98–99% recall. Selectivity-aware filtering (Filtered HNSW with Roaring Bitmaps above 1%, SIMD flat scans below 1%) and tenant-routed shards prevent recall collapse and tail amplification.

### 3-Point Recap

- **Compress in RAM, verify on SSD:** HNSW + INT8 (or Binary) quantization with `4×` FP16 SSD rescoring cuts RAM 4×–18× while keeping ~98–99% recall under 40 ms P99.
- **Never trust naive post-filtering:** Evaluate Roaring Bitmaps *inside* HNSW traversal (stepping across blocked nodes as bridges) and switch to an exact flat scan when selectivity drops below ~1%.
- **Separate shards from replicas:** Use shards to fit RAM (routed by `tenant_id` when possible) and read replicas to scale QPS and high availability.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

---

## Tier 2 · Deep Dive: Exact Memory Math, Filtering Traps & Vendor Map (Optional)

In Tier 1, we saw how HNSW, quantization, and filtered search work conceptually. Now let's derive the exact RAM and shard sizing for our **100-million-vector knowledge base** (`1,536` dimensions, `150` peak QPS, `64 GB` usable RAM per shard, `250 QPS` safe capacity per shard, `M = 16`, `top_k = 20`).

### Mechanics & Numbers Behind Each Step

#### 1. Exact HNSW Memory Formula — Starting From 1 Vector to 100 Million

- *Analogy:* HNSW is like flying between hub airports on upper layers and driving local streets where every house connects to 32 neighbors (`2 × M` on `Layer 0`).
- **Where the analogy breaks:** Widening physical streets takes years, whereas raising `efSearch` widens your search beam per API call with zero rebuild—while changing `M` permanently adds RAM and requires rebuilding the entire index.

Let's size **1 vector** (`1,536` dims) first, then scale to **100 million vectors**:

1. **Vector storage per precision:**
   - FP32 (4 bytes/dim): `1,536 × 4 = 6,144` bytes/vec → `100M × 6,144 ÷ 10^9 = 614.4 GB`.
   - FP16 (2 bytes/dim): `307.2 GB` (zero recall loss).
   - INT8 (1 byte/dim): `153.6 GB` (4× smaller, ~99% recall with `4×` SSD rescore).
   - Binary (0.125 bytes/dim = 1 bit/dim): `19.2 GB` (32× smaller, ~97.5–98.5% recall with `4×–8×` SSD rescore).
2. **Graph link overhead (`M = 16`):**
   - `Layer 0` stores up to `2 × M = 32` neighbor IDs (`4 bytes` each = `128 bytes/vec`, or `M × 8`), plus `1.3×` headroom for upper layers and segment compaction: `128 × 1.3 = 166.4` bytes/vec.
   - Across 100 million vectors: `100M × 166.4 ÷ 10^9 = 16.64 GB` (~16.6 GB).
   - Notice a cool detail under Binary quantization: vectors shrink to `19.2 GB`, so the uncompressed `16.6 GB` graph links now make up **46%** of total RAM (`35.8 GB`)!
3. **Shard Count — RAM vs. QPS Binding Limit (INT8 Baseline):**
   - Total INT8 index RAM: `153.6 + 16.6 = 170.2 GB`.
   - Shards for RAM (`64 GB` usable/shard): `ceil(170.2 ÷ 64) = 3` shards.
   - Shards for QPS (`150` peak QPS ÷ `250` QPS/shard × `1.3` headroom = `0.78`, rounded up): `1` shard.
   - **Binding Limit:** **Shard RAM Capacity** (`3` shards vs. `1`). *(Under Binary quantization at `35.8 GB` and `450` peak QPS, RAM needs only `1` shard while QPS needs `ceil(450 ÷ 250 × 1.3) = 3`—flipping the binding limit to **Shard QPS Throughput**, solved by adding read replicas!)*

#### 2. Filtered Search & Selectivity Math — "The Security Guard at the Exit Door"

- *Analogy:* Searching globally for top 20 and checking `department = "Legal"` afterward is like admitting 20 random concertgoers and checking VIP passes at the exit—almost nobody inside holds a pass.
- **Where the analogy breaks:** Dropping non-VIPs *before* entering an HNSW graph doesn't just clear the room—it erases 90–99% of the hallways connecting valid nodes, trapping greedy search in disconnected islands.

With `top_k = 20`:
- At **10% selectivity**, naive post-filtering leaves `20 × 0.10 = 2.0` survivors (18 missing slots!).
- At **1% selectivity**, it collapses to `0.2` survivors (empty results on most queries).
- Modern query planners inspect the Roaring Bitmap cardinality in under 0.5 ms: above ~1–2% selectivity they run **Filtered HNSW** (stepping through blocked nodes as bridges); below ~1% they switch to an exact **SIMD flat scan** over only the matching IDs.

#### 3. Vendor-Neutral Landscape (When to Pick Which Engine)

- **`pgvector` (HNSW / `IVFFlat` inside Postgres):** Best under ~5M–10M vectors when you want strict ACID SQL joins and zero extra infrastructure.
- **Dedicated Engines (`Qdrant`, `Milvus`, `Vespa`, `Elasticsearch`/`OpenSearch`):** Best for 10M–500M+ vectors needing native INT8/Binary quantization, Filtered HNSW, hybrid `BM25`, and fine-grained sharding.
- **Managed Serverless (`Pinecone`, `Vertex AI Vector Search`, `Turbopuffer`):** Best when you want zero cluster operations or cheap object-storage-backed cold tiers for spiky multi-tenant workloads.

### Live Calculator

Adjust precision (FP32 / INT8 / Binary), `M`, peak QPS, and filter selectivity to watch shard RAM vs. QPS and post-filter collapse update live:

```calculator
id: session-05-vector-index
```

### Trade-Off Table

| Index / Strategy | RAM at 100M × 1,536-d | Typical P99 Latency | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **HNSW (FP32 raw)** | ~631 GB (10 shards) | 3–8 ms | Only small corpora (`< 5M` vectors) where RAM cost is trivial. | Huge memory bill; FP16/INT8 gives near-identical recall at 2×–4× lower cost. |
| **HNSW + INT8 + FP16 SSD Rescore** | ~170 GB (3 shards) | 5–12 ms | **#1 Default winner for 10M–200M vectors under 40 ms P99.** | Must keep exact FP16 vectors on *local* NVMe SSD, not slow network block storage. |
| **HNSW + Binary (BQ) + Rescore** | ~36 GB (1 shard) | 4–10 ms | **Winner for tight RAM budgets** with high-dim (`1,536+`) normalized vectors. | Needs `4×–8×` oversampling + FP16 rescoring; weak on short 384-d vectors. |
| **IVF-PQ / DiskANN** | ~15–40 GB RAM + SSD | 10–25 ms | **Winner at 500M–1B+ scale** where RAM-resident graphs are too expensive. | DiskANN needs local NVMe with async parallel reads; IVF needs periodic centroid re-clustering. |
| **Filtered HNSW + `<= 1%` Flat Scan** | Negligible bitmap RAM | 5–20 ms | **Mandatory for every filtered or RBAC-scoped vector search.** | Naive post-filtering returns empty lists; naive pre-filtering disconnects the graph. |

### Production Failure Stories

#### Failure 1: High-Churn Deletes Quietly Bloat RAM and Degrade Latency
A news search index deletes and re-inserts 2 million expiring articles every night inside a single giant HNSW collection. Rather than shrinking, RAM climbs 35% over a month and P99 latency doubles. Why? Removing a node from an HNSW graph breaks neighbor links, so engines mark deleted vectors with soft tombstones until expensive background segment compaction runs—leaving millions of dead nodes clogging hops and memory.

- **Detection:** Monitor `deleted_vector_ratio`, `segment_count`, and `hnsw_visited_nodes_per_query` climbing even while active document count stays flat.
- **Fixes:**
  1. Partition time-expiring data into daily or monthly collections/segments so expiring old news is a zero-cost instant `DROP` instead of millions of individual deletes.
  2. Schedule background compaction during off-peak hours and tune compaction thresholds so tombstone ratios stay under 15%.

#### Failure 2: Post-Filtering Returns Zero Results for Small Departments
An enterprise chatbot enforces `department = "M&A Legal"` (0.8% of documents) by fetching `top_k = 20` global vector hits and filtering in Python. Even though 800,000 valid Legal chunks exist, analysts get *"No matching documents found"* on 85% of queries. Raising `top_k` to 2,000 fixes empty responses temporarily, but crashes P99 latency past 250 ms under load.

- **Detection:** Track `zero_result_rate` and `returned_hits_count` segmented by metadata filter selectivity, alerting whenever `zero_result_rate` spikes on non-empty tenants.
- **Fixes:**
  1. Push metadata filters inside the vector engine using **Filtered HNSW** with Roaring Bitmaps (stepping through blocked nodes as bridges).
  2. Configure selectivity-based fallback so filters matching `<= 1%` of the index automatically execute a fast vectorized flat scan instead of graph traversal.

### Complete Runnable Code (Python)

This standalone vector-index sizer matches the Live Calculator 1:1—computing vector + graph RAM, RAM vs. QPS shards, the binding limit, and naive post-filter survival:

```python
import math
from dataclasses import dataclass


@dataclass(frozen=True)
class VectorIndexConfig:
    total_vectors: int = 100_000_000
    dims: int = 1536
    bytes_per_dim: float = 1.0          # 4.0=FP32, 2.0=FP16, 1.0=INT8, 0.125=Binary
    hnsw_m: int = 16
    shard_ram_gb: float = 64.0
    peak_qps: float = 150.0
    shard_qps_cap: float = 250.0
    filter_selectivity_pct: float = 10.0
    top_k: int = 20


def size_vector_index(cfg: VectorIndexConfig) -> dict:
    # Step 1: Vector storage + HNSW graph link memory (2M * 4B * 1.3 upper-layer factor)
    vector_gb = (cfg.total_vectors * cfg.dims * cfg.bytes_per_dim) / 1e9
    graph_gb = (cfg.total_vectors * cfg.hnsw_m * 8 * 1.3) / 1e9
    total_index_gb = vector_gb + graph_gb

    # Step 2: Compare RAM-driven shards vs. QPS-driven shards (with 30% headroom)
    shards_ram = math.ceil(total_index_gb / max(1.0, cfg.shard_ram_gb))
    shards_qps = math.ceil((cfg.peak_qps / max(1.0, cfg.shard_qps_cap)) * 1.3)
    shards_needed = max(shards_ram, shards_qps)
    binding = "Shard RAM Capacity" if shards_ram >= shards_qps else "Shard QPS Throughput"

    # Step 3: Show why naive post-filtering starves low-selectivity queries
    post_filter_survivors = round(cfg.top_k * (cfg.filter_selectivity_pct / 100.0), 1)

    return {
        "vector_gb": round(vector_gb, 1),
        "graph_gb": round(graph_gb, 1),
        "total_index_gb": round(total_index_gb, 1),
        "shards_ram": shards_ram,
        "shards_qps": shards_qps,
        "shards_needed": shards_needed,
        "binding_limit": binding,
        "post_filter_survivors": post_filter_survivors,
    }


if __name__ == "__main__":
    print("INT8 Baseline:", size_vector_index(VectorIndexConfig()))
    print("FP32 Uncompressed:", size_vector_index(VectorIndexConfig(bytes_per_dim=4.0)))
    print("Binary + 450 QPS:", size_vector_index(VectorIndexConfig(bytes_per_dim=0.125, peak_qps=450.0)))
```

---

## Tier 3 · Interview Mode: Vector Index Internals (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Almost every RAG system design interview asks you to size 50M–100M vectors in RAM, pick an index algorithm, and handle metadata filtering. Candidates who cannot compute `N × D × bytes` or suggest post-filtering in Python immediately expose lack of production depth.
> - **The 10-Second Mental Model:** **"Use HNSW + INT8 (or Binary) in RAM with `4×` FP16 SSD rescoring to cut RAM 4×–18× at ~99% recall; filter inside traversal via Roaring Bitmaps (flat scan `<= 1%`); shard for RAM, replicate for QPS."**

### Real-World Project Tie-Ins

1. **Deloitte Internal Asset Discovery Chatbot (`ChromaDB`, `LangGraph`):**
   - Single-node `ChromaDB` works cleanly for tens of thousands of presentation slides on one machine. To scale that architecture to 50M–100M enterprise vectors (600+ GB raw FP32), I'd migrate to a distributed engine (`Qdrant` or `Vertex AI Vector Search`) using INT8 quantization + FP16 NVMe rescoring (~170 GB across three 64 GB shards), Filtered HNSW for department/client metadata, and tenant-routed sharding.

### Q1: "Calculate the RAM needed for 100 million 1,536-dimensional vectors, and explain how you would cut the bill 4× without hurting accuracy."

- **What the interviewer is testing:** Fast back-of-the-envelope memory math plus practical knowledge of quantization + rescoring.
- **How to answer simply:**
  > "At 1,536 dimensions in FP32 (4 bytes per float), raw vectors alone take `100M × 1,536 × 4 = 614.4 GB`. Adding HNSW links at `M = 16` adds roughly 16.6 GB, totaling ~631 GB—ten 64 GB shards before replicas. To cut RAM roughly 4× with near-zero accuracy loss, I switch the RAM index to INT8 scalar quantization (1 byte per dimension), dropping vectors to 153.6 GB and total RAM to ~170 GB—just three 64 GB shards. At query time, I oversample `4 × top_k` candidates in RAM (~3 ms) and rescore those 80 finalists against exact FP16 vectors stored on local NVMe SSD (< 0.5 ms), recovering ~99% recall."
- **Likely Follow-Up Probe:** *What if you need to boost recall by 2% in production right now without rebuilding the index or adding RAM?*
  - **Answer:** Raise `efSearch` at query time—it widens the candidate beam searched during HNSW traversal with zero extra memory and zero index rebuild, trading just a few milliseconds of latency for higher recall.

### Q2: "Why does filtering `department = 'Legal'` (1% of docs) break vector search, and how do you fix it?"

- **What the interviewer is testing:** Understanding of post-filter starvation vs. pre-filter graph disconnection and selectivity-based query planning.
- **How to answer simply:**
  > "Post-filtering after fetching `top_k = 20` global hits leaves `20 × 1% = 0.2` survivors—meaning empty results on most queries. On the other hand, naive pre-filtering that removes 99% of nodes before walking HNSW tears down the bridges between valid Legal documents and strands search in disconnected islands. The fix is selectivity-aware planning: evaluate a Roaring Bitmap of allowed IDs first (< 0.5 ms). Above ~1% selectivity, run Filtered HNSW that steps across blocked nodes as bridges while only keeping allowed matches; at or below 1%, skip the graph and run a fast vectorized flat scan over only the allowed IDs."
- **Likely Follow-Up Probe:** *When would you pick DiskANN or IVF-PQ over HNSW?*
  - **Answer:** When the corpus reaches 500M–1B+ vectors where keeping graphs in RAM becomes cost-prohibitive and the product can tolerate 10–25 ms P99 instead of 3–5 ms.

### Q3: "Your 3-shard HNSW cluster has plenty of free RAM, yet P99 latency jumps during morning peak traffic. Should you split into 6 shards?"

- **What the interviewer is testing:** Distinguishing RAM capacity (shards) from QPS throughput (read replicas) and understanding scatter-gather tail amplification.
- **How to answer simply:**
  > "No—splitting into 6 shards when RAM isn't full actually *hurts* P99 latency on global queries because waiting on 6 shards instead of 3 increases scatter-gather tail amplification! When data fits in memory and QPS is the bottleneck, I keep 3 shards and add **read replicas** (copies of each shard) behind a load balancer—multiplying QPS capacity and adding high availability without increasing fan-out."
- **Likely Follow-Up Probe:** *How do you avoid scatter-gather across shards for single-customer queries?*
  - **Answer:** Shard or partition by `tenant_id` so every single-tenant query routes directly to 1 shard instead of fanning out across the whole cluster.

### 60-Second Rapid Fire

- **Q: Which HNSW parameter boosts recall live at query time with 0 extra RAM and no rebuild?**
  - **A:** `efSearch`—widening the query beam trades a few extra milliseconds of CPU for higher recall.
- **Q: Why does post-filtering fail at `top_k = 20` and 10% selectivity?**
  - **A:** Only `20 × 10% = 2` hits survive on average (and `0.2` at 1% selectivity), starving users of valid answers.
- **Q: When should you add read replicas instead of more shards?**
  - **A:** When the index already fits in shard RAM and QPS or availability is the bottleneck—more shards worsen scatter-gather P99.
