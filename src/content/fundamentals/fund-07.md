# Back-of-the-Envelope Estimation Toolkit

> - **Prerequisites:**
>   - **Throughput vs. Latency:** Throughput is *how many* tasks finish per second (cars through a toll booth); latency is *how long* one task waits (one car crossing).
>   - **Tokens:** Language models read and write text in small word-pieces called `tokens` (`1 token ≈ 4 English characters ≈ 0.75 words`).
>   - **Peak vs. Average:** Real user traffic bunches up during work hours, so the busiest hour is typically `2–5×` higher than the 24-hour average.
> - **Plain-English Core:** Back-of-the-envelope estimation uses quick, rounded multiplication to find out roughly how many machines, how much memory, and how much money a system needs before you start drawing boxes.
> - **Running Example Product:** An **internal AI support assistant for a 50,000-employee bank** (`17,000` daily users, `6` questions/day, `4` LLM calls/question, `3,000` input tokens + `250` output tokens per call, `3×` peak factor, `1.3×` headroom, `60%` ticket resolution rate, and `10M` policy chunks at `1,536` dimensions).

---

## Tier 1 · Fast Track: Back-of-the-Envelope Estimation

### The Problem

An interviewer says: *"Design an internal AI support assistant for a 50,000-employee bank."* You start sketching a load balancer, API servers, a vector search database, and GPU workers.

Five minutes later, the interviewer asks: *"How many GPUs do we need? How much RAM does the search index take? What does this cost per resolved ticket?"* Without quick sizing math, your diagram is pure decoration—it might belong on one server or fifty, and could silently run out of memory on launch morning.

### Socratic Ladder: Discovering Estimation

**🤔 Question 1: We haven't built the app yet, so we don't know exact traffic. How do we estimate requests per second in 15 seconds?**
Start with reasonable assumptions out loud: of `50,000` employees, about a third (`17,000`) use the assistant daily, asking `6` questions each—around `100,000` questions per day. Since a day has `86,400` seconds (round to `~100,000` for mental math), `100,000 ÷ 100,000 ≈ 1` user question per second on average.
→ Turn **users × daily actions ÷ `86,400`** into **average QPS**.

**🤔 Question 2: One question per second sounds tiny—can one small machine handle it?**
Two multipliers hide here. First, bank staff work daytime hours, making the busiest hour `3×` higher than the 24-hour average. Second, each user question triggers `4` behind-the-scenes AI calls (safety check, intent router, answer writer, summarizer). So peak load is `~1.2 × 3 × 4 ≈ 14` AI calls per second—more than `10×` the naive number!
→ Always multiply by **peak factor** and **fan-out** before sizing anything.

**🤔 Question 3: Fourteen AI calls per second—how many GPUs do we need?**
Don't count "requests"; count **real units of work**. Each call writes `250` word-pieces (`tokens`), so `14 × 250 = 3,500` output tokens/sec. If one GPU produces `1,500` output tokens/sec while staying fast for readers, you need `3,500 ÷ 1,500 ≈ 2.4` GPUs, plus `30%` spare room (`× 1.3`) so rolling updates or a broken chip don't cause an outage—`4 GPUs`.
→ Size compute in **tokens/sec ÷ safe per-GPU speed × headroom**.

**🤔 Question 4: What could still crash the system even when GPUs have spare compute speed?**
**Memory.** Every live conversation keeps its working notes in fast GPU memory (`~128 KB` per token on an `8B` model), and your search index keeps `10M` document vectors in server RAM (`vectors × dimensions × bytes × 1.5` for search links). Shrinking each number from `4` bytes to `1` byte cuts vector RAM `4×` (from `~92 GB` to `~23 GB`). Always calculate *both* speed and memory, then size for whichever runs out first.
→ Check **what hits its ceiling first**—speed or memory—for every component.

**🤔 Question 5: How do you know you didn't drop a zero and get a 100× wrong answer?**
Compare your result against everyday hardware benchmarks: one Redis node handles `~100,000` simple reads/sec; one GPU produces roughly `1,000–2,000` interactive tokens/sec. If your math says you need 50 Redis nodes for 14 QPS, you dropped a zero.
→ **Sanity-check against known hardware anchors** and state assumptions aloud.

### Naming What You Just Invented

1. Converting daily users into peak load is **Top-Down QPS Estimation** (with **Peak Factor** and **Fan-Out Amplification**).
2. Translating requests into tokens/sec or gigabytes is **Native-Unit Capacity Planning**.
3. Checking compute vs. memory and picking the stricter limit is finding the **Binding Constraint** (`N+1` / `1.3×` **Headroom**).
4. Calculating `vectors × dimensions × bytes × 1.5` is **HNSW Vector RAM Sizing**.
5. Checking against Redis/GPU benchmarks is **Order-of-Magnitude Sanity Checking**.

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** Before cooking for a school event, multiply the guests by how many slices each eats, check both oven speed and fridge space, and buy a little extra in case people show up all at once.
- **One Paragraph (Explain to a Non-Backend Engineer):** Estimation turns vague product guesses into hardware counts before you write code. You multiply daily users by actions, adjust for rush-hour peaks and hidden sub-calls, convert into tokens/sec or memory bytes, check whether processing speed or memory fills up first, add `30%` safety margin, and divide total spend by resolved tickets to prove business value.
- **Engineer Version:** Back-of-the-envelope estimation derives `avg_QPS = DAU × actions / 86,400`, scales by peak multiplier and per-turn fan-out, computes both **SLO-constrained decode throughput GPUs** (`peak_LLM_QPS × out_tokens / tok_per_sec`) and **Little's-Law KV-cache memory GPUs** (`peak_LLM_QPS × stream_s × ctx_tokens × kv_bytes / gpu_kv_ram`) plus `N × D × bytes × 1.5` vector RAM, provisions `ceil(max(constraints) × 1.3)`, and evaluates unit ROI via **cost per resolved task**.

### 3-Point Recap

- **Never size on average HTTP requests:** Multiply `DAU × actions / 86,400` by both **peak factor (`~3×`)** and **agent fan-out (`~4×`)**.
- **Take the max of speed and memory:** Size GPUs for both decode `tokens/sec` and `Little's Law` concurrent KV-cache HBM—the tighter limit wins.
- **Measure cost per resolved outcome:** Multiply token spend across all turns and divide by `resolution_rate` to compare AI ROI against human support costs.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

### Visual Blueprint

Trace the 6-step sizing pipeline for the 50,000-employee bank assistant:

1. **Step 1 (State Assumptions):** `17,000` DAU, `6` turns/day, `3×` peak, `4` LLM calls/turn, `3,000` input + `250` output tokens.
2. **Step 2 (Peak Component QPS):** `17,000 × 6 ÷ 86,400 ≈ 1.18 avg QPS` → `× 3 × 4 ≈ 14.2 peak LLM QPS`.
3. **Step 3 (Compute Constraint):** `14.2 × 250 = 3,542 out tok/s ÷ 1,500 tok/s per GPU = 2.36 GPUs`.
4. **Step 4 (Memory Constraint):** Little's Law concurrency (`14.2 × 6.75s ≈ 96` streams) × `3,250 tok × 128 KB ≈ 39.8 GB KV ÷ 40 GB = 0.99 GPUs`; vector RAM = `10M × 1,536 × 1B × 1.5 ≈ 23 GB`.
5. **Step 5 (Binding Limit + Headroom):** `max(2.36, 0.99) × 1.3 = 3.07 → 4 GPUs` (**Decode Compute** wins here!).
6. **Step 6 (Unit Economics & Sanity Check):** Compute API cost per 1k turns (`$25.00`) and per resolved ticket (`$0.042` at `60%` resolution), then check against known hardware anchors.

```mermaid
flowchart TD
    A["1. Bank Assistant Assumptions\n17k DAU, 6 turns, 3x peak, 4 calls"] --> B["2. Peak LLM Load\n1.18 avg QPS to 14.2 LLM QPS"]
    B --> C["3. Decode Compute Limit\n14.2 x 250 / 1500 = 2.36 GPUs"]
    B --> D["4. KV-Cache Memory Limit\n96 streams x 3.25k x 128KB = 0.99 GPUs"]
    C --> E{"5. Max Constraint\nWhich Limit Is Binding?"}
    D --> E
    E -->|Max x 1.3 Headroom| F["Provision 4 GPUs\n+ 23 GB INT8 Vector RAM"]
    F --> G["6. Cost & Sanity Check\n$25 per 1k turns · $0.042 per resolved"]
```

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Users × actions per second | **Average & Peak `QPS`** | Daily queries divided by `86,400`, multiplied by rush-hour factor (`~3×`). |
| Extra hidden AI sub-calls | **Fan-Out Amplification** | Multiplier when one user turn runs router, guardrail, RAG, and synthesis calls. |
| Active streams alive at once | **Little's Law Concurrency** | `concurrent_streams = peak_QPS × stream_duration_seconds`. |
| Working notes in GPU memory | **KV Cache** | Per-token attention keys and values held in GPU HBM for every active stream. |
| Search index RAM formula | **`N × D × bytes × 1.5`** | Vectors × dimensions × bytes per number × `1.5` HNSW graph link overhead. |
| Whichever limit fills first | **Binding Constraint** | The stricter of compute speed vs. memory capacity that sets your fleet size. |
| `30%` extra safety capacity | **Headroom (`1.3×`)** | Buffer covering rolling deploys, sudden traffic spikes, and single-node failures. |
| Real business ROI metric | **Cost per Resolved Task** | `(LLM calls × tokens × price) ÷ resolution_rate` per completed ticket. |

### 60-Second Rapid Fire

- **Q: Roughly how many `QPS` is 1 million requests per day?**
  - **A:** `~12 QPS` average (`10^6 ÷ 86,400`), or `~35 QPS` at a `3×` peak.
- **Q: How much RAM does a `50M × 1,536` HNSW vector index take in `FP32` vs. `INT8`?**
  - **A:** `FP32` (`4 bytes`) ≈ `461 GB`; `INT8` (`1 byte`) cuts it `4×` to `~115 GB`.
- **Q: Why must you estimate GPUs with both compute throughput and KV memory?**
  - **A:** Short prompts are compute-bound, while long RAG prompts fill GPU HBM with KV cache first and stall from memory preemption.

---

## Tier 2 · Deep Dive: Estimation Mechanics & Math (Optional)

### The Numbers Behind Each Step

Every number below scales directly on our **50,000-employee bank internal AI support assistant** (`17,000` DAU, `6` turns/day, `4` LLM calls/turn, `3,000` input tokens + `250` output tokens, `3×` peak, `1.3×` headroom, `60%` resolution).

1. **Latency Anchors — "The Commute Map":**
   - *Analogy:* Reading RAM (`100 ns`) is grabbing a pen off your desk, an SSD read (`50 µs`) is walking down the hall, a cross-region network call (`100 ms`) is flying across the country, and waiting on a full 250-token LLM reply (`6.75 s`) is waiting weeks for a letter.
   - **Where the analogy breaks:** Unlike physical travel time, an LLM wait time scales steeply with output length (`TPOT × output_tokens`) and can be hidden perceptually by streaming tokens as soon as `TTFT` (`~0.5s`) finishes.
   - Reference anchors: Redis `GET` `~0.5ms`; Postgres indexed lookup `~2–5ms`; HNSW search (`10M` vectors) `~5–15ms`; LLM `TTFT` `~300–800ms`; LLM decode `~25–45ms/token` (`22–40 tok/s`). In our bank assistant, the 4 LLM steps represent `>95%` of total latency.

2. **Throughput vs. KV-Cache Memory — "Stove Speed vs. Counter Space":**
   - *Analogy:* A restaurant kitchen has two limits—how fast chefs cook dishes (**decode compute**, `tokens/sec`) and how many half-finished plates fit on the counter (**KV-cache memory**, `GB`).
   - **Where the analogy breaks:** If a kitchen counter fills up, new orders simply wait in line; in vLLM GPU serving, a full KV counter forces the engine to **evict and recompute** running conversations from scratch, destroying latency for everyone.
   - **Compute Constraint:** `avg_QPS = 17,000 × 6 ÷ 86,400 = 1.18 QPS`. `peak_LLM_QPS = 1.18 × 3 × 4 = 14.17 calls/sec`. At `250` output tokens/call and `1,500 tok/s` per GPU (measured *at* the `25ms TPOT` SLO, never offline max batch!), `gpus_compute = (14.17 × 250) ÷ 1,500 = 2.36 GPUs`.
   - **Memory Constraint (`Little's Law`):** Each stream lasts `stream_s = 0.5s TTFT + 250 × 0.025s = 6.75s`. Concurrent streams = `14.17 × 6.75 = 95.6 streams`. With `128 KB/token` KV cache (`8B FP16 GQA` anchor) and `3,250` total tokens, `kv_gb = 95.6 × 3,250 × 128 KB = 39.8 GB`. With `40 GB` free KV HBM per GPU, `gpus_memory = 39.8 ÷ 40 = 0.99 GPUs`.
   - **Binding Limit:** `max(2.36, 0.99) = 2.36` (**Decode Compute**) × `1.3` headroom = `3.07 → 4 GPUs`. Flip the inputs in the calculator to `16,000` input tokens on a `70B FP16` model (`320 KB/tok` KV) and **KV-Cache Memory** jumps to `~12.2 GPUs` (`16` GPUs with headroom)!

3. **Vector RAM & Unit Economics — "The Card Catalog & Taxi Meter":**
   - *Analogy:* A library keeps a compact card catalog (`HNSW` vector index) in RAM for instant lookup (`10M` policy chunks × `1,536` dims × `1 byte INT8` × `1.5 = 23 GB`), while full PDFs rest cheaply on object storage.
   - **Where the analogy breaks:** Unlike paper index cards that only drop out when pulled, `INT8` compression slightly rounds coordinates (`~1%` recall dip), which you recover cheaply by rescoring the top-50 matches against `FP32` or a cross-encoder.
   - **API Unit Economics** *(using illustrative `$1.25/1M` input and `$10.00/1M` output rates)*:
     - Per call: `(3,000 × $1.25 + 250 × $10.00) ÷ 10^6 = $0.00375 + $0.0025 = $0.00625`.
     - Per 1k user turns (`4` calls/turn): `$0.00625 × 4 × 1,000 = $25.00` (check exact live values in calculator—note `resolution_rate = 60%` puts **cost per resolved ticket** at `$0.025 ÷ 0.60 ≈ $0.042`).

### Live Calculator

```calculator
id: fund-07-llm-gpu
```

### Trade-Off Table

| Estimation Technique | What It Computes | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- |
| **Top-Down QPS** *(DAU → QPS)* | Average & peak load from user behavior | **Winner for greenfield interviews:** states clear assumptions in `<60s`. | Forgetting **peak factor (`3×`)** and **agent fan-out (`4×`)** underestimates `12×`. |
| **Decode-Throughput GPU Sizing** | `peak_LLM_QPS × out_tokens ÷ tok/s` | Short-prompt workloads (`<3K` tokens) with smaller models. | Using vendor max-batch `8,000 tok/s` instead of SLO-constrained `1,500 tok/s`. |
| **KV-Cache Memory GPU Sizing** | `concurrent_streams × ctx × KV_bytes` | Long RAG contexts (`8K–64K`), large models (`70B+`), high concurrency. | Sizing on average context length; one `30K` contract prompt holds `3.8–9.6 GB` alone. |
| **INT8 Scalar Quantization** | Cuts `N × D × 4 × 1.5` RAM by `4×` | **Winner for `10M–100M` vectors** fitting in 1–2 memory-optimized nodes. | Skipping top-50 rescoring drops precision on strict legal/numeric retrieval. |
| **Cost per Resolved Task** | `(turns × calls × $/call) ÷ resolution_rate` | **Winner for CFO / executive ROI defense** vs. human support cost. | Reporting raw `$/call` hides multi-turn retries and failed tickets escalated to humans. |

### Production Failure Stories

#### Failure 1: Sized for Compute, Collapsed on KV-Cache Memory
The bank support team sizes its self-hosted vLLM cluster using only the compute throughput formula (`4 GPUs` for `3,542 tok/s` at `3K` tokens). On month-end, Compliance enables a *"Review Full Policy Bundle"* flow sending `16,000-token` prompts on a `70B` model (`320 KB/token` KV). At `96` concurrent streams, KV demand surges past `490 GB` while total spare HBM is only `160 GB`. Compute cores sit at `35%` utilization while vLLM constantly preempts and recomputes prompts, pushing `TTFT` from `0.5s` to `22s`.

- **Detection:** Monitor `vllm:gpu_cache_usage_perc` pinned near `100%`, climbing `vllm:num_preemptions_total`, and rising `P99 TTFT` paired with falling tokens/sec per GPU.
- **Fixes:**
  1. Always size `max(gpus_compute, gpus_memory)` using **P95 context length**, never mean prompt length.
  2. Quantize weights and KV cache (`FP8` halves KV bytes), enforce per-route `max_model_len`, and isolate long-context batch jobs onto a separate GPU pool.

#### Failure 2: Per-Request Budget Destroyed by Agent Retry Loops
Finance approves `$700/day` based on `$0.00625/call × 100k` expected daily calls. A vague system prompt makes the support agent's router trigger `10` tool loops per conversation instead of `4`, re-sending growing chat history on every loop, while a flaky ERP tool causes `2.5×` retries. Daily spend jumps past `$4,500/day` overnight and saturates regional `TPM` quota while ticket resolution rate drops.

- **Detection:** Alert on `2×` shifts in `P95 tokens_per_conversation` and `llm_calls_per_turn`, plus `cost_per_resolved_task` climbing while `resolution_rate` stays flat.
- **Fixes:**
  1. Enforce hard orchestrator guardrails (`max_steps = 6`, `max_total_tokens_per_turn = 25,000`) with graceful human handoff on budget breach.
  2. Set billing alerts at `50% / 80% / 100%` of daily budget and model estimates using P95 step counts.

### Complete Runnable Code (Python)

This standalone estimator implements the exact dual-constraint GPU, KV-cache, and cost-per-resolved-task formulas synced with the Live Calculator above:

```python
import math
from dataclasses import dataclass

SECONDS_PER_DAY = 86_400

@dataclass
class Workload:
    dau: int = 17_000                 # daily active users
    requests_per_user: float = 6.0    # user turns per day
    llm_calls_per_request: float = 4.0# router + guardrail + RAG + synthesis fan-out
    input_tokens: int = 3_000         # avg prompt tokens per call
    output_tokens: int = 250          # avg generated tokens per call
    resolution_rate: float = 0.60     # share resolved without human handoff
    peak_factor: float = 3.0          # busiest hour vs 24h average
    headroom: float = 1.3             # N+1 failure, rolling deploy & spike buffer

def estimate(w: Workload, gpu_tok_s=1_500, kv_kb_per_token=128, gpu_kv_gb=40,
             ttft_s=0.5, tpot_s=0.025, price_in_per_m=1.25, price_out_per_m=10.0):
    avg_qps = (w.dau * w.requests_per_user) / SECONDS_PER_DAY
    peak_llm_qps = avg_qps * w.peak_factor * w.llm_calls_per_request
    # Constraint 1: decode compute measured at TPOT SLO batch size
    gpus_compute = (peak_llm_qps * w.output_tokens) / gpu_tok_s
    # Constraint 2: Little's Law concurrent streams holding KV cache in GPU HBM
    stream_s = ttft_s + (w.output_tokens * tpot_s)
    concurrent_streams = peak_llm_qps * stream_s
    kv_gb = (concurrent_streams * (w.input_tokens + w.output_tokens) * kv_kb_per_token) / 1e6
    gpus_memory = kv_gb / gpu_kv_gb
    binding = "Decode Compute" if gpus_compute >= gpus_memory else "KV-Cache Memory"
    gpus = math.ceil(max(gpus_compute, gpus_memory) * w.headroom)
    cost_per_call = ((w.input_tokens * price_in_per_m) + (w.output_tokens * price_out_per_m)) / 1e6
    cost_per_req = cost_per_call * w.llm_calls_per_request
    return {
        "peak_llm_qps": round(peak_llm_qps, 1), "concurrent_streams": round(concurrent_streams),
        "kv_cache_gb": round(kv_gb, 1), "binding_limit": binding, "gpus_needed": gpus,
        "cost_per_1k_requests_usd": round(cost_per_req * 1_000, 2),
        "cost_per_resolved_task_usd": round(cost_per_req / w.resolution_rate, 4),
    }

if __name__ == "__main__":
    print("Bank Assistant:", estimate(Workload()))
    print("Long Context 70B:", estimate(Workload(input_tokens=16_000), kv_kb_per_token=320))
```

---

## Tier 3 · Interview Mode: Estimation & Sizing (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Numbers dictate architecture. `10 QPS` fits cleanly on Postgres + `pgvector`; `10,000 QPS` demands sharding, semantic caching, and GPU autoscaling. Interviewers test estimation to check whether your boxes are engineering decisions or guesswork.
> - **The 10-Second Mental Model:** **"Users × actions ÷ `86,400` × peak × fan-out → native work units (`tokens/s`, `GB`) → take `max(compute, KV memory)` × `1.3` headroom → prove ROI with cost per resolved ticket."**

### Real-World Project Tie-Ins

1. **Deloitte Multi-Agent Customer Support (`Google ADK`, `FastAPI`, `Vertex AI`, `GKE`):**
   - Each support turn fanned out across `~4` Gemini calls (classifier, sub-agent, tool synthesis, guardrails). Sizing API budgets around **cost per resolved ticket** rather than raw per-call cost proved the `$1.3M+` annual business savings over manual ticket triage and focused optimization on resolution rate and prefix caching.
2. **Network18 Financial News Intelligence (`Transformers`, `BigQuery`, `Vertex Scheduler`):**
   - Ingesting `600+` articles daily on an hourly cron meant traffic arrived as a top-of-the-hour burst (`~75` peak-hour articles), not `0.007/sec`. Sizing parallel workers for **burst freshness SLA** rather than daily average directly scaled the pipeline cleanly to `100×` (`60,000` articles/day → `~13` workers + headroom).

### Q1: "Size QPS, GPU fleet, and vector RAM for a 50,000-employee internal AI assistant."

- **What the interviewer is testing:** Structured, assumption-first math covering peak factor, agent fan-out, dual GPU constraints, and `HNSW` vector RAM.
- **How to answer simply:**
  > "I'll state assumptions first: out of 50,000 employees, say 17,000 are daily active, averaging 6 turns a day—roughly 100,000 turns per day, or 1.2 average QPS dividing by 86,400. With a 3× business-hours peak and 4 internal LLM calls per turn, peak load reaches ~14 LLM calls/sec. At 250 output tokens each, that's 3,500 output tokens/sec; at 1,500 tokens/sec per GPU under our latency SLO, compute needs ~2.4 GPUs. Checking memory via Little's Law, ~96 concurrent 6.75-second streams at 3,250 tokens and 128 KB/token need ~40 GB of KV cache—about 1 GPU's spare HBM. Compute binds at 2.4 GPUs; adding 1.3× headroom gives 4 GPUs. For 10 million 1536-dim chunks, INT8 scalar quantization (`N × D × 1B × 1.5`) fits in ~23 GB of RAM on one memory node."
- **Likely Follow-Up Probe:** *Why multiply by `1.3×` headroom instead of provisioning exact raw capacity?*
  - **Answer:** Headroom covers N+1 node loss, rolling deployments taking replicas offline, and intra-hour micro-bursts above the peak-hour average. On tiny fleets (`<3` GPUs), always ensure at least one full spare node.

### Q2: "Your self-hosted GPUs look idle at 40% compute, yet streaming latency exploded when long documents launched. Why?"

- **What the interviewer is testing:** Whether you recognize **KV-cache memory exhaustion** and preemption vs. compute saturation.
- **How to answer simply:**
  > "We sized on output tokens per second and hit the KV-cache memory wall. Every active conversation holds attention keys and values in GPU HBM—about 128 KB per token on an 8B model or 320 KB on a 70B. When users started sending 16K-token document prompts, each stream suddenly held 2 to 5 GB of HBM. The KV cache filled up, forcing vLLM to preempt and evict running requests and recompute their prompts repeatedly, which tanked latency while compute sat idle waiting. The fix is sizing on P95 context length, quantizing weights and KV cache to FP8, and isolating long-context requests to a dedicated pool."
- **Likely Follow-Up Probe:** *How do you estimate KV-cache bytes per token from a model config?*
  - **Answer:** Multiply `2 (K and V) × num_layers × num_kv_heads × head_dim × bytes_per_value`. With Grouped-Query Attention (`8` KV heads), 8B FP16 is `~128 KB/token` and 70B FP16 is `~320 KB/token` (halved in FP8).

### Q3: "Your CFO asks whether the AI assistant is worth its API bill. What metric do you present, and how do you cut costs 50%?"

- **What the interviewer is testing:** Connecting token economics to business outcomes and knowing the biggest cost levers in RAG/agents.
- **How to answer simply:**
  > "I present cost per resolved ticket, not cost per API call. Using 3,000 input and 250 output tokens across 4 calls per turn at `$1.25/1M` input and `$10/1M` output, one user turn costs about 2.5 cents; at a 60% autonomous resolution rate, cost per resolved ticket is ~4.2 cents—dramatically cheaper than human triage. To cut that spend in half, I target input tokens first: enable provider prefix caching on the static system prompt and tool schemas (`75%+` discount on repeated prefixes), rerank retrieval down to top-5 chunks instead of top-20, and route simple classifier turns to a Flash-tier model."
- **Likely Follow-Up Probe:** *What if the interviewer gives you zero traffic numbers at the start of an interview?*
  - **Answer:** Propose clear, reasonable assumptions explicitly—for example, "Let's assume 50k total employees, 30% DAU, and 6 queries/day; should I adjust any of those?"—so the interviewer can steer before you multiply downstream.
