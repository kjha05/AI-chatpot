# MediGuard AI

A privacy-first healthcare **information** platform. It helps people understand symptoms, conditions and their
own medical documents, and to know when to seek care — while refusing to diagnose, prescribe, or replace a
clinician.

> **MediGuard AI does not provide medical advice, diagnosis or treatment.** It gives general health information,
> surfaces warning signs, and points to professional care. In an emergency, contact local emergency services.

---

## What it does

| Area | Capability |
| --- | --- |
| **Landing** | Public overview, safety promise, feature tour, language and theme controls |
| **Accounts** | Register, sign in, sign out, forgot/reset password, change password, session list with per-session revoke, account export and deletion |
| **AI assistant** | Source-grounded answers (RAG), visible citations, conversation history, labels for degraded/offline mode |
| **Safety layer** | Deterministic red-flag detection (English, Hindi, Marathi) *before* any model call: emergency, urgent, medication-safety and no-diagnosis rules |
| **Symptom guide** | Curated symptom catalogue plus a rule-based checker with urgency guidance — no diagnosis, no probability scores |
| **Disease library** | Curated entries with overview, risk factors, prevention, when to seek care and WHO/CDC/NHS references |
| **Document analyzer** | PDF text extraction, OCR for scans when available, lab-value parsing, plain-language glossary, explicit confirmation before values are saved |
| **Health records** | Personal record keeping with categories, notes, dates, tags and optional document links |
| **Notifications** | In-app notifications for account and content events |
| **Settings** | Profile, preferences, language (en/hi/mr), light/dark/system theme, data export, account deletion, feedback |
| **Admin** | Analytics, user management, disease publishing and re-indexing, knowledge-base ingestion, feedback resolution, error and audit logs |

## Safety model (why this is not "just a chatbot")

1. **Rules before generation.** `app/safety/rules.py` runs first, matching explicit patterns for chest pain,
   stroke signs, breathing difficulty, severe bleeding, anaphylaxis, suicidal ideation, overdose, pregnancy
   emergencies and more. A matched emergency returns a fixed, reviewed response with emergency numbers and
   **never asks the model**.
2. **No diagnosis, no prescribing, no false reassurance.** The system prompt forbids diagnoses, dosages and
   "you are fine" statements; a post-generation guard removes/reframes unsafe phrasing.
3. **Grounding is visible.** Answers built from retrieved sources include citations and a "grounded" flag.
   Retrieval uses a lexical relevance guard, so an off-topic question returns *no* sources instead of a random
   medical citation.
4. **Degraded modes are labelled.** Without an API key the app runs an explicit offline development provider
   that returns clearly marked extractive summaries — never invented model output.
5. **Emergency contact numbers** come from configuration (`EMERGENCY_NUMBERS`), defaulting to India 112 / 108.

## Technology

- **Frontend:** React 18, TypeScript, Vite 5, Tailwind CSS, TanStack Query, React Hook Form + Zod, Recharts
- **Backend:** FastAPI, SQLAlchemy 2, Pydantic v2, Alembic, PyJWT, bcrypt, PyMuPDF, pytesseract
- **Data:** SQLite for zero-setup local development; PostgreSQL 16 + pgvector for Docker/production
- **AI:** Google Gemini (`gemini-2.0-flash`, `text-embedding-004`) with a deterministic offline provider fallback
- **Tests:** pytest (backend), Vitest + Testing Library (frontend), Playwright (end-to-end)

## Project layout

```
backend/
  app/
    api/v1/            routers: auth, users, chat, conversations, symptoms, diseases,
                       documents, health-records, notifications, feedback, admin, health
    ai/                provider abstraction, Gemini client, offline provider, prompts
    safety/            deterministic rules and post-generation guard
    rag/               chunking, embeddings, vector store, retriever, ingestion
    services/          auth, chat orchestration, document processing, symptom rules, audit
    models/ schemas/   SQLAlchemy models and Pydantic contracts
    data/              curated seed content (diseases, symptoms, knowledge sources, glossary)
    tests/             pytest suite
  migrations/          Alembic (creates pgvector extension + vector column on PostgreSQL)
  scripts/             create_admin.py, ingest.py
frontend/
  src/pages/           public and authenticated pages, admin pages
  src/components/      layout, UI primitives, markdown renderer
  src/services/        typed API clients
  src/contexts/        auth, theme, language
  src/i18n/            English, Hindi, Marathi translations
  src/test/ e2e/       Vitest setup/tests and Playwright specs
docs/API.md            endpoint reference
DEVELOPMENT_STATUS.md  exactly what was verified and what was not
```

## Run locally (no Docker)

Requires Python 3.11+ and Node 20+.

```bash
# 1. Backend
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp ../.env.example .env          # edit SECRET_KEY at minimum
.venv/bin/alembic upgrade head   # optional on SQLite: the app also creates tables
.venv/bin/uvicorn app.main:app --reload --port 8000

# 2. Frontend (second terminal)
cd frontend
npm install
npm run dev                      # http://localhost:5173, proxies /api to :8000
```

Open <http://localhost:5173>. API docs: <http://localhost:8000/api/docs>.

## Run locally on Windows (VS Code, PowerShell)

Requires Python 3.11+ and Node 20+ on `PATH`. Run these commands from the project root in PowerShell.
Use `.venv\Scripts\python.exe` directly so you do not need to change the PowerShell execution policy.

```powershell
# 1. Backend dependencies and configuration
cd backend
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item ..\.env.example .env

# 2. Set a real secret key in backend\.env (replace the change-me value)
#    Generate one with:
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"

# 3. Create the SQLite schema (optional: the app also creates tables on start)
.\.venv\Scripts\python.exe -m alembic upgrade head

# 4. Start the API on http://localhost:8000
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

In a second PowerShell terminal (also from the project root):

```powershell
# 5. Frontend dependencies and configuration
cd frontend
npm install
Copy-Item .env.example .env -ErrorAction SilentlyContinue

# 6. Start the app on http://localhost:5173
npm run dev
```

Notes for Windows:

- Open the project folder in VS Code and run each block in its own terminal.
- The frontend proxies `/api` to `http://127.0.0.1:8000`. Keep the backend on port 8000.
- If port 5173 is busy, run `npm run dev -- --port 5174` and add `http://localhost:5174` to
  `CORS_ORIGINS` in `backend\.env`.
- Check the install with `npm test` and `npm run build` in `frontend`, and
  `.\.venv\Scripts\python.exe -m pytest` in `backend`.
- Docker Desktop on Windows runs the same stack with `docker compose up --build` at <http://localhost:8080>.

### Administrator account

When `SEED_DEMO_DATA=true` the backend seeds the curated content. It creates an administrator only when
`ADMIN_EMAIL` and `ADMIN_PASSWORD` are set. Add your own values to `backend/.env` before the first start:

```
ADMIN_EMAIL=admin@mediguard.dev
ADMIN_PASSWORD=choose-a-strong-password
```

Sign in with those details. This account can manage users. To add another administrator later, run
`python -m scripts.create_admin --email you@example.com --name "Your Name"`; it reads `ADMIN_PASSWORD` or asks
for a password. The same rule applies to Docker, where `ADMIN_PASSWORD` is required.

### AI configuration

- **No key (default):** `AI_MODE=auto` falls back to the offline provider. The UI shows an "offline development"
  banner and answers are labelled extractive summaries.
- **With Gemini:** set `GEMINI_API_KEY` in `backend/.env` (never in the frontend) and keep `AI_MODE=auto` or
  `gemini`. Answers become model-generated and grounded in retrieved sources.
- After changing the embedding model, re-index so vectors are comparable:
  `python -m scripts.ingest` (or the admin "Re-index" actions).

## Run with Docker

```bash
cp .env.example .env     # set SECRET_KEY, ADMIN_PASSWORD, optionally GEMINI_API_KEY
docker compose up --build
```

- App: <http://localhost:8080>
- API: <http://localhost:8000/api/docs>
- PostgreSQL: `localhost:5432` (pgvector image, data in the `db_data` volume; uploads in `uploads`)

The backend container runs `alembic upgrade head` before starting. nginx serves the built frontend and proxies
`/api` to the backend.

## Tests

```bash
cd backend && .venv/bin/python -m pytest          # 71 passed
cd frontend && npm test                           # 12 passed
cd frontend && npm run build                      # typecheck + production build
cd frontend && npx playwright install chromium && npm run e2e   # requires both servers running
```

Backend tests use an isolated temporary SQLite database, the offline AI provider, disabled rate limiting and no
demo seeding. OCR tests skip gracefully when Tesseract is not installed.

## Configuration reference

| Variable | Default | Notes |
| --- | --- | --- |
| `ENVIRONMENT` | `development` | `development` / `test` / `production` |
| `SECRET_KEY` | — | Required in production; rotates invalidate sessions |
| `DATABASE_URL` | `sqlite:///./mediguard.db` | Use `postgresql+psycopg://…` for PostgreSQL |
| `CORS_ORIGINS` | localhost 5173/3000 | JSON array of exact origins |
| `GEMINI_API_KEY` | empty | Server-side only |
| `AI_MODE` | `auto` | `auto` / `gemini` / `offline` |
| `ALLOW_OFFLINE_AI_IN_PRODUCTION` | `false` | Offline provider is refused in production unless enabled |
| `RAG_TOP_K` | `4` | Retrieved chunks per answer |
| `MAX_UPLOAD_MB` | `15` | Upload size limit |
| `OCR_ENABLED` | `true` | Requires the Tesseract binary |
| `RATE_LIMIT_ENABLED` | `true` | In-memory, per-process |
| `EMERGENCY_NUMBERS` | India/US/UK/EU | JSON map used by safety responses |
| `SEED_DEMO_DATA` | `true` | Seeds curated content and the admin |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | — | Bootstrap administrator |
| `VITE_API_BASE_URL` | empty | Empty = same-origin `/api` |

See `.env.example` for the complete annotated list.

## Privacy and security

- JWT access tokens (30 min) plus rotating refresh tokens stored server-side with reuse detection.
- bcrypt password hashing; password reset tokens are single-use and hashed at rest.
- Per-user scoping on every query; documents are downloadable only by their owner.
- Structured JSON logs with redaction of tokens, passwords and message/document content.
- Rate limiting on auth and general API routes; security headers and request IDs.
- Account export (JSON) and deletion are self-service.
- Uploaded files stay on the server's `UPLOAD_DIR`; nothing is sent to third parties except the chat prompt and
  retrieved context when a live AI provider is configured.

## Known limitations

- **Curated content is a starting library, not a complete medical reference.** Ten conditions and 24 symptoms
  are seeded; entries should be reviewed and expanded by qualified clinicians.
- **Offline AI mode is not a language model.** It returns labelled extractive summaries and is for development
  only; production should configure Gemini or refuse AI features.
- **Retrieval quality depends on the embedding provider.** The offline hashed embeddings are lexical; the
  relevance guard prevents unrelated citations, but Gemini embeddings give better semantic recall.
- **Rate limiting is in-memory**, so it is per-process. Use Redis (or a gateway) with multiple workers.
- **OCR requires Tesseract.** Without it, scanned PDFs and images are rejected with a clear message rather
  than silently failing.
- **Symptom checker is rule-based** and deliberately does not output diagnoses or probability estimates.
- **No email delivery.** Password reset returns a development token when email is not configured.
- **Frontend tokens are stored in `localStorage`.** This keeps the SPA simple but is vulnerable to XSS; an
  httpOnly-cookie deployment would require CSRF protection.
- **Translation coverage is partial.** Navigation, dashboard, disclaimer and assistant replies support English,
  Hindi and Marathi; body copy on most pages is still English.
- **Docker images were not built in the development sandbox** (no Docker daemon available); compose files follow
  the documented structure but should be built once in your environment.

## Documentation

- [docs/API.md](docs/API.md) — every endpoint, auth requirements and examples
- [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) — verified functionality, test results, and outstanding work
