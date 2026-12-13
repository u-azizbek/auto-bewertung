# auto-bewertung

AI-assisted replies to Google reviews for multi-location businesses. New reviews are
ingested, run through a safety and PII pipeline, and drafted by an LLM. The drafts wait in a
web inbox for a human to approve before they're published back to Google.

Design and rationale: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Stack

| | |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, Tailwind 4, TypeScript (`frontend/`) |
| Backend API | FastAPI, SQLAlchemy 2, Alembic, Pydantic 2 (`backend/app/`) |
| Workers | Celery + Redis: AI pipeline, Google sync, publishing (`backend/app/workers/`) |
| AI pipeline | moderation → PII → persona → Claude → guardrails (`backend/app/pipeline/`) |
| Data | Postgres 17, Redis 7 |
| Runtime | Docker Compose: dev (hot reload) and prod (Caddy + TLS) from the same Dockerfiles |

## Quick start

Only Docker is required. Python and Node run inside the containers.

```bash
make up      # creates .env (with a fresh encryption key) and starts everything
make seed    # demo organization, two locations and a demo login (password printed once)
```

- Home page: http://localhost:3000
- Log in: http://localhost:3000/login
- Dashboard: http://localhost:3000/dashboard
- API docs (Swagger): http://localhost:8001/docs

To get real drafts, set `ANTHROPIC_API_KEY` in `.env` and run `docker compose up -d`.
Without a key, reviews are routed to *Needs manual* with reason `pipeline_error`.
Type a review into the test form on the dashboard to send it through the pipeline.

Host ports are set in `.env` (`API_HOST_PORT`, `WEB_HOST_PORT`, `POSTGRES_HOST_PORT`,
`REDIS_HOST_PORT`) in case they clash with other local projects.

## Common commands

| | |
|---|---|
| `make up` / `make down` / `make logs` | Start, stop, and tail the dev stack |
| `make user email=you@example.com` | Create a login, or reset its password (asks for the password) |
| `make test` | Backend unit tests (pipeline stages) |
| `make lint` | ruff + eslint |
| `make migration m="add foo"` | Autogenerate an Alembic migration |
| `make migrate` | Apply migrations (also runs automatically on `up`) |
| `make eval` | Offline eval on `backend/evals/data/golden.jsonl` (calls the LLM, so it costs money) |
| `docker compose up -d --scale worker=3` | More pipeline throughput |

## Production

```bash
cp .env.example .env   # set strong secrets, DOMAIN, ENV=prod, real API keys
make prod-up           # prod images (non-root, standalone Next.js), Caddy on :80/:443
```

Only Caddy is exposed. Postgres and Redis stay on the internal network. For real deployments,
use managed Postgres with backups.

## Layout

```
backend/
  app/
    api/routes/      REST endpoints (reviews, locations, health)
    pipeline/        moderation, pii, personas, llm, guardrails, orchestrator
    services/        Google Business Profile client
    workers/         Celery app + tasks (process, sync, publish)
    models/          SQLAlchemy models (tenants, reviews, drafts)
  alembic/           migrations
  evals/             golden dataset + offline eval
  tests/
frontend/            Next.js app (review inbox)
infra/caddy/         reverse proxy config (prod)
docs/                architecture / system design
```

## Before going live

1. Apply for **Google Business Profile API access** for your GCP project. This takes time,
   and the Maps/Places API cannot reply to reviews (see docs §4.1).
2. Implement RBAC and per-organization data scoping, the OAuth connect flow, and the Pub/Sub endpoint (docs §8).
