# Enterprise RBAC & Multi-Tenant Vector Search

> - **Prerequisites:**
>   - **Consistency & Replication Lag (`fund-01`):** A few seconds of lag is fine for a new slide appearing in search, never acceptable after revoking access to a confidential document.
>   - **Partitioning & Noisy Neighbors (`fund-02`):** Putting one giant customer on the same shared shard as 500 small startups lets one customer's spike starve everyone else.
>   - **Filtered Vector Search (`session-05`, `session-06`):** Enforcing filters inside vector traversal (Filtered HNSW) and lexical search (BM25) keeps recall high where post-filtering fails.
> - **Plain-English Core:** An enterprise AI assistant is only safe to deploy if a user can never retrieve, infer, or hit a cached answer built from someone else's restricted files—requiring server-verified permissions enforced inside every database query, cache key, and SQL tool.
> - **Running Example Product:** A B2B enterprise knowledge assistant serving 5,000 corporate customers ranging from small startups to strictly regulated global banks.

---

## Tier 1 · Fast Track: Enterprise RBAC & Multi-Tenant Search

### The Problem

You build an AI Knowledge Assistant for 5,000 corporate customers. Inside each company, only certain roles may see certain folders—for instance, a junior analyst must never see confidential Partner-only M&A slides, and Customer A must never see Customer B's data.

A naive prototype dumps all chunks into one shared vector index, fetches the top 10 chunks, and writes a polite rule in the system prompt: *"The user is an intern. Do NOT mention Partner-only slides!"*

Within five minutes, three security breaches happen:

1. **Prompt bypass:** The intern asks the bot to list the titles of its source blocks—and the LLM cheerfully prints the confidential acquisition targets because those secret bytes were already sitting in its prompt!
2. **Cache leak:** Another intern asks *"What is Q4 target valuation?"* and hits a shared semantic cache entry generated two minutes earlier for the CFO—receiving the secret number in 15 milliseconds!
3. **Slow revocation:** Legal removes Bob from a confidential SharePoint folder at 10:00 AM, yet Bob can still query it for 4 more minutes while the background sync queue catches up.

### How It Works: Step by Step

#### 1. Enforce Permissions Before the LLM—Using Groups, Never Raw User Lists

Rule #1 of enterprise AI security: **prompts are never a security boundary.** Once unauthorized text enters the LLM's context window, the leak has already happened. Unauthorized chunks must never leave the database in the first place, and the caller's `(tenant_id, user_id, groups)` must come from a cryptographically verified backend login token (JWT), never from client-editable JSON.

Now think carefully about *what* you stamp onto each chunk at ingest time:

- **Bad idea — stamp individual `user_id`s (`["u1", ..., "u8000"]`):** If a 50,000-file folder adds one new analyst, you have to rewrite metadata on a million vector records!
- **Good idea — Group Indirection:** Stamp chunks with **Security Group IDs** (`allow_groups: ["grp_partners"]`, `deny_groups: ["grp_contractors"]`), and look up the user's current groups from Okta/Entra ID in under 2 ms at query time. Always enforce **explicit `deny` overrides `allow`** so a restricted subfolder inside a public drive stays locked!

#### 2. Isolate Small Startups and Giant Banks Differently (Tiered Multi-Tenancy)

How should you isolate 4,900 tiny 20-person startups from 10 regulated banking "whales" with 10 million chunks each?

- Giving all 5,000 customers separate database clusters costs over **$1.2 million/month** sitting 99% idle.
- Putting a regulated bank in a shared table violates banking audits and lets its morning traffic spike slow down 4,900 startups!

Production platforms use **Tiered Multi-Tenancy**:

1. **Small / SMB Tenants:** Share a pooled index partitioned by `tenant_id` (dedicated per-tenant namespaces/subgraphs inside shared shards—pennies per tenant/month).
2. **Mid-Market Tenants:** Pin to dedicated shard keys inside your cluster so their traffic spikes never create noisy neighbors.
3. **Regulated Enterprise Whales:** Provision physically isolated single-tenant clusters/VPCs with their own **Customer-Managed Encryption Key (CMEK)**—if the bank revokes its key, 100% of its vectors become unreadable instantaneously.

#### 3. Close the Permission Sync Gap (Instant Revocation Overlay)

If SharePoint or Google Drive takes 60 seconds to sync a group change, how do you stop a newly fired employee from reading secret files during that 60-second gap?

Layer three freshness guarantees:

- **Standard Sync (< 60s):** Update only the chunk's metadata payload in place (< 5 ms, no re-embedding needed!) plus keep a short 60-second TTL on cached user group lists.
- **Emergency Offboarding / Revoke (< 100 ms):** IAM/admin webhooks (`USER_SUSPENDED`, `DOC_QUARANTINED`) write immediately to a tiny, strongly consistent **Redis Revocation Set** checked on every single request.
- **Zero-Lag High-Security Mode (+100 ms):** For top-secret legal/M&A vaults, retrieve the top 15 candidate `doc_id`s, then call the source system's live `BatchCheckPermissions` API before passing chunks to the LLM.

#### 4. Lock Down Every Cache, SQL Tool & Audit Log Too

Locking down vector search is useless if Bob can still read the CFO's secret answer through a side door:

- **ACL-Scoped Caches:** Key every retrieval or semantic cache strictly by `(tenant_id, hash(sorted_effective_groups))`—never share cache entries across users with different permissions!
- **Text-to-SQL Row-Level Security (RLS):** Never trust an LLM to remember `WHERE tenant_id = ...`. Execute queries under a read-only database session bound to **Postgres Row-Level Security (RLS)** or BigQuery Row Access Policies so the database kernel enforces row and column access regardless of what SQL the LLM generated.
- **Audit Trails & Data Residency:** Log every query's verified user, tenant, retrieved `doc_id`s, and policy decision to an immutable regional audit log, keeping EU customer data strictly inside EU VPCs and regional LLM endpoints. *(Week 7, Session 31 covers adversarial attacks like indirect prompt injection and MCP tool poisoning.)*

### Visual Blueprint

Trace one authenticated request through our **Zero-Trust Multi-Tenant RAG** pipeline:

1. **Step 1 (Verify Identity):** API Gateway validates the JWT signature and extracts immutable `(tenant_id, user_id)`.
2. **Step 2 (Resolve Groups + Revocations):** Fetch the user's live security groups and check the strongly consistent Redis Revocation Set (`< 2ms`).
3. **Step 3 (ACL-Scoped Cache):** Check caches keyed strictly by `(tenant_id, groups_hash)`.
4. **Step 4 (Tiered Tenant Router):** Route SMBs to shared `tenant_id` partitions and regulated Whales to dedicated CMEK clusters.
5. **Step 5 (Mandatory Dual-Index Filter):** Inject `tenant_id AND allow_groups AND NOT deny_groups` into both Filtered HNSW and BM25.
6. **Step 6 (Audit & Regional Synthesis):** Optionally live-check top-secret docs, write an immutable audit record, and call the in-region LLM.

```mermaid
flowchart TD
    REQ["1. Request + Signed JWT"] --> AUTH["Verify JWT\nImmutable tenant_id & user_id"]
    AUTH --> GRP["2. Expand Security Groups\n+ Redis Revocation Set"]
    GRP --> C{"3. ACL-Scoped Cache\ntenant_id + groups_hash?"}
    C -->|Scoped Hit| AUD["6. Immutable Audit Log\n+ Regional Response"]
    C -->|Miss| RT{"4. Tiered Tenant Router\nSMB Pool vs Whale CMEK"}
    RT --> SRCH["5. Filtered HNSW + BM25\nmust: allow, must_not: deny"]
    SRCH --> LLM["In-Region LLM Synthesis"] --> AUD
```

### Jargon Table

| Plain-English Idea | Technical Term | 1-Line Definition |
| :--- | :--- | :--- |
| Pre-LLM file permissions | **Document-Level ACL / RBAC** | Security groups stamped at ingest and enforced inside vector and keyword indexes before LLM synthesis. |
| Tag groups, not individuals | **Group / Principal Indirection** | Stamping chunks with group IDs (`allow_groups`, `deny_groups`) so team changes don't rewrite millions of vectors. |
| Pooled vs. private hosting | **Tiered Multi-Tenancy** | Packs SMBs into shared tenant-partitioned shards while giving regulated Whales dedicated CMEK clusters. |
| Customer-owned encryption key | **CMEK** | Customer-Managed Encryption Key enabling instant cryptographic shredding if an enterprise revokes access. |
| Instant offboarding blocklist | **Revocation Overlay** | Strongly consistent Redis set checked on every query to close connector webhook sync lag in `< 100ms`. |
| Permission-safe caching | **ACL-Scoped Cache Key** | Including `(tenant_id, hash(effective_groups))` in every cache key so users never inherit privileged answers. |
| Kernel-enforced SQL access | **Row-Level Security (RLS)** | Database-enforced row/column policies bound to the user's session so LLM-generated SQL cannot leak data. |
| Regional compliance trail | **Audit Trail & Data Residency** | Append-only logs of every accessed `doc_id` paired with region-locked storage and LLM endpoints (e.g., GDPR). |

### Explain It in Layers

- **One Line (Explain to a 12-Year-Old):** Check a visitor's keycard at the locked cabinet door *before* handing any file to the AI—never hand the AI secret files and ask it to pinky-promise not to read them out loud.
- **One Paragraph (Explain to a Non-Backend Engineer):** Enterprise RAG cannot rely on prompts for security. At ingest time, we stamp each chunk with allowed and denied security groups. At query time, our backend verifies the user's login token, checks an instant revocation list, and pushes mandatory permission filters into vector search, keyword search, cache keys, and SQL row security—while hosting small customers on shared shards and regulated banks on dedicated encrypted clusters.
- **Engineer Version:** Zero-trust multi-tenant RAG enforces server-verified `(tenant_id AND allow_groups AND NOT deny_groups)` inside Filtered HNSW, BM25, `HMAC`-scoped caches, and `Postgres RLS` sessions. Tiered tenancy (shared tenant partitions vs. dedicated CMEK clusters) cuts infrastructure cost >99% versus cluster-per-tenant while Redis revocation overlays bound offboarding lag under 100 ms.

### 3-Point Recap

- **Prompts are never a security boundary:** Enforce server-verified `(tenant_id, allow_groups, NOT deny_groups)` inside Stage 1 Vector + BM25 queries, every cache key, and every SQL session (RLS).
- **Use Group Indirection and Tiered Multi-Tenancy:** Stamp security groups (not user IDs) to avoid write storms, and mix shared tenant-partitioned pools for SMBs with dedicated CMEK clusters for regulated Whales.
- **Close sync lag explicitly:** Pair fast payload-only ACL updates (`< 60s`) with a strongly consistent Redis revocation overlay (`< 100ms`) and optional live source permission checks for top-secret vaults.

### Quick Check (2 Questions)

```quiz-check
count: 2
```

---

## Tier 2 · Deep Dive: Multi-Tenant Economics, Sync Lag & Type-Safe Security (Optional)

In Tier 1, we laid out the Zero-Trust blueprint. Now let's compare the real monthly cost of tenancy models across **5,000 B2B customers**, trace a real cache-leak incident, and build a type-safe retrieval wrapper that makes unscoped queries impossible to write by accident.

### Mechanics & Numbers Behind Each Step

#### 1. Multi-Tenant Cost Math — "Hot Desks vs. Locked Floors vs. Private Vaults"

- *Analogy:* A coworking company doesn't construct a separate skyscraper for every 2-person startup—it offers shared hot desks for startups, locked floors for mid-size teams, and private vaults for banks.
- **Where the analogy breaks:** Creating 5,000 separate HNSW collections on one vector cluster doesn't just waste money—each collection consumes per-index metadata, write-ahead logs, and OS file descriptors, crashing nodes even when each tenant holds only 5,000 vectors!

Let's size our **5,000 B2B customers** (`243M` total vectors at `768-d INT8`, `RF = 2` for HA):
- **4,900 SMBs** (~20K vectors each = `98M` vectors)
- **90 Mid-Market** (~500K vectors each = `45M` vectors)
- **10 Regulated Whales** (~10M vectors each = `100M` vectors)

Compare the monthly infrastructure bill:
1. **Naive Cluster-per-Tenant:** `5,000 isolated HA clusters × $250/mo minimum = $1,250,000 / month`!
2. **Tiered Multi-Tenancy:**
   - **SMB Pool (`98M` vectors on 4 shared HA shards with `is_tenant` payload subgraphs):** ~150 GB INT8 RAM × 2 replicas ≈ **`$1,400 / month`** (`$0.28` per SMB!).
   - **Mid-Market Pool (`45M` vectors on dedicated shard keys):** ~70 GB INT8 RAM × 2 replicas ≈ **`$750 / month`**.
   - **10 Whale Dedicated CMEK Clusters (`10M` vectors ≈ 15 GB × 2 replicas each):** `10 × $350/mo` ≈ **`$3,500 / month`**.
   - **Total Tiered Cost:** **`~$5,650 / month`**—**99.5% cheaper** while still giving every bank physical VPC isolation and CMEK crypto-shredding!

#### 2. Permission Sync Lag — "The Airport No-Fly Hotlist"

- *Analogy:* Updating every passenger database worldwide takes minutes, so border agents also check a tiny, real-time No-Fly Hotlist at the gate in milliseconds.
- **Where the analogy breaks:** If a customer changes a folder permission inside their own SharePoint and SharePoint takes 15 seconds to emit a webhook, *no* downstream cache knows during those 15 seconds unless you call SharePoint's live `BatchCheckPermissions` API on the hot path!

Always state this honest **3-tier freshness contract** to enterprise buyers:
- **Standard (`P95 < 60s`):** Webhook updates metadata payload in place (`< 5ms`, zero vector re-embedding) + 60s IdP group cache TTL.
- **Instant Offboarding (`< 100ms`):** `USER_DEACTIVATED` / `DOC_QUARANTINED` writes directly to strongly consistent Redis revocation sets.
- **Strict Zero-Lag (`+80–150 ms`):** Live batch permission check against source Drive/SharePoint on the top-10 retrieved `doc_id`s for top-secret vaults.

#### 3. Preventing Accidental Unscoped Queries (Type-Safe Capability Pattern)

Never expose raw `vector_db.search(vector, filter=None)` directly to application engineers—sooner or later someone builds a new feature and forgets `filter`! Wrap the database client so its **only** public search method requires a `VerifiedSecurityContext` minted exclusively by the JWT auth middleware, automatically injecting `tenant_id`, `allow_groups`, `NOT deny_groups`, and `NOT revoked_docs` on every single call.

### Trade-Off Table

| Tenancy Model | Isolation & CMEK | Cost at 5,000 Tenants | Operational Overhead | When to Pick / Winner | Watch Out For (The Trap) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Shared Index + `tenant_id` Partition** | Logical filter + per-tenant subgraph | **Lowest** (~$0.28/SMB/mo) | 1 pool to operate | **Winner for 95% of free/SMB SaaS tenants (`< 100K` vectors).** | One bug omitting `tenant_id` filter is a P0 cross-tenant breach—enforce via capability wrapper! |
| **Dedicated Shard Key** | Compute/shard isolation | Medium (~$80–$200/mo) | Managed inside shared cluster | **Winner for Mid-Market (`500K–10M` vectors)** with spiky load. | Still shares control plane; strict bank auditors may require separate VPC/CMEK. |
| **Dedicated Cluster / VPC + CMEK** | **Physical VPC + CMEK crypto-shred** | Highest ($350–$2,000+/mo) | Automated via Terraform/Operator | **Mandatory winner for regulated Enterprise Whales (Banks, Gov).** | Manual provisioning doesn't scale—automate tenant cluster templates. |
| **Index per ACL Group** *(Anti-Pattern)* | N/A | Explodes (50 groups = 50× RAM!) | Severe write amplification | Only if org has 3 static disjoint tiers (`Public`, `Internal`, `Secret`). | Overlapping project/geo/role groups cause combinatorial vector duplication. |

### Production Failure Stories

#### Failure 1: Semantic Cache Leak & Missing `deny_groups` Override
At 9:30 AM, a Managing Partner (`groups: ["all_staff", "partners"]`) asks *"What is Project Falcon's target valuation?"* and the semantic cache stores `"$480M"` under `tenant_id = "acme"`. Four minutes later, a summer intern (`groups: ["all_staff"]`, explicitly listed in `deny_groups: ["interns"]` on a restricted subfolder) asks *"What are we valuing Project Falcon at?"* Cosine similarity hits `0.96`, serving the Partner's `$480M` answer straight to the intern in 15 ms! On a second query that misses cache, the ingest connector only synced `allow_groups` and ignored SharePoint's subfolder `deny` override, leaking a second restricted file.

- **Detection:** Automated nightly cross-role canary probes running privileged queries as a low-privilege test account, asserting zero restricted `doc_id`s or cache hits ever return.
- **Fixes:**
  1. Key every cache strictly by `HMAC(tenant_id, sorted(allow_groups) + "!" + sorted(deny_groups))`—or cache only retrieved `doc_id`s and re-verify ACL intersection before serving.
  2. Sync both `allow_principals` and `deny_principals` at ingest, enforcing `must: allow` AND `must_not: deny` in both Vector and BM25 queries.

#### Failure 2: Text-to-SQL Tool Leaks Executive Salaries via LLM-Generated Query
A B2B analytics agent uses an LLM to write SQL queries against a shared Postgres database using a single shared service-account connection, relying on the prompt *"Always include `WHERE tenant_id = X`."* A user asks a tricky comparative question; the LLM generates a `UNION ALL` subquery that omits `WHERE tenant_id = X` and prints another customer's executive compensation rows.

- **Detection:** Database audit logs flagging cross-tenant table scans and SQL AST linter alerts rejecting queries touching unauthorized tables.
- **Fixes:**
  1. Execute every LLM SQL query inside a read-only transaction with `SET LOCAL app.tenant_id = ...; SET LOCAL app.groups = ...;` backed by **Postgres Row-Level Security (`CREATE POLICY`)** so the DB kernel filters every row regardless of the LLM's SQL.
  2. Parse generated SQL with `sqlglot` to allowlist tables and block system catalogs (`pg_catalog`, `INFORMATION_SCHEMA`), plus enforce `statement_timeout = 5s`.

### Complete Runnable Code (Python)

This standalone **Zero-Trust Retrieval Wrapper** demonstrates server-verified `SecurityContext` enforcement, explicit `deny`-overrides-`allow` checks, instant Redis-style revocation tombstones, and ACL-scoped cache keys:

```python
import hashlib
from dataclasses import dataclass

@dataclass(frozen=True)
class VerifiedSecurityContext:
    # Minted exclusively by JWT auth middleware—never from client request body
    tenant_id: str
    user_id: str
    effective_groups: frozenset[str]

@dataclass(frozen=True)
class IndexedChunk:
    chunk_id: str
    doc_id: str
    tenant_id: str
    allow_groups: frozenset[str]
    deny_groups: frozenset[str]
    score: float
    text: str

class ZeroTrustRetriever:
    def __init__(self, chunks: list[IndexedChunk]):
        self._chunks = chunks
        self._revoked_users: set[str] = set()
        self._revoked_docs: set[str] = set()

    def revoke_user_immediately(self, user_id: str) -> None:
        self._revoked_users.add(user_id)

    def acl_cache_key(self, ctx: VerifiedSecurityContext, query: str) -> str:
        # Scope every cache key by tenant + sorted effective groups (never tenant alone)
        scope = f"{ctx.tenant_id}|{'|'.join(sorted(ctx.effective_groups))}|{query}"
        return hashlib.sha256(scope.encode()).hexdigest()[:16]

    def search(self, ctx: VerifiedSecurityContext, top_k: int = 5) -> list[IndexedChunk]:
        if ctx.user_id in self._revoked_users:
            return []
        allowed = [
            c for c in self._chunks
            if c.tenant_id == ctx.tenant_id
            and c.doc_id not in self._revoked_docs
            and not (ctx.effective_groups & c.deny_groups)   # Explicit deny overrides allow
            and bool(ctx.effective_groups & c.allow_groups)
        ]
        return sorted(allowed, key=lambda x: x.score, reverse=True)[:top_k]

if __name__ == "__main__":
    store = [
        IndexedChunk("c1", "d_pub", "acme", frozenset({"all_staff"}), frozenset(), 0.91, "Public handbook"),
        IndexedChunk("c2", "d_ma", "acme", frozenset({"all_staff", "partners"}), frozenset({"interns"}), 0.98, "Secret M&A $480M"),
        IndexedChunk("c3", "d_other", "rival", frozenset({"all_staff"}), frozenset(), 0.99, "Rival Corp data"),
    ]
    retriever = ZeroTrustRetriever(store)
    partner = VerifiedSecurityContext("acme", "alice", frozenset({"all_staff", "partners"}))
    intern = VerifiedSecurityContext("acme", "bob", frozenset({"all_staff", "interns"}))
    print("Partner hits:", [c.doc_id for c in retriever.search(partner)])
    print("Intern hits (deny overrides allow):", [c.doc_id for c in retriever.search(intern)])
    print("Distinct cache keys:", retriever.acl_cache_key(partner, "valuation") != retriever.acl_cache_key(intern, "valuation"))
```

---

## Tier 3 · Interview Mode: Enterprise RBAC & Multi-Tenancy (Optional)

### Why Interviewers Care

> - **Why Interviewers Care:** Every B2B AI System Design interview drills into security and tenancy: *"How do you prevent an intern from seeing Partner slides?"*, *"Shared index vs. index-per-tenant?"*, and *"What happens in the 2 minutes after an employee is fired?"* Saying *"we filter in the prompt"* or *"we post-filter in Python"* is an instant red flag at Senior+.
> - **The 10-Second Mental Model:** **"Prompts are never a security boundary. Enforce server-verified `(tenant_id AND allow_groups AND NOT deny_groups)` inside Stage 1 Vector + BM25, every cache key, and SQL RLS; use Tiered Multi-Tenancy (shared SMB pools vs. Whale CMEK clusters); and overlay `< 100ms` Redis revocations."**

### Real-World Project Tie-Ins

1. **Deloitte Internal Asset Discovery Chatbot (`ChromaDB`, `LangGraph`, `Vision LLMs`):**
   - Presentation libraries mix firm-wide decks with client-confidential Partner slides. Enforcing group-based `allow`/`deny` metadata filters derived from verified corporate SSO tokens before retrieval—and partitioning any semantic cache by `(tenant_id, acl_group_hash)`—ensures a junior analyst can never retrieve or inherit a cached Partner answer.

### Q1: "How do you stop a junior analyst from retrieving confidential Partner slides in an enterprise RAG chatbot?"

- **What the interviewer is testing:** Pre-LLM authorization, group indirection (with explicit `deny`), and cache/tool coverage.
- **How to answer simply:**
  > "Never rely on prompt instructions or post-filtering in Python—once secret text enters the LLM context, the breach already happened. At ingest time, I stamp every chunk with `allow_groups` and `deny_groups` using group indirection rather than individual user IDs so team changes don't rewrite millions of vectors. At query time, our API verifies the user's JWT token, resolves their live IdP security groups, and injects a mandatory `(tenant_id AND allow_groups AND NOT deny_groups)` filter directly into Filtered HNSW and BM25 via a type-safe client wrapper—and keys every semantic or retrieval cache by `(tenant_id, hash(effective_groups))` so an intern can never hit a Partner's cached answer."
- **Likely Follow-Up Probe:** *What if Legal fires an employee or revokes access to a merger deck right now, while SharePoint webhooks lag by 60 seconds?*
  - **Answer:** IAM offboarding and emergency quarantine events write directly to a strongly consistent Redis revocation set checked on every request (`< 100ms`), and for top-secret legal vaults we run a live `BatchCheckPermissions` call against the source API on the top-10 candidate `doc_id`s before sending anything to the LLM.

### Q2: "We have 4,900 small startup tenants and 10 strictly regulated global banks. Shared index or separate index per tenant?"

- **What the interviewer is testing:** Multi-tenant unit economics vs. noisy-neighbor and regulatory isolation.
- **How to answer simply:**
  > "Neither extreme works alone. Giving 5,000 tenants separate HA clusters costs over $1.2M/month sitting 99% idle, while putting a regulated bank in a shared table fails compliance audits and causes noisy-neighbor spikes. I use Tiered Multi-Tenancy: pack the 4,900 SMBs into shared HA shards using `tenant_id` payload partitioning (~$0.28/tenant/month), pin mid-market customers to dedicated shard keys, and give the 10 regulated banks physically isolated single-tenant VPC clusters with their own CMEK encryption keys—cutting total cost from $1.25M/month down to ~$5.6K/month while meeting every regulatory audit."
- **Likely Follow-Up Probe:** *Why is creating 5,000 separate HNSW collections inside one shared cluster an anti-pattern?*
  - **Answer:** Each separate HNSW collection allocates its own metadata, write-ahead logs, and file descriptors—5,000 tiny collections crash RAM and OS file-handle limits even with very few vectors.

### Q3: "How do you secure a Text-to-SQL tool so an LLM can never query another customer's rows?"

- **What the interviewer is testing:** Kernel-level database enforcement (RLS) vs. fragile prompt-level `WHERE` clauses.
- **How to answer simply:**
  > "Never trust an LLM to write `WHERE tenant_id = X`—it can forget the clause on a join or `UNION`. I enforce three hard layers: execute under a read-only DB role with strict query timeouts; set session variables (`SET LOCAL app.tenant_id`, `app.user_groups`) inside the transaction so **Postgres Row-Level Security (RLS)** or BigQuery Row Access Policies enforce access inside the database kernel regardless of the SQL; and parse the SQL AST with `sqlglot` to allowlist tables and block system catalogs."
- **Likely Follow-Up Probe:** *How do you handle EU GDPR data residency in a global multi-tenant RAG app?*
  - **Answer:** Pin each tenant's region in the tenant routing table so EU users hit EU-only VPCs, EU vector/audit storage, and regional EU LLM endpoints—never routing EU document chunks through US endpoints.

### 60-Second Rapid Fire

- **Q: Why should chunks store Security Group IDs instead of individual `user_id` lists?**
  - **A:** Adding one person to a 50,000-file folder would force rewriting a million vector records; group indirection resolves membership live from the IdP in `< 2ms` with zero vector churn.
- **Q: Why is keying a semantic cache by `tenant_id` alone a critical security bug?**
  - **A:** Within the same company, an intern asking a similar question can hit a cached answer generated from CFO- or Partner-only files—cache keys must include `hash(effective_groups)`.
- **Q: What happens when a chunk matches both `allow_groups` and `deny_groups`?**
  - **A:** Explicit `deny` always overrides `allow` (`must: allow`, `must_not: deny`) so restricted subfolders inside public drives stay locked.
