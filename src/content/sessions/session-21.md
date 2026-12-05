# LLM Inference Fundamentals: Tokens, Prefill vs. Decode & Memory-Bound Math

> - **Prerequisites:**
>   - **Throughput vs. Latency (`fund-07`):** Latency is how long one user waits; throughput is how many tokens or requests a GPU finishes per second across everyone.
>   - **Compute vs. Memory Wires:** Modern AI chips multiply numbers much faster than they can move gigabytes of model weights from memory (`HBM`) to the math cores.
>   - **Percentiles (`fund-08`):** Users judge responsiveness by the slowest `1–5%` (`P95`/`P99`) of waits, not the daily average.
> - **Plain-English Core:** Running an AI model actually splits into two opposite jobs: first reading your whole prompt in one fast parallel sweep, then writing the reply one piece at a time while hauling the entire model across memory wires on every single step.
> - **Running Example Product:** A **global multilingual bank AI support copilot** (`20` peak QPS, `3,000` English prompt tokens vs. `6,600` Hindi tokens at `2.2×` fertility, `300` output tokens, served on a `70B FP8` model across `2 × H100 80GB` GPU replicas targeting `800ms` TTFT and `35ms` TPOT).

---

## Tier 1 · Fast Track: LLM Inference Fundamentals

### The Problem

You launch a bank support copilot powered by a 70-billion-parameter model. In a solo test on a top-tier GPU, answers glide across the screen smoothly. On launch morning, two surprises hit within ten minutes:

1. Users pasting long 10-page loan clauses wait several seconds before the **first word** appears, even if the reply is just *"Yes, Clause 4 allows early payoff."*
2. Employees asking the exact same question in **Hindi** instead of **English** trigger **2× higher bills** and **2× slower answers**, and mixing long documents into the shared GPU pool makes live chats freeze mid-sentence.

Why does reading `3,000` words feel faster than writing `300` words—and why does Hindi cost more per sentence?

### Socratic Ladder: Discovering Prefill, Decode & Memory Limits

**🤔 Question 1: Why doesn't the AI read whole English or Hindi words directly?**
Human languages, typos, numbers, and JSON have millions of variations—no dictionary can store them all. Instead, a pre-step splits text into common reusable character chunks: common English words stay one chunk, while Hindi characters or symbols get split into `2–3` smaller chunks. Every chunk ("token") counts as one unit of work and billing.
→ Non-English scripts split into **more chunks per sentence**, multiplying both token cost and generation steps.

**🤔 Question 2: When a user sends a 3,000-chunk loan document, why can the chip process it quickly?**
All 3,000 input chunks already exist the millisecond you hit Send! The GPU can multiply them all side by side in one massive parallel wave, keeping its math engines busy.
→ Reading the prompt is limited by **raw math speed**, setting how long you wait for the **very first output word**.

**🤔 Question 3: Then why is writing a short 300-chunk reply much slower per chunk than reading 3,000?**
Because chunk #2 of the reply cannot be guessed until chunk #1 is picked, and chunk #3 waits for chunk #2. For **each output chunk**, the GPU must haul all `70 GB` of model weights across internal memory wires just to produce that one token—leaving the math cores waiting on memory delivery.
→ Writing output is limited by **memory wire bandwidth**, not calculator speed.

**🤔 Question 4: If you haul all 70 GB of model weights anyway, how do you stop wasting 95% of that trip?**
If 30 employees are waiting for their next word at the same millisecond, haul the `70 GB` weights **once** and compute the next chunk for all 30 users together on the same trip! Grouping users raises total speed almost for free—until the math cores catch up or memory fills.
→ **Continuous batching** spreads one expensive memory read across many active users.

**🤔 Question 5: What stops you from putting 500 users into one batch on a single GPU?**
To avoid re-reading every user's whole prompt on every output word, the GPU caches each active user's working attention notes in fast chip memory (`HBM`). Those notes grow per token and per active user, hitting the GPU's `80 GB` ceiling long before the math units max out.
→ Concurrency hits a wall on **leftover GPU memory** once weights and working notes fill the chip.

### Naming What You Just Invented

1. Reusable text chunks are **Tokens** (`BPE` — Byte-Pair Encoding), and extra splits in non-English text or JSON are **Tokenizer Fertility**.
2. Parallel prompt reading is **Prefill** (**compute-bound**, governs **`TTFT` — Time to First Token**).
3. Sequential token writing is **Decode** (**memory-bandwidth-bound**, governs **`TPOT` — Time Per Output Token** / **`ITL` — Inter-Token Latency**).
4. Sharing one weight trip across active users is **Continuous Batching**; each user's saved key/value notes form the **KV Cache**, competing with **Model Weights** for **GPU `HBM`** (High-Bandwidth Memory).
5. Requests/sec meeting *both* `TTFT` and `TPOT` speed targets (`SLOs`) simultaneously is **Goodput**, mapped on a hardware **Roofline** (speed-vs.-bandwidth) chart.

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Reusable word-piece chunk | **Token (`BPE`)** | Byte-Pair Encoding subword ID fed to the model (`~0.75` English words; more splits in non-Latin text). |
| Non-English chunk multiplier | **Tokenizer Fertility** | Extra tokens generated per word in Hindi, Tamil, or verbose JSON vs. plain English. |
| Parallel prompt reading | **Prefill (`Prefill Phase`)** | Compute-bound matrix multiplication over all input tokens that sets `TTFT`. |
| Sequential token writing | **Decode (`Autoregressive`)** | Memory-bandwidth-bound step-by-step output generation (each token predicts from prior ones), setting `TPOT` / `ITL`. |
| Wait until word #1 appears | **`TTFT` (Time to First Token)** | Queue wait plus prefill latency before the user sees the first streamed output token. |
| Speed words stream out | **`TPOT` / `ITL`** | Time Per Output Token / Inter-Token Latency: milliseconds between generated tokens (`<= 40ms` feels instant). |
| Requests meeting ALL speed goals | **Goodput** | Effective throughput counting only streams meeting both `TTFT` and `TPOT` latency targets (`SLOs`) at once. |
| Ultra-fast GPU chip memory | **`HBM` / `HBM3`** | High-Bandwidth Memory stacked on the GPU chip (`80 GB` at `3.35 TB/s` on H100) holding weights and `KV` cache. |
| Attention notes saved per user | **KV Cache (`KV`)** | Cached Key/Value attention tensors stored as paged blocks in GPU `HBM` so decode skips re-reading the prompt. |
| Shared attention heads | **`GQA` (Grouped-Query Attention)** | Multiple query heads share fewer Key/Value heads (`8` KV heads on `70B`), shrinking `KV` cache RAM `4–8×`. |
| Dense parallel matrix math | **`GEMM`** | General Matrix-Matrix Multiplication: parallel compute-heavy math used during **Prefill** that saturates GPU matrix-math units (`Tensor Cores`). |
| Skinny single-step matrix math | **`GEMV`** | General Matrix-Vector Multiplication: low-intensity math per step during low-batch **Decode**, limited by `HBM` wires. |
| Compute vs. memory speed chart | **Roofline (`Ridge Point`)** | Hardware chart comparing math ops per byte (`FLOPs/byte`) against the chip's crossover `Ridge Point` (`~295` FP16 / `~591` FP8 on H100). |
| Swap finished users every step | **Continuous Batching** | Iteration-level scheduling that inserts new requests and drops finished ones on every decode step to share weight reads. |
| Slice huge prompts mid-flight | **Chunked Prefill** | Splits giant prompts into bounded chunks interleaved with decode steps so long uploads never freeze live chats. |
| Reuse static prompt headers | **Prefix Caching (`Prefix Cache`)** | Reuses precomputed `KV` blocks in `HBM` for repeated instructions or bank policies across requests. |
| Compact 8-bit number format | **`FP8` / `FP16`** | 8-bit (`FP8`) vs. standard 16-bit (`FP16`) floating-point format; `FP8` halves weight and `KV` bytes, roughly doubling decode speed. |
| Live one-way token stream | **`SSE` (Server-Sent Events)** | Lightweight HTTP stream pushing each generated token from server to browser as soon as it is decoded. |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** An AI reads your whole question in one fast glance, then writes its reply one syllable at a time while carrying a giant encyclopedia back and forth for every single syllable.
- **One Paragraph (Explain to a Non-Backend Engineer):** Language models chop text into word-pieces called tokens (`~0.75` English words each, though scripts like Hindi need `~2×` more). When a prompt arrives, the GPU crunches every input token in parallel (**prefill**), determining how fast the first word appears. It then generates one token per step (**decode**), streaming gigabytes of model weights from memory on every word. Batching multiple users amortizes that memory trip until saved conversation notes (**KV cache**) fill the GPU's memory.
- **Engineer Version:** Autoregressive Transformer serving spans two **Roofline** regimes: **Prefill** runs dense matrix-matrix math (`GEMM`) over `[seq_len, d_model]` (`tokens × width`), bounded by GPU matrix-math (`Tensor Core`) speed (`TFLOP/s`, trillion ops/sec, driving `TTFT`), whereas **Decode** runs skinny matrix-vector math (`GEMV`) at arithmetic intensity (ops/byte) `≈ batch_size` FLOPs/byte (below an H100's `~295 FLOPs/byte` FP16 ridge point), bounded by **`HBM3` bandwidth** (driving `TPOT` / `ITL`). Fleet sizing takes `max(kv_memory_replicas, decode_bandwidth_replicas) × 1.3`, preserving **goodput** via continuous batching, chunked prefill, and `FP8` quantization.

### 3-Point Recap

- **Two hardware bottlenecks, two different fixes:** Speed up **Prefill (`TTFT`)** with shorter prompts, **prefix caching** (reusing shared prompt headers), and **chunked prefill**; speed up **Decode (`TPOT` / `ITL`)** with `FP8` (8-bit) quantization, **continuous batching**, and `GQA` (shared attention heads).
- **Decode hauls weights + `KV` every step:** At small batches, `99%` of GPU math capacity sits idle waiting on `HBM` wires—and long prompts eventually make `KV` reads heavier than weights.
- **Tokens aren't words across scripts:** Multilingual text and pretty-printed JSON expand `2–3×` in token count, multiplying `TPM` (tokens-per-minute) quota burn, `KV` memory, and decode duration.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

### Visual Blueprint

Trace a single turn in the global bank copilot from plain text (`UTF-8`) prompt to live `SSE` (Server-Sent Events) token stream:

1. **Step 1 (Tokenize):** Convert `UTF-8` text into `N_in` input token IDs via `BPE` (Hindi multiplies `N_in` ~`2.2×`).
2. **Step 2 (Prefix Cache Check):** Reuse matching `K, V` (Key/Value) blocks in `HBM` for static bank policies.
3. **Step 3 (Chunked Prefill — Compute-Bound):** Process uncached input tokens in bounded chunks on GPU `Tensor Cores` so giant prompts don't stall live chats, emitting **Token #1** (`TTFT`).
4. **Step 4 (Continuous-Batched Decode Loop — Bandwidth-Bound):** Stream `70 GB` weights + active `KV` blocks from `HBM` once per step across `B` concurrent streams (`TPOT` / `ITL`).
5. **Step 5 (Sample & Append):** Pick the next token via sampling controls (`temperature`/`top_p`), append 1 `KV` entry to `HBM`, and stream over `SSE`.
6. **Step 6 (Release KV):** On the end-of-sequence stop token (`<eos>`), return `KV` pages to the free block pool.

```mermaid
flowchart LR
    U["1. User Prompt\nEnglish or Hindi Text"] --> T["BPE Tokenizer\nText to N_in Tokens"]
    T --> PC{"2. Prefix Cache\nPolicy KV in HBM?"}
    PC -->|Hit - Reuse| CP["3. Chunked Prefill\nCompute-Bound Tensor Cores"]
    PC -->|Miss - Compute| CP
    CP -->|Emits Token 1 - TTFT| SSE["Live SSE Stream"]
    CP -->|Writes KV Pages| HBM[("GPU HBM Pool\nWeights + Paged KV")]
    HBM <-->|Reads Weights + KV Per Step| DEC["4. Batched Decode\nHBM-Bandwidth-Bound"]
    DEC --> SMP["5. Sampler + EOS\nAppend 1 KV Token"]
    SMP -->|Next Token - TPOT| SSE
    SMP -->|Continue| DEC
    SMP -->|EOS| FREE["6. Free KV Blocks"]
```

### 60-Second Rapid Fire

- **Q: Which GPU limit bounds Prefill vs. Decode?**
  - **A:** Prefill is **compute-bound** (`Tensor Core TFLOP/s`, governs `TTFT`); Decode is **`HBM` memory-bandwidth-bound** (`GB/s`, governs `TPOT` / `ITL`).
- **Q: What is the per-token `KV` cache anchor for `8B` vs. `70B` `FP16` models using `GQA` (`8` shared KV heads)?**
  - **A:** `~128 KB/token` for `8B` and `~320 KB/token` for `70B` in 16-bit (`FP16`), halved in 8-bit (`FP8`).
- **Q: Why does cranking batch size to max hurt Goodput even though raw tokens/sec rises?**
  - **A:** Huge batches stretch per-step decode time past `40–50ms/token`, violating `TPOT` / `ITL` latency targets (`SLOs`) for every live user at once.

---

## Tier 2 · Deep Dive: Roofline Math & Serving Physics (Optional)

### The Numbers Behind Each Step

Every figure below models our **global multilingual bank AI support copilot** (`70B` dense model with `80` layers, `8` GQA KV heads, `128` head dim, `FP8` weights = `70 GB`, `FP16` KV cache = `320 KB/tok`, running on `TP=2` replicas of `H100-80GB-SXM` with `3.35 TB/s` HBM3 bandwidth and `1,979 TFLOP/s` FP8 peak, serving `20` peak QPS at `3,000` input / `300` output tokens, `0.8s` TTFT SLO, `35ms` TPOT SLO).

1. **Roofline Physics — "Optical Exam Scanner vs. Heavy Reference Book":**
   - *Analogy:* **Prefill** is feeding a 100-bubble exam sheet into an optical scanner in one flash; **Decode** is typing one courtroom word at a time while carrying a 70-pound rulebook off the shelf between every word.
   - **Where the analogy breaks:** Unlike a human who can memorize pages over time, a stateless decode kernel re-streams all `70 GB` of weights from HBM on every single batch step unless weights shrink (`FP8` → `INT4`) or multiple requests share one trip.
   - **Ridge Point (`H100` FP8):** `(1,979 × 10^12 FLOP/s) ÷ (3,350 × 10^9 B/s) ≈ 591 FLOPs/byte` (or `~295` in FP16). Single-stream `70B FP8` decode reads `70 GB` for `140 GFLOPs` → `2 FLOPs/byte` (under `0.4%` of compute peak!), giving a physical single-stream floor of `70 GB ÷ (3,350 × 2 TP) ≈ 10.4 ms/token`.

2. **HBM Memory Budget & Little's Law — "The Counter Space Limit":**
   - *Analogy:* A `2 × H100` (`160 GB`) replica is a fixed workbench: `70 GB` holds permanent tools (**model weights**), `16 GB` stays open for workspace (**10% CUDA/activations**), leaving `74 GB` of tray space (**usable KV HBM**) for active customer orders.
   - **Where the analogy breaks:** Trays in a kitchen never share pieces, whereas **PagedAttention + Prefix Caching** shares identical system-prompt KV pages zero-copy across concurrent employees.
   - **KV per Token:** `2 (K,V) × 80 layers × 8 KV heads × 128 dim × 2 B (FP16) = 327,680 B = 320 KB/tok` (`160 KB` in `FP8 KV`).
   - **English Baseline (`20 QPS`, `3,000` in / `300` out):**
     - Stream duration = `0.8s + (300 × 0.035s) = 11.3s` → `20 × 11.3 = 226` concurrent streams.
     - Memory replicas = `(226 × 3,300 × 320 KB) ÷ 74 GB = 244.4 GB ÷ 74 GB = 3.30 replicas`.
     - Bandwidth replicas at SLO = `(20 × 300) ÷ ~1,714 decode tok/s = 3.50 replicas`.
     - **Binding Limit:** `Decode HBM Bandwidth` (`3.50` vs `3.30`) × `1.3` headroom = `5` replicas (`10 H100s`).
   - **Hindi Multilingual (`2.2×` Fertility → `6,600` in / `660` out):**
     - Stream duration doubles to `23.9s` (`478` concurrent streams!) and each holds `7,260` tokens → `1,137 GB` KV (`15.37` memory replicas vs `7.70` bandwidth replicas). **`KV-Cache HBM Memory`** takes over, exploding fleet demand to `20` replicas (`40 H100s`) unless you enable `FP8 KV` and use a high-vocab tokenizer!

3. **Why `temperature = 0` Still Varies Across Runs — "Parallel Rounding":**
   - Floating-point math in GPUs is non-associative: `(a + b) + c != a + (b + c)`. When continuous batching groups your query with `7` peers vs. `23` peers, Tensor Core reduction order shifts by `~1e-5`, occasionally flipping a near-tie top token. Always pair `temp = 0` with JSON Schema grammar constraints (`constrained decoding`) rather than asserting exact raw string matches.

### Live Calculator

```calculator
id: session-21-roofline
```

### Trade-Off Table

| Inference Lever | Phase Helped | Capacity / Speed Impact | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **Weight Quantization (`FP16 → FP8/INT4`)** | Decode + HBM | Cuts HBM weights `2–4×` and halves `TPOT` at low batch | **#1 Winner for `70B` self-hosting** on `2 × H100` (`FP16` leaves almost zero KV room!). | Naive `INT4` without calibration degrades complex tool-calling & reasoning accuracy. |
| **FP8 KV-Cache Quantization** | Decode + HBM | Halves `KV` bytes/token (`320 → 160 KB`), doubling batch concurrency | **Winner for long-context RAG (`8K–64K`)** and high-fertility multilingual traffic. | Slight quality drift on needle-in-haystack math retrieval—eval on your own docs. |
| **Chunked Prefill** | Protects Decode `ITL` | Slices large `40K` prefills into `2K` chunks interleaved with decode | **Always enable on mixed pools** so long PDF uploads don't freeze live chat streams. | Very small chunks (`<512`) reduce Tensor Core utilization and slightly stretch prefill `TTFT`. |
| **Speculative Decoding** | Decode only | Draft model guesses `3–5` tokens verified in one parallel target pass | **Winner at low concurrency (`batch <= 16`)** when compute cores sit idle. | **Hurts latency at high batch (`B >= 32+`)** where compute is already near saturation! |
| **MoE (`Mixtral / DeepSeek`)** | Decode FLOPs (`low B`) | Fast single-stream speed (active params), large VRAM floor (total params) | **Winner at large multi-node scale** needing frontier quality per prefill FLOP. | At `batch = 48+`, tokens route to nearly every expert—streaming ~100% of total weights anyway! |

### Production Failure Stories

#### Failure 1: Monolithic Prefill Freezes Live Chat Streams ("Mid-Sentence Stall")
On the shared `70B FP8` bank cluster (`28ms` P50 TPOT), an automated audit feature submits `60,000-token` compliance logs into the same vLLM pool serving interactive chats. Without chunked prefill, each `60K` prompt hogs `100%` of GPU compute for `~2 seconds` in one monolithic pass while simultaneously grabbing `~19 GB` of KV blocks. Interactive users see live SSE answers freeze mid-word, hit client timeouts, and auto-retry—compounding the stall.

- **Detection:** Healthy `P50 TPOT` (`28ms`) paired with `P99 ITL` (max single inter-token pause) spiking above `1,500ms` during `prompt_tokens/sec` bursts.
- **Fixes:**
  1. Enable **Chunked Prefill** (`--enable-chunked-prefill --max-num-batched-tokens 2048`) so long prompts run in `2K`-token slices interleaved with live decode steps.
  2. At `>50 QPS` mixed traffic, adopt **Prefill/Decode Disaggregation**—dedicated prefill GPUs build KV blocks and ship them over RDMA/NVLink to isolated decode pods.

#### Failure 2: Non-English Tokenizer Fertility Doubles Quota Burn & HBM Demand
Expanding the bank copilot from English to Hindi feeds—paired with 4-space pretty-printed JSON tool payloads—raises average token count `2.2×` at the exact same `20 QPS`. Not only does API/TPM burn double, but output sequences also double in token steps (`TPOT × 2×` tokens = `2×` longer stream duration), multiplying Little's Law concurrency and pushing the cluster into HBM preemption `4×` sooner.

- **Detection:** Track **Tokenizer Fertility Ratio** (`input_tokens ÷ char_count`) by `language` and `route`, watching `TPM` saturation and KV preemption climb while HTTP `QPS` stays flat.
- **Fixes:**
  1. Benchmark `200K+`-vocab multilingual models (`Gemini` / `Qwen2.5` / `Gemma`) on real target scripts and minify tool JSON (`separators=(",", ":")`) to cut structural tokens `15–30%`.
  2. Size HBM capacity and `TPM` budgets using measured `tokens/char` per language tier rather than the English `4 chars/token` rule.

### Complete Runnable Code (Python)

This standalone Roofline + KV-cache fleet sizer matches the Live Calculator above 1:1—evaluating English vs. `2.2×` Hindi fertility and switching cleanly between `Decode HBM Bandwidth` and `KV-Cache HBM Memory` binding limits:

```python
import math
from dataclasses import dataclass

@dataclass(frozen=True)
class ModelSpec:
    total_params_b: float = 70.0; active_params_b: float = 70.0
    n_layers: int = 80; n_kv_heads: int = 8; head_dim: int = 128
    weight_bytes: float = 1.0; kv_bytes: float = 2.0  # 1.0=FP8, 2.0=FP16

def size_inference_fleet(
    m: ModelSpec, tp_degree=2, peak_qps=20.0, prompt_tokens=3000, output_tokens=300,
    ttft_slo_s=0.8, tpot_slo_s=0.035, lang_fertility_mult=1.0,
    gpu_hbm_gb=80.0, gpu_tflops_fp8=1979.0, gpu_bw_gb_s=3350.0,
):
    eff_in = int(prompt_tokens * lang_fertility_mult)
    eff_out = int(output_tokens * lang_fertility_mult)
    ridge = (gpu_tflops_fp8 * 1e12) / (gpu_bw_gb_s * 1e9)  # H100 FP8 compute/bw ridge
    min_tpot_ms = ((m.active_params_b * m.weight_bytes) / (gpu_bw_gb_s * tp_degree)) * 1000.0

    kv_bytes_tok = 2 * m.n_layers * m.n_kv_heads * m.head_dim * m.kv_bytes
    usable_kv_gb = (gpu_hbm_gb * tp_degree) * 0.90 - (m.total_params_b * m.weight_bytes)
    if usable_kv_gb <= 0:
        return {"binding_limit": "Weights Exceed HBM", "total_gpus": 0}

    # Memory constraint via Little's Law + Decode HBM bandwidth constraint at SLO
    concurrent_streams = peak_qps * (ttft_slo_s + eff_out * tpot_slo_s)
    replicas_mem = (concurrent_streams * ((eff_in + eff_out) * kv_bytes_tok / 1e9)) / usable_kv_gb
    max_batch = max(1, int(((tpot_slo_s * 1000.0) / min_tpot_ms) * 18))
    replica_tok_s = min(max_batch / tpot_slo_s, ridge * 12)
    replicas_bw = (peak_qps * eff_out) / replica_tok_s

    binding = "KV-Cache HBM Memory" if replicas_mem >= replicas_bw else "Decode HBM Bandwidth"
    replicas = math.ceil(max(replicas_mem, replicas_bw) * 1.3)
    return {
        "effective_tokens": (eff_in, eff_out), "kv_kb_per_tok": round(kv_bytes_tok / 1024),
        "streams": round(concurrent_streams), "replicas_mem": round(replicas_mem, 2),
        "replicas_bw": round(replicas_bw, 2), "binding_limit": binding, "total_gpus": replicas * tp_degree,
    }

if __name__ == "__main__":
    print("English:", size_inference_fleet(ModelSpec()))
    print("Hindi 2.2x:", size_inference_fleet(ModelSpec(), lang_fertility_mult=2.2))
```

---

## Tier 3 · Interview Mode: LLM Inference Physics (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Every GenAI architecture round hits latency (`"Why is TTFT 4 seconds?"`), hardware (`"How many H100s for 70B?"`), or multilingual cost surprises (`"Why did Hindi double our latency?"`). Candidates who confuse prefill and decode propose fixes that cannot help—like adding speculative decoding to fix a slow 30K RAG prefill.
> - **The 10-Second Mental Model:** **"Prefill is parallel & compute-bound (sets `TTFT`: fix with prefix caching, shorter prompts, chunked prefill). Decode is sequential & HBM-bandwidth-bound (sets `TPOT`: fix with `FP8`, batching, `GQA`, smaller active weights). Size `max(KV HBM, decode bandwidth)` to protect Goodput."**

### Real-World Project Tie-Ins

1. **Deloitte Multi-Agent Customer Support (`Google ADK`, `FastAPI`, `GKE`):**
   - Achieving `<1.8s` P95 `TTFT` across supervisor routing, tool execution, and synthesis relied directly on prefill/decode physics: routing tiny 15-token classification turns to **Gemini Flash** (small active parameters → `~220ms`) and locking static `3,500-token` policy + MCP tool schemas at byte `0` so **Context/Prefix Caching** bypassed prefill compute on `>85%` of turns.
2. **Network18 Financial News & Video Repurposing (`Transformers`, `Gemini`, `Cloud Run`):**
   - For high-volume multilingual NER over regional feeds, switching from an autoregressive decoder LLM to a `270M`-parameter encoder (`XLM-RoBERTa`) eliminated the sequential decode loop entirely (single parallel forward pass → `3.8ms` vs `400ms+`). Meanwhile, transcoding `4K 60fps` video to `360p 1-FPS` aligned uploads with Gemini's true `1 FPS` visual token rate (`~300 tok/s ≈ $0.18/hr` on Flash).

### Q1: "Why is LLM decode memory-bandwidth-bound while prefill is compute-bound—and what does that change in your design?"

- **What the interviewer is testing:** Hardware literacy (Roofline model) and picking the right optimization for `TTFT` vs. `TPOT`.
- **How to answer simply:**
  > "During prefill, all prompt tokens are already present, so the GPU runs dense matrix-matrix math across thousands of tokens in parallel and saturates its Tensor Cores—making prefill compute-bound and governing Time to First Token. During decode, each token depends on the previous one, so for a single stream the GPU hauls all 70 GB of FP8 weights from HBM just to run one token's multiply-adds—only ~2 FLOPs per byte against an H100's ~590 FLOPs/byte ridge point. That means to lower TTFT I shrink prefill work using prefix caching, top-5 reranking, and chunked prefill; to speed up TPOT I cut HBM bytes with FP8 quantization, GQA, continuous batching, or Flash-sized models."
- **Likely Follow-Up Probe:** *If batching amortizes memory reads, why not batch 500 streams per GPU?*
  - **Answer:** Two ceilings hit first: 500 KV caches overflow GPU HBM and trigger preemption, and beyond the roofline knee each extra stream stretches per-step latency past the `40ms` TPOT SLO, collapsing Goodput.

### Q2: "Estimate how many 80GB H100s you need for a 70B model serving 20 peak QPS with 3K prompt and 300 output tokens."

- **What the interviewer is testing:** Dual-constraint capacity math (Weights + `GQA` KV Cache via Little's Law vs. SLO-constrained decode throughput).
- **How to answer simply:**
  > "First, I serve 70B in FP8 rather than FP16 so weights take 70 GB instead of 140 GB. On a 2-H100 replica—160 GB HBM—reserving 10% for activations leaves ~74 GB for KV cache. At 0.8s TTFT plus 300 tokens at 35ms TPOT, each stream lasts ~11.3 seconds, so Little's Law gives ~226 live streams. With 8 GQA KV heads in FP16 (`320 KB/tok`), 3,300 tokens takes ~1.06 GB/stream, or 239 GB total—3.23 replicas. Meanwhile, 20 QPS × 300 tokens demands 6,000 decode tokens/sec against ~1,714 SLO-safe tokens/sec per replica—3.50 bandwidth replicas. Taking the max of 3.50 and adding 1.3× headroom gives 5 two-GPU replicas, or 10 H100s."
- **Likely Follow-Up Probe:** *What breaks first if context jumps from 3K to 24K tokens, or traffic shifts to Hindi (`2.2×` tokens)?*
  - **Answer:** The workload immediately flips from bandwidth-bound to severely **KV-cache HBM memory-bound** (stream duration and KV size per stream both multiply). I'd switch KV cache to `FP8`, enforce prefix caching on shared policies, and pick a `200K+` multilingual tokenizer.

### Q3: "Why did setting `temperature = 0` and a fixed seed still give slightly different JSON outputs across runs?"

- **What the interviewer is testing:** Practical awareness of GPU batch non-associativity and reliable structured-output defenses.
- **How to answer simply:**
  > "Temperature zero picks the top logit deterministically, but floating-point addition on GPUs isn't associative: `(a + b) + c` can round `1e-5` differently than `a + (b + c)`. Because continuous batching pairs your request with 7 peers on one run and 29 peers on the next, the matrix tile reduction order changes slightly—occasionally flipping two nearly tied tokens and cascading into different continuations. In production I pair `temperature = 0` with constrained JSON-Schema decoding for guaranteed syntax, exact caching when repeatability is mandatory, and execution/rubric assertions in CI evals."
- **Likely Follow-Up Probe:** *Why does `Mixture-of-Experts` (e.g., `96B` total / `22B` active) still run out of memory and slow down at `batch = 48`?*
  - **Answer:** HBM must hold **all `96B` expert weights** regardless of active parameters, leaving tight KV room unless quantized to FP8—and at `batch = 48`, tokens scatter across almost every expert per step so the GPU still reads nearly all weights from HBM.
