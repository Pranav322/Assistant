# Agent Guide (rag-prod)

---

## Status: LIVE (since 2026-12-11)

The site is open to everyone again. Waitlist mode is **off**: `NEXT_PUBLIC_WAITLIST_MODE=off` is set for
Production in Vercel. In code the default is still "waitlist on" (`frontend/lib/waitlist.ts`,
`frontend/next.config.ts`), so a missing variable means the waitlist page.

- **Turn the waitlist back on:** change that Vercel variable to anything other than `off` (or delete it) and redeploy.
  The Vercel CLI asks a human to approve removing variables. The Cloudflare Worker + D1 in `waitlist-worker/` still stores signups.
- **Vercel from the terminal:** `cd frontend && npx vercel@latest env ls --environment production`, then
  `npx vercel@latest redeploy <deployment-url>` to rebuild with new variables (project `frontend`, team `pranav322s-projects`).

## Infrastructure Overview

```
User's Browser
    |
    +--> contextly.live        Vercel (Next.js frontend + widget iframe)
    |        frontend/public/embed.js      <- loaded by customer sites
    |        frontend/app/widget/page.tsx  <- widget iframe content
    |
    +--> api.contextly.live    Cloudflare DNS (DNS-only) --> AWS EC2, Mumbai --> docker compose
             caddy     :80/:443  automatic HTTPS, proxies to api
             api       FastAPI (host 127.0.0.1:8001 -> container 8000)
             worker    Dramatiq (ingestion / embeddings)
             redis     broker + cache
             postgres  pgvector/pgvector:pg16, initialised from backend/schema.sql

External services
    Cloudflare R2 bucket `rag-chatbot`   uploads, nightly DB dumps (backups/postgres/), marketing videos (marketing/)
    Azure OpenAI `contextly-ai-in`       South India: gpt-4.1-mini (answers) + text-embedding-3-small (1536 dims)
    Firebase Auth (project contextly-86e4d), Razorpay (billing)
```

---

## Server (AWS)

Moved from Azure to a single AWS VM on 2026-12-11 (the Azure subscriptions had been disabled).

| Field | Value |
|---|---|
| Provider / region | AWS, `ap-south-1` (Mumbai) |
| Instance | `contextly-prod`, `i-09da315a08769571b`, `t4g.medium` (2 vCPU ARM, 4 GB), Ubuntu 24.04 arm64, 30 GB gp3 |
| Public IP | Elastic IP `13.232.183.0` (DNS `api.contextly.live` A record, DNS-only / grey cloud) |
| Firewall | security group `sg-0dbf0f232ba71a2a7`: tcp 22, 80, 443 only |
| Protection | API termination protection on; IMDSv2 required; 2 GB swap; Docker logs capped at 10 MB x 3 |
| Login | user `ubuntu`; admin key `~/.ssh/contextly-prod.pem` (owner's Mac only); CI uses a separate deploy key |
| Project path | `/opt/Assistant` (public repo, cloned over https) |

**SSH in:** `ssh -i ~/.ssh/contextly-prod.pem ubuntu@13.232.183.0`

**Secrets (never in git):** `/opt/Assistant/backend/.env` and `/opt/Assistant/backend/secrets/firebase.json`, both mode 600.
Copies of the values live in `~/.contextly/` on the owner's Mac.

**Azure AI:** resource group `contextly-ai`, account `contextly-ai-in` (kind OpenAI, South India) in the
`pranav@deepdoc.tech` subscription (Pay-As-You-Go). Deployments are named exactly `gpt-4.1-mini` and
`text-embedding-3-small`; `AZURE_OPENAI_API_VERSION=2025-04-01-preview` (the code default `2023-05-15` is too old).
Switching the chat model to another Azure model is a config change; switching providers (e.g. AWS Bedrock) needs a code
change in `app/services/{embedding,chat,retrieval}.py`. Keep embeddings on `text-embedding-3-small` unless you are ready to
re-embed everything (the DB column is `Vector(1536)`).

---

## Docker Compose (Backend)

File: `/opt/Assistant/backend/docker-compose.yml`

| Container | Image | Role | Port |
|---|---|---|---|
| `chatbot-caddy` | `caddy:2-alpine` | HTTPS proxy, config in `backend/Caddyfile` | 80, 443 |
| `chatbot-api` | built from `Dockerfile.api` | FastAPI (4 uvicorn workers) | `127.0.0.1:8001` |
| `chatbot-worker` | built from `Dockerfile.worker` | Dramatiq (`--processes 1 --threads 4`) | none |
| `chatbot-redis` | `redis:7-alpine` | broker + cache | `127.0.0.1:6379` |
| `chatbot-postgres` | `pgvector/pgvector:pg16` | database (volume `backend_postgres_data`) | internal only |

```bash
cd /opt/Assistant/backend
docker compose ps
docker compose logs api -f            # also: worker, caddy, postgres
docker compose up -d --build          # rebuild + redeploy
docker compose restart api
docker compose exec -T postgres psql -U chatbot -d chatbot
```

**Database schema:** a brand-new database is created from `backend/schema.sql` (compose runs it once on an empty data
directory). After that, every deploy runs `alembic upgrade head`. When you add a migration, also update `schema.sql` so a
fresh install matches (a stale `schema.sql` caused a "column does not exist" outage on first launch).

**Backups:** cron on the server runs `backend/scripts/backup_db.sh` at 03:17 UTC and uploads a gzipped `pg_dump` to
`r2://rag-chatbot/backups/postgres/`. The restore command is in the script header. Add an R2 lifecycle rule if old dumps
should expire.

---

## Deploy Pipeline

```
git push / merge to main
    |
    +--> GitHub Actions: .github/workflows/deploy.yml  (only when backend/** changed, or workflow_dispatch)
            environment: deploy-ssh   secrets: VPS_HOST, VPS_USERNAME (ubuntu), VPS_SSH_KEY (CI-only key), VPS_PROJECT_PATH
            ssh -> git checkout main + reset to origin/main -> docker compose up -d --build
                -> wait for http://127.0.0.1:8001/health -> alembic upgrade head
```

**Frontend deploy:** Vercel builds every push to `main` (not path-filtered).

```bash
gh run list --limit 5
gh run view <run-id> --log-failed
gh secret list --env deploy-ssh
```

---

## Tech Stack

### Backend (`backend/`)
| Layer | Tech |
|---|---|
| Language | Python 3.11 |
| Framework | FastAPI + Uvicorn |
| ORM | SQLAlchemy 2 async (asyncpg driver) |
| DB | PostgreSQL 16 + pgvector, in docker compose on the VM (nightly dump to R2) |
| Cache/Broker | Redis 7 |
| Task queue | Dramatiq |
| LLM | Azure OpenAI (`gpt-4.1-mini` via `AZURE_DEPLOYMENT_NAME`) |
| Embeddings | Azure OpenAI (`text-embedding-3-small`, 1536 dims) |
| Auth | Firebase Admin SDK (user auth) + bcrypt API keys + JWT widget tokens |
| Package manager | `uv` (pyproject.toml / uv.lock) |
| Linter/Formatter | Black + isort |

### Frontend (`frontend/`)
| Layer | Tech |
|---|---|
| Framework | Next.js 16 (App Router) |
| Hosting | Vercel |
| Styling | Tailwind CSS v4 |
| UI components | shadcn/ui + Radix |
| Animations | framer-motion |
| Widget embed | `frontend/public/embed.js` (vanilla JS, creates iframe) |
| Widget UI | `frontend/app/widget/page.tsx` (iframe content, React) |
| Package manager | pnpm |

### Deprecated
- `contextly-widget/` — React SDK, frozen. Do not maintain. iframe-only is canonical.

---

## Required `.env` on the server

File: `/opt/Assistant/backend/.env` (mode 600, gitignored). Compose and the containers read it as-is, so **do not quote values**
(quoted JSON values break Pydantic parsing).

```
ENVIRONMENT=production
POSTGRES_PASSWORD=...                       # also used inside DATABASE_URL
DATABASE_URL=postgresql+asyncpg://chatbot:<POSTGRES_PASSWORD>@postgres:5432/chatbot
REDIS_URL=redis://redis:6379/0
JWT_SECRET=...   ADMIN_API_KEY=...
BACKEND_CORS_ORIGINS=["https://contextly.live","https://www.contextly.live"]
WIDGET_PUBLIC_ORIGIN=https://contextly.live
FIREBASE_CREDENTIALS_PATH=/run/secrets/firebase.json   # file mounted from backend/secrets/firebase.json
AZURE_OPENAI_ENDPOINT=https://contextly-ai-in.openai.azure.com/
AZURE_OPENAI_API_KEY=...
AZURE_OPENAI_API_VERSION=2025-04-01-preview
AZURE_DEPLOYMENT_NAME=gpt-4.1-mini
AZURE_EMBEDDING_DEPLOYMENT_NAME=text-embedding-3-small
S3_ENDPOINT=https://<cloudflare-account-id>.r2.cloudflarestorage.com
S3_BUCKET=rag-chatbot   S3_ACCESS_KEY_ID=...   S3_SECRET_ACCESS_KEY=...   S3_PUBLIC_URL=https://pub-....r2.dev
RAZORPAY_KEY_ID=...   RAZORPAY_KEY_SECRET=...      # billing is inactive until these are set
```

Changing `.env` needs `docker compose up -d` (not just `restart`) to take effect.

**DB engine settings** (`app/api/deps.py`): `pool_pre_ping` and `echo` are `False`; the database is now on the same
machine, so this is no longer a latency trade-off, but there is no reason to turn them on.

**JWT_SECRET:** rotating it invalidates all sessions and widget tokens immediately (widget tokens refresh themselves,
users must sign in again).

---

## Diagnosing Issues

### API down / 502
```bash
ssh -i ~/.ssh/contextly-prod.pem ubuntu@13.232.183.0
cd /opt/Assistant/backend && docker compose ps
docker logs chatbot-api --tail 50
# Common causes:
# 1. .env has bad formatting (single-quoted JSON values → Pydantic parse error)
# 2. DB connection failed (docker compose ps postgres; check POSTGRES_PASSWORD matches DATABASE_URL)
# 3. 'column ... does not exist' -> run: docker compose exec -T api alembic upgrade head (and keep schema.sql in sync)
# 4. Containers stopped — run: docker compose up -d
```

### Worker not processing ingestion jobs
```bash
sudo docker logs chatbot-worker --tail 80
# Common errors:
# "another operation is in progress" → asyncpg engine shared across threads
#   Fix: ensure tasks.py uses create_worker_engine() per call, NOT WorkerAsyncSessionLocal singleton
# "MissingGreenlet" → ORM object accessed after rollback
#   Fix: capture source.id before try block
# "Retries exceeded" → check dead letter table in DB
# Worker OOM-killed (exit code -9) → check: dmesg | grep -i oom
#   Fix: sudo docker compose -f ... restart worker
```

### OOM / memory issues
```bash
free -h                     # check memory usage
sudo docker stats --no-stream    # per-container memory
dmesg | grep -i "oom\|killed process" | tail -10
# The VM has 4 GB RAM plus a 2 GB swapfile (t4g.medium). Normal use is about 1.3 GB.
# If memory gets tight, drop the API to `--workers 2` or resize the instance.
# If worker baseline > 400MB something is leaking
```

### Deploy not triggering
```bash
gh run list --limit 5
# Check: did push include backend/** changes? Deploy only triggers on those paths.
# Force trigger: gh workflow run deploy.yml
```

### CORS errors on customer sites
```bash
# POST /api/v1/tokens/widget is open to * via widget_token_cors middleware in main.py
# Other endpoints require origin in BACKEND_CORS_ORIGINS
# If customer gets 403 on token fetch: their domain not in project.allowed_origins
```

---

## Widget Embed Flow

**Customer drops this on their site:**
```html
<script src="https://contextly.live/embed.js" data-project-id="uuid" data-api-key="ctly_xxx" defer></script>
```

**What happens:**
1. `embed.js` reads `data-api-key` + `data-project-id`
2. Calls `POST https://api.contextly.live/api/v1/tokens/widget` with `X-API-Key` header
3. Backend validates key, checks `window.location.origin` against `project.allowed_origins`
4. Returns short-lived JWT (24h)
5. `embed.js` creates `<iframe src="https://contextly.live/widget?token=...">` 
6. Sends `chatbot:init` postMessage to iframe with token + projectId
7. Widget renders chat UI, user messages go to `POST /api/v1/chat`
8. Token auto-refreshes 5min before expiry via `POST /api/v1/tokens/refresh`

**Customer must add their domain to allowed origins in the Contextly dashboard.**

---

## Ingestion Worker Architecture

```
API receives file upload
    │
    └─► enqueues Dramatiq message on Redis "ingestion" queue
            │
            └─► chatbot-worker picks it up
                    process_ingestion_task() [sync Dramatiq actor]
                        └─► asyncio.run(process_ingestion_async())
                                │
                                ├─ creates fresh engine via create_worker_engine()
                                ├─ fetches file from storage / URL
                                ├─ IngestionService.process_file()
                                │     ├─ extract text (PDF/HTML/text)
                                │     ├─ chunk text
                                │     ├─ generate embeddings (Azure OpenAI)
                                │     ├─ store chunks + embeddings in Postgres
                                │     └─ mark source.status = "completed"
                                └─ disposes engine (await engine.dispose())
```

⚠️ **NEVER use `WorkerAsyncSessionLocal` singleton in tasks** — it shares one asyncpg engine across threads with different event loops → "another operation is in progress" error. Always call `create_worker_engine()` directly per task.



This repository is primarily specification docs for a RAG chatbot platform. This file is a living summary derived from the specs in `.context/` and can be updated.

## Project Structure

- **backend/** - Python FastAPI application (PEP 621 `pyproject.toml`, uses `uv`)
- **frontend/** - Next.js 16 application (uses `pnpm`)
- **contextly-widget/** - Standalone React widget npm package (uses `pnpm`)

## Primary Specification Files

These files define intended behavior; use them as the baseline for implementation:

- **.context/Database:** `schema.sql` (Tables, RLS policies, Indexes)
- **.context/API:** `api_spec.md` (Endpoints, Auth headers, Response formats)
- **.context/Retrieval:** `retrieval.md` (Chunking, Embedding settings)
- **.context/Security:** `security.md` (Auth, Encryption, Rate limiting)
- **.context/Observability:** `observability.md` (Metrics, Logging standards)
- **.context/Deployment:** `deployment.md` (Env vars, Docker config)
- **.context/Testing:** `testing.md` (Test strategy, CI pipeline)
- **Protocol:** `widget_protocol.md` (Iframe communication)

## Local Development
`make dev-setup` then `make dev-up` starts Postgres (pgvector, port 15432), Redis (16379) and SeaweedFS S3 (18333)
from `backend/docker-compose.dev.yml`; `make dev-api`, `make dev-worker`, `make dev-web` run the app on the host.
`make dev-test` runs the backend suite on a separate `chatbot_test` database. Templates: `backend/.env.local.example`,
`frontend/.env.local.example` (real `.env` files are gitignored). The DB is built from `schema.sql` and Alembic is
stamped to head (the migration chain does not build an empty database). CI (`.github/workflows/ci.yml`) has job
timeouts: a hung test must not run for hours.

## Build / Lint / Test Commands

### Backend (Python)

```bash
# Install dependencies
cd backend && uv pip install -e .

# Run all tests
uv run pytest tests/ --cov=app

# Run single test file
uv run pytest tests/unit/test_chunking.py

# Run single test function
uv run pytest tests/unit/test_chunking.py::test_chunk_text_splits_correctly

# Run tests by keyword
uv run pytest -k chunking

# Lint/Format
uv run black app tests
uv run isort app tests
uv run mypy app

# Docker build
docker build -f backend/Dockerfile.api .
docker build -f backend/Dockerfile.worker .
```

### Frontend (Next.js)

```bash
cd frontend
pnpm install
pnpm dev      # Development server
pnpm build    # Production build
pnpm lint     # ESLint
```

### Contextly Widget

```bash
cd contextly-widget
pnpm install
pnpm build    # Builds JS + generates CSS
```

### Integration Tests (requires Docker)

```bash
docker-compose up -d postgres redis
uv run pytest tests/integration/
```

## Code Style Guidelines

### General
- Favor clarity and explicitness over cleverness.
- Use ASCII-only text unless file already contains Unicode.
- Keep business logic in services; keep FastAPI routes thin.

### Python
- Use type hints for public functions and core services.
- Prefer async I/O for API, DB, Redis, and external calls.
- Follow pytest naming: files `test_*.py`, functions `test_*`.
- Use fixtures in `conftest.py` for shared setup.

### Imports (Python)
- Standard library first, third-party second, local imports last.
- Keep imports sorted and grouped; use `isort`.
- Avoid unused imports.

### Naming
- Python: snake_case (functions/variables), PascalCase (classes), UPPER_SNAKE_CASE (constants)
- SQL: lowercase with underscores

### Errors & Validation
- Validate inputs early (Pydantic models or explicit checks).
- Use domain-specific exceptions; map to HTTP errors at edges.
- Never leak secrets in error messages or logs.

### Database Access
- ALWAYS include `project_id` in WHERE clauses (tenant isolation).
- Use parameterized queries to prevent SQL injection.

## Security (Non-Negotiable)

From `security.md`:
- API keys: bcrypt only; NEVER SHA-256.
- All DB queries MUST filter by `project_id` to avoid tenant leaks.
- Never store secrets in code; use environment variables.
- Origin validation for widget/iframe; no wildcard origins in production.
- JWT validation must check signature, expiry, audience, issuer, and origin.

## Logging & Observability

From `observability.md`:
- Use JSON structured logging with `structlog`.
- Log context fields: request_id, project_id, service, duration_ms, model.
- Do NOT log PII, secrets, or message contents.
- Log stack traces only on ERROR.

## When to Ask the User

- Ask if a required input is missing (API keys, endpoints, secrets).
- Ask before any destructive or irreversible action.
- Ask when a choice materially changes behavior and is not defined in specs.
- Do not guess credentials or external service details.

## Flow of Work

1. Read `.context/*` and this guide before changes.
2. Update `IMPLEMENTATION_PLAN.md` checkboxes as work is completed.
3. Always add or update tests for new behavior.
4. Update CI/CD workflows when tests, commands, or dependencies change.

## Widget Protocol Rules (Required)

- Treat `.context/widget_protocol.md` as canonical for widget messaging behavior.
- For changes in `frontend/public/embed.js`, `frontend/app/widget/*`, or `contextly-widget/*`:
  - Update protocol docs first or in the same PR.
  - Keep backward compatibility for existing embeds unless a major version migration is explicitly planned.
  - Support canonical envelope (`type`, `payload`, `requestId`, `timestamp`) and legacy flat message parsing during migration windows.
  - Prefer `project_id` as canonical query/message key; accept `projectId` legacy input where needed.

## Documentation Sync Rules

- Any behavior change to auth/token/refresh/chat/widget flow must update relevant files in `.context/` in the same change set:
  - `api_spec.md`
  - `widget_protocol.md`
  - `security.md` (if security posture changes)
  - `testing.md`
  - `observability.md` (if metrics/alerts change)

## Validation Gates For Widget Changes

- Before marking widget-related work complete, run at least:
  - backend tests impacted by auth/widget flow
  - frontend lint/build
  - contextly-widget build
- If compatibility behavior changed, add or update tests covering canonical and legacy protocol paths.
