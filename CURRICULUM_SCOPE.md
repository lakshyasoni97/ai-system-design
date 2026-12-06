# Curriculum Scope & Ownership Map (Weeks 1–10)

> **Purpose:** This file is the **single source of truth** for topic boundaries across every session in `src/data/curriculum.json`. Read it alongside `CONTENT_GUIDELINES.md` before authoring or rewriting any article so that **every concept is taught once, in its home week**, with zero backward prerequisites and zero Phase 2 bloat leaking into Phase 1.

---

## Core Sequencing Principles

1. **No Forward Prerequisites:** A session in Week `N` may only list prerequisites from Weeks `<= N` (and earlier sessions within Week `N`). Never make a Week 2 article depend on Week 3 concepts.
2. **Phase 1 (Weeks 2–4) = Mental Models & Building Blocks:** Focus on *how the component works*, *why naive designs break*, and *what the main architectural choices are*. Keep math grounded in simple 1-unit examples first.
3. **Phase 2 (Weeks 5–7) = Production Optimization & Scale:** This is the home for GPU hardware physics (`Roofline`, `PagedAttention`, `Speculative Decoding`), multi-node fleet sizing, gateway economics, eval rigor, and security threat modeling.
4. **Pointer Rule for Deferred Topics:** When a concept belongs to a later session, mention it in **at most 1 plain sentence** with a forward pointer (e.g., *"We'll optimize GPU memory with PagedAttention and Prefix Caching in Week 5, Session 15."*). Do **not** add deferred terms to Tier 1's Jargon Table or Tier 1's quizzes.

---

## Week 1 · Phase 0: Distributed Systems Refresh (`fund-01` – `fund-08`)

| ID | Topic | Owns (Core Scope) | Defers To | Tier 2 Code / Calc |
| :--- | :--- | :--- | :--- | :--- |
| `fund-01` | Replication, Consistency & CAP/PACELC | Single/multi/leaderless replication, quorums (`R+W>N`), consistency levels, CAP & PACELC, Raft/Paxos intuition | Session 08 (ACL sync lag), Session 10 (durable checkpoints) | Pattern code |
| `fund-02` | Partitioning, Sharding & Consistent Hashing | Hash vs. range partitioning, consistent hashing + vnodes, hot keys, scatter-gather tail amplification | Session 05 (vector sharding), Session 08 (multi-tenant tiers) | Pattern code |
| `fund-03` | Storage Engines & Choosing a Database | B-Tree vs. LSM-Tree, OLTP vs. OLAP vs. Object Storage vs. Vector DB selection, ACID basics | Session 05 (ANN internals), Session 16 (BigQuery/PySpark) | Pattern code |
| `fund-04` | Queues vs. Logs & Delivery Semantics | Queue vs. log semantics, at-least-once/exactly-once, idempotency keys, DLQ, Claim-Check, Outbox | Session 02 (Pub/Sub video pipeline), Session 22 (ingestion pipelines) | Pattern code |
| `fund-05` | Reliability Patterns | Timeouts, retries with jitter, circuit breakers, bulkheads, backpressure, load shedding, saga basics | Session 12 (agent failure loops/sagas), Session 19 (LLM fallbacks) | Pattern code |
| `fund-06` | Caching & Rate Limiting Fundamentals | Cache-aside, stampede/Singleflight, exact vs. semantic cache basics, token bucket (`RPM`/`TPM`), atomic Redis Lua | Session 04 (full LLM cache hierarchy), Session 03 (multi-team TPM gateway) | Calculator (`fund-06-rate-cache`) |
| `fund-07` | Back-of-the-Envelope Estimation Toolkit | Latency anchors, QPS/storage/bandwidth method, high-level LLM & vector sizing intuition, unit cost | Session 05 (HNSW exact math), Session 29 (full GPU/API economics) | Calculator (`fund-07-estimation`) |
| `fund-08` | Observability, SLOs & Percentile Thinking | SLIs/SLOs/error budgets, P50 vs. P95/P99, OpenTelemetry traces, quality + latency SLOs | Session 17/30 (eval pipelines & drift monitoring) | Pattern code |

---

## Week 2 · Phase 1: RAG Foundations (`session-21` – `session-24`)

*Theme: How text enters an LLM and how messy documents become clean, searchable vectors.*

| ID | Title | Allowed Prereqs | Owns (Core Scope) | Explicitly Defers (Do NOT Deep-Dive Here) | Tier 2 Code / Calc |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `session-21` | **LLM Inference Fundamentals** | `fund-07`, `fund-08` | Tokens & multilingual/JSON token inflation; **Prefill** (read prompt in parallel) vs. **Decode** (write 1 token at a time); two latency clocks (`TTFT` vs. `TPOT`/`ITL`); high-level GPU memory intuition (model weights + per-user conversation memory `KV cache`); `temperature`/`top-p` & non-determinism intuition; Dense vs. MoE high-level intuition. | **Week 5 (`session-15`, `28`, `29`):** Deep Roofline `GEMM`/`GEMV` math, `PagedAttention` block tables, `Continuous Batching` scheduling internals, `Chunked Prefill`, `Prefix Caching`, `Speculative Decoding`, `FP8`/`INT4` calibration, `GQA`/`MQA` architecture math, tensor/pipeline parallelism, disaggregation, full self-host vs. API TCO. *(Tier 2 may explain single-request vs. multi-user memory/bandwidth physics simply and link the interactive `session-21-roofline` playground, while keeping Tier 1 100% fundamentals.)* | Calculator (`session-21-roofline`) + readable Python |
| `session-22` | **Document Parsing & Ingestion Pipelines** | `fund-03`, `fund-04`, `session-21` | Why naive text extraction fails on scans, tables, and slides; 4-tier complexity routing (`Text Layer → OCR → Layout Model → VLM`); representing tables, charts, and slides; exact (`SHA-256`) vs. near-duplicate (`MinHash`/`SimHash`) intuition; versioned updates & deletes (Document Manifest + Tombstones so edits don't leave ghost chunks); poison docs & silent extraction QA. | **Week 1 (`fund-04`) / Week 9 (`session-02`):** Deep Pub/Sub/Kafka delivery internals (reference briefly). **Week 3 (`session-08`):** Full RBAC/ACL enforcement & tenancy. **Week 7 (`session-18`):** Full PII taxonomy & token vaults (just note *where* scrubbing plugs in). | Calculator (`session-22-ingestion`) + readable Python |
| `session-23` | **Chunking Strategies** | `session-21`, `session-22` | Why whole-doc retrieval fails & why naive fixed cuts break meaning; 4 core strategies (**Fixed**, **Recursive**, **Structure-Aware** for tables/code/slides, **Semantic** for transcripts); **Parent-Child** ("search small, read big") & **Sentence-Window**; **Contextual Headers** (fixing orphaned pronouns) vs. Contextual Retrieval vs. Late Chunking intuition; fair fixed-token-budget chunk experiments; zero-downtime blue-green re-chunking. | **Week 3 (`session-05`):** `HNSW` graph internals, `INT8`/`PQ`/`Binary` quantization formulas (keep RAM intuition simple: *"smaller chunks = more vectors to store"*). **Week 3 (`session-06`):** `BM25` & `RRF` formulas. **Week 3 (`session-08`):** `ACL` enforcement mechanics. | Calculator (`session-23-chunking`) + readable Python |
| `session-24` | **Embeddings & Migrations** | `session-21`, `session-22`, `session-23` | What embeddings capture & cosine similarity intuition; choosing a model (domain eval beats `MTEB`, multilingual token-length traps, asymmetric query vs. document prefixes); shrinking vector size (**Matryoshka truncation** + renormalization + simple precision compression); when & how to fine-tune (synthetic queries + filtered hard negatives intuition); zero-downtime upgrades (**Shadow Index + Dual-Write**, model versioning, drift monitoring). | **Week 3 (`session-05`):** `HNSW`/`IVF-PQ`/`DiskANN` internals & graph overhead formulas. **Week 3 (`session-06`):** Deep `SPLADE`/`ColBERT`/Cross-Encoder reranking pipelines (1-line pointer only—**never** list Week 3 sessions as prerequisites!). Deep ML loss equations (`InfoNCE` math / `MMD` derivations). | Calculator (`session-24-embeddings`) + readable Python |

---

## Week 3 · Phase 1: Retrieval Depth, Context & Security (`session-05`, `06`, `25`, `26`, `08`)

*Theme: Searching 100M vectors accurately, assembling the prompt cleanly, and locking down access.*

| ID | Title | Allowed Prereqs | Owns (Core Scope) | Explicitly Defers | Tier 2 Code / Calc |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `session-05` | **Vector Index Internals** | `fund-02`, `fund-03`, `session-24` | Brute-force limits; `HNSW` (`M`, `efConstruction`, `efSearch`), `IVF`/`IVF-PQ`, `DiskANN`; Scalar (`INT8`), Product (`PQ`), Binary (`BQ`) quantization + oversample-and-rescore; filtered search (`Pre` vs. `Post` vs. Filtered HNSW + Roaring Bitmaps); sharding vs. replicas. | `session-08` (full multi-tenant isolation & ACL revocation), `session-06` (hybrid BM25 + reranking). | Calculator (`session-05-vector-index`) + readable Python |
| `session-06` | **Hybrid Retrieval & Two-Stage Reranking** | `session-24`, `session-05` | Sparse (`BM25` / `SPLADE`) vs. Dense vs. Late-Interaction (`ColBERT`) tradeoffs; Reciprocal Rank Fusion (`RRF`); Stage 1 recall vs. Stage 2 `Cross-Encoder` / LLM reranking; retrieval metrics (`Recall@k`, `MRR`, `nDCG`); retrieval latency budget. | `session-25` (query rewriting, HyDE, multi-hop), `session-17` (generation & RAG triad evals). | Calculator (`session-06-hybrid-rerank`) + readable Python |
| `session-25` | **Advanced Retrieval** | `session-05`, `session-06` | Query rewriting, expansion, decomposition & routing; `HyDE` & multi-query fusion; multi-hop / iterative agentic RAG; `GraphRAG` (when relationships beat similarity); Long-Context stuffing vs. RAG; retrieval-vs-generation failure diagnosis tree. | `session-09` (general multi-agent topologies & tool execution), `session-26` (prompt packing & citations). | Worked Pattern + clean Python |
| `session-26` | **Context Engineering** | `session-21`, `session-06`, `session-25` | Context window as a token budget; ordering & "lost in the middle"; compression & rolling summaries; citation grounding & refusal; structured outputs (`JSON Schema` / constrained decoding); function-calling schema reliability; prefix-friendly prompt layout. | `session-15` (GPU KV prefix cache internals), `session-18` (safety guardrails & PII). | Worked Pattern + clean Python |
| `session-08` | **Enterprise RBAC & Multi-Tenant Vector Search** | `fund-01`, `fund-02`, `session-05`, `session-06` | Document-level ACLs (group indirection + explicit deny); tiered multi-tenancy (shared namespaces vs. dedicated shards vs. CMEK clusters); permission sync lag & instant revocation; cache & Text-to-SQL (`RLS`) security scoping; audit trails & data residency. | `session-31` (prompt injection, MCP poisoning, Lethal Trifecta), `session-18` (content safety classifiers). | Worked Pattern + clean Python |

---

## Week 4 · Phase 1: Agents, Memory, Multimodal & Adaptation (`session-09`, `10`, `07`, `27`)

*Theme: Moving from single-turn RAG to multi-step agents, audio/video/vision, and model adaptation.*

| ID | Title | Allowed Prereqs | Owns (Core Scope) | Explicitly Defers | Tier 2 Code / Calc |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `session-09` | **Agent Architectures** | `session-25`, `session-26` | Deterministic workflow vs. autonomous agent; ReAct, Plan-and-Execute, Reflection; topologies (Supervisor, Hierarchical, Swarm, Parallel); tool design & error feedback; `MCP` & `A2A` protocols; Human-in-the-Loop checkpoints; step budgets. | `session-10` (memory tiers & durable execution), `session-11` (latency waterfalls), `session-12` (sagas & loop recovery), `session-31` (agent security & MCP poisoning). | Worked Pattern + clean Python |
| `session-10` | **Agent State, Memory & Durable Execution** | `fund-01`, `fund-04`, `session-09` | Working / Episodic / Semantic / Procedural memory; checkpointing & resume (Redis/Postgres/LangGraph); durable execution engines (Temporal-style) vs. queue + state machine; memory write/decay/retrieval policies; per-user isolation & GDPR delete. | `session-31` (memory poisoning threat model), `session-12` (tool compensation sagas). | Worked Pattern + clean Python |
| `session-07` | **Multimodal Foundations** | `session-21`, `session-22`, `session-24` | VLM image/frame token cost & resolution rules; cross-modal embeddings (`CLIP`-style); video understanding (shot detection, frame sampling, audio+visual fusion); `ASR`/`TTS` & cascaded vs. native speech-to-speech; `WebSocket` vs. `WebRTC` & barge-in basics. | `session-02` (large async video queue scaling), `session-11` (general agent latency tuning). | Worked Pattern / Latency Budget + clean Python |
| `session-27` | **Model Adaptation** | `session-21`, `session-24`, `session-26` | Decision ladder: Prompt → Few-Shot → RAG → `SFT` (`LoRA`/`QLoRA`) → Preference Tuning (`DPO`/`RL`) → Distillation; `LoRA` rank & memory intuition; knowledge vs. behavior (what fine-tuning cannot fix); data quality & synthetic data; eval gates & rollback; catastrophic forgetting. | `session-28` (multi-LoRA serving engine internals), `session-17` (offline eval infrastructure). | Worked Pattern + clean Python |

---

## Week 5 · Phase 2: Serving Physics & Capacity Economics (`session-15`, `28`, `14`, `29`)

*Theme: Hardware-level LLM serving, optimization levers, and turning traffic into GPU dollars.*

| ID | Title | Allowed Prereqs | Owns (Core Scope) | Explicitly Defers | Tier 2 Code / Calc |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `session-15` | **LLM Serving Internals** | `session-21`, `fund-07` | Exact `KV Cache` byte formula & `GQA`/`MQA`; `PagedAttention` & fragmentation/block tables; `Continuous (in-flight) Batching` vs. static batching; `Prefix Caching` / `RadixAttention`; `vLLM` vs. `SGLang` vs. `TensorRT-LLM`; throughput-vs-latency operating curve & Goodput. | `session-28` (speculative decoding, parallelism, disaggregation), `session-29` (self-host vs. API economics). | Calculator + readable Python |
| `session-28` | **Serving Optimization Toolbox** | `session-15`, `session-27` | Roofline `GEMM`/`GEMV` tuning; `Speculative Decoding` (wins at low batch, hurts at high batch); `FP8`/`INT8`/`AWQ`/`GPTQ` quantization; Tensor / Pipeline / Expert / Data parallelism & `NVLink`; `Chunked Prefill` & `Prefill/Decode Disaggregation`; `Multi-LoRA` serving; GPU autoscaling on KV/queue depth. | `session-29` (multi-region capacity & API vs. self-host financials). | Worked Optimization Tree + clean Python |
| `session-14` | **Classic Model Serving (Encoders / NER)** | `fund-07`, `session-21` | Dynamic batching & max-wait tuning; `ONNX` / `TensorRT` / `torch.compile`; encoder distillation & `INT8` quantization; CPU vs. GPU economics for small models; model cascades (cheap classifier → LLM); canary/shadow rollout. | `session-19` (multi-LLM gateway routing). | Calculator / Throughput Model + clean Python |
| `session-29` | **Throughput, Capacity Planning & Self-Host vs. API Economics** | `fund-07`, `session-15`, `session-28` | Full `Users → QPS → Concurrent Streams → Tokens/sec → GPUs → $` chain; API vs. self-host break-even (utilization curve); provisioned throughput, reserved vs. spot GPUs; batch/offline APIs (`50%` discount); multi-region failover; cost per resolved task & anomaly alerts. | `session-03` (gateway rate limiting), `session-19` (gateway routing). | Calculator + readable Python |

---

## Week 6 · Phase 2: Gateways, Caching, Latency & Agent Resilience (`session-04`, `19`, `03`, `11`, `12`)

*Theme: Production control plane around your models and agents.*

| ID | Title | Allowed Prereqs | Owns (Core Scope) | Explicitly Defers | Tier 2 Code / Calc |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `session-04` | **Caching Tiers** | `fund-06`, `session-08`, `session-15` | Full 4-tier LLM cache hierarchy: Exact match (key design), Provider Prompt Caching (stable prefix & TTL), Semantic Cache (thresholds, entity guards, per-tenant ACL isolation), Retrieval/Embedding/Tool caches; hit-rate × savings math & when NOT to cache. | `session-03` (rate limiting), `session-19` (model routing). | Calculator / ROI Model + clean Python |
| `session-19` | **LLM Gateway, Model Routing & Cascades** | `fund-05`, `session-04`, `session-29` | Router designs (rules, classifier, LLM-router, learned); confidence-based cascades; multi-provider fallback & hedged requests; gateway architecture (auth, logging, prompt versioning, chargeback); cost-per-resolved-task vs. quality delta. | `session-03` (deep token-bucket algorithms), `session-18` (safety guardrail classifiers). | Worked Pattern + clean Python |
| `session-03` | **API Gateways, Rate Limiting & TPM Quotas** | `fund-05`, `fund-06`, `session-19` | Token bucket vs. leaky bucket vs. sliding window at gateway scale; pre-call token estimation + post-stream reconciliation; multi-tenant fairness (weighted fair queuing, priority lanes); 429 handling, backoff + jitter, circuit breakers & load shedding. | `session-04` (caching layers), `session-19` (model quality cascades). | Worked Pattern + clean Python |
| `session-11` | **Latency Engineering** | `fund-08`, `session-09`, `session-15` | End-to-end multi-agent latency waterfall (`Guardrail + Router + Parallel Tools + First Token < 2s`); `SSE` vs. `WebSocket` & intermediate thought streaming; parallel & speculative tool calls; prefetching & warm connections; tail latency hedging (`P99` vs. `P50`); voice `< 800ms` stress test. | `session-15`/`28` (GPU kernel/serving optimizations), `session-07` (WebRTC audio codecs). | Latency Waterfall Model + clean Python |
| `session-12` | **Agent Failure Modes, Sagas & Loop Prevention** | `fund-05`, `session-09`, `session-10` | Agent failure taxonomy (bad plan, hallucinated args, tool outage, infinite loops); step/token/time circuit breakers & loop detection; Saga compensating actions + idempotency keys for side-effecting tools; degradation ladder & human handoff; trajectory logging. | `session-31` (adversarial attacks & prompt injection). | Worked Pattern + clean Python |

---

## Week 7 · Phase 2: Quality, Evals, Guardrails & Security (`session-17`, `30`, `18`, `31`)

*Theme: Measuring quality offline/online and defending production systems against safety and security threats.*

| ID | Title | Allowed Prereqs | Owns (Core Scope) | Explicitly Defers | Tier 2 Code / Calc |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `session-17` | **Offline Evaluation** | `session-06`, `session-09`, `fund-08` | Golden datasets & synthetic test sets; tying retrieval metrics (`session-06`) to generation (`RAG Triad`); LLM-as-a-Judge (rubrics, position/verbosity bias, swapped-pair consensus, Cohen's Kappa calibration); agent trajectory & tool-call evals; CI regression gates. | `session-30` (online A/B tests, implicit feedback & production drift). | Worked Eval Harness + clean Python |
| `session-30` | **Online Evaluation & the Data Flywheel** | `fund-08`, `session-17` | Implicit user signals (copy, regenerate, edit, abandon, escalate); LLM A/B testing (variance, novelty, guardrails); interleaving & shadow evals; sampled production judging & human queues; drift detection; progressive canary rollout; failure-to-regression flywheel. | `session-17` (offline rubric & judge calibration basics). | Worked Pattern + clean Python |
| `session-18` | **Guardrails** | `session-11`, `session-17` | Sync vs. async input/output guardrail layers; PII detection, redaction & token vaulting; topical/policy rails & jailbreak classifiers; output schema & business-rule validators; cascaded guardrail latency budgets; measuring false-refusal vs. recall. | `session-31` (indirect prompt injection, tool/MCP poisoning, sandboxing, Lethal Trifecta). | Worked Pattern + clean Python |
| `session-31` | **Agent Security** | `session-08`, `session-09`, `session-10`, `session-18` | OWASP Top 10 for LLMs; direct vs. indirect prompt injection; **The Lethal Trifecta** (private data + untrusted content + external comms); least privilege & per-call authorization; MCP/tool poisoning & rug-pulls; memory poisoning; sandboxed code execution & egress controls; exfiltration channels; dual-LLM quarantine patterns. | `session-08` (standard RBAC/ACL vector filtering), `session-18` (content moderation & PII redaction). | Worked Threat-Model Guard + clean Python |

---

## Weeks 9–10 · Phase 4: Resume Defense & Capstone Mocks (`session-01`, `02`, `13`, `16`, `20`)

| ID | Title | Owns (Core Scope) | Defers To |
| :--- | :--- | :--- | :--- |
| `session-01` | GKE vs. Cloud Run | Resume defense: concurrency, cold starts, WebSockets, steady-state vs. spiky cost, vendor-neutral mapping (`EKS`/`ECS`/`Lambda`). | `session-15`/`29` (GPU serving & TCO) |
| `session-02` | Async Queues & Pub/Sub Internals | Resume defense: scaling Network18 Video Engine to 5,000 concurrent uploads via Claim-Check, DLQ, idempotency, backpressure, GPU workers. | `fund-04` (queue/log primitives) |
| `session-13` | Streaming vs. Batch Pipelines | Resume defense: scaling Network18 Financial News (`600/day` → `100k/min`), Kappa vs. Lambda, late data, dedup. | `session-22` (document parsing) |
| `session-16` | BigQuery Internals & PySpark Shuffle | Resume defense: Dremel/slots, partitioning vs. clustering, PySpark skew/broadcast joins, warehouse cost control. | `fund-03` (OLAP basics) |
| `session-20` | Capstone: Six Timed Mock Interviews | 45-min interview framework, rubric self-scoring, bridge drills across all 17 canonical problems. | All prior sessions |
