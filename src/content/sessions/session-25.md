# Advanced Retrieval: Query Rewriting, HyDE, Multi-Hop, Agentic RAG & GraphRAG

> - **Prerequisites:**
>   - **Vector Indexes (`session-05`):** Fast `ANN` indexes fetch top candidates across millions of chunks in milliseconds.
>   - **Hybrid Retrieval & Reranking (`session-06`):** Parallel `BM25` + Dense search fused via `RRF` and scored by a Cross-Encoder forms our baseline single-shot retrieval pipeline.
> - **Plain-English Core:** Single-shot search works for simple factual lookups, yet breaks on vague follow-ups, multi-company comparisons, and corpus-wide relationship questions—so advanced RAG transforms the query before searching, iterates when evidence is missing, or walks a knowledge graph when links matter more than similarity.
> - **Running Example Product:** A sales intelligence and multi-source research assistant answering complex analyst questions across financial filings, CRM notes, and news articles.

---

## Tier 1 · Fast Track: Advanced Retrieval

### The Problem

Your hybrid search and reranking pipeline (`session-06`) handles single-fact questions cleanly. Then real sales analysts start asking harder questions, and single-shot retrieval falls apart in four predictable ways:

1. **Vague follow-ups:** After asking about Reliance Retail, the user types *"What about their Q3 margin?"* Searching literally for `"their Q3 margin"` returns random companies!
2. **Multi-entity comparisons:** *"Compare Acme Corp's and Globex's 2025 gross margin."* One search gets flooded by Acme Corp's 500 press releases, starving Globex completely.
3. **Chained questions:** *"Who is the CEO of the startup acquired by Acme in 2024?"* No single chunk mentions both the acquisition and the CEO's name!
4. **Global relationship questions:** *"Which suppliers are shared across our top 10 auto clients?"* Top-10 vector search can only see 10 tiny paragraphs—never the whole network.

### How It Works: Step by Step

#### 1. Fix the Question Before You Search (Query Rewriting & Decomposition)

Before touching any search index, a fast lightweight model (like Gemini Flash, ~150 ms) cleans up the user's raw input:

- **Query Rewriting:** Turns `"What about their Q3 margin?"` into a standalone search query: `"Reliance Retail Q3 2025 operating margin"`.
- **Query Decomposition:** Splits a multi-part question (*"Compare Acme and Globex margins"*) into two clean sub-queries—`"Acme Corp 2025 gross margin"` and `"Globex 2025 gross margin"`—runs both in parallel, and merges the results so neither company gets starved.
- **Query Routing:** Classifies the question and sends it to the right store—SQL database for structured revenue numbers, hybrid vector search for contract clauses, or live web search for today's news.

#### 2. Bridge the Question-to-Answer Gap (HyDE & Multi-Query)

Sometimes a user asks a vague conceptual question (*"How do I stop my database from slowing down under heavy writes?"*) while the ideal doc uses formal jargon (*"LSM-Tree write amplification and compaction throttling"*). The words barely overlap!

Two tricks bridge that vocabulary gap:

- **Multi-Query Expansion:** Ask a fast LLM to generate 3 phrasings of the user's question (one plain, one technical, one keyword-focused), search all 3 in parallel, and fuse them via `RRF`.
- **`HyDE` (Hypothetical Document Embeddings):** Ask a fast LLM to write a short *hypothetical* ideal answer paragraph first, then embed that draft answer instead of the raw question—because a fake answer sits much closer in embedding space to a real answer than a short question does! *(Caution: never run `HyDE` on exact product codes, tickers, or niche internal names—the LLM will hallucinate wrong facts and poison the search!)*

#### 3. Retrieve, Check, and Search Again (Multi-Hop & Corrective / Agentic RAG)

Trace the chained question: *"Who is the CEO of the startup acquired by Acme in 2024?"*

- **Hop 1:** Search `"startup acquired by Acme in 2024"` → finds `"Acme acquired NovaPay in March 2024."`
- **Hop 2:** Search `"NovaPay CEO"` → finds `"Priya Mehta is CEO of NovaPay."`

When retrieval runs inside a bounded loop—**retrieve → grade if evidence is sufficient → refine query and retrieve again**—it becomes **Multi-Hop / Agentic RAG** (and **Corrective RAG** when a grader rejects weak chunks and falls back to web search or reformulation). Always cap hops strictly (`max_hops = 3`) so latency and token cost stay predictable! *(Week 4, Session 09 covers broader multi-agent topologies and tool orchestration.)*

#### 4. When Relationships Beat Similarity (GraphRAG vs. Long-Context)

Vector search finds paragraphs that *sound similar* to your query. It cannot easily answer global network questions like *"Which suppliers connect our top 10 auto clients?"* because that answer spans 40 separate documents.

- **`GraphRAG` (Knowledge Graphs):** At ingest time, extract entities (`Client`, `Supplier`, `Executive`) and typed edges (`SUPPLIES_TO`, `ACQUIRED_BY`) into a graph database—plus pre-computed community summaries. At query time, traverse exact multi-hop relationships or query community summaries cleanly. Only pay this heavy indexing complexity when multi-hop relational queries are core to your product!
- **Long-Context Stuffing vs. RAG:** Modern LLMs accept 1M+ tokens—so why use RAG at all? If a user uploads *one* 80-page contract (`~50K` tokens) to analyze deeply, stuffing the whole file into long context (with prompt caching) beats chunking! Across 100 million company docs—or when you need millisecond latency, low per-query cost, and real-time freshness—RAG still wins easily.

### Visual Blueprint

Follow one complex analyst query through an adaptive Advanced RAG pipeline:

1. **Step 1 (Classify & Route):** Fast router decides between direct single-shot search, decomposition, or `GraphRAG`.
2. **Step 2 (Transform Query):** Rewrite follow-ups with chat history, split multi-entity questions into parallel sub-queries, or apply `HyDE` only for vague conceptual prompts.
3. **Step 3 (Parallel Hybrid Retrieval):** Run `BM25` + Dense + Rerank (`session-06`) across each sub-query.
4. **Step 4 (Evidence Grader):** Check whether retrieved chunks actually answer the question.
5. **Step 5 (Bounded Next Hop or Synthesize):** If missing a linked fact (and `hop < 3`), issue a targeted follow-up search; otherwise synthesize a grounded answer.

```mermaid
flowchart TD
    Q["1. User Query + History"] --> RT{"Fast Query Router\n~150 ms"}
    RT -->|Simple Lookup| HYB["3. Hybrid Search + Rerank\nSingle-Shot"]
    RT -->|Comparison or Follow-Up| DEC["2. Rewrite or Decompose\nParallel Sub-Queries"]
    RT -->|Global Relationship| GR["GraphRAG Traversal\nEntities + Summaries"]
    DEC --> HYB
    HYB & GR --> GRD{"4. Evidence Grader\nEnough Proof?"}
    GRD -->|Yes - Grounded| ANS["5. Synthesize Answer"]
    GRD -->|No and Hop < 3| DEC
    GRD -->|Max Hops Hit| FB["Fallback or Honest Refusal"]
```

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Fix vague follow-up questions | **Query Rewriting** | Uses a fast LLM to resolve pronouns and chat history into a standalone search query. |
| Split compound questions | **Query Decomposition** | Breaks multi-entity questions into independent sub-queries run in parallel to avoid starvation. |
| Search using a draft answer | **`HyDE`** | Hypothetical Document Embeddings: generates a synthetic answer paragraph and embeds it to match formal docs. |
| Chained step-by-step search | **Multi-Hop / Agentic RAG** | Bounded retrieve → reason → retrieve loop (`max_hops <= 3`) for questions requiring linked facts. |
| Reject weak search hits | **Corrective RAG (`CRAG`)** | Grades retrieved chunks before generation and triggers query reformulation or web fallback if weak. |
| Search by entity connections | **`GraphRAG`** | Extracts entities, typed edges, and community summaries so queries can traverse multi-doc relationships. |
| Paste whole file vs. search | **Long-Context vs. RAG** | Stuffing entire small corpora (`< 100K` tokens) into the prompt vs. retrieving top chunks from huge corpora. |
| Find where RAG actually broke | **RAG Failure Diagnosis Tree** | Step-by-step check separating retrieval failure (missing evidence) from generation failure (ignored evidence). |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** If a question is vague or has two parts, rewrite and split it before searching, check whether the pages you found actually answer it, and look up a second clue if a link is missing.
- **One Paragraph (Explain to a Non-Backend Engineer):** Single-shot search breaks on follow-ups, multi-company comparisons, and chained questions. Advanced RAG fixes the query first—rewriting pronouns, splitting comparisons into parallel searches, or using a draft answer (`HyDE`) for vague topics—then grades the results and runs a bounded follow-up hop if a clue is missing. For network-wide relationship questions, a knowledge graph (`GraphRAG`) maps connections directly.
- **Engineer Version:** Adaptive RAG routes queries by intent: single-shot hybrid retrieval for exact lookups, parallel query decomposition for multi-entity comparisons, bounded multi-hop/corrective loops (`max_hops = 3`) for chained dependencies, and `GraphRAG` for global relational synthesis—while using Long-Context stuffing only for bounded single-document deep analysis.

### 3-Point Recap

- **Never apply one trick blindly to every query:** Route by intent—use `HyDE` only for vague conceptual questions (never exact IDs/tickers), and use parallel decomposition for multi-entity comparisons.
- **Bound every iterative loop:** Multi-hop and Corrective RAG boost hard-question accuracy, but each extra hop adds 400–800 ms and extra LLM calls—always enforce `max_hops = 3` and parallel sub-queries.
- **Diagnose retrieval before blaming the LLM:** Check if the answer exists in Stage 1 (`Recall@100`), Stage 2 (`top-10`), and only then blame generation—fixing the wrong stage wastes weeks.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

---

## Tier 2 · Deep Dive: Latency Budgets, GraphRAG Trade-Offs & Diagnosis Tree (Optional)

In Tier 1, we saw *which* advanced retrieval pattern solves each failure mode. Now let's look at the real latency and cost bill of multi-hop RAG, when `GraphRAG` is actually worth building, and the exact **RAG Failure Diagnosis Tree** used in production.

### Mechanics & Numbers Behind Each Step

#### 1. Latency Budget of a 3-Hop Agentic RAG — "Serial vs. Parallel Research Assistants"

- *Analogy:* Asking one researcher to finish reading Report A before even starting Report B takes twice as long as handing Report A and Report B to two assistants at the same time.
- **Where the analogy breaks:** Multi-entity comparisons (*"Acme vs. Globex"*) can run **in parallel** (1 hop latency), whereas true chained dependencies (*"Who is the CEO of the company Acme acquired?"*) are **strictly sequential**—Hop 2 cannot even be phrased until Hop 1 reveals `"NovaPay"`!

Let's compare the exact latency of **1 query** across three modes (assuming fast Flash router = 150 ms, Hybrid + Rerank = 200 ms, Evidence Grader = 150 ms, Final First Token = 450 ms):

- **Mode A — Single-Shot Hybrid RAG:** `200 ms (retrieve) + 450 ms (TTFT) = 650 ms`.
- **Mode B — Parallel Decomposition (2 entities):** `150 ms (decompose) + max(200, 200) ms (parallel search) + 450 ms (TTFT) = 800 ms` (only +150 ms!).
- **Mode C — Sequential 3-Hop Agentic RAG:**
  - Hop 1: `150 ms (plan) + 200 ms (search) + 150 ms (grade) = 500 ms`.
  - Hop 2: `150 ms (re-plan) + 200 ms (search) + 150 ms (grade) = 500 ms`.
  - Hop 3: `150 ms (re-plan) + 200 ms (search) + 450 ms (final TTFT) = 800 ms`.
  - **Total `TTFT`:** `1,800 ms` (nearly **3× slower** and **4× more LLM calls** than single-shot!). That is why an adaptive fast router is mandatory: keep 75% of easy queries on Mode A (`650 ms`), run 20% on Mode B (`800 ms`), and reserve Mode C (`1.8s`) strictly for genuinely chained questions!

#### 2. Long-Context Stuffing vs. RAG — "Reading One Book vs. Searching a Library"

- *Analogy:* If you only have one 60-page contract on your desk, reading the whole contract directly beats flipping through an index; if you have 10 million contracts, reading all of them is physically impossible.
- **Where the analogy breaks:** Even when 500K tokens *fit* inside a modern 1M-token window, paying for 500K input tokens on every question costs 50×–100× more than a 6K-token RAG prompt (unless heavily cached) and suffers subtle **"lost in the middle"** accuracy drops when irrelevant pages outnumber the answer 100 to 1.

Rule of thumb:
- **Use Long-Context (with prompt caching):** Single-document or small-folder deep analysis (`< 100K` tokens), full-contract redlining, or cross-checking an entire codebase slice.
- **Use RAG:** Large or fast-changing corpora (`> 100K` tokens), strict per-document ACL filtering, low cost per query, or sub-second `TTFT`.

#### 3. The Production RAG Failure Diagnosis Tree

When an eval flags a wrong RAG answer, walk this exact 4-step decision tree—never jump straight to prompt tweaking:

1. **Is the answer even in the corpus (and cleanly parsed)?** If no → fix **Ingestion (`session-22`)** or **Chunking (`session-23`)**.
2. **Did Stage 1 retrieve it (`Recall@100`)?** If no → check if the query was vague/multi-entity (add **Rewriting / Decomposition**) or missed exact terms (fix **Hybrid `BM25` / Embeddings**).
3. **Did Stage 2 put it in the final top 5–10 (`nDCG@10`)?** If no → fix the **Cross-Encoder Reranker** (check 512-token truncation!).
4. **Was the exact proof inside the prompt, yet the LLM still lied or missed it?** *Only now* is it a **Generation / Context Engineering** bug (`session-26`: ordering, citations, refusal rules).

### Trade-Off Table

| Advanced Pattern | Added Latency | Biggest Strength | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- |
| **Query Rewriting** | +120–180 ms | Fixes pronouns & multi-turn chat follow-ups | **Always enable on multi-turn chat apps.** | Rewriting already-clear 1-turn lookups wastes 150 ms—skip on turn 1! |
| **Parallel Decomposition** | +150–250 ms | Eliminates multi-entity starvation in comparisons | **Winner for `"Compare A vs. B"` analyst questions.** | Forgetting to allocate separate top-K slots per sub-query lets one entity crowd out the other. |
| **`HyDE` (Hypothetical Doc)** | +250–500 ms | Bridges plain questions to jargon-heavy docs | **Only for vague conceptual queries** with low keyword overlap. | **Destroys exact entity/ticker/code queries** by hallucinating fake IDs! |
| **Multi-Hop / Corrective RAG** | +500–1,300 ms | Solves chained `"A -> B -> C"` questions | **Winner for research assistants & deep QA (`max_hops = 3`).** | Unbounded loops burn 10× tokens and blow past user timeout limits. |
| **`GraphRAG`** | +100–400 ms (heavy ingest) | Answers global & multi-hop relationship queries | **Pick when graph structure (supply chains, org charts) is core.** | Expensive LLM entity extraction at ingest + **ACL leak trap** on global community summaries! |

### Production Failure Stories

#### Failure 1: Enabling `HyDE` Globally Wrecks Exact Code & Ticker Queries
A team reads a blog post praising `HyDE` and turns it on for 100% of queries. Conceptual questions improve 5%, but queries for internal project codes (`"PRJ-8841 rollout timeline"`) and niche stock tickers plummet 35% in recall! Because the LLM has never seen `PRJ-8841`, its hypothetical document invents a plausible-sounding fake project description—pulling vectors completely away from the real chunk.

- **Detection:** Segment `Recall@20` by query type (`entity_exact` vs. `conceptual`) during offline A/B testing instead of checking only the global average.
- **Fixes:**
  1. Gate `HyDE` behind a fast query router so it runs **only** on vague conceptual queries, bypassing `HyDE` whenever regex/NER detects tickers, codes, quotes, or proper nouns.
  2. Always fuse `HyDE` dense hits with raw-query `BM25` via `RRF` so exact keywords are never lost.

#### Failure 2: `GraphRAG` Community Summaries Leak Restricted Documents
A consulting firm builds `GraphRAG` community summaries over all client folders so partners can ask global portfolio questions. A junior analyst asks *"What major M&A risks exist in European banking?"* and receives a community summary that absorbed facts from a Partner-only confidential memo! Because the summary merged 50 public and private documents into one pre-computed paragraph, document-level ACL filters could no longer separate who was allowed to see which sentence.

- **Detection:** Automated cross-role canary tests checking whether restricted-folder facts appear in community summaries accessible to lower-privilege roles.
- **Fixes:**
  1. Never build shared community summaries across mixed security tiers—partition graph communities strictly by ACL group or security clearance level.
  2. For mixed-permission corpora, enforce per-edge/per-node ACL checks during live graph traversal rather than serving cross-ACL pre-computed summaries.

### Complete Runnable Code (Python)

This clean adaptive retrieval planner demonstrates query routing, parallel sub-query decomposition, bounded multi-hop budgeting, and latency estimation:

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class RetrievalPlan:
    route: str
    sub_queries: list[str]
    use_hyde: bool
    max_hops: int
    est_ttft_ms: int

def plan_advanced_retrieval(
    query: str,
    has_chat_history: bool = False,
    has_exact_code_or_ticker: bool = False,
    entities: list[str] | None = None,
    requires_global_links: bool = False,
    requires_chained_hop: bool = False,
) -> RetrievalPlan:
    entities = entities or []
    router_ms, hybrid_ms, grader_ms, llm_ttft_ms = 150, 200, 150, 450

    # Route 1: Global multi-doc relationship questions -> GraphRAG
    if requires_global_links:
        return RetrievalPlan("graph_rag", [query], False, 1, router_ms + 300 + llm_ttft_ms)

    # Route 2: Multi-entity comparisons -> Parallel Decomposition (avoids starvation)
    if len(entities) >= 2:
        sub_qs = [f"{ent}: {query}" for ent in entities]
        return RetrievalPlan("parallel_decomposition", sub_qs, False, 1, router_ms + hybrid_ms + llm_ttft_ms)

    # Route 3: Chained dependency -> Bounded Multi-Hop Agentic RAG (cap at 3 hops)
    if requires_chained_hop:
        hops = 3
        loop_ms = (hops - 1) * (router_ms + hybrid_ms + grader_ms) + (router_ms + hybrid_ms)
        return RetrievalPlan("bounded_multi_hop", [query], False, hops, loop_ms + llm_ttft_ms)

    # Route 4: Default single-shot hybrid (enable HyDE only on vague conceptual queries)
    use_hyde = (not has_exact_code_or_ticker) and (len(query.split()) <= 10) and ("?" in query)
    extra_ms = (router_ms if has_chat_history else 0) + (280 if use_hyde else 0)
    return RetrievalPlan("single_shot_hybrid", [query], use_hyde, 1, extra_ms + hybrid_ms + llm_ttft_ms)

if __name__ == "__main__":
    print("Comparison:", plan_advanced_retrieval("Compare 2025 gross margins", entities=["Acme", "Globex"]))
    print("Chained Hop:", plan_advanced_retrieval("Who is CEO of Acme's 2024 acquisition?", requires_chained_hop=True))
    print("Exact Ticker:", plan_advanced_retrieval("INDUSINDBK Q3 EBITDA?", has_exact_code_or_ticker=True))
```

---

## Tier 3 · Interview Mode: Advanced Retrieval (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Almost every senior RAG interview moves past basic vector search into *"How do you handle multi-part questions, vague follow-ups, or multi-hop research—and how do you debug a RAG pipeline that gives wrong answers?"* Knowing when a trick **hurts** (`HyDE` on exact codes, `GraphRAG` ACL leaks) separates production engineers from buzzword-droppers.
> - **The 10-Second Mental Model:** **"Route by query complexity: keep simple lookups single-shot, split comparisons into parallel sub-queries, cap chained multi-hop loops at 3 hops, reserve `HyDE` strictly for vague conceptual queries, and always diagnose retrieval recall before touching the prompt."**

### Real-World Project Tie-Ins

1. **Network18 Sales Intelligence RAG Platform (`Gemini`, `Cloud Run`, `Streamlit`):**
   - Sales reps routinely asked comparative questions across two competing advertisers or multi-turn follow-ups (*"Now compare their Q4 ad spend"*). Adding fast query rewriting for chat history and parallel entity decomposition prevented larger brands from crowding out smaller competitors in retrieved context while keeping total retrieval well under a second.

### Q1: "Your RAG system fails on `'Compare Acme and Globex's 2025 margins'` and on `'What about their Q3 guidance?'`. How do you fix both cleanly?"

- **What the interviewer is testing:** Practical query understanding (rewriting + parallel decomposition) with low latency overhead.
- **How to answer simply:**
  > "Both failures happen before search even runs. For multi-turn follow-ups like 'their Q3 guidance', I run a fast lightweight query rewriter (~150 ms) using the last few turns to resolve pronouns into a standalone query before searching. For comparisons like 'Acme vs. Globex', a single search gets monopolized by whichever company has more documents—so I decompose the question into two parallel sub-queries, reserve equal top-K slots for each entity, and merge them before generation. Because both sub-queries run concurrently, total latency only rises by ~150 ms."
- **Likely Follow-Up Probe:** *Why not just turn on `HyDE` for every query to improve recall?*
  - **Answer:** `HyDE` helps vague conceptual prompts, but actively wrecks exact entity, ticker, and internal code queries because the LLM hallucinates fake details for unknown identifiers. I gate `HyDE` behind a router and always fuse it with raw `BM25`.

### Q2: "When would you choose Long-Context stuffing vs. Standard RAG vs. `GraphRAG`?"

- **What the interviewer is testing:** Clear architectural decision boundaries based on corpus size, cost, latency, and relational structure.
- **How to answer simply:**
  > "If a user is analyzing one bounded document or small folder under ~100K tokens—like redlining a single contract—Long-Context stuffing with prompt caching is simpler and avoids chunking artifacts. Across millions of living documents where cost, sub-second latency, and per-doc ACLs matter, two-stage Hybrid RAG is the default winner. I only add `GraphRAG` when users routinely ask global or multi-hop relationship questions—like 'which suppliers connect our top 10 clients'—where top-10 similarity chunks can never see the full network, and I partition graph summaries by ACL tier so permissions never leak."
- **Likely Follow-Up Probe:** *How do you keep a multi-hop Agentic RAG loop from spinning out of control?*
  - **Answer:** Enforce a hard hop budget (`max_hops = 3`), a per-turn latency ceiling, and an evidence grader that exits early the moment sufficient proof is collected—falling back to an honest refusal if evidence is still missing.

### Q3: "A user reports a completely wrong answer from your RAG app. Walk me through how you diagnose the root cause."

- **What the interviewer is testing:** Systematic isolation of ingestion, Stage 1 recall, Stage 2 ranking, and LLM generation.
- **How to answer simply:**
  > "I follow a strict 4-step diagnosis tree instead of blindly editing prompts. First, check if the clean fact exists in the indexed chunks—if not, it's an ingestion or chunking bug. Second, check Stage 1 `Recall@100`—if the right chunk never appeared, fix query rewriting, decomposition, `BM25`, or embeddings. Third, check Stage 2 `nDCG@10`—if it was in the top 100 but missed the top 8, fix the Cross-Encoder reranker. Only when the exact proof is sitting right inside the prompt and the LLM still hallucinates do I treat it as a context engineering or prompt-grounding issue."
- **Likely Follow-Up Probe:** *What if the fact simply doesn't exist anywhere in the company corpus?*
  - **Answer:** That's a Corrective RAG / refusal signal—when top reranker scores fall below a calibrated threshold, skip generation or instruct the model to refuse cleanly instead of bluffing.

### 60-Second Rapid Fire

- **Q: Why does `HyDE` hurt exact product-code or stock-ticker queries?**
  - **A:** The LLM hallucinates plausible-sounding fake details for unknown codes, dragging the query embedding away from the real document.
- **Q: How does parallel query decomposition fix `"Compare Company A vs. Company B"`?**
  - **A:** Splitting into two concurrent sub-queries with dedicated top-K slots stops the higher-volume company from starving the smaller one, adding only ~150 ms.
- **Q: What hidden security risk appears when you pre-compute global `GraphRAG` community summaries?**
  - **A:** Summaries merge public and confidential docs into one shared paragraph—bypassing document-level ACLs unless communities are strictly partitioned by access tier.
