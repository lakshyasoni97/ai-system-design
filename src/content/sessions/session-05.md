# Vector Index Internals: HNSW, IVF-PQ, Quantization & Filtered Search

> - **Prerequisites:**
>   - **Vector Embeddings (`session-24`):** Text chunks and user queries become lists of `1,536` numbers (`coordinates`) where similar meanings land near each other.
>   - **Sharding & Tail Latency (`fund-02`):** Splitting data across `N` servers and waiting on all `N` forces your slowest `1%` response (`P99`) to match the slowest server.
>   - **RAM vs. NVMe SSD Speed (`fund-03`):** RAM reads take nanoseconds (`~100 ns`), while local `NVMe SSD` reads take microseconds (`~20–100 µs`, roughly `500×` slower)—fast for fetching a small finalist batch, too slow for millions of random jumps.
> - **Plain-English Core:** Comparing a query against `100 million` vectors one by one takes seconds and melts servers, so vector indexes organize points into express highway maps or compact neighborhoods, compress coordinates to fit cheaply in RAM, and weave security filters directly into the search path.
> - **Running Example Product:** A **100M-Vector Multi-Tenant Enterprise Knowledge Base** (`100M` vectors × `1,536` dims, `150` peak QPS, `P99 < 40ms` search SLO, `HNSW M = 16` links, `64 GB` usable RAM per shard, `250 QPS` safe capacity per shard, `10%` default metadata filter selectivity, `top_k = 20`).

---

## Tier 1 · Fast Track: Vector Index Internals

### The Problem

You run a multi-tenant knowledge base with `100 million` document chunks, each stored as `1,536` decimal numbers (`614.4 GB` of raw coordinates).

Comparing a user's question against all `100 million` chunks one by one takes seconds of heavy math—missing your `40ms` limit immediately at `150` queries per second. Worse, keeping `614.4 GB` plus search helpers in RAM needs `10` expensive `64 GB` servers before backups, and adding a permission filter breaks simple shortcuts.

### Socratic Ladder: Discovering Vector Indexes & Filtering

**🤔 Question 1: Why score all 100 million points when `99.99%` are off-topic? How do you jump close in milliseconds?**
Build a layered transit map: start on a sparse expressway linking distant landmarks, drop onto regional links, and walk local streets where each chunk links to `16` neighbors. Greedily hopping closer reaches the right spot in `~100–150` checks instead of `100 million`.
→ Trading tiny borderline misses for **`1,000×` speed** using layered neighbor links beats brute-force scans.

**🤔 Question 2: What if a billion vectors won't fit in RAM, or you want to avoid storing huge link maps in memory?**
Group vectors into neighborhoods around central pins first, score only the pins, and check only the nearest few neighborhoods—or keep tiny compressed hints in RAM while storing the big neighbor map on fast local SSD disks.
→ **Neighborhood clustering** and **SSD-backed maps** trade a few extra milliseconds to slash RAM cost.

**🤔 Question 3: Even with a map, `100M` full decimals take `614.4 GB`. How can we shrink numbers in RAM without hurting accuracy?**
Round each decimal to a `1`-byte integer (`4×` smaller), pack coordinate slices into `1`-byte codebook IDs (`64×` smaller), or keep just each number's `+`/`-` sign bit (`32×` smaller). Shortlist `80` finalists in RAM fast, then read full-precision originals from SSD for just those `80` to re-rank accurately.
→ **Compressed RAM sketches plus SSD rescoring on finalists** cuts RAM `4×–32×` at `~98–99%` accuracy.

**🤔 Question 4: Add a filter matching `10%` of chunks (or `1%` for Legal). Why does filtering *after* picking `20` winners—or hiding `90%` *before* walking—break?**
Filtering *after* finding `20` global hits leaves only `2` results at `10%` access—and `0` at `1%`! Hiding `99%` of nodes *before* starting tears down map bridges, stranding search in dead ends. Instead, check an allowed-ID checklist **during** each hop (stepping across blocked nodes), or scan directly when matches drop to `~1%` or less.
→ **Filter-aware traversal** (with direct scans on tiny slices) stops empty results and broken paths.

**🤔 Question 5: Our `170.2 GB` compressed index spans `3` `64 GB` shards. Why does querying all `3` every time hurt `P99`—and how do we fix it?**
Waiting on all `3` shards makes every user wait on the slowest server (`tail amplification`). Route each tenant onto `1` shard whenever possible, add backup copies (`replicas`) for QPS and uptime, and move older archives to cold storage.
→ **Tenant routing, read replicas, and hot/cold tiers** protect `P99 < 40ms` latency and cost.

### Naming What You Just Invented

1. Skipping exhaustive scans for `98–99%` accuracy in milliseconds is **Approximate Nearest Neighbor (`ANN`)** search.
2. The layered proximity graph tuned by `M`, `efConstruction`, and `efSearch` is **HNSW (`Hierarchical Navigable Small World`)**.
3. Pin-based clustering is **IVF** / **IVF-PQ**, and the SSD-resident graph is **DiskANN**.
4. `1`-byte, codebook, and `1`-bit compression plus SSD verification is **Scalar (`INT8`), Product (`PQ`), and Binary Quantization (`BQ`) with Oversample-and-Rescore**.
5. Replacing **Post-Filter** starvation and **Pre-Filter** disconnection with **Roaring Bitmaps** inside **Filtered HNSW** (or exact `SIMD` flat scans) is **Selectivity-Based Filtered Search**, scaled via **Tenant Sharding**, **Replicas**, and **Hot/Cold Tiers**.

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Fast `98–99%` vector lookup | **ANN (Approximate Nearest Neighbor)** | Search algorithm trading tiny recall loss for sub-`40ms` speed across `100M+` vectors. |
| Layered expressway + street graph | **HNSW** | Multi-layer proximity graph where upper layers skip far and Layer `0` walks local neighbors. |
| Graph links, build width, query width | **`M`, `efConstruction`, `efSearch`** | `M` sets edges/RAM; `efConstruction` sets build quality; `efSearch` tunes recall live. |
| Regional pins + compressed codes | **IVF & IVF-PQ** | Clusters vectors into `nlist` centroids, scans `nprobe` cells, and packs sub-vectors into code IDs. |
| Neighbor graph stored on NVMe SSD | **DiskANN (`Vamana`)** | Keeps tiny `PQ` hints in RAM and reads contiguous `[vector + links]` blocks from `NVMe SSD`. |
| `4-byte` vs `2-byte` decimals | **`FP32` / `FP16`** | Full `32-bit` (`4 B`) or half-precision `16-bit` (`2 B`) floating-point numbers per dimension. |
| `1-byte` coordinate rounding | **Scalar Quantization (`INT8` / `SQ8`)** | Compresses each float to an `8-bit` integer (`4×` smaller than `FP32`) with tiny recall loss. |
| Sub-vector codebook IDs | **Product Quantization (`PQ`)** | Splits vectors into slices replaced by `1`-byte centroid IDs (`32–64×` smaller). |
| `1-bit` sign sketch | **Binary Quantization (`BQ`)** | Encodes each coordinate as `1` sign bit (`32×` smaller) scored with fast bitwise `XOR`. |
| Shortlist fast, verify exact | **Oversample-and-Rescore** | Fetches `4×K` quantized candidates from RAM, then re-ranks exact `FP16` vectors from SSD. |
| Check filter after vs. drop before | **Post-Filter vs. Pre-Filter** | Post-filter drops hits after `top_k`; naive pre-filter deletes graph bridges before hopping. |
| Permission check during hops | **Filtered HNSW & Roaring Bitmap** | Compact bit-set checked at every graph hop (bridging blocked nodes) to preserve connectivity. |
| Match fraction & direct scan | **Selectivity & `SIMD` Flat Scan** | Fraction of matching chunks; below `~1%`, vectorized CPU brute-force beats graph hops. |
| Splitting data vs. copying for QPS | **Sharding, Replicas & Hot/Cold Tiers** | Shards split RAM (`tenant_id` avoids scatter-gather); replicas add QPS/HA; cold tiers cut cost. |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** Instead of checking 100 million books one by one, ride an express train to the right shelf, check pocket-sized summaries first, and only pull full books you have permission to read.
- **One Paragraph (Explain to a Non-Backend Engineer):** Exact search stalls past ~100,000 vectors, so vector databases build navigation indexes like `HNSW` (a layered shortcut map in RAM) or `IVF-PQ` / `DiskANN` (clustered or SSD-backed indexes). To shrink memory bills `4×–32×`, engines keep compressed `INT8`, `PQ`, or `Binary` codes in RAM to shortlist finalists, then rescore them with exact `FP16` vectors from SSD. Security filters run inside the search path via bitmaps so restricted teams never get zero results, while tenant-routed shards, replicas, and hot/cold tiers hold `P99` under `40ms`.
- **Engineer Version:** Production `ANN` systems balance recall, latency, and RAM across memory-resident graphs (`HNSW` parameterized by `M`, `efConstruction`, `efSearch`), quantized clusters (`IVF-PQ`), and NVMe graphs (`DiskANN`). Pairing `INT8` (`SQ8`) or `Binary` (`BQ`) vectors in RAM with `4×` oversampled `FP16` SSD rescoring cuts RAM `3.7×–17.6×` at `~98–99%` recall. Filtering uses selectivity-aware planning (`Roaring Bitmap` checks inside Filtered HNSW at `10%`, exact `SIMD` flat scans below `1%`), deployed on `tenant_id`-routed shards, read replicas, and hot/cold tiers.

### 3-Point Recap

- **Pick the right index & quantization:** Use `HNSW` + `INT8` (or `Binary`) in RAM with `FP16` SSD rescoring for `<40ms` `P99`, or `IVF-PQ` / `DiskANN` when RAM budgets require disk storage.
- **Never trust naive post-filtering:** Post-filtering starves low-selectivity users, while naive pre-filtering breaks HNSW links—evaluate `Roaring Bitmaps` during traversal and flip to `SIMD` flat scan below `~1%`.
- **Separate shards from replicas:** Route queries by `tenant_id` across RAM-sized shards to avoid scatter-gather tail stalls, add read replicas for QPS/HA, and offload historical data to cold tiers.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

### Visual Blueprint

Follow one query in our **100M-Vector Multi-Tenant Enterprise Knowledge Base** (`top_k = 20`, `10%` selectivity):

1. **Step 1 (Incoming Query):** Receive the `1,536-d` query vector plus metadata filter (`tenant_id`, department, date).
2. **Step 2 (Tenant Shard Router):** Route single-tenant traffic to `1` shard (or scatter-gather across `3` shards for global queries).
3. **Step 3 (Roaring Bitmap Check):** Evaluate metadata predicates in `<0.5ms` to count matches and compute selectivity.
4. **Step 4 (Selectivity Planner):** Run exact `SIMD` flat scan if selectivity `<= 1%`, or **Filtered HNSW** (`INT8`/`BQ` in RAM) otherwise.
5. **Step 5 (Shortlist Finalists):** Collect `4 × top_k = 80` candidate IDs (`~4ms`).
6. **Step 6 (NVMe SSD Rescore):** Fetch `80` exact `FP16` vectors from local NVMe SSD and return the top `20` under `40ms` `P99`.

```mermaid
flowchart TD
    Q["1. Incoming Query\n1536-d Vector + Filter"] --> RT{"2. Tenant Shard Router\nHas tenant_id?"}
    RT -->|Yes - Pin to 1 Shard| BM["3. Roaring Bitmap Check\nCompute Selectivity"]
    RT -->|No - Global Scatter-Gather| FAN["Query All Shards\nMerge Top Results"] --> BM
    BM --> PLN{"4. Selectivity Planner\nSelectivity <= 1%?"}
    PLN -->|Yes - Tiny Slice| FLAT["Exact SIMD Flat Scan\nScore Matched IDs Only"]
    PLN -->|No - Medium or High| HNSW["Filtered HNSW in RAM\nINT8 or Binary + Bitmap"]
    FLAT & HNSW --> OVER["5. Shortlist Finalists\nTop 4xK = 80 IDs"]
    OVER --> SSD[("6. Local NVMe SSD\nRescore 80 Exact FP16 Vectors")]
    SSD --> OUT["Return Top-20 Chunks\nUnder 40ms P99"]
```

### 60-Second Rapid Fire

- **Q: Which HNSW knob boosts recall at runtime with `0` extra RAM and no index rebuild?**
  - **A:** **`efSearch`**—raising it widens the query-time candidate beam, trading a few extra milliseconds for higher recall.
- **Q: At `top_k = 20` and `10%` filter selectivity, why does post-filtering fail?**
  - **A:** `20 × 10% = 2.0` survivors on average (and `0.2` at `1%` selectivity), starving users of valid answers that exist in the corpus.
- **Q: When should you add read replicas instead of splitting vectors into more shards?**
  - **A:** When data already fits in shard RAM and `QPS` is the bottleneck—more shards worsen scatter-gather `P99`, while replicas multiply `QPS`.

---

## Tier 2 · Deep Dive: Vector Index Math & Filtering (Optional)

### The Numbers Behind Each Step

Every number below comes directly from our **100M-Vector Multi-Tenant Enterprise Knowledge Base** (`100M` vectors × `1,536` dims, `150` peak QPS, `P99 < 40ms` search SLO, `HNSW M = 16` links, `64 GB` usable RAM per shard, `250 QPS` safe capacity per shard, `10%` default metadata filter selectivity, `top_k = 20`).

1. **HNSW Graph & Memory Math (`M`, `efConstruction`, `efSearch`) — "Expressways & Local Streets":**
   - *Analogy:* `HNSW` (Hierarchical Navigable Small World) is like flying between major airport hubs (top sparse layers) before taking local roads where every house links to `2 × M = 32` neighbors (`Layer 0`), and `efSearch` is how many side streets you explore before picking the `20` closest houses.
   - **Where the analogy breaks:** Physical roads take years to widen, whereas `efSearch` widens your search beam per API request with zero rebuild—while changing `M` (`max links per node`) requires a full index rebuild and permanently adds RAM.
   - **Exact `100M` Memory Formula:**
     - Raw vector footprint: `vector_gb = (100,000,000 × 1,536 × bytes_per_dim) ÷ 1e9`.
       - `FP32` (`4.0 B/dim`, 32-bit float): **`614.4 GB`**.
       - `FP16` (`2.0 B/dim`, 16-bit float): **`307.2 GB`**.
       - `INT8` (`1.0 B/dim`, 8-bit integer): **`153.6 GB`**.
       - `Binary` (`0.125 B/dim`, 1 bit/dim): **`19.2 GB`**.
     - Graph link overhead (`M = 16`, Layer `0` holds up to `2M = 32` `4-byte` neighbor IDs = `M × 8 = 128 B/vec`, plus `1.3×` upper-layer & segment-compaction headroom):
       `graph_gb = (100,000,000 × 16 × 8 × 1.3) ÷ 1e9 = 16.64 GB` (`16.6 GB`).
     - Notice **`FP32` baseline totals `614.4 + 16.6 = 631.0 GB`** (`10` shards of `64 GB`), **`FP16` totals `323.8 GB`** (`6` shards), and **`INT8` totals `153.6 + 16.6 = 170.2 GB`** (`3` shards of `64 GB`!). (Raising `M` from `16` to `64` quadruples `graph_gb` to `66.6 GB`.)
     - **`efConstruction`** (build-time beam width, `128–400`) improves graph wiring and lifts the recall ceiling with **`0` extra RAM** and **`0` query latency penalty**, costing only slower index builds. **`efSearch`** (`64–256`, `>= top_k`) scales recall (`~82% → ~96%+`) live per query.

2. **Quantization & Oversample-and-Rescore — "Paint-Swatch Codebooks vs. Master Canvas":**
   - *Analogy:* Carry pocket paint swatches (`INT8`, `PQ` codebooks, or `1`-bit `Binary` sketches) in your hand to pick `80` promising paintings in `3ms`, then pull just those `80` master canvases from storage (`NVMe SSD`) to compare exact colors.
   - **Where the analogy breaks:** Under `Binary` quantization (`19.2 GB`), compressed vectors shrink `32×`, making the **uncompressed `HNSW` graph pointers (`16.6 GB`) consume `46%` of total index RAM (`35.8 GB`)**—so graph links nearly equal vector storage!
   - **Recall Impact & Rescoring:**
     - `FP16`: `0.0%` recall loss (`2×` smaller than `FP32`).
     - `INT8` (`SQ8`, scalar quantization mapping `[min, max]` to `[-127, 127]`): `~0.5–1.5%` raw drop; recovers to **`~99%` Recall@20** with `4×` oversampling (`top-80`) + `FP16` SSD rescoring (`80 × 3 KB ≈ 240 KB`, `<0.4ms` on local NVMe).
     - `Product Quantization` (`PQ`, splitting `1,536` dims into `m = 96` sub-vectors mapped to `256` centroids = `96 B/vec`, **`9.6 GB`** total): scored with zero multiplications via **Asymmetric Distance Computation (`ADC`)** lookup tables; loses `4–8%` recall alone unless paired with **anisotropic `ScaNN` weighting** and `FP16` rescoring.
     - `Binary` (`1 bit/dim`, `XOR + POPCNT` CPU instructions): loses `5–10%` alone, but on `1,536-d` vectors with `4×–8×` oversampling (`80–160` candidates) + `FP16` SSD rescoring, recovers **`~97.5–98.5%` recall**.

3. **IVF, IVF-PQ & DiskANN (`Vamana`) — "ZIP Codes & NVMe Filing Cabinets":**
   - *Analogy:* `IVF` (`Inverted File`) assigns every vector to the closest of `nlist` regional ZIP-code centers (`~10,000–32,000` centroids for `100M`, roughly `√N` to `4√N`), so queries only open `nprobe` (`32–128`) nearby folders instead of storing a giant graph. `DiskANN` (`Vamana` graph) keeps `64–96 B` `PQ` codes in RAM and packs each vector's full `FP16` coordinates plus neighbor IDs into one `4 KB` NVMe SSD block.
   - **Where the analogy breaks:** Opening `64` ZIP-code folders sequentially saturates CPU at `95%+` recall unless vectors are `PQ`-compressed (`IVF-PQ`), while `DiskANN` holds `~8–15ms` `P99` only by issuing `4–8` parallel async `io_uring` NVMe reads per hop (`~80 µs/hop`) on local NVMe—never over slow network block disks!
   - Prefer **`DiskANN` or `IVF-PQ`** over RAM-resident `HNSW` when corpus size (`100M–1B+`) exceeds RAM budgets and `P99` tolerates `10–20ms` instead of `3–5ms`.

4. **Filtered Metadata Search & Recall Collapse — "Security Guard at the Exit Door":**
   - *Analogy:* Running `top_k = 20` on `100M` chunks first and checking `department = 'Legal'` afterward is like admitting `20` random concertgoers and checking VIP passes at the exit—almost nobody inside has a pass.
   - **Where the analogy breaks:** Removing non-VIPs *before* entering an `HNSW` graph doesn't just clear the room—it deletes `90–99%` of the hallways (`edges`) connecting valid documents, trapping greedy search in disconnected islands.
   - **Selectivity Math on `top_k = 20`:**
     - At our default **`10%` selectivity**, naive **post-filtering** yields `20 × 0.10 = 2.0` survivors (`18` missing slots!). At `1%` selectivity, it collapses to `0.2` survivors (`0` results on most queries).
     - **Production Fix (Selectivity-Based Query Planner):** Evaluate metadata filters against compressed **Roaring Bitmaps** first (`<0.5ms`):
       - **Below `~0.5–1%` selectivity** (`<= 10,000` matching IDs per shard): skip `HNSW` completely and run an **Exact `SIMD` Flat Scan** over the matched IDs (`<1.5ms`, `100%` exact recall).
       - **Above `1%` (`10%` default):** run **Single-Stage Filtered HNSW** (checking the Roaring Bitmap at every hop, using `Qdrant`'s per-payload subgraph edges `m_payload` or `ACORN` 2-hop neighbor bridging across filtered-out nodes).

5. **Sharding, Replication & Hot/Cold Tiers — "Tenant Neighborhoods vs. All-Shard Broadcasts":**
   - *Analogy:* Splitting a `170.2 GB` `INT8` index across `3` `64 GB` shards is storing books across `3` buildings; adding `replicas` builds duplicate libraries to handle more simultaneous visitors (`QPS`) and survive crashes (`HA`).
   - **Where the analogy breaks:** Randomly scattering chunks across `3` shards forces every search to wait on `3/3` buildings (`1 − (1 − p)^3 = 3.0%` stall risk when each shard has a `1%` pause), whereas routing by `tenant_id` confines single-tenant queries to `1` shard (`zero` scatter-gather tax).
   - **Binding Constraint Math (`INT8` Default vs. High-QPS `Binary`):**
     - At `INT8` (`170.2 GB`), `shards_ram = ceil(170.2 / 64.0) = 3` shards. At `150` peak QPS (`250 QPS/shard` cap with `1.3×` headroom), `shards_qps = ceil((150 / 250) × 1.3) = 1`. **`Shard RAM Capacity` is binding (`3` shards)**—plus add `RF = 2` replicas (`6` pods total) for high availability.
     - Switch to `Binary` (`35.8 GB` → `1` RAM shard) and surge traffic to `800` peak QPS (`shards_qps = ceil((800 / 250) × 1.3) = 5`): **`Shard QPS Throughput` flips to binding (`5 > 1`)**, meaning you scale **read replicas** rather than splitting shards further.
     - **Hot/Cold Tiering:** Keep the last `90` days of active slides/tickets (`~20%` of data) in `INT8` `HNSW` RAM (`~4ms` `P99`), and offload older multi-year archives (`~80%`) to `DiskANN` NVMe or object-storage cold shards (`15–35ms` `P99`, `4–8×` cheaper).

### Live Calculator

```calculator
id: session-05-vector-index
```

### Trade-Off Table

#### Index & Quantization Trade-Offs (`100M × 1,536-d`, `M=16` Reference)

| Index / Quantization Option | RAM Needed (`100M`) | Search `P99` & Recall | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **`HNSW` (`FP32`)** | `631.0 GB` (`10` shards) | `3–6ms` · `~99.5%` | **Never at `100M+` scale**—only small prototypes `<1M`. | Paying `4×` extra vector RAM bills for decimal precision LLMs cannot distinguish. |
| **`HNSW` (`INT8`) + `FP16` SSD** | `170.2 GB` (`3` shards) | `4–8ms` · `~99%` | **Default Winner for `10M–200M` enterprise RAG** needing `<40ms` `P99`. | Forgetting `30%` compaction RAM buffer causes `OOMKilled` during segment merges. |
| **`HNSW` (`Binary`) + `FP16` SSD** | `35.8 GB` (`1` shard) | `4–10ms` · `~98%` | **Winner for high-dim (`1536–3072d`) cost-sensitive RAM clusters.** | Graph links (`16.6 GB`) consume `46%` of index RAM; recall drops on `<512d` embeddings. |
| **`IVF-PQ` (`96 B/vec` + `ADC`)** | `~12–20 GB` | `8–20ms` · `~92–96%` | **Winner for ultra-tight RAM (`<24 GB`)** or GPU batch scoring. | Needs `k-means` training on representative data; distribution drift degrades codebooks. |
| **`DiskANN` (`Vamana` on NVMe)** | `~16–30 GB` (`PQ` in RAM) | `8–20ms` · `~96–98%` | **Winner for `100M–1B+` cold/warm corpora** on local NVMe SSDs. | Deploying on network block storage (`EBS gp3` vs local NVMe) spikes `P99` past `100ms`. |

#### Vendor-Neutral Engine Map (`ChromaDB` → Managed & Distributed Engines)

| Engine | Core Architecture | Sweet-Spot Scale | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **`ChromaDB`** | Embedded/client-server `hnswlib` + `SQLite`/segment store | `< 1M–2M` vectors | **Winner for rapid local prototypes & small single-team RAG** (zero ops). | `SQLite` metadata write locks, no distributed sharding, and slow complex `ACL` filtering at `>5M`. |
| **`pgvector` / `pgvectorscale`** | `HNSW` (`halfvec`/`BQ`) & `StreamingDiskANN` inside Postgres | `< 5M–20M` vectors | **Winner when you already run Postgres** and need ACID relational RBAC joins. | Index builds and `VACUUM` compete with OLTP CPU/RAM past `20M–50M` high-dim vectors. |
| **`Qdrant`** | Purpose-built Rust `Filterable HNSW` (`m_payload`), `SQ8`/`BQ`/`PQ` + `mmap` | `5M–500M+` vectors | **Winner for multi-tenant filtered RAG** with custom `tenant_id` shard keys and hybrid search. | Must reserve `~30%` free RAM/disk headroom so background segment merges do not OOM. |
| **`Milvus`** | Disaggregated compute/storage (`Knowhere` `HNSW`, `IVF-PQ`, `DiskANN`) | `100M–10B+` vectors | **Winner for massive scale & write-heavy workloads** separating index-builder pods from query pods. | Heavy multi-component footprint (`etcd`, message queue, object store) for small teams `<10M`. |
| **`Pinecone`** | Fully managed serverless (`blob + NVMe` cache) & pod namespaces | `1M–1B+` managed | **Winner when a lean team wants zero-ops serverless** isolated by tenant `namespace`. | Cold tenant namespaces on serverless object storage suffer `150–400ms` first-query cache warmups. |
| **`Vespa`** | Distributed C++ `HNSW` + native `BM25` + phased ML/tensor ranking | `50M–10B+` hybrid | **Winner for search-heavy products** running custom ranking expressions inside the engine. | Steeper XML/schema learning curve and JVM/C++ cluster sizing than pure vector APIs. |
| **`Elasticsearch`** | Lucene `HNSW` (`int8`/`bbq`) + mature `BM25` inverted index | `5M–200M` hybrid | **Winner when enterprises already operate Elastic** and want `1` engine for logs, lexical, and dense search. | `JVM` heap + off-heap Lucene `mmap` balance must be tuned so GC pauses do not spike `HNSW` `P99`. |
| **`Vertex Vector Search`** | Managed Google `ScaNN` (anisotropic tree + `PQ`) inside GCP VPC | `10M–1B+` managed | **Winner on GCP (`Vertex AI` / `GKE`)** needing managed `ScaNN` SLAs and private VPC peering. | Streaming index updates cost more than batch rebuilds; minimum node floor hurts tiny `<500K` apps. |

### Production Failure Stories

#### Failure 1: Post-Filter Recall Collapse & Compaction OOM on Nightly Sync
In our **100M-Vector Multi-Tenant Enterprise Knowledge Base**, a client filters queries in Python *after* requesting `top_k = 20` from `HNSW`. At the default `10%` selectivity, users receive only `~2` chunks instead of `20`; for Legal users restricted to `0.5%` (`500K` chunks), `20 × 0.005 = 0.1` yields **`0` results** on most searches. Meanwhile, a nightly sync deletes `12M` stale chunks; because `HNSW` marks deletes as **soft tombstones** (keeping dead vectors in RAM so graph bridges stay intact) and then builds a clean segment *alongside* the old one during compaction, RAM spikes temporarily and Kubernetes `OOMKills` the `64 GB` shards.

- **Detection:** Alert on `empty_filtered_results_rate > 2%`, `post_filter_drop_ratio`, `tombstone_ratio > 15%`, and `major_page_faults_per_sec` / container RSS climbing past `85%`.
- **Fixes:**
  1. Push metadata filters inside the vector DB via **Roaring Bitmaps** (`Filtered HNSW` at `10%`, flipping automatically to **Exact `SIMD` Flat Scan** below `~1%` selectivity).
  2. Budget `30%` unallocated compaction RAM headroom, cap background optimizer threads (`<= 25%` vCPU), and expire time-based documents by dropping monthly partitions in `O(1)` instead of millions of point deletes.

#### Failure 2: Random `chunk_id` Scatter-Gather Blows `P99 < 40ms` SLO
To spread `323.8 GB` (`FP16`) across `6` `64 GB` shards (or `170.2 GB` `INT8` across `3` shards), an engineer hashes by `chunk_id` instead of `tenant_id`. Every query now fans out to all `6` shards and waits for `6/6` replies. During morning peak (`150 QPS`), each shard hits `150 QPS` (multiplying cluster CPU `6×`), and if any single shard hits a `1%` `80ms` NVMe flush or GC pause, `1 − 0.99^6 = 5.9%` of *all* global queries stall past `80ms`—shattering the **`P99 < 40ms` SLO**.

- **Detection:** Compare `coordinator_p99_latency_ms` (`85ms`) against `single_shard_p50_latency_ms` (`4ms`) and `shard_fanout_count` per query (`6` instead of `1`).
- **Fixes:**
  1. Route shards by **`tenant_id`** (packing small tenants onto shared shards and isolating giant "whale" tenants) so single-tenant queries hit **`1` shard**.
  2. For cross-tenant global queries that must fan out, send **hedged read requests** to replica pods whenever a shard exceeds `P95` (`~10ms`).

### Complete Runnable Code (Python)

This standalone capacity and filter-plan estimator matches the **Live Calculator** above `1:1`—computing `vector_gb`, `graph_gb`, `shards_ram` vs. `shards_qps`, the binding limit, and post-filter survival collapse:

```python
import math
from dataclasses import dataclass

@dataclass
class VectorIndexConfig:
    total_vectors: int = 100_000_000
    dims: int = 1536
    bytes_per_dim: float = 1.0  # 4.0=FP32, 2.0=FP16, 1.0=INT8, 0.125=Binary
    hnsw_m: int = 16
    shard_ram_gb: float = 64.0
    peak_qps: float = 150.0
    shard_qps_cap: float = 250.0
    filter_selectivity_pct: float = 10.0
    top_k: int = 20

def size_vector_cluster(cfg: VectorIndexConfig) -> dict:
    # Quantized vectors + HNSW bidirectional edges (M*8B) with 1.3x compaction headroom
    vector_gb = (cfg.total_vectors * cfg.dims * cfg.bytes_per_dim) / 1e9
    graph_gb = (cfg.total_vectors * cfg.hnsw_m * 8 * 1.3) / 1e9
    total_index_gb = vector_gb + graph_gb

    # Competing limits: memory capacity shards vs QPS throughput shards (1.3x burst buffer)
    shards_ram = math.ceil(total_index_gb / cfg.shard_ram_gb)
    shards_qps = math.ceil((cfg.peak_qps / cfg.shard_qps_cap) * 1.3)
    shards_needed = max(shards_ram, shards_qps)
    binding = "Shard RAM Capacity" if shards_ram >= shards_qps else "Shard QPS Throughput"

    # Naive post-filtering drops (100 - selectivity)% of hits -> switch plan by selectivity
    post_filter_survivors = round(cfg.top_k * (cfg.filter_selectivity_pct / 100.0), 1)
    plan = "Exact SIMD Flat Scan" if cfg.filter_selectivity_pct <= 1.0 else "Filtered HNSW + Oversample"
    return {
        "vector_gb": round(vector_gb, 1), "graph_gb": round(graph_gb, 1),
        "total_index_gb": round(total_index_gb, 1), "shards_ram": shards_ram,
        "shards_qps": shards_qps, "shards_needed": shards_needed,
        "binding_limit": binding, "post_filter_survivors": post_filter_survivors,
        "filter_plan": plan,
    }

if __name__ == "__main__":
    print("INT8 Default:", size_vector_cluster(VectorIndexConfig()))
    print("FP32 Baseline:", size_vector_cluster(VectorIndexConfig(bytes_per_dim=4.0)))
    print("Binary High-QPS:", size_vector_cluster(VectorIndexConfig(bytes_per_dim=0.125, peak_qps=800.0, filter_selectivity_pct=0.5)))
```

---

## Tier 3 · Interview Mode: Vector Index Internals (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Almost every senior RAG design loop asks how your prototype handles `100M+` vectors: *"How much RAM does it take, which `HNSW` parameter rescues recall when RAM is full, why do metadata filters return zero results, and when do you leave `ChromaDB` or `pgvector`?"* Hand-waving *"we just put it in a managed vector DB"* fails immediately.
> - **The 10-Second Mental Model:** **"Size `HNSW` RAM as `vectors + M*8*1.3` graph overhead; cut RAM `3.7×` via `INT8` in memory plus `FP16` SSD rescoring (`DiskANN` if RAM is still too tight); tune `efSearch` live without rebuilding; enforce filters *during* graph hops (`SIMD` flat scan below `1%`); and shard by `tenant_id` while scaling `QPS` via replicas."**

### Real-World Project Tie-Ins

1. **Deloitte Internal Asset Discovery Chatbot (`ChromaDB`, `LangGraph`, `Vision LLMs` → `100×` Migration to Sharded `Qdrant` / `Vertex Vector Search`):**
   - **Initial Production Architecture (`ChromaDB`):** Converting presentation slides into images, generating structured LLM slide descriptions, and indexing them with rich metadata inside single-node **ChromaDB** (`hnswlib` + `SQLite`) delivered fast semantic + metadata retrieval with zero distributed ops overhead.
   - **Where Single-Node `ChromaDB` Breaks (`~1M–2M` Vectors):** Concurrent ingestion pipelines contend on `SQLite` metadata write locks, unquantized `FP32` `hnswlib` has no native multi-node sharding or high-availability replicas, and strict multi-tenant `ACL` filtering degrades under low selectivity.
   - **Defending the `100×` Migration (`100M × 1,536-d` Enterprise Knowledge Base):** Staying on `FP32` `HNSW` demands `631.0 GB` (`10` shards of `64 GB` before replicas). Migrating to **sharded `Qdrant`** (or managed **`Vertex Vector Search` `ScaNN`** inside GCP VPC) with **`INT8` scalar quantization (`170.2 GB` across `3` `64 GB` shards)**, **`FP16` NVMe SSD rescoring**, **`tenant_id` shard routing**, and **Roaring Bitmap filtered traversal** slashes cluster RAM `3.7×` while holding `P99 < 40ms` at `150+` peak QPS.

### Q1: "Size the shard count and memory for 100M × 1,536-d vectors on 64 GB shards at 150 peak QPS, and explain how you slash the RAM bill."

- **What the interviewer is testing:** Exact vector + `HNSW` graph memory math, quantization with full-precision rescoring, and distinguishing RAM capacity (`shards`) from throughput (`replicas`).
- **How to answer simply:**
  > "First, raw `FP32` vectors are `100M × 1,536 × 4 bytes = 614.4 GB`, plus `HNSW` `M=16` graph links with `30%` compaction headroom (`100M × 16 × 8 × 1.3 = 16.6 GB`), totaling `631.0 GB`—requiring `10` shards of `64 GB` before high availability. To slash that bill without losing accuracy, I store `INT8` scalar-quantized vectors in RAM (`153.6 GB + 16.6 GB = 170.2 GB`, just `3` shards!) and keep exact `FP16` vectors on local `NVMe SSD`. At query time, `HNSW` shortlists `4×` candidates (`top-80`) in RAM and rescores exact `FP16` from `NVMe` in under a millisecond—preserving `~99%` recall. Since `150` QPS sits below one shard's `250 QPS` safe cap, `Shard RAM Capacity` (`3` shards) is binding, and I add `2` replicas per shard solely for high availability."
- **Likely Follow-Up Probe:** *What if finance demands cutting RAM even below `36 GB` and accepts `P99` around `15–20ms`?*
  - **Answer:** Switch from RAM-resident `HNSW` to **`DiskANN` (`Vamana` on local NVMe SSD)** or **`IVF-PQ`**, keeping only `64–96 B` `PQ` codes in RAM (`~10–25 GB` total) and reading `[FP16 vector + neighbor list]` blocks via parallel `io_uring` SSD reads in `8–15ms`.

### Q2: "Recall@10 dropped in production while shard RAM sits at 88%. What do you change across `M`, `efConstruction`, and `efSearch`—and why did a huge delete spike memory?"

- **What the interviewer is testing:** Knowing build-time vs. query-time `HNSW` knobs and operational understanding of soft tombstones and dual-segment compaction.
- **How to answer simply:**
  > "`M` sets max links per node at build time and adds graph RAM (`16.6 GB` at `M=16`, `66.6 GB` at `M=64`), requiring a full rebuild; `efConstruction` sets insertion search width at build time with zero RAM penalty; and `efSearch` is the query-time beam width. Because RAM is already at `88%`, changing `M` would OOM the shard. Right now, I immediately raise `efSearch` at runtime—trading a few spare milliseconds within our `40ms` budget to boost recall with zero extra RAM and zero downtime."
- **Likely Follow-Up Probe:** *Why did deleting `12M` obsolete vectors make memory usage jump instead of drop?*
  - **Answer:** `HNSW` cannot splice out nodes in place without severing graph paths, so deletes only flip soft **tombstone** bits while keeping the same RAM until background compaction triggers. Compaction then builds a brand-new segment alongside the old one, causing a transient memory spike—which is why we reserve `30%` compaction headroom and drop expired time-based partitions in `O(1)`.

### Q3: "Why does `department = 'Legal'` (`10%` or `0.5%` selectivity) break standard HNSW, and when do you outgrow `ChromaDB` or `pgvector`?"

- **What the interviewer is testing:** Post-filter starvation vs. pre-filter graph disconnection, selectivity-based query planning, and practical vendor judgment across vector databases.
- **How to answer simply:**
  > "Post-filtering `top_k = 20` at `10%` selectivity leaves just `2` results—and at `0.5%` leaves zero—even when half a million Legal chunks exist. Naive pre-filtering deletes `90–99.5%` of nodes before traversing `HNSW`, tearing down graph bridges so greedy search strands. Modern engines check a `Roaring Bitmap` inside graph traversal (`Filtered HNSW`) at `10%` selectivity, and automatically flip to an exact `SIMD` flat scan over matched IDs below `~1%` selectivity for `100%` recall in `~1.5ms`."
- **Likely Follow-Up Probe:** *When do you stay on `pgvector` or `ChromaDB` vs. migrating to `Qdrant`, `Milvus`, `Vespa`, `Elasticsearch`, `Pinecone`, or `Vertex Vector Search`?*
  - **Answer:** Stay on **`ChromaDB`** for `<1M` prototypes or **`pgvector`** up to `~10–20M` vectors when ACID Postgres joins beat running a second database. Above `20M–100M+`, move to **`Qdrant`** for rich multi-tenant filtered search, **`Milvus`** or **`Vespa`** for multi-billion disaggregated/custom-ranked search, **`Elasticsearch`** if consolidating with existing `BM25` stacks, or managed **`Pinecone` / `Vertex Vector Search` (`ScaNN`)** when minimizing ops overhead on GCP.
