# auto-bewertung: system design (v2)

This builds on the original plan (*Repopilot system design*): same goals, users and pipeline
stages. It fixes a few wrong assumptions and fills the gaps you'd hit in production. Each
change is marked **[changed]** or **[added]**.

---

## 1. Users, use cases, success metrics

**Users:** multi-location business owners and managers, support agents, brand managers.

**Use cases**
- One inbox for reviews from every location.
- AI-drafted replies with human-in-the-loop approval, moving gradually to auto-publish.
- Sentiment and topic trends per location.
- Routing of abusive, legal, or manipulative reviews to humans.

**Success metrics [changed]**

| Metric | Target | Why |
|---|---|---|
| Time from review to draft | p95 < 60 s after ingestion | Drafting is async, so "< 2 s per draft" isn't a metric users feel. Ingestion delay (push vs. poll) matters more. |
| Draft acceptance rate | > 70 % approved unchanged or lightly edited | Main quality signal |
| Edit distance (generated vs. final) | trending down | Online quality metric with no labeling needed |
| Response coverage | > 95 % of reviews answered within 48 h | Business outcome |
| Guardrail-blocked drafts | < 5 % | Prompt and model health |
| Cost per location per month | see §3 | |

## 2. Requirements

**Functional**
- Multi-location ingestion from **Google Business Profile** (see §4.1, **[changed]**).
- Web dashboard: inbox, filters, edit, approve, publish.
- PII sanitization before the LLM, with reversible placeholders **[changed]**.
- Persona-based generation per location.
- Input routing: vulgarity, threats or legal content, **prompt injection [added]**.
- Output guardrails before a draft is shown.
- **Multi-tenancy and RBAC [added]:** organization → locations; roles owner, manager, agent,
  viewer. Only managers can publish.
- **Audit trail [added]:** who approved what, model and prompt version per draft.

**Non-functional**
- **Privacy / GDPR [added]:** EU hosting for DB and app; a DPA with the LLM provider;
  Google OAuth refresh tokens encrypted at rest (Fernet); delete our copy when a review is
  deleted on Google; retention policy for raw review text.
- **Safety:** the model never promises money, refunds, or vouchers, never admits liability,
  and never invents facts. Enforced in the prompt *and* by deterministic output checks.
- **Reliability [added]:** idempotent ingestion (Google review name is the unique key);
  retries with backoff for transient LLM and Google errors; nothing gets stuck in
  `processing` (non-retryable errors go to `needs_manual`).
- **Portability:** everything runs in Docker, and dev and prod use the same images.

## 3. Estimates **[changed]**

The original estimate counted ~250 tokens per review. A real request also carries the
system prompt, persona, rules, and business context:

| Item | Tokens per review |
|---|---|
| System prompt + rules + business context | ~700 (cached after the first call per location) |
| Review + instructions | ~150 |
| Output (reply + JSON analytics + some thinking at `effort=low`) | ~300–600 |

At 10 reviews/day/location on `claude-opus-5-5` ($4 in / $20 out per MTok):
input ≈ 8.5k tok/day ≈ $0.03, output ≈ 5k tok/day ≈ $0.10, so **≈ $4/month per location**
for LLM. Prompt caching cuts the input side further. Infra (VM, Postgres, Redis) is shared
across tenants, so the 15 €/location/month target has plenty of margin.
If cost matters more than quality later, `LLM_MODEL` can be switched to a cheaper model
(e.g. Haiku 5.5, about 40× cheaper). Decide that with the eval (§6), not by guessing.

Load is tiny: 1,000 locations × 10 reviews/day ≈ 0.12 reviews/s. A single worker handles it.
The real constraint is **Google API quotas**, not compute.

## 4. Architecture **[changed]**

The original diagram had the dashboard feeding the AI pipeline. In practice, ingestion feeds
the pipeline asynchronously, and the dashboard only reads drafts and writes approvals:

```
 Google Business Profile ──Pub/Sub push (NEW_REVIEW)──┐
          ▲                 (+ periodic poll fallback) │
          │ PUT reply                                  ▼
 ┌────────┴────────┐  enqueue   ┌─────────┐   ┌──────────────────────────────┐
 │ worker: publish │◄───────────│  Redis  │──►│ worker: AI pipeline (Celery) │
 └─────────────────┘            └─────────┘   │ route → PII → persona → LLM  │
          ▲                          ▲        │ → guardrails → draft         │
          │ approve                  │        └──────────────┬───────────────┘
 ┌────────┴────────┐   /api/*   ┌────┴─────┐                 ▼
 │ web (Next.js)   │───────────►│ api      │◄────────► Postgres (tenants, reviews,
 │ inbox/dashboard │            │ FastAPI  │            drafts, audit)
 └─────────────────┘            └──────────┘
                     Caddy (TLS) in front of web + api in prod
```

| Service | Tech | Role |
|---|---|---|
| `web` | Next.js 16, React 19, Tailwind 4 | Inbox and dashboard; proxies `/api/*` to `api` |
| `api` | FastAPI, SQLAlchemy 2, Alembic | REST API, OAuth callback, Pub/Sub push endpoint |
| `worker` | Celery | AI pipeline (`llm` queue), sync, publish (`default` queue) |
| `beat` | Celery beat | Polling fallback and backfill |
| `postgres` | Postgres 17 | System of record |
| `redis` | Redis 7 | Broker and result backend |
| `caddy` | Caddy 2 (prod only) | TLS, reverse proxy |

### 4.1 Google integration **[changed, critical]**

- The Google **Maps / Places API is not enough**: it returns at most 5 reviews per place and
  **cannot post replies**.
- Use the **Google Business Profile API** (`mybusiness.googleapis.com/v4/.../reviews`, scope
  `business.manage`). The business owner connects via OAuth, and we store an encrypted
  refresh token per organization.
- The GCP project needs **Business Profile API access approval**. Apply early, because it
  takes days to weeks.
- **Push:** Business Profile Pub/Sub notifications (`NEW_REVIEW`, `UPDATED_REVIEW`).
  **Pull:** a poll every 15 min as fallback and backfill.
- Handle reviews edited after we replied (re-draft), deleted reviews, and revoked tokens
  (flag the org and email the owner).

## 5. AI pipeline (`backend/app/pipeline/`)

```
review → [1 moderation] → [2 PII sanitize] → [3 persona] → [4 LLM] → [5 guardrails] → draft
            │ manual                                          │ refusal / error
            └──────────────────────────► needs_manual ◄───────┘
```

1. **Moderation / router** (`moderation.py`). Regex routes to `needs_manual` on vulgarity,
   threats or legal language, and **prompt injection [added]**. Reviews are untrusted text
   placed inside a prompt. Empty, rating-only reviews are routed separately (templates later).
2. **PII sanitization** (`pii.py`) **[changed]**. PII is replaced with *typed, reversible*
   placeholders (`[REVIEWER_1]`, `[PHONE_1]` …), and restored after generation. The reply
   can still say "Liebe Anna" without the name ever reaching the LLM. Regex covers emails,
   phones, IBANs, and order numbers. Next step: NER (e.g. Presidio + spaCy `de_core_news`)
   for free-text names and addresses.
3. **Persona** (`personas.py`). Tone *and* hard boundaries per persona; versioned
   (`PROMPT_VERSION`) and stored with every draft.
4. **LLM** (`llm.py`) **[changed]**. **One** call with structured output returns the reply
   *plus* language, sentiment, topics, and self-rated confidence, so sentiment analysis costs
   no extra request. The system prompt is cached per location. A refusal or a
   non-retryable error goes to manual review.
5. **Output guardrails** (`guardrails.py`). Deterministic blocking checks: monetary
   commitments, contact info not in the business context, unknown placeholders, leaked
   prompt tags, the 4,096-char Google limit. Soft flags lower confidence.

**Retrieval [added, next]:** use a location's previously *approved* replies as few-shot
examples (pgvector), so the voice converges to what managers actually accept.

## 6. Evaluation and monitoring **[changed]**

**Offline** (`backend/evals/`, run with `make eval`)
- Golden dataset: review + manager-verified reference reply (start with ~100, covering DE and
  EN, all star ratings, and edge cases such as injection, PII, and complaints about health
  or safety).
- **ROUGE-1/L** as in the original plan, but treat it as a weak signal. Many good replies
  share few words with the reference.
- **Guardrail pass rate** on the golden set as a hard release gate.
- **Rubric grading [added]**: addresses the specific points, correct language, tone, no
  invented facts, no commitments. Score with a human or an LLM judge.
- BERTScore is optional (it pulls in torch, so it's kept out of the runtime image).

**Online [added]**
- Acceptance rate, edit distance, time-to-approve, per location and per `prompt_version`.
- Guardrail flag rate and `needs_manual` rate by reason.
- LLM latency, tokens, cost (stored per draft), and error and refusal rate.
- Structured JSON logs (structlog) now; Sentry and OpenTelemetry later.

## 7. Trade-offs, failure modes, rollout

**Trade-offs** (from the original plan): human-in-the-loop vs. auto-publish; strict PII
scrubbing vs. context loss. Reversible placeholders largely remove the second.

**Failure modes [added]**

| Failure | Handling |
|---|---|
| LLM outage or rate limit | Celery retry with exponential backoff; review stays queued |
| Bad API key or invalid request | `needs_manual` + `pipeline_error`, never stuck |
| Model refusal | `needs_manual` + `llm_refusal` |
| Duplicate push or poll | Unique `google_review_name`, `ON CONFLICT DO NOTHING` |
| Google token revoked | Mark org disconnected, notify owner |
| Publish fails | `publish_failed` status, retried, visible in inbox |
| Review edited after reply | `UPDATED_REVIEW` → re-draft for approval |

**Rollout [changed]:** per location.
1. 100 % human approval (`AUTO_PUBLISH_ENABLED=false`, the current default).
2. One-click approve for drafts with no flags.
3. Auto-publish only when **all** are true: rating ≥ 4 (configurable), confidence high, no
   guardrail flags, location opted in, and the acceptance rate over the last N drafts is
   above threshold.

## 8. Roadmap (what the scaffold does *not* do yet)

- [x] Auth (signed session cookie), per-organization data scoping, RBAC on approve/publish
- [ ] Login rate limiting; an in-app user and role admin (today: `make user`)
- [ ] Google OAuth connect flow and Pub/Sub push endpoint
- [ ] Auto-publish policy engine (§7)
- [ ] Analytics dashboard (sentiment and topic trends per location)
- [ ] NER-based PII, retrieval of approved replies
- [ ] Rubric eval with an LLM judge; CI running tests, lint, and the eval gate
- [ ] Sentry, metrics, backups (managed Postgres or pgBackRest)
