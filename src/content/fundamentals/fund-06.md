# Caching & Rate Limiting Fundamentals

> - **Prerequisites:**
>   - **Fingerprints vs. Meaning-Maps:** A hash (like `SHA-256`) creates a strict digital fingerprint that only matches identical text, while an embedding turns a sentence into coordinates so similar meanings land close together.
>   - **In-Memory Store (Redis):** A fast key-value notepad stored in RAM (`~0.5ms` lookup) that can expire entries automatically on a timer.
>   - **Request vs. Token Quotas:** AI APIs cap both how many calls you make per minute (`RPM`) and how many word-pieces (`tokens`) you process per minute (`TPM`).
> - **Plain-English Core:** Caching avoids paying the AI twice for answers you already computed, and rate limiting stops one noisy user or runaway script from exhausting everyone else's AI budget.
> - **Running Example Product:** An **internal AI HR & policy support assistant for a 20,000-employee company** (`120` peak requests/min, `1,800` prompt tokens + `400` output tokens per call, `2,500ms` model latency, `180 RPM` and `250,000 TPM` per-team quota).

---

## Tier 1 · Fast Track: Caching & Rate Limiting

### The Problem

You launch an internal AI HR assistant for your 20,000-employee company. Each question goes straight to a large language model, waits `2.5 seconds`, and burns `2,200 tokens`. On a quiet Tuesday, everything feels smooth.

On Monday morning, HR emails everyone: *"Health plan enrollment closes Friday."* Within minutes, employees ask the exact same policy questions thousands of times in a row. Latency spikes, your API bill explodes, and one department's overnight bulk script burns the company's shared quota—causing `429 Too Many Requests` errors for everyone else.

### Socratic Ladder: Discovering AI Caching & Rate Limits

**🤔 Question 1: Hundreds of employees just asked the exact same question. Why are we calling the AI every time?**
Save the first answer in a fast RAM notepad under a fingerprint of the question. Next time someone asks identically, return the saved answer in under `1ms` instead of waiting `2.5s` and paying again.
→ Store answers by an **exact fingerprint** and check that notepad before calling the model.

**🤔 Question 2: Employees type differently: "When does health enrollment close?" vs. "last day to pick benefits?". Why did our fingerprint miss?**
Exact fingerprints fail on reworded sentences. Convert each question into meaning coordinates, and if a stored question sits very close in meaning (`>= 94%`), reuse its answer—but double-check hard facts like years (`2024` vs. `2025`), dollar numbers, and `"not"` so similar-sounding questions never return the wrong policy.
→ Reuse **near-meaning answers**, guarded by an **exact numbers-and-facts check**.

**🤔 Question 3: A saved answer's 1-hour timer expires at 9:00 AM, and 400 employees ask at 9:00:01 AM. What goes wrong?**
All 400 see an empty entry at the same instant and fire 400 duplicate calls to the AI at once. Instead, let only the **first** request hold a temporary "I am fetching this" lock while the other 399 wait briefly and share that single result—or refresh popular entries quietly just before they expire.
→ **One leader fetches, everyone else shares** so an expiring timer never triggers a stampede.

**🤔 Question 4: Caching fixes repeats, but one team runs a script asking 1,000 unique questions per minute. How do you protect other teams?**
Give every team an allowance bucket that holds a burst reserve and refills steadily each second. When a team empties its bucket, reject extra calls right at your doorway (`HTTP 429`) before they consume the company's shared AI quota.
→ Give each team a **refilling allowance bucket** so one noisy neighbor cannot starve the rest.

**🤔 Question 5: One question is 100 words, while the next pastes a 40-page handbook—and you don't know the answer's length until it finishes. How do you charge the bucket fairly?**
Charge by **word-pieces (`tokens`)**, not just request count. Like a gas station hold on your card, deduct `input tokens + an estimated output buffer` before calling the model inside one uninterruptible step, then refund unused tokens once streaming ends.
→ **Pre-reserve estimated tokens atomically, then refund the leftover** when the reply finishes.

### Naming What You Just Invented

1. Checking a fast fingerprint notepad before the AI is **L1 Exact Prompt Caching** (`Cache-Aside`).
2. Matching paraphrased questions with a hard-fact safety check is **L2 Semantic Caching with an Entity Guard** (complemented by **L3 Provider Prefix Caching** for shared prompt headers).
3. Letting only one worker regenerate an expired key is **Singleflight Coalescing** (stopping a **Cache Stampede**).
4. Each team's refilling allowance is a **Token Bucket Rate Limiter** enforcing both `RPM` and `TPM`.
5. Deducting upfront and crediting back leftovers inside Redis is **Atomic Lua Pre-Authorization + Post-Stream Reconciliation**.

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** Save answers you already worked out so you don't repeat the same work, and give every team a fair allowance jar so nobody hogs the AI.
- **One Paragraph (Explain to a Non-Backend Engineer):** Calling an AI model takes seconds and costs money per word-piece, so we check fast memory caches first—both for identical questions and reworded ones with matching dates and numbers. When a popular answer expires, only one request refreshes it while others wait. Meanwhile, we cap each team with a token allowance that reserves expected word-pieces upfront and refunds unused capacity after streaming.
- **Engineer Version:** Production AI gateways layer an **L1 `SHA-256` exact cache** (`~0.5ms`), an **L2 namespace- and ACL-scoped semantic vector cache** (`cosine >= 0.94` plus deterministic entity/year/negation verification, `~20ms`), and **L3 static-prefix KV caching**, coalescing misses with **Singleflight** (`SET NX`) and jittered soft/hard TTLs while enforcing dual **`RPM` + `TPM` token buckets** via atomic Redis Lua scripts with pre-auth reservation and post-stream reconciliation.

### 3-Point Recap

- **Layer 3 AI caches in order:** L1 exact hash (`0.5ms`), L2 semantic vector cache scoped by tenant + entity match (`~20ms`), and L3 static-prefix prompt ordering.
- **Prevent stampedes:** Coalesce concurrent cold misses with a `Singleflight` lock and add jitter to TTLs so popular keys never expire together.
- **Enforce `RPM` and `TPM` atomically:** Run token refill, pre-auth deduction (`input + P90 output`), and post-stream refunds inside Redis Lua scripts so concurrent pods cannot race.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

### Visual Blueprint

Follow one request to the 20,000-employee HR assistant through rate limiting and all 3 cache layers:

1. **Step 1 (Count & Pre-Auth):** Count `input_tokens` locally (`<1ms`) and run an atomic Redis Lua script checking `RPM` and `TPM` (`input + est_output`).
2. **Step 2 (L1 Exact Cache):** Hash normalized prompt + tenant + role; on hit (`0.5ms`), refund reserved tokens and reply.
3. **Step 3 (L2 Semantic Cache + Entity Guard):** Embed query and search tenant namespace (`cosine >= 0.94`); verify years/numbers/negations match before returning (`~20ms`).
4. **Step 4 (Singleflight Lock):** Acquire `SET lock:hash NX EX 15` so only one worker calls the LLM on a cold miss.
5. **Step 5 (L3 Prefix + Stream):** Send static policy prefix first so provider KV caching discounts repeated instructions.
6. **Step 6 (Reconcile & Populate):** Credit unused output tokens back to Redis `TPM` and store caches with jittered TTLs.

```mermaid
flowchart TD
    Req["1. Incoming HR Query\nCount Input Tokens Locally"] --> Lua{"Atomic Redis Lua\nRPM and TPM Pre-Auth?"}
    Lua -->|No - Limit Hit| Reject["Return HTTP 429\nWith Retry-After"]
    Lua -->|Yes - Reserved| L1{"2. L1 Exact Cache\nSHA-256 Match?"}
    L1 -->|Hit - 0.5ms| Refund["Refund Unused Tokens\nReturn Cached Answer"]
    L1 -->|Miss| L2{"3. L2 Semantic Cache\nCosine >= 0.94 + Facts Match?"}
    L2 -->|Hit - 20ms| Refund
    L2 -->|Miss| Lock{"4. Singleflight Lock\nSET NX EX 15"}
    Lock -->|Waiter| Wait["Wait for Leader Result"]
    Wait --> Refund
    Lock -->|Leader| L3["5. L3 Prefix Cache + LLM\nStatic Policy First"]
    L3 --> Post["6. Post-Stream Refund\n& Cache With Jittered TTL"]
```

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Fast RAM fingerprint match | **L1 Exact Cache (`Cache-Aside`)** | Checks Redis by `SHA-256` hash of normalized prompt and tenant before calling the LLM. |
| Meaning-based answer reuse | **L2 Semantic Cache** | Finds paraphrased prior questions via embeddings inside the same tenant and role namespace. |
| Hard-facts safety check | **Entity & Negation Guard** | Regex/token gate confirming years, numbers, and `"not"` match before serving a semantic hit. |
| Reuse static prompt header | **L3 Prefix / KV Cache** | Keeps static instructions and tools at the top of prompts so the GPU skips recomputing them. |
| Only one worker fetches | **Singleflight Coalescing** | Uses a short Redis lock so concurrent cold misses share one upstream model call. |
| Expiring-key traffic spike | **Cache Stampede** | Sudden burst of duplicate LLM calls when a hot cache entry expires under concurrent load. |
| Refilling team allowance | **Token Bucket (`RPM + TPM`)** | Rate limiter tracking both requests/min and word-pieces/min with burst headroom. |
| Gas-pump hold + refund | **Pre-Auth & Reconciliation** | Reserves `input + P90 output` tokens upfront, then refunds leftover output tokens post-stream. |

### 60-Second Rapid Fire

- **Q: Why does a semantic cache fail on "2024 benefits" vs. "2025 benefits" without extra checks?**
  - **A:** Embeddings score overall topic similarity (`~0.97` cosine) and blur single digits, so you must verify numbers, years, and negations deterministically.
- **Q: Why must Redis check and deduct `TPM` inside a Lua script instead of Python `GET` + `SET`?**
  - **A:** Concurrent API pods reading the same old balance in Python race and overdraft the quota (`TOCTOU`), whereas Redis runs Lua scripts single-threaded and atomically.
- **Q: How do you maximize L3 provider prefix cache hits?**
  - **A:** Place static system instructions and tool schemas at token `0` and put dynamic timestamps, user IDs, and the current question at the very end.

---

## Tier 2 · Deep Dive: Caching & Rate Limiting (Optional)

### The Numbers Behind Each Step

All numbers below come directly from our **20,000-employee internal AI HR & policy support assistant** (`120` incoming requests/min peak, `1,800` input tokens + `400` actual output tokens, `2,500ms` raw LLM latency, `180 RPM` and `250,000 TPM` per-department limit).

1. **Layered Cache Math — "The Desk Cheat Sheet":**
   - *Analogy:* Keep exact sticky notes on your desk (`L1`, `0.5ms`), a tabbed binder beside you (`L2`, `20ms`), and only walk across town to the archive (`LLM`, `2,500ms`) for truly new questions.
   - **Where the analogy breaks:** Unlike physical binders that ignore who is asking, an L2 semantic cache must strictly partition lookups by `tenant_id` and `rbac_role` so interns never inherit executive answers.
   - With `15%` L1 exact hits (`0.5ms`), `25%` L2 semantic hits (`20ms`), and `60%` misses reaching the LLM (`2,500ms`):
     - `effective_llm_rpm = 120 × (1 - 0.15 - 0.25) = 72 calls/min` (saving `40%` of upstream LLM spend).
     - `effective_latency = (0.15 × 0.5) + (0.25 × 20) + (0.60 × 2,500) ≈ 1,505 ms`.
   - **Break-Even Rule for Semantic Caching:** Because L2 adds `~20ms` (`15ms` embedding + `5ms` vector lookup) on misses, it only lowers average latency when `hit_rate > 20ms ÷ 2,500ms = 0.8%`.

2. **Pre-Auth Hold & Dual Quota Math — "The Gas Station Hold":**
   - *Analogy:* A gas pump places a temporary `$100` hold before fueling because it does not know if your tank takes `$35` or `$85`, then settles the exact charge when you hang up the nozzle.
   - **Where the analogy breaks:** A gas pump settles for one car at a time, whereas 20 FastAPI pods hit Redis concurrently and must run refill, reserve, and refund atomically in Lua to avoid overdrafts.
   - Each LLM call has `1,800` input tokens and pre-authorizes `est_output = 800` tokens (`P90` estimate) → `reserved = 2,600 tokens`.
   - After streaming `400` actual output tokens (`2,200` total), the gateway refunds `2,600 - 2,200 = +400 tokens`.
   - At `72` LLM calls/min: `RPM` utilization = `72 ÷ 180 = 40%`; `TPM` utilization = `(72 × 2,200) ÷ 250,000 = 158,400 ÷ 250,000 = 63.4%`. Here **`TPM Quota` is the binding limit**—unless prompts shrink to short `250-token` classifications at `260 req/min`, which flips **`RPM Quota` to binding** (`87%` vs `23%`).

3. **Stampede Protection Math — "The Designated Shopper":**
   - *Analogy:* When the office coffee pot empties, one coworker brews a fresh pot while everyone else waits a few seconds instead of 50 people starting 50 separate pots.
   - **Where the analogy breaks:** If the designated coworker leaves the kitchen mid-brew, everyone waits until timeout; in code, a `Singleflight` Redis lock uses an automatic `15s` TTL and falls back cleanly.
   - Without `Singleflight`, 400 open-enrollment hits during a `2.5s` cold miss fire `400 × 2,200 = 880,000 tokens`, instantly exceeding the `250,000 TPM` limit by `3.5×`. With `Singleflight` + `±10%` TTL jitter (`3,600s ± 360s`), upstream burn stays at `1 × 2,200 tokens`.

### Live Calculator

```calculator
id: fund-06-rate-cache
```

### Trade-Off Table

| Mechanism | Typical Overhead | Biggest Win | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **L1 Exact Cache** *(Redis `SHA-256`)* | `~0.5ms` RAM read | `100%` LLM cost saved on repeats | **Winner for deterministic flows:** FAQ chips, classification (`temp=0`), duplicate retries. | Low hit rate on free-form chat unless whitespace and casing are normalized. |
| **L2 Semantic Cache** *(Vector + Entity Guard)* | `~15–25ms` embed + search | Catches `20–45%` paraphrased queries | **Winner for internal HR/support RAG** where employees rephrase identical questions. | Year/number/negation collisions (`2024` vs `2025`) or cross-role data leaks if not namespace-scoped. |
| **L3 Prefix / KV Cache** *(Static-First Prompts)* | `0ms` gateway overhead | Cuts `TTFT` and input cost on long contexts | **Winner for multi-turn agents & PDFs** sharing `2K–50K` static policy/tool headers. | Dynamic timestamps at line 1 invalidate `100%` of the cached prefix downstream. |
| **Token Bucket (`RPM + TPM` Lua)** | `<0.3ms`, `~64B`/tenant | Allows healthy bursts while capping average burn | **#1 Winner for LLM gateways** handling `100` to `50,000+` token prompts fairly. | Using separate Python `GET` + `SET` calls lets parallel bursts overdraft `10×`. |
| **Sliding Window Log** *(Redis `ZSET`)* | `1–3ms`, stores all timestamps | Exact millisecond enforcement | **Only low-volume security checks** (auth, password reset) under `<20 RPM`. | Stores every timestamp per tenant—memory explodes at high throughput. |

### Production Failure Stories

#### Failure 1: Semantic Cache False-Positive ("2024 vs. 2025 Policy") & RBAC Leak
At 9:15 AM, an HR partner asks *"What is the 2024 parental leave carryover cap?"* and the semantic cache saves the answer (`5 days`). Ten minutes later, an intern asks *"What is the 2025 parental leave carryover cap?"* Because dense embeddings focus on topic words rather than single digits, both questions score `0.97` cosine similarity, and the cache serves outdated 2024 rules—or worse, returns an executive-only severance policy to a general employee when the index is not filtered by role.

- **Detection:** Track user thumbs-down rate and citation-mismatch flags grouped by `cache_tier="L2_SEMANTIC"`, plus an async canary comparing regex-extracted numbers and entities between incoming and matched queries.
- **Fixes:**
  1. Partition every L1 key and L2 vector search by `tenant_id:rbac_role:kb_version` so unauthorized documents are structurally invisible.
  2. Enforce a deterministic `<1ms` entity/number/negation verification check: if extracted years, currency values, tickers, or `"not"`/`"never"` tokens differ, force a cache miss.

#### Failure 2: Non-Atomic Rate Limit Race & Cold-Cache Reboot Stampede
An engineer implements rate limiting in Python using `if await redis.get(key) >= cost: await redis.decrby(key, cost)`. When an internal script fires `50` parallel `4,000-token` requests in the same millisecond, all `50` API pods read the same `5,000-token` balance simultaneously and let `200,000` tokens through on a `5,000-token` remaining budget (`40×` overdraft). Minutes later, a Redis node restart drops L1/L2 hit rates to `0%`, sending `100%` of traffic to the model at once and triggering global `429` throttling.

- **Detection:** Alert when upstream provider billed tokens (`gen_ai.usage.total_tokens/min`) exceed configured bucket limits, or when `cache_hit_ratio` drops sharply alongside rising HTTP `429` rates.
- **Fixes:**
  1. Move refill, check, pre-auth deduction, and post-stream refund entirely into **atomic Redis Lua scripts (`EVALSHA`)** so concurrent pods serialize cleanly.
  2. Pair `Singleflight` locks with `±10%` TTL jitter and `Stale-While-Revalidate` (soft TTL before hard TTL), plus priority pools reserving `70%` of quota exclusively for interactive human chat.

### Complete Runnable Code (Python)

This standalone simulator matches the Live Calculator above 1:1—computing cache-adjusted LLM load, pre-auth + post-stream token reconciliation, `RPM` vs. `TPM` binding limit, and effective latency:

```python
from dataclasses import dataclass

@dataclass
class GatewayConfig:
    requests_per_min: float = 120.0
    input_tokens: int = 1800
    est_output_tokens: int = 800
    actual_output_tokens: int = 400
    l1_exact_hit_pct: float = 15.0
    l2_semantic_hit_pct: float = 25.0
    llm_latency_ms: float = 2500.0
    max_rpm: float = 180.0
    max_tpm: float = 250_000.0

def evaluate_gateway(cfg: GatewayConfig) -> dict:
    l1 = min(1.0, max(0.0, cfg.l1_exact_hit_pct / 100.0))
    l2 = min(1.0 - l1, max(0.0, cfg.l2_semantic_hit_pct / 100.0))
    miss_frac = max(0.0, 1.0 - l1 - l2)
    effective_llm_rpm = cfg.requests_per_min * miss_frac

    # Gas-pump pre-auth deduction upfront, then refund unused output tokens
    reserved = cfg.input_tokens + cfg.est_output_tokens
    actual = cfg.input_tokens + cfg.actual_output_tokens
    settled_tpm = effective_llm_rpm * actual

    # Compare RPM vs TPM utilization (in production: atomic Redis Lua script)
    rpm_util = (effective_llm_rpm / max(1.0, cfg.max_rpm)) * 100.0
    tpm_util = (settled_tpm / max(1.0, cfg.max_tpm)) * 100.0
    binding = "TPM Quota" if tpm_util >= rpm_util else "RPM Quota"
    eff_latency = (l1 * 0.5) + (l2 * 20.0) + (miss_frac * cfg.llm_latency_ms)
    return {
        "llm_rpm": round(effective_llm_rpm, 1),
        "settled_tpm": round(settled_tpm),
        "refund_tokens": reserved - actual,
        "rpm_util_pct": round(rpm_util, 1),
        "tpm_util_pct": round(tpm_util, 1),
        "binding_limit": binding,
        "over_limit": effective_llm_rpm > cfg.max_rpm or settled_tpm > cfg.max_tpm,
        "effective_latency_ms": round(eff_latency, 1),
        "break_even_pct": round((20.0 / max(1.0, cfg.llm_latency_ms)) * 100.0, 2),
    }

if __name__ == "__main__":
    print("HR Assistant:", evaluate_gateway(GatewayConfig()))
    print("Short Prompts:", evaluate_gateway(GatewayConfig(requests_per_min=260, input_tokens=250, actual_output_tokens=120, est_output_tokens=300)))
```

---

## Tier 3 · Interview Mode: Caching & Rate Limiting (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Standard web caching (`GET /user/42`) and `RPM` limits break on GenAI because natural-language prompts rarely repeat verbatim and single LLM requests vary `1,000×` in token cost. Interviewers look for **semantic safety guards**, **static-first prefix ordering**, and **atomic token-aware rate limiting**.
> - **The 10-Second Mental Model:** **"Layer L1 exact hash, L2 RBAC- and entity-guarded semantic cache, and L3 static-first prefix caching; coalesce misses via Singleflight; enforce dual `RPM + TPM` token buckets atomically in Redis Lua with pre-auth holds and post-stream refunds."**

### Real-World Project Tie-Ins

1. **Deloitte Multi-Agent Support & Asset Discovery Chatbot (`ChromaDB`, `Google ADK`, `FastAPI`, `GKE`):**
   - Consultants searching presentation slides and customers chatting on GKE asked recurring policy and account questions, while sub-agent loops could spike above `25,000` tokens in one turn.
   - Partitioning **L1 + L2 caches** by practice group, RBAC role, and slide-deck version prevented cross-team leaks, while **atomic Redis Lua `TPM` buckets** with priority pools stopped batch evaluations from throttling live support (`$1.3M+` annual savings).
2. **Network18 Sales Intelligence RAG Platform (`Gemini`, `Cloud Run`):**
   - Multiple sales reps frequently requested briefs on the same major advertiser right before 9:00 AM meetings. **Singleflight coalescing** collapsed 10 concurrent clicks into 1 Gemini + scraper execution, and placing static advertiser filings at the front unlocked **Gemini Context / Prefix Caching**, cutting pre-call research time from hours to minutes.

### Q1: "How is rate limiting an LLM API different from a normal REST API when output length is unknown before streaming?"

- **What the interviewer is testing:** Whether you limit tokens (`TPM`), not just requests (`RPM`), and prevent concurrency races during streaming.
- **How to answer simply:**
  > "On a standard REST API, most requests cost similar CPU, so limiting requests per minute (`RPM`) works well. On an LLM API, one chat turn costs 100 tokens while another pastes a 50-page PDF, so I enforce both `RPM` and `TPM` inside an atomic Redis Lua token bucket. Because we know exact `input_tokens` locally before calling the model, we use a gas-pump pre-authorization pattern: the Lua script deducts `input_tokens + P90_estimated_output` upfront, and once the stream finishes with the exact token count, a second atomic call refunds any unused output tokens back into the tenant's bucket."
- **Likely Follow-Up Probe:** *Why put that math in a Redis Lua script instead of Python `GET` and `SET`?*
  - **Answer:** Under concurrent traffic, 20 FastAPI pods running `GET` at the same millisecond all read the old balance and allow requests through (`TOCTOU` race), overdrafting quota by `10–20×`. Redis executes a Lua script single-threaded in `<0.2ms`, making check-and-deduct strictly atomic.

### Q2: "Your L2 Semantic Cache has a 0.94 cosine threshold, yet it returned 2024 financial numbers for a 2025 query. How do you fix this?"

- **What the interviewer is testing:** Practical understanding of bi-encoder embedding blind spots (digits, dates, negations, and RBAC boundaries).
- **How to answer simply:**
  > "Dense embeddings summarize overall topic, so changing a single digit like `2024` to `2025` or adding the word `not` often still scores `0.96+` cosine similarity. Raising the threshold to `0.99` isn't the answer because it kills paraphrase hit rates. Instead, I put two deterministic guards in front of every L2 semantic hit: first, partition vector lookups by `tenant_id`, `rbac_role`, and `kb_version` so users can never see unauthorized or stale-index answers; second, extract numbers, years, tickers, and negation words in under a millisecond and reject the cache hit unless every extracted entity matches identically."
- **Likely Follow-Up Probe:** *When one source PDF updates in RAG, how do you invalidate only affected cache entries?*
  - **Answer:** Whenever caching a RAG answer, store a reverse index set in Redis (`SADD doc_cache_refs:{doc_id} {cache_key}`). When `doc_id` re-indexes, run `UNLINK` asynchronously on just those linked keys instead of flushing Redis.

### Q3: "How do you stop a cache stampede at 9:00 AM when a popular summary key expires and 400 users hit it simultaneously?"

- **What the interviewer is testing:** Knowledge of `Singleflight` request coalescing and `Stale-While-Revalidate` with jittered TTLs.
- **How to answer simply:**
  > "If 400 requests see an expired key at the same millisecond, all 400 hit the LLM together and can blow past our regional `TPM` quota. I combine two patterns: first, `Singleflight` using `SET lock:{key} NX EX 15` so only one leader worker calls the LLM while concurrent followers wait briefly for its result; second, for ultra-hot keys I use `Stale-While-Revalidate`—storing a `55-minute` soft TTL inside a `60-minute` hard TTL with random jitter—so once the soft TTL passes, users still get an instant `<1ms` reply while one background task refreshes the cache ahead of expiration."
- **Likely Follow-Up Probe:** *What happens if the Singleflight leader pod crashes while followers are waiting?*
  - **Answer:** Followers wait with a bounded `2–3 second` timeout (or Pub/Sub wait); if the lock expires or times out without a result, either one follower takes over or the gateway falls back to serving the last-known stale value or calling the model once.
