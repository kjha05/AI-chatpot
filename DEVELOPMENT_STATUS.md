# MediGuard AI — Development Status

Last updated: 9 December 2026. This document records what was actually run and observed, not what was intended.

## Summary

The application is implemented end to end: FastAPI backend (68 API routes), React/TypeScript frontend (public,
authenticated and admin pages), deterministic safety layer, RAG pipeline, document analysis, multilingual UI,
tests, Docker configuration and documentation. Backend and frontend were started locally, exercised over HTTP and
in a real browser (desktop and mobile viewports); the production bundle builds.

It is **not** a certified medical device and has **not** been reviewed by clinicians, security auditors or
accessibility specialists.

## Verified in this environment (9 December 2026)

### Backend automated tests — passing

```
cd backend && .venv/bin/python -m pytest -q
71 passed
```

Coverage includes registration/login/refresh-reuse, password reset, profile and account deletion, safety rule
escalation (English/Hindi/Marathi, including emergency patterns), grounded chat with citations, symptom checks,
disease visibility (published only), document upload/parsing/confirmation, health records, notifications,
feedback, admin authorisation and content management, retrieval relevance (on-topic sources cited, off-topic
questions return no sources), rate-limit buckets, and lab-value parsing guards.

### Frontend automated tests — passing

```
cd frontend && npm test
Test Files  4 passed (4)
Tests       12 passed (12)
```

- `src/test/utils.test.ts` — formatting and title helpers
- `src/test/Markdown.test.tsx` — headings/lists/links render; raw HTML is not injected; blockquotes render
- `src/test/Login.test.tsx` — empty and invalid-email submissions show validation messages
- `src/test/AuthSession.test.tsx` — a 429 or network failure on `/auth/me` keeps the stored session; 401 clears it

### Frontend production build — passing

```
cd frontend && npm run build
tsc --noEmit && vite build
✓ built in ~7s
```

TypeScript strict mode with `noUnusedLocals`/`noUnusedParameters`. Admin pages are code-split; charting adds
about 400 kB to the lazily loaded admin overview chunk. No ESLint configuration exists, so the typecheck is the
static gate.

### Fresh database initialisation — verified

```
rm mediguard.db
DATABASE_URL=sqlite:////tmp/fresh.db .venv/bin/alembic upgrade head
DATABASE_URL=sqlite:////tmp/fresh.db SEED_DEMO_DATA=true .venv/bin/uvicorn app.main:app --port 8001
```

The Alembic migration completed on SQLite, the startup seed created the curated content and the administrator,
`GET /api/v1/health` returned 200, admin login returned 200, and `GET /api/v1/diseases` returned the seeded
entries. The migration creates the pgvector extension and `embedding_vec` column only on PostgreSQL.

### Browser walkthrough — verified in a real browser

Both servers were started (`uvicorn` on :8000, Vite on :3000 with the preview hostname allowed) and the app was
driven through the Cloud browser at the preview hostname.

| Check | Result |
| --- | --- |
| Register a new account | 201, redirected to `/app` |
| First-run safety disclaimer | shown, acknowledged, saved |
| Dashboard | loads, greeting with the user's name |
| Chat: informational question | 200, grounded answer, "Sources used" block, offline-development badge |
| Chat: emergency prompt | emergency guidance shown with 112/108, no model call |
| Disease library and detail | list renders, detail page opens (Acne) |
| Document upload (PDF) | 201, `ready`, extracted text, 4 measurements with printed ranges |
| Confirmation of values | saved to Health Records as a linked "Lab results" record |
| Settings: profile update | saved, confirmation toast shown |
| Language switch and theme controls | controls respond; see the i18n limitation below |
| Log out from the user menu | session cleared, redirected to the landing page |
| Mobile layout, 408 px wide | 7 app pages, no horizontal overflow, no console errors, no failed requests |
| Admin pages, 1280 px wide | all 6 pages load, no console errors, no failed requests |
| Admin route as a patient | denied (403 / redirect), verified in an earlier pass |

### Seeded content

10 diseases, 24 symptoms, 18 approved knowledge sources, 45 indexed chunks, 1 administrator. References point to
WHO, CDC, NHS and Indian national programme pages; no reference URLs are generated.

## Defects found and fixed in this pass

1. **Lab parser read report metadata as measurements.** `Date: 2026-12-09` became a test named "Date" with value
   2026 and a "high" flag (a reversed 12–09 "range"). `parse_lab_values` now skips known header labels (date,
   patient, age, sex, lab no, etc.) and rejects reversed ranges, which are dates or typos, not reference
   intervals. Regression test: `test_report_header_dates_are_not_read_as_measurements`.
2. **Playwright smoke spec used a selector that cannot match** the chat composer (`getByPlaceholder` against an
   `aria-label`). It now uses `getByLabel("Message")`.
3. **User menu advertised `role="menu"` without menu items.** The Settings link and Sign out button now carry
   `role="menuitem"`.
4. **Stale documentation.** Test counts, the Windows setup section and ignored build artefacts were out of date;
   README and `.gitignore` were corrected.

Earlier fixes, still in place: sentence-aligned chunk overlap (no cut-off answer fragments), retrieval relevance
guard, token retention on 429/network errors, `/auth/me` outside the strict auth rate-limit bucket, mobile
dashboard overflow.

## Configuration used for the verified runs

- SQLite (`mediguard.db`), `AI_MODE=offline` (no Gemini key available), OCR engine absent, rate limiting enabled,
  demo seeding enabled.
- Frontend served by Vite with the API proxied to the backend.

## Not verified here — and why

| Item | Status |
| --- | --- |
| **Docker images / `docker compose up`** | Not built: no Docker daemon in this sandbox. Files are provided (`backend/Dockerfile`, `frontend/Dockerfile`, `nginx.conf`, `docker-compose.yml`) but must be built once in your environment. |
| **PostgreSQL + pgvector path** | Not executed: no PostgreSQL server available. SQLAlchemy models and an Alembic migration (which creates the `vector` extension and column) exist; the in-process cosine fallback is what the tests cover. Real pgvector search is untested at runtime. |
| **Gemini live answers** | Not executed: no API key. Provider selection, prompting and error handling are unit-tested with stubs; live latency, quota behaviour and output quality are unknown. |
| **OCR of scanned documents** | Not executed: Tesseract is not installed here. The code path exists and the UI/API report OCR as unavailable instead of failing silently. |
| **Playwright suite** | Written (`frontend/e2e/smoke.spec.ts`) but not executed: no browser binaries in the sandbox. The same flows were covered by the manual browser walkthrough above. Run `npx playwright install chromium && npm run e2e` after starting both servers. |
| **Email delivery** | Not implemented (documented). Password reset returns a development-only token; production needs an email provider. |
| **Load / multi-worker behaviour** | Not tested. Rate limiting and the offline embedding provider are per-process; production needs Redis-backed limits and a shared embedding provider. |

## Deliberate limitations

- The assistant refuses diagnoses, dosages and false reassurance; emergency guidance is deterministic and
  cannot be overridden by a model.
- Offline AI mode is an extractive development provider, clearly labelled in the UI and API — it is not a
  language model and is refused in production unless explicitly allowed.
- The symptom checker is rule-based and returns urgency and general information only.
- The knowledge base is a small curated starter library, not a complete clinical reference.
- Retrieved sources are only as good as the embedding provider; the offline hashed embeddings are lexical.
- **Translation coverage is partial.** Navigation, dashboard, disclaimer and the assistant's reply language are
  translated into Hindi and Marathi. Body copy on most pages (chat, symptoms, documents, settings forms, admin)
  is still English. The language setting is saved on the profile.
- Admin views never expose other users' conversations, documents or health records.
- JWT access/refresh tokens are held in `localStorage` in the SPA (documented trade-off); an httpOnly-cookie
  deployment would need CSRF protection.

## Recommended next steps

1. Build the Docker images and run the compose stack against PostgreSQL/pgvector; verify migrations, seeding and
   retrieval on the pgvector path.
2. Configure a Gemini key and review generated answers against the safety guardrails with clinician input.
3. Install Tesseract and test scanned reports, including low-quality images.
4. Run the Playwright suite in CI with both servers, adding coverage for documents and admin actions.
5. Complete Hindi and Marathi translation of the remaining page copy.
6. Have a clinician review every seeded disease, symptom and knowledge source; add review dates and owners.
7. Replace in-memory rate limiting with Redis and add centralised error monitoring before multi-worker deployment.
8. Add cookie-based sessions with CSRF protection if the XSS trade-off of `localStorage` is unacceptable.
