# LLM Inference Fundamentals: Tokens, Prefill vs. Decode & Memory-Bound Math

> - **Prerequisites:**
>   - **Latency vs. Throughput (`fund-07`):** Latency is how long one user waits for an answer; throughput is how much total work a server finishes per second across everyone.
>   - **Percentiles (`fund-08`):** Users judge an app by its slowest experiences (`P95` and `P99`), not by the daily average.
> - **Plain-English Core:** Answering a prompt is actually two opposite jobs on a GPU: first reading your whole question in one fast parallel sweep, then writing the reply one piece at a time while hauling the entire model out of memory on every single step.
> - **Running Example Product:** A multilingual bank AI support copilot answering English and Hindi loan questions for employees.

---

## Tier 1 · Fast Track: LLM Inference Fundamentals

### The Problem

You launch a bank support copilot powered by a large language model. When you test it alone on your laptop, answers stream smoothly across the screen.

On launch morning, two confusing surprises hit within ten minutes. First, employees who paste a 10-page loan policy wait several seconds staring at a blank screen before the very first word appears—even when the reply is just *"Yes, Clause 4 allows early payoff."* Second, employees asking the exact same question in Hindi get bills that are twice as high and answers that take twice as long to finish.

To fix either issue, you need a clear picture of what actually happens inside a GPU from the moment a user hits Send.

### How It Works: Step by Step

#### 1. Models Read Word-Pieces, Not Words (Tokens & Fertility)

A language model does not read raw characters or whole dictionary words. Human languages, typos, numbers, and JSON payloads have millions of variations, so no fixed word dictionary could cover them all.

Instead, a fast pre-step chops text into common reusable pieces. Let's trace a tiny example:

- The English sentence `"Can I repay my loan early?"` splits into roughly 7 pieces—about three-quarters of a word per piece.
- The exact same question in Hindi—or a pretty-printed JSON block full of spaces and braces—splits into 14 to 16 smaller pieces because the vocabulary was built mostly around English text.

Each piece is called a **Token**, and the extra splitting in non-English scripts or verbose JSON is called **Tokenizer Fertility**. Every token is one unit of work, one unit of memory, and one unit of billing. That is why Hindi questions immediately double your bill and take twice as many steps to write.

#### 2. Reading Your Prompt Happens All at Once (Prefill)

Suppose a banker pastes a 3,000-token loan policy and asks one question at the bottom. The millisecond that prompt arrives, all 3,000 tokens already exist.

Because nothing depends on waiting for a future word, the GPU can process all 3,000 tokens side by side in one huge parallel wave. Think of it like feeding an exam sheet into an optical scanner: all the math cores light up at once and finish quickly.

This prompt-reading phase is called **Prefill**. It is limited by raw math speed (**compute-bound**), and it controls how long the user stares at a blank screen waiting for word #1—known as **`TTFT`** (Time to First Token).

#### 3. Writing the Reply Happens One Token at a Time (Decode)

Now compare reading 3,000 tokens to writing a short 300-token reply. Why is writing 300 tokens much slower per token than reading 3,000?

Look at a tiny reply: `"Yes, Clause 4 allows early payoff."` The model cannot guess `"Clause"` until it has picked `"Yes,"`, and it cannot pick `"4"` until `"Clause"` is chosen. Each new token depends on every token before it.

Here is the hidden catch: to pick just **one** next token, the GPU must read the entire model—tens of gigabytes of stored numbers (weights)—from its memory chips into its math cores. The math cores finish the tiny calculation almost instantly, then sit idle waiting for the next memory trip.

This step-by-step writing phase is called **Decode**. It is limited by how fast memory wires can deliver data (**memory-bandwidth-bound**), and it controls the steady rhythm between words—known as **`TPOT`** (Time Per Output Token) or **`ITL`** (Inter-Token Latency). Under 40 ms per token feels smooth and natural to human eyes.

#### 4. Why Memory Fills Up Before Speed Runs Out (KV Cache & Batching)

If the GPU already has to haul the entire model out of memory to generate one word for Alice, what if 20 other bankers are also waiting for their next word at the same millisecond?

The GPU can load the model weights **once** and compute the next token for all 20 users on the same trip. Sharing that memory trip across active users boosts total speed almost for free.

So what stops you from packing 500 users onto one GPU? While writing a reply, the GPU would be painfully slow if it re-read Alice's entire 3,000-token prompt from scratch for every single new word. Instead, it saves a scratchpad of attention notes for every token Alice sent and received.

That per-user scratchpad is the **KV Cache** (Key-Value Cache). It lives inside the GPU's fast onboard memory alongside the model weights. As more users chat at once—or send longer prompts—those saved notes fill the GPU's memory ceiling long before the math cores max out. *(In Week 5, Sessions 15 and 28, we will dive deep into GPU serving tricks like PagedAttention, Continuous Batching, Prefix Caching, and Speculative Decoding that push this ceiling much higher.)*

#### 5. Picking the Next Word (Sampling & Goodput)

At the end of each decode step, the model does not output a single guaranteed word. It outputs a probability score for every token in its vocabulary—for example, 65% `"Yes"`, 25% `"According"`, 10% `"Clause"`.

Controls like `temperature` and `top_p` decide whether the model always picks the top word (`temperature = 0` for factual support replies) or occasionally picks a runner-up for creative variety. Finally, when measuring serving speed in production, raw tokens per second can mislead you: if batching too many users makes replies stutter past your speed target, users still have a bad experience. Counting only the requests that meet **both** your `TTFT` and `TPOT` speed goals is called **Goodput**.

### Visual Blueprint

Trace a single turn in our bank support copilot from plain text to streamed answer:

1. **Step 1 (Tokenize):** Split the English or Hindi prompt into input tokens (Hindi produces roughly 2× more tokens).
2. **Step 2 (Prefill):** Process all input tokens together in parallel on GPU math cores, emitting Word #1 (`TTFT`).
3. **Step 3 (Save Notes):** Store the prompt's attention scratchpad in GPU memory as the user's `KV Cache`.
4. **Step 4 (Decode Loop):** Load model weights and active `KV Cache` once per step to write one new token (`TPOT`).
5. **Step 5 (Sample & Stream):** Pick the next token using `temperature` / `top_p`, append one note to the `KV Cache`, and stream the word to the user.
6. **Step 6 (Release Memory):** When the stop token arrives, free the user's `KV Cache` space for the next request.

```mermaid
flowchart LR
    P["1. User Prompt\nEnglish or Hindi"] --> TOK["Tokenizer\nSplits Into Tokens"]
    TOK --> PRE["2. Prefill Phase\nParallel Math - Sets TTFT"]
    PRE -->|Emits Word 1| OUT["Stream to User"]
    PRE -->|3. Saves Notes| MEM[("GPU Memory\nModel Weights + KV Cache")]
    MEM <-->|Reads Weights + KV Per Step| DEC["4. Decode Loop\nMemory-Bound - Sets TPOT"]
    DEC --> SMP["5. Sampler\nPick Next Token"]
    SMP -->|Next Word| OUT
    SMP -->|More Words| DEC
    SMP -->|Stop Token| FREE["6. Free KV Cache"]
```

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Reusable word-piece | **Token** | Subword unit fed into and billed by an LLM (roughly 0.75 English words; more splits in Hindi or JSON). |
| Non-English token bloat | **Tokenizer Fertility** | Extra tokens produced per sentence in non-Latin scripts or verbose JSON compared to plain English. |
| Parallel prompt reading | **Prefill** | Compute-bound phase that reads all input tokens at once and determines wait time for Word #1. |
| One-by-one reply writing | **Decode** | Memory-bandwidth-bound loop that writes one output token per step from prior tokens. |
| Wait for Word #1 | **`TTFT`** | Time to First Token: total wait from hitting Send until the first word streams back. |
| Rhythm between words | **`TPOT` / `ITL`** | Time Per Output Token / Inter-Token Latency: milliseconds between streamed tokens (under 40 ms feels instant). |
| Per-user attention notes | **KV Cache** | Saved attention values in GPU memory so Decode skips re-reading the prompt on every word. |
| Speed meeting every goal | **Goodput** | Throughput counting only requests that satisfy both `TTFT` and `TPOT` latency targets at once. |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** An AI reads your whole question in one fast glance, then writes its reply one syllable at a time while carrying a giant heavy book off the shelf for every single syllable.
- **One Paragraph (Explain to a Non-Backend Engineer):** Language models chop text into word-pieces called tokens, with non-English scripts like Hindi taking roughly twice as many tokens per sentence. Reading your prompt happens in parallel (Prefill), setting how long you wait for the first word, while writing the reply happens one token at a time (Decode) and is bottlenecked by moving model weights out of memory. Grouping active users shares that memory trip until each user's saved conversation notes (KV Cache) fill the GPU.
- **Engineer Version:** Autoregressive LLM serving spans two regimes: compute-bound Prefill over all prompt tokens (governing `TTFT`) and memory-bandwidth-bound Decode generating one token per step (governing `TPOT`). Batching amortizes weight reads across users until per-sequence `KV Cache` exhausts GPU memory or per-step latency breaches SLO, capping Goodput.

### 3-Point Recap

- **Two different phases, two different limits:** Prefill reads the whole prompt in parallel (limited by math speed, sets `TTFT`); Decode writes one token per step (limited by memory wire speed, sets `TPOT`).
- **Tokens are not words across languages:** Non-English scripts like Hindi and pretty-printed JSON split into 2–3× more tokens, multiplying API cost, memory usage, and total generation time.
- **GPU memory caps concurrency:** Model weights stay fixed in GPU memory, while every active user adds a growing `KV Cache` that eventually hits the chip's memory wall before compute runs out.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

---

## Tier 2 · Deep Dive: Inference Physics & Memory Math (Optional)

In Tier 1, we saw *why* Prefill and Decode behave differently. Now let's put real numbers on our **multilingual bank AI support copilot**—starting with **one single request**, then scaling up to a **20 queries/sec (QPS) production fleet**.

*(Note: Deep serving optimizations such as PagedAttention block tables, Prefix Caching, Speculative Decoding, and Prefill/Decode Disaggregation are covered in full in Week 5, Sessions 15 and 28. Here we focus purely on the baseline physics so those optimizations make instant sense later.)*

### Mechanics & Numbers Behind Each Step

#### 1. One Single Request on a GPU — Why Decode Wastes 99% of Math Speed

- *Analogy:* Prefill is feeding a 100-bubble exam sheet into an optical scanner in one flash; Decode is typing one word at a time while carrying a 70-pound rulebook off the shelf between every single word.
- **Where the analogy breaks:** A human eventually remembers the rulebook, whereas a stateless GPU kernel must re-read all 70 GB of model weights from onboard memory (`HBM` — High-Bandwidth Memory) on every single output step unless multiple users share the trip.

Let's trace **one 70-billion-parameter (`70B`) model** stored in 8-bit format (`FP8`, meaning 1 byte per parameter, so the weights take `70 GB`), running across **2 H100 80GB GPUs** working together (`TP = 2`, giving 160 GB total memory and `2 × 3,350 = 6,700 GB/s` combined memory wire speed):

- **How much math happens for 1 output token?** Each parameter does 1 multiply and 1 add (`2` floating-point ops). So 70 billion parameters require `2 × 70B = 140 billion ops` (`140 GFLOPs`) to produce 1 token.
- **How much data moves for 1 output token?** The GPU reads all `70 GB` of weights across the memory wires.
- **The mismatch (Arithmetic Intensity):** Dividing math by bytes moved gives `140 GFLOPs ÷ 70 GB = 2 ops/byte`. Yet an H100 chip can perform `1,979 trillion ops/sec` across `3,350 GB/s` of memory bandwidth—meaning it needs `1,979,000 ÷ 3,350 ≈ 591 ops/byte` (its hardware **Ridge Point**) to keep its math cores busy! At `2 ops/byte`, single-user Decode uses **less than 0.4%** of the chip's math power.
- **Physical minimum speed per token:** Moving 70 GB across 6,700 GB/s of combined memory wires takes `70 ÷ 6,700 = 0.0104 seconds`, or **`10.4 ms/token`**. No software trick can decode faster than 10.4 ms/token for 1 user without shrinking the weights.

#### 2. From One Request to 20 QPS — Memory vs. Bandwidth Limits

- *Analogy:* A 2-GPU server (`160 GB` total memory) is a kitchen workbench: 70 GB holds your permanent appliances (model weights), 16 GB stays clear as elbow room (10% framework overhead), leaving **74 GB of counter space** for active customer trays (`KV Cache`).
- **Where the analogy breaks:** Kitchen trays never share ingredients, whereas modern LLM servers can share identical system-prompt notes across concurrent users (covered in Week 5, Session 15).

Now let's size our bank copilot serving **20 peak QPS** with an English prompt of 3,000 tokens and a 300-token reply, targeting latency goals (`SLOs`) of `0.8s` `TTFT` and `35 ms` `TPOT`:

1. **How big is 1 user's `KV Cache`?**
   A `70B` model (80 layers, 8 shared key-value heads, 128 dimensions per head, stored in 16-bit `FP16` = 2 bytes) stores both a Key and a Value per layer:
   - Per token: `2 (K and V) × 80 layers × 8 heads × 128 dim × 2 bytes = 327,680 bytes = 320 KB/token`.
   - For 1 English conversation (`3,000 + 300 = 3,300` tokens): `3,300 × 320 KB ≈ 1.08 GB` per live user.
2. **How many users are chatting at the same instant?**
   Each reply lasts `0.8s + (300 × 0.035s) = 11.3 seconds`. By Little's Law (`concurrency = arrival rate × duration`), `20 QPS × 11.3s = 226` concurrent streams.
3. **Limit A — How many 2-GPU replicas do we need for memory?**
   - Total live `KV Cache`: `226 streams × 1.08 GB ≈ 244.4 GB`.
   - Dividing by `74 GB` usable memory per replica: `244.4 ÷ 74 = 3.30` replicas.
4. **Limit B — How many 2-GPU replicas do we need for decode speed?**
   - Total output demand: `20 QPS × 300 tokens = 6,000` decode tokens/sec.
   - How many users can one replica batch while staying under `35 ms/token`? Our single-stream floor is `10.4 ms/token`, giving a `35 ÷ 10.4 = 3.36×` latency headroom budget; because batching shares weight reads until `KV` reads and math overhead catch up (modeled as `floor(3.36 × 18) = 60` concurrent users per replica at SLO), one replica produces `60 ÷ 0.035s ≈ 1,714` decode tokens/sec.
   - Replicas needed for speed: `6,000 ÷ 1,714 = 3.50` replicas.
5. **Final Fleet Size (English):**
   The binding limit is **Decode HBM Bandwidth** (`3.50` vs. `3.30`). Adding a 30% safety margin (`3.50 × 1.3 = 4.55`, rounded up) gives **5 replicas (10 H100 GPUs)**.
6. **Now Flip to Hindi (`2.2×` Tokenizer Fertility → 6,600 in / 660 out):**
   Watch the compounding trap: stream duration doubles to `0.8 + (660 × 0.035) = 23.9s`, doubling live streams to **478**. Meanwhile each stream holds 7,260 tokens (`2.38 GB` of `KV Cache`). Total `KV Cache` explodes **4.6×** to `1,137 GB` (`15.37` memory replicas vs. `7.70` bandwidth replicas). The bottleneck flips hard to **KV-Cache HBM Memory**, demanding **20 replicas (40 H100 GPUs)** unless you shrink `KV` precision or pick a better multilingual tokenizer!

#### 3. Why `temperature = 0` Is Still Slightly Non-Deterministic

Even when you set `temperature = 0` and a fixed random seed, two identical requests can occasionally produce slightly different wording. On a GPU, floating-point addition is not strictly associative: `(a + b) + c` can round differently from `a + (b + c)` by `1e-5`. Because live serving batches your request alongside 7 peers on one run and 23 peers on the next, the parallel math grouping changes slightly, occasionally flipping two nearly tied top words. Never assert exact string equality on raw LLM output—use structured schema validation instead (covered in Week 3, Session 26).

#### 4. Dense Models vs. Mixture-of-Experts (MoE) at a Glance

A **Dense** model (like a `70B` model) uses every single parameter on every single token. A **Mixture-of-Experts (`MoE`)** model might store `96B` total parameters across many specialist sub-networks, but route each token through only `22B` active parameters. For a single user, `MoE` decodes much faster because it reads fewer weights per token. However, GPU memory must still hold **all `96B` weights**, and at high batch sizes different users activate almost every specialist at once—bringing bandwidth cost right back up.

### Live Calculator

Explore how Hindi fertility, prompt length, or `FP8` vs. `FP16` weights flip the bottleneck between **Decode Bandwidth** and **KV-Cache Memory**:

```calculator
id: session-21-roofline
```

### Trade-Off Table

| Inference Lever | What It Improves | How It Helps | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **Smaller Model (`8B` / Flash)** | Both `TTFT` & `TPOT` | Fewer weights to read and less math per token | **Winner for routing, extraction, and simple Q&A.** | Lower reasoning accuracy on complex multi-clause legal synthesis. |
| **8-bit Weights (`FP8` vs. `FP16`)** | Decode speed + GPU RAM | Cuts weight memory in half (140 GB → 70 GB) and roughly halves low-batch `TPOT` | **#1 Winner for `70B` self-hosting** on 2 × H100 GPUs. | Aggressive 4-bit compression without calibration can hurt tool-calling reliability. |
| **Larger Batch Size** | Total GPU throughput | Shares one 70 GB weight read across more concurrent users | **Winner for offline batch jobs** where slight per-user delay is fine. | Pushing batch size too high stretches `TPOT` past 40 ms and hurts live Goodput. |
| **Compact Payloads & Multilingual Tokenizer** | Cost, `TTFT`, `TPOT` & `KV` RAM | Cuts unnecessary tokens before the prompt ever hits the GPU | **Always apply first** on non-English or JSON-heavy workloads. | Switching to a different model family requires re-running quality evals. |
| **Mixture-of-Experts (`MoE`)** | Low-batch decode speed | Activates only a fraction of parameters per token | **Winner at multi-node scale** needing high quality with fast single-stream speed. | Still needs RAM for *all* total parameters, and large batches hit nearly every expert anyway. |

### Production Failure Stories

#### Failure 1: Huge Prompts Freeze Live Chats Mid-Sentence
On our shared `70B` bank cluster (healthy 28 ms median `TPOT`), a new compliance audit tool starts submitting 60,000-token PDFs into the exact same GPU pool serving live employee chats. Because reading a 60,000-token prompt hogs 100% of GPU math cores for roughly 2 seconds straight, every live chat stream freezes mid-word. Employees assume the app hung, refresh their browser, and trigger retry storms.

- **Detection:** Healthy median `TPOT` (~28 ms) alongside `P99 ITL` (longest single pause between words) spiking above 1,500 ms whenever `prompt_tokens/sec` surges.
- **Fixes:**
  1. Isolate long-document batch jobs onto a separate queue or dedicated model tier away from interactive chat traffic.
  2. In self-hosted engines, enable chunked prefill so giant prompts are sliced into small pieces interleaved with live decode steps (detailed in Week 5, Session 28).

#### Failure 2: Hindi Expansion Silently Quadruples GPU Memory Demand
When the bank copilot expands from English to Hindi—while also sending pretty-printed JSON tool schemas—average token counts rise `2.2×` even though request rate stays flat at 20 QPS. Both input tokens and output steps double, which doubles stream duration and inflates live `KV Cache` memory by more than `4×`, causing sudden out-of-memory evictions and `429` rate-limit errors.

- **Detection:** Track tokens per character (`input_tokens ÷ char_count`) by language, and alert when `TPM` (tokens per minute) or `KV` memory utilization climbs while `QPS` stays flat.
- **Fixes:**
  1. Benchmark multilingual models with large vocabularies (200K+ tokens, such as Gemini or Qwen) on real Hindi traffic and minify JSON tool payloads (`separators=(",", ":")`) to drop 15–30% of whitespace tokens.
  2. Size token quotas and GPU memory using measured tokens per sentence for each language instead of assuming the English rule of 4 characters per token.

### Complete Runnable Code (Python)

This clean, standalone sizer matches the Live Calculator above 1:1—comparing English baseline vs. `2.2×` Hindi fertility and reporting which physical limit binds first:

```python
import math
from dataclasses import dataclass

@dataclass(frozen=True)
class ModelSpec:
    total_params_b: float = 70.0
    active_params_b: float = 70.0
    n_layers: int = 80
    n_kv_heads: int = 8
    head_dim: int = 128
    weight_bytes: float = 1.0  # 1.0 = FP8, 2.0 = FP16
    kv_bytes: float = 2.0      # 2.0 = FP16 KV cache

def size_inference_fleet(
    model: ModelSpec, tp_degree: int = 2, peak_qps: float = 20.0,
    prompt_tokens: int = 3000, output_tokens: int = 300,
    ttft_slo_s: float = 0.8, tpot_slo_s: float = 0.035,
    lang_fertility_mult: float = 1.0, gpu_hbm_gb: float = 80.0,
    gpu_tflops_fp8: float = 1979.0, gpu_bw_gb_s: float = 3350.0,
) -> dict:
    eff_in = int(prompt_tokens * lang_fertility_mult)
    eff_out = int(output_tokens * lang_fertility_mult)

    # Hardware ridge point and single-stream bandwidth floor
    ridge = (gpu_tflops_fp8 * 1e12) / (gpu_bw_gb_s * 1e9)
    active_weight_gb = model.active_params_b * model.weight_bytes
    min_tpot_ms = (active_weight_gb / (gpu_bw_gb_s * tp_degree)) * 1000.0

    # Usable KV memory per replica (reserving 10% for activations)
    kv_bytes_per_tok = 2 * model.n_layers * model.n_kv_heads * model.head_dim * model.kv_bytes
    usable_kv_gb = (gpu_hbm_gb * tp_degree) * 0.90 - (model.total_params_b * model.weight_bytes)
    if usable_kv_gb <= 0:
        return {"binding_limit": "Weights Exceed HBM", "total_gpus": 0}

    # Constraint 1: KV-cache HBM memory via Little's Law
    concurrent_streams = peak_qps * (ttft_slo_s + eff_out * tpot_slo_s)
    kv_gb_per_stream = ((eff_in + eff_out) * kv_bytes_per_tok) / 1e9
    replicas_mem = (concurrent_streams * kv_gb_per_stream) / usable_kv_gb

    # Constraint 2: Decode HBM bandwidth at TPOT SLO
    max_batch_at_slo = max(1, int(((tpot_slo_s * 1000.0) / min_tpot_ms) * 18))
    replica_decode_tok_s = min(max_batch_at_slo / tpot_slo_s, ridge * 12)
    replicas_bw = (peak_qps * eff_out) / replica_decode_tok_s

    binding = "KV-Cache HBM Memory" if replicas_mem >= replicas_bw else "Decode HBM Bandwidth"
    replicas_needed = math.ceil(max(replicas_mem, replicas_bw) * 1.3)
    return {
        "effective_tokens": (eff_in, eff_out),
        "kv_kb_per_tok": round(kv_bytes_per_tok / 1024),
        "concurrent_streams": round(concurrent_streams),
        "replicas_mem": round(replicas_mem, 2),
        "replicas_bw": round(replicas_bw, 2),
        "binding_limit": binding,
        "total_gpus": replicas_needed * tp_degree,
    }

if __name__ == "__main__":
    print("English baseline:", size_inference_fleet(ModelSpec()))
    print("Hindi 2.2x fertility:", size_inference_fleet(ModelSpec(), lang_fertility_mult=2.2))
```

---

## Tier 3 · Interview Mode: LLM Inference Fundamentals (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Almost every GenAI design round hits latency (*"Why does the first word take 4 seconds?"*), sizing (*"How many GPUs do we need?"*), or multilingual cost surprises (*"Why did Hindi triple our bill?"*). Candidates who confuse Prefill with Decode propose fixes that cannot solve the actual bottleneck.
> - **The 10-Second Mental Model:** **"Prefill reads the whole prompt in parallel (compute-bound, sets `TTFT`); Decode writes one token at a time (memory-bandwidth-bound, sets `TPOT`); and per-user `KV Cache` caps how many streams fit in GPU memory."**

### Real-World Project Tie-Ins

1. **Deloitte Multi-Agent Customer Support (`Google ADK`, `FastAPI`, `GKE`):**
   - Keeping end-to-end `P95 TTFT` under 1.8 seconds relied directly on separating Prefill and Decode work: routing short 15-token classification turns to Gemini Flash (fewer active parameters, ~220 ms) and placing static 3,500-token policy instructions at the top of prompts so provider prompt caching skipped repeated Prefill compute on over 85% of turns.
2. **Network18 Financial News & Video Repurposing (`Transformers`, `Gemini`, `Cloud Run`):**
   - For high-volume multilingual entity extraction over regional news feeds, switching from a generative decoder LLM to a 270M-parameter encoder (`XLM-RoBERTa`) removed the slow sequential Decode loop completely (single parallel pass in ~4 ms vs. 400+ ms). On video repurposing, downsampling 4K 60fps clips to 360p at 1 FPS cut visual token waste dramatically while keeping clip selection precision around 84%.

### Q1: "Why is LLM Decode slow compared to Prefill, and how does that change your system design?"

- **What the interviewer is testing:** Whether you connect the two inference phases to the right user-facing metrics (`TTFT` vs. `TPOT`) and pick matching optimizations.
- **How to answer simply:**
  > "During Prefill, all prompt tokens are already known, so the GPU crunches them in parallel and saturates its math cores—that is compute-bound and controls Time to First Token. During Decode, each output token depends on the previous one, so the GPU hauls the entire model's weights out of memory just to generate one token at a time—making Decode memory-bandwidth-bound and controlling Time Per Output Token. That split tells me exactly where to fix latency: to cut `TTFT`, I trim prompt size or cache repeated prompt prefixes; to speed up `TPOT`, I use smaller or 8-bit models and batch users together without overflowing `KV Cache` memory."
- **Likely Follow-Up Probe:** *If batching shares one weight read across users, why not batch 500 users on one GPU?*
  - **Answer:** Two walls hit first: 500 users' `KV Cache` scratchpads overflow GPU memory and force evictions, and very large batches stretch per-step latency past the ~40 ms `TPOT` target, collapsing Goodput.

### Q2: "Walk me through estimating GPUs for a `70B` model at 20 QPS with 3,000 input and 300 output tokens."

- **What the interviewer is testing:** Whether you check **both** memory capacity (`KV Cache` via Little's Law) and decode speed rather than guessing from model size alone.
- **How to answer simply:**
  > "First, I serve `70B` in `FP8` so weights take 70 GB instead of 140 GB. On a 2-GPU H100 replica with 160 GB total memory, reserving 10% for runtime overhead leaves 74 GB for `KV Cache`. With 0.8s `TTFT` and 300 tokens at 35 ms `TPOT`, each stream lasts about 11.3 seconds—so at 20 QPS we have roughly 226 concurrent streams. At 320 KB per token for a `70B` model, 3,300 tokens uses ~1.08 GB per stream, or ~244 GB total—needing 3.3 replicas for memory. For decode speed, 20 QPS × 300 tokens needs 6,000 tokens/sec against ~1,714 SLO-safe tokens/sec per replica—3.5 replicas. Taking the larger constraint and adding 30% headroom gives 5 two-GPU replicas, or 10 H100s."
- **Likely Follow-Up Probe:** *What breaks first if traffic shifts from English to Hindi (`2.2×` tokens)?*
  - **Answer:** The bottleneck immediately flips from decode bandwidth to **KV-Cache memory**, because each stream both holds twice as many tokens and stays alive twice as long—multiplying total memory demand more than `4×`. I'd switch to a high-vocab multilingual model and quantize the `KV Cache` to 8-bit.

### Q3: "Why did setting `temperature = 0` and a fixed seed still return slightly different JSON outputs?"

- **What the interviewer is testing:** Real-world production awareness of GPU floating-point rounding and safe structured-output engineering.
- **How to answer simply:**
  > "Setting `temperature = 0` always picks the highest-scoring token, but GPU floating-point addition isn't perfectly associative—the rounding order changes slightly depending on how many other users happen to be in the same live batch. When two candidate tokens are nearly tied, a tiny `1e-5` shift can flip the winner and cascade into different wording. In production I pair `temperature = 0` with JSON Schema constrained decoding for guaranteed syntax, exact response caching when identical repeatability is required, and rubric-based evals instead of brittle string equality."
- **Likely Follow-Up Probe:** *Why can a Mixture-of-Experts model still run out of memory even though only a quarter of its parameters are active?*
  - **Answer:** GPU memory must still store **100% of the model's weights** across every expert so any token can route to them, and under large concurrent batches users activate nearly every expert on the same step anyway.

### 60-Second Rapid Fire

- **Q: Which hardware limit bounds Prefill vs. Decode?**
  - **A:** Prefill is **compute-bound** (sets `TTFT`); Decode is **memory-bandwidth-bound** (sets `TPOT` / `ITL`).
- **Q: Why does Hindi cost more and run slower than English at the exact same QPS?**
  - **A:** Higher **Tokenizer Fertility** splits Hindi into 2–3× more tokens per sentence, multiplying input cost, `KV Cache` memory, and sequential decode steps.
- **Q: Why does maximizing raw tokens/sec with huge batches hurt Goodput?**
  - **A:** Huge batches push per-token wait time (`TPOT`) past the ~40 ms comfort threshold, so streams fail latency SLOs even though total GPU output looks higher.
