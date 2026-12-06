# Context Engineering: Token Budgets, Ordering, Compression, Citations & Structured Outputs

> - **Prerequisites:**
>   - **Tokens & Prefill Cost (`session-21`):** Every token added to the prompt increases `TTFT` and cost, and static prompt prefixes can be cached across requests.
>   - **Hybrid Retrieval & Advanced RAG (`session-06`, `session-25`):** Retrieval hands us ranked candidate chunks—now we must pack them into a finite prompt window cleanly.
> - **Plain-English Core:** Even with perfect retrieval, cramming messy chunks, long chat logs, and vague tool schemas into an LLM causes hallucinations, forgotten facts, and broken JSON—so context engineering treats the prompt window like a strict, ordered, cache-friendly memory budget.
> - **Running Example Product:** A customer-support and research copilot assembling system rules, chat history, retrieved chunks, and tool outputs inside a strict 16,000-token context budget.

---

## Tier 1 · Fast Track: Context Engineering

### The Problem

Your retrieval pipeline finds the exact right policy chunks, and your LLM supports a 128K-token window. Yet in production, four frustrating bugs keep appearing:

1. **Silent truncation:** On long support threads, huge tool JSON responses push the user's actual question or the best retrieved chunk off the end of the budget.
2. **"Lost in the middle":** When you dump 15 retrieved chunks into the prompt, the model accurately cites chunk #1 and chunk #15, yet mysteriously ignores the critical exception sitting in chunk #8.
3. **Fake citations & bluffing:** When no retrieved chunk answers the question, the model politely invents a policy number and attaches `[Source 2]` even though Source 2 never said that.
4. **Broken JSON & bad tool calls:** Your backend crashes because the LLM wrapped JSON in Markdown fences or hallucinated a tool parameter name when given 35 overlapping tools.

### How It Works: Step by Step

#### 1. Treat the Context Window as a Fixed Token Budget

Never concatenate strings and hope they fit. Treat your prompt like RAM with **explicit per-slot budgets**—for example, inside a 16,000-token target budget (kept lean for fast `TTFT` and low cost even if the model supports 128K):

- **System Prompt + Tool Schemas:** 2,000 tokens (fixed, always kept).
- **Conversation History:** 3,000 tokens (rolling summary + last 4 raw turns).
- **Retrieved Chunks + Tool Outputs:** 8,500 tokens (highest-ranked unique evidence, deduplicated).
- **Current User Question:** 500 tokens (never truncated).
- **Output Reserve:** 2,000 tokens (explicitly reserved so the reply never gets cut off mid-sentence!).

If retrieved evidence exceeds 8,500 tokens, drop the lowest-ranked chunks cleanly rather than letting history or tool noise push out the system rules or top evidence.

#### 2. Order Sections for Both Caching and Attention

Where you place text inside the prompt changes **both speed and accuracy**:

- **Static Prefix First (Cache-Friendly Layout):** Put unchanging content—system instructions, safety rules, and tool schemas—at **token 0**. Put dynamic content—current timestamp, user ID, chat history, retrieved chunks, and the latest question—at the **end**. Putting a live timestamp on line 1 invalidates 100% of provider prompt caching on every single call! *(Week 5, Session 15 covers the GPU KV-cache mechanics behind prefix caching.)*
- **Beat "Lost in the Middle":** Language models pay sharpest attention to the **very beginning** and **very end** of retrieved evidence, and weaker attention to the middle. After deduplicating chunks, place your #1 highest-scoring chunk at the top of the evidence block, #2 at the bottom, and lower-priority context in the middle—and keep total chunks lean (5–10 strong chunks beat 30 noisy ones).

#### 3. Compress History & Evidence Before Overflow Hits

Long support chats and verbose API responses eat token budgets quickly. Two clean compression patterns preserve signal without losing facts:

- **Rolling Conversation Summaries:** Keep the last 3–4 turns verbatim so recent details stay sharp, and compress older turns into a compact running summary of confirmed facts (`user_tier`, `order_id`, `tried_steps`).
- **Extractive / Tool-Output Trimming:** Strip irrelevant JSON fields from CRM/API tool payloads (keep only `status`, `amount`, `eligible_for_refund` instead of 80 raw database columns) and trim duplicate sentences across overlapping retrieved chunks.

#### 4. Enforce Grounded Citations, Refusals & Reliable Structured Outputs

Two lightweight engineering contracts stop fake citations and broken JSON:

- **Citation Grounding & Honest Refusal:** Give every chunk a short numeric tag (`[1]`, `[2]`, `[3]`) inside `<evidence>` tags. Instruct the model to attach `[n]` after every factual claim—and explicitly permit *"I do not have enough evidence in the provided sources to answer this"* when evidence is absent. Verify in code that every cited `[n]` actually exists in the retrieved list!
- **Structured Outputs & Tool Reliability:** Never rely on `"Please reply in JSON"` alone. Use **Constrained Decoding** (enforcing a strict `JSON Schema` during token sampling so invalid syntax is mathematically impossible), paired with **business-rule validation** (`Pydantic`) in code—because valid JSON can still contain an illegal `$99,000` refund! Keep tool catalogs small (ideally 5–12 clear tools per agent) with crisp descriptions, concrete examples, and actionable error messages so the model can self-correct on retry.

### Visual Blueprint

Trace our deterministic **Context Builder** assembling a 16,000-token prompt from raw inputs to verified structured output:

1. **Step 1 (Pin Static Prefix):** Place static system prompt and tool schemas at token 0 for maximum prompt caching.
2. **Step 2 (Compress History):** Combine a rolling summary of older turns with the last 4 raw turns (<= 3,000 tokens).
3. **Step 3 (Pack & Order Evidence):** Deduplicate retrieved chunks, strip noisy tool fields, tag `[1]..[N]`, and place top-ranked chunks at the edges (`<= 8,500` tokens).
4. **Step 4 (Reserve Output & Generate):** Append the user query, reserve 2,000 output tokens, and call the LLM with `JSON Schema` constrained decoding.
5. **Step 5 (Verify Citations & Business Rules):** Validate schema values and verify every `[n]` citation maps to a real retrieved chunk before returning.

```mermaid
flowchart LR
    SYS["1. Static Prefix\nSystem + Tools - 2K"] --> CB["Context Builder\n16K Token Budget"]
    HIS["2. Rolling Summary\n+ Last 4 Turns - 3K"] --> CB
    EV["3. Deduped Evidence\nEdges-First + Tags - 8.5K"] --> CB
    Q["User Query - 0.5K\n+ 2K Output Reserve"] --> CB
    CB --> LLM["4. LLM + Constrained\nJSON Schema Decoding"]
    LLM --> VAL["5. Code Validator\nCitation IDs + Business Rules"]
```

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Fixed token slices per section | **Context Token Budget** | Explicit token caps for system rules, history, evidence, query, and output reserve so nothing overflows silently. |
| Weak recall in middle chunks | **Lost in the Middle** | Attention drop where LLMs miss facts buried in the middle of long retrieved lists compared to the start/end. |
| Static text first for caching | **Cache-Friendly Prefix Layout** | Placing unchanging instructions and tool schemas at token 0 and dynamic variables at the end to enable prompt caching. |
| Compact older chat turns | **Rolling Summary Compression** | Keeps recent turns verbatim while summarizing older conversation turns into compact confirmed facts. |
| Verifiable `[1]` source links | **Citation Grounding** | Mapping every factual claim to explicit retrieved chunk IDs (`[1]`, `[2]`) and refusing when proof is absent. |
| Guaranteed valid JSON syntax | **Constrained Decoding** | Masks invalid tokens at generation time using a `JSON Schema` grammar so output syntax never breaks. |
| Clean tool contracts | **Function Calling Reliability** | Small, non-overlapping tool sets with clear schemas, examples, and recoverable error messages. |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** Pack the AI's desk neatly—keep permanent rules in the same top spot, put the most important notes on top and bottom, throw away filler, and require a strict form with source numbers for every fact.
- **One Paragraph (Explain to a Non-Backend Engineer):** Even great search fails if you dump messy chunks into the prompt. Context engineering assigns strict token budgets to system rules, summarized chat history, and deduplicated evidence, places unchanging instructions first so caching works, puts the strongest evidence at the edges so facts aren't missed, and pairs strict JSON schemas with citation checks in code.
- **Engineer Version:** A deterministic Context Builder allocates explicit per-slot token budgets (including output reserve), enforces a static-first prefix layout for prompt caching, applies edge-weighted chunk ordering and rolling history compression, and pairs `JSON Schema` constrained decoding with post-generation citation and business-rule validation.

### 3-Point Recap

- **Budget and order every token deliberately:** Pin static instructions/tools at token 0 for caching, reserve output tokens explicitly, and place top-ranked chunks at the start and end of the evidence block to beat "lost in the middle."
- **Trim noise before stuffing:** Compress older chat history into rolling summaries, strip unused fields from tool JSON outputs, and pass 5–10 sharp deduplicated chunks instead of 30 noisy ones.
- **Constrained decoding fixes syntax, not logic:** Always pair `JSON Schema` constrained decoding with deterministic code checks for business rules (like refund caps) and valid `[n]` citation IDs.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

---

## Tier 2 · Deep Dive: Context Builder Architecture, Prefix Caching & Schema Traps (Optional)

In Tier 1, we saw the building blocks of clean context engineering. Now let's inspect the exact trade-offs behind prefix layout, compression, and constrained decoding—and build a real, deterministic **Context Builder** in Python.

### Mechanics & Numbers Behind Each Step

#### 1. Static-First Layout — "The Laminated Restaurant Menu"

- *Analogy:* A restaurant prints its permanent menu once and writes today's date on a separate chalkboard—rather than reprinting 500 menus every morning just to change the date on page 1.
- **Where the analogy breaks:** Provider prompt caches match strictly **byte-for-byte from token 0**—a single dynamic line (`Current time: 2026-12-06 14:15:02` or `User: Alice`) at line 1 invalidates 100% of the cached 3,500-token system prompt and tool definitions downstream!

Watch the concrete savings on our **support copilot** (`3,500` static system + tool tokens, `4,500` dynamic history + RAG tokens):
- **Broken layout** (`timestamp` on line 1): `0%` prefix cache hit → pays full prefill compute and full input cost on all 8,000 tokens every turn.
- **Static-first layout** (`system + tools` at token 0, `timestamp + user + history + chunks + query` after): `3,500 ÷ 8,000 = 43.8%` of input tokens hit prompt cache on every repeat turn, cutting input cost and prefill `TTFT` dramatically with **zero quality change**.

#### 2. Edge-Weighted Ordering & Compression — "Packing a Carry-On Suitcase"

- *Analogy:* Packing for a trip works best when you assign fixed compartments (clothes, cables, toiletries) instead of shoving everything in until the zipper bursts.
- **Where the analogy breaks:** Unlike clothes where order rarely matters, LLMs exhibit a U-shaped attention curve—strong recall on chunks placed near the **start** and **end** of the evidence block, weaker recall in the middle.

Clean **edge-ordering rule** for `N` ranked chunks `[c1, c2, c3, c4, c5, c6]` (where `c1` is highest-ranked):
- Place odd ranks at the front and even ranks at the back: `[c1, c3, c5, c6, c4, c2]`.
- Your two strongest pieces of evidence (`c1` and `c2`) sit at the exact attention peaks!

#### 3. Constrained Decoding vs. Semantic Validation — "Spellcheck vs. Fact-Check"

- *Analogy:* Constrained decoding is a strict form that only lets you type digits in the `"Refund Amount"` box—it guarantees valid format, not that the number is legal!
- **Where the analogy breaks:** Over-constraining a schema (for example, forcing the model to output `"decision": "APPROVE"` *before* writing its `"reasoning"` field) actually **hurts reasoning accuracy** because the model has to commit to an answer before thinking! Always place a short `"reasoning"` or `"evidence_quotes"` field *before* `"final_answer"` or `"tool_call"` in your JSON schema.

### Trade-Off Table

| Context Technique | Latency / Cost Impact | Quality Impact | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **Static-First Prefix Layout** | Cuts `TTFT` & input bill 30–75% | Zero quality downside | **Always enable on every production LLM app.** | Putting `now()` or `user_id` at line 1 breaks 100% of prefix caching. |
| **Rolling History Summary** | Saves 60–80% history tokens | Preserves key state across 20+ turns | **Winner for long support & coding threads.** | Summarizing aggressively can drop exact order IDs—keep last 3–4 turns raw! |
| **Edge-Weighted Chunk Ordering** | 0 ms overhead | Lifts factual recall in 8–15 chunk prompts | **Always apply after Stage 2 reranking.** | Still cannot rescue 40 noisy chunks—trim to top 5–10 first. |
| **Constrained Decoding (`JSON Schema`)** | Near-zero latency overhead | 100% valid syntax, zero parse crashes | **Mandatory for APIs, extractors, and tool calls.** | Putting `answer` before `reasoning` hurts accuracy; still needs business-rule checks! |
| **Prompt Versioning + Golden Evals** | Zero runtime cost | Prevents silent regressions on prompt edits | **Mandatory before shipping any prompt change.** | Treating prompts as untracked strings inside Python files causes un-debuggable drift. |

### Production Failure Stories

#### Failure 1: Dynamic Timestamp Breaks Caching & Schema Order Hurts Accuracy
An engineer adds `Today is {datetime.now().isoformat()}` to line 1 of a 4,000-token system prompt and enables strict JSON output `{"refund_approved": bool, "refund_usd": float, "reason": str}`. Overnight, provider prompt-cache hit rate drops from 88% to **0%** (doubling API spend), approval accuracy drops 8% because the model picks `refund_approved` *before* generating `reason`, and a valid JSON payload approves a `$4,500` refund when company policy caps automated refunds at `$500`!

- **Detection:** Monitor `cached_input_tokens ÷ total_input_tokens` (alert if `< 50%` on steady routes) and track business-rule violation counts in post-LLM validators.
- **Fixes:**
  1. Move `current_date` and `user_id` into the final user message turn, keeping lines 0–4,000 byte-identical across requests.
  2. Reorder the JSON schema so `evidence_quotes` and `reasoning` appear *before* `refund_approved`, and enforce hard policy limits (`refund_usd <= 500`) in deterministic Python code—never trusting the LLM alone.

#### Failure 2: Phantom Citations & Unanswerable Bluffing
A legal RAG assistant is asked about a clause missing from the knowledge base. Instead of refusing, it invents a plausible answer and attaches `[Source 3]`—even though Source 3 was about an unrelated topic, or worse, cites `[Source 7]` when only 5 chunks were retrieved!

- **Detection:** Automated post-generation citation check logging `invalid_citation_id_rate` plus offline eval on an **unanswerable question slice** (20% of golden set) measuring false-answer rate.
- **Fixes:**
  1. Require the model to output `{ "supported": bool, "citations": [int], "answer": str }` with explicit refusal instructions whenever `supported == false` or reranker scores fall below threshold.
  2. Run a deterministic post-check stripping/flagging any citation ID outside `1..len(chunks)` and triggering a groundedness retry if an answer makes claims with zero valid citations.

### Complete Runnable Code (Python)

This clean, standalone **Context Builder** enforces per-slot token budgets, static-first prefix ordering, chunk deduplication, edge-weighted ordering (beating "lost in the middle"), and deterministic citation verification:

```python
import re
from dataclasses import dataclass

@dataclass(frozen=True)
class RetrievedChunk:
    chunk_id: str
    score: float
    text: str

def est_tokens(text: str) -> int:
    return max(1, (len(text) + 3) // 4)

def edge_order_chunks(chunks: list[RetrievedChunk]) -> list[RetrievedChunk]:
    # Place highest-ranked chunks at start and end to counter 'lost in the middle'
    ranked = sorted(chunks, key=lambda c: c.score, reverse=True)
    return ranked[0::2] + list(reversed(ranked[1::2]))

def build_context_messages(
    static_system_prompt: str, rolling_summary: str, recent_turns: list[str],
    chunks: list[RetrievedChunk], user_query: str,
    max_evidence_tokens: int = 8500, max_history_tokens: int = 3000,
) -> tuple[list[dict], set[int]]:
    # 1. Static prefix stays byte-identical at index 0 for prompt caching
    messages = [{"role": "system", "content": static_system_prompt}]

    # 2. Pack history under budget (summary + newest turns first)
    history = [f"Summary: {rolling_summary}"] if rolling_summary else []
    used_hist = sum(est_tokens(p) for p in history)
    for turn in reversed(recent_turns):
        if used_hist + est_tokens(turn) <= max_history_tokens:
            history.insert(1 if rolling_summary else 0, turn)
            used_hist += est_tokens(turn)

    # 3. Deduplicate chunks, fit budget, then edge-order and tag [1]..[N]
    seen_ids, selected, used_ev = set(), [], 0
    for c in sorted(chunks, key=lambda x: x.score, reverse=True):
        c_cost = est_tokens(c.text) + 12
        if c.chunk_id in seen_ids or used_ev + c_cost > max_evidence_tokens:
            continue
        seen_ids.add(c.chunk_id)
        selected.append(c)
        used_ev += c_cost

    ordered = edge_order_chunks(selected)
    valid_citations = set(range(1, len(ordered) + 1))
    evidence = "\n".join(f"[{idx}] {c.text}" for idx, c in enumerate(ordered, 1))
    payload = f"{chr(10).join(history)}\n\n<evidence>\n{evidence}\n</evidence>\n\nQuestion: {user_query}"
    messages.append({"role": "user", "content": payload})
    return messages, valid_citations

def verify_citations(answer: str, valid_ids: set[int]) -> list[int]:
    cited = {int(m) for m in re.findall(r"\[(\d+)\]", answer)}
    return sorted(cited - valid_ids)

if __name__ == "__main__":
    sample = [
        RetrievedChunk("c1", 0.95, "Refunds under $500 are auto-approved."),
        RetrievedChunk("c2", 0.89, "Enterprise plans allow 30-day returns."),
        RetrievedChunk("c1", 0.95, "Refunds under $500 are auto-approved."),
        RetrievedChunk("c3", 0.81, "Hardware items incur a 10% restocking fee."),
    ]
    _, valid = build_context_messages("Grounded support assistant.", "Enterprise user.", ["User: Hi"], sample, "Refund cap?")
    print("Valid citation IDs:", valid)
    print("Invalid citations in reply:", verify_citations("Auto-approved under $500 [1], see [9].", valid))
```

---

## Tier 3 · Interview Mode: Context Engineering (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** "Prompt engineering" is table stakes; senior AI engineers design **deterministic context builders** that control token budgets, maximize prefix caching, prevent lost-in-the-middle drops, enforce valid citations, and pair constrained decoding with real business-rule validation.
> - **The 10-Second Mental Model:** **"Treat context as a fixed token budget: pin static system/tool prompts at token 0 for caching, compress older history, put top-ranked chunks at the edges, require `[n]` citations with honest refusal, and validate constrained JSON against business rules in code."**

### Real-World Project Tie-Ins

1. **Deloitte Multi-Agent Customer Support (`Google ADK`, `Gemini`, `FastAPI`):**
   - Our response-synthesis agent enforced a strict static-first prompt layout (locking 3,500 tokens of policy rules and MCP tool schemas at byte 0 for >85% prefix cache hits), kept retrieved evidence compact and numbered (`[1]..[6]`), and paired structured JSON outputs with deterministic code checks so responses stayed grounded and fast (`< 1.8s` `P95 TTFT`).

### Q1: "Design the Context Builder for a ChatGPT-style RAG assistant with a 16K token budget."

- **What the interviewer is testing:** Explicit token-slot allocation, cache-friendly ordering, overflow rules, and output reservation.
- **How to answer simply:**
  > "I treat the 16K window as five explicit slots rather than concatenating strings: 2K for static system instructions and tool schemas pinned at token 0 for prompt caching, 3K for conversation history (a rolling summary of older turns plus the last 3–4 raw turns), 8.5K for deduplicated retrieved evidence, 500 tokens for the current question, and a mandatory 2K output reserve so answers never cut off mid-sentence. On overflow, I trim lowest-ranked evidence chunks first—never system rules or the current question—and I edge-order the remaining chunks so the top two hits sit at the start and end of the evidence block to counter 'lost in the middle'."
- **Likely Follow-Up Probe:** *What happens if an engineer adds `Current time: {now}` to line 1 of the system prompt?*
  - **Answer:** Prefix caches match byte-for-byte from token 0, so a dynamic timestamp on line 1 invalidates 100% of the cached system prompt and tool schemas on every request—move all dynamic variables into the final user turn.

### Q2: "We enabled JSON Schema constrained decoding, yet accuracy dropped and an illegal `$4,500` refund went through. Why?"

- **What the interviewer is testing:** Knowing the limits of constrained decoding (syntax vs. business logic, and field-ordering impact on reasoning).
- **How to answer simply:**
  > "Two separate issues happened. First, putting the boolean `approve_refund` field *before* `reasoning` forced the model to commit to a decision before writing its thought process—reordering the schema so `evidence_quotes` and `reasoning` come first recovers accuracy. Second, constrained decoding only guarantees syntactically valid JSON, never business-rule safety—`$4,500` is a valid float! Hard policy caps like `refund_usd <= 500` must always be enforced in deterministic backend code after parsing."
- **Likely Follow-Up Probe:** *How do you keep function calling reliable when an assistant grows to 40 tools?*
  - **Answer:** Never dump 40 overlapping tools into one prompt—group or retrieve only the top 5–10 relevant tools per intent via a fast router, write crisp non-overlapping parameter descriptions, and return structured actionable error messages so the model can self-correct on retry.

### Q3: "How do you stop a RAG assistant from inventing fake citations or bluffing when the corpus has no answer?"

- **What the interviewer is testing:** Defense-in-depth grounding (prompt contract + retrieval threshold + deterministic code verification).
- **How to answer simply:**
  > "I layer three controls. First, number every chunk `[1]..[N]` inside explicit `<evidence>` tags and give the model an explicit escape hatch (`supported: false`) when evidence is missing. Second, if the top Stage 2 reranker score falls below a calibrated confidence threshold, short-circuit to a clean refusal before calling the LLM. Third, run a deterministic post-check verifying every `[n]` tag in the reply exists in `1..N`—plus evaluate continuously on an unanswerable test slice so bluffing regressions get caught in CI."
- **Likely Follow-Up Probe:** *Why pass 6–8 reranked chunks instead of stuffing 30 chunks into a 128K window?*
  - **Answer:** Extra low-relevance chunks dilute attention ("lost in the middle"), increase `TTFT` and token spend, and raise the chance the model latches onto an outdated or tangential paragraph.

### 60-Second Rapid Fire

- **Q: Why must static instructions and tool schemas always sit at token 0?**
  - **A:** Provider prompt caches match byte-for-byte from token 0—any dynamic timestamp or user ID at the top invalidates the entire cached prefix.
- **Q: How does edge-weighted ordering counter "lost in the middle"?**
  - **A:** Placing the highest-ranked chunks at the very beginning and very end of the evidence block aligns critical proof with the LLM's strongest attention peaks.
- **Q: What can `JSON Schema` constrained decoding guarantee—and what can it NEVER guarantee?**
  - **A:** It guarantees 100% valid syntax and field types, never factual truth or business-rule compliance (like refund caps), which must be enforced in deterministic code.
