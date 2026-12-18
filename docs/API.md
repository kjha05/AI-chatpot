# MediGuard AI — API reference

Base URL: `http://localhost:8000/api/v1` (development). Interactive docs: `/api/docs` (Swagger) and
`/api/redoc`. Machine schema: `/api/openapi.json`.

## Conventions

**Authentication.** Send the access token on protected routes:

```
Authorization: Bearer <access_token>
```

Access tokens expire after 30 minutes by default. Refresh with `POST /auth/refresh`; refresh tokens rotate on
each use and are stored server-side with reuse detection. Reusing an old refresh token revokes the session chain.

**Pagination.** List endpoints accept `page` (1-based) and `page_size` and return:

```json
{ "items": [], "total": 0, "page": 1, "page_size": 20, "pages": 0 }
```

**Errors.** Non-2xx responses share one shape:

```json
{
  "error": {
    "code": "validation_error",
    "message": "Human-readable summary.",
    "details": [{ "field": "email", "message": "Enter a valid email address" }]
  },
  "request_id": "8f2c…"
}
```

Common status codes: `400` bad request, `401` unauthenticated/expired token, `403` insufficient role or
ownership, `404` not found, `409` conflict (duplicate email, refresh reuse), `413` upload too large,
`422` validation, `429` rate limited, `500` server error (logged without sensitive content).

---

## Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health` | — | Liveness plus dependency status: database, AI mode/provider/model, OCR availability, upload directory, warnings |
| GET | `/health/ready` | — | Readiness probe (fails when the database is unreachable) |

```json
{
  "status": "ok",
  "version": "1.0.0",
  "environment": "development",
  "uptime_seconds": 42.5,
  "checks": {
    "database": "ok",
    "ai": { "mode": "degraded", "configured": false, "model": "extractive-local", "provider": "offline-dev" },
    "ocr": { "available": false, "message": "OCR engine not installed…" },
    "uploads": { "writable": true, "directory": "storage/documents" }
  },
  "warnings": []
}
```

---

## Authentication

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/auth/register` | — | Create an account; returns user, access token, refresh token |
| POST | `/auth/login` | — | Email/password sign in |
| POST | `/auth/refresh` | — | Exchange a refresh token for a new token pair |
| POST | `/auth/logout` | Bearer | Revoke one session (`all_sessions: true` for every session) |
| GET | `/auth/me` | Bearer | Current user profile |
| GET | `/auth/sessions` | Bearer | Active sessions (device, IP, last used) |
| DELETE | `/auth/sessions/{session_id}` | Bearer | Revoke a specific session |
| POST | `/auth/change-password` | Bearer | Change password; revokes other sessions |
| POST | `/auth/forgot-password` | — | Issue a reset token (returned only in non-production) |
| POST | `/auth/reset-password` | — | Complete a reset with the token |
| POST | `/auth/accept-disclaimer` | Bearer | Record acknowledgement of the medical disclaimer |

```bash
curl -X POST http://localhost:8000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@mediguard.dev","password":"<your-admin-password>"}'
```

```json
{
  "user": { "id": "…", "email": "…", "full_name": "…", "role": "admin", … },
  "access_token": "eyJ…",
  "refresh_token": "…",
  "token_type": "bearer",
  "expires_in": 1800
}
```

---

## Users

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| PATCH | `/users/me/profile` | Bearer | Update name, date of birth, sex, phone, region, language, preferences |
| GET | `/users/me/export` | Bearer | Download all account data as JSON |
| DELETE | `/users/me?password=…` | Bearer | Permanently delete the account and its data (password required) |

---

## Chat and conversations

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/chat` | Bearer | Send a message; creates a conversation when `conversation_id` is omitted |
| GET | `/chat/status` | Bearer | Provider status, mode and capabilities |
| GET | `/conversations` | Bearer | List conversations (`q`, pagination) |
| GET | `/conversations/{id}` | Bearer | Conversation with messages, sources and safety levels |
| PATCH | `/conversations/{id}?title=…` | Bearer | Rename |
| DELETE | `/conversations/{id}` | Bearer | Delete one conversation |
| DELETE | `/conversations` | Bearer | Delete all conversations for the user |

```bash
curl -X POST http://localhost:8000/api/v1/chat \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"message":"What are common symptoms of seasonal flu?","language":"en"}'
```

```json
{
  "conversation_id": "3221aa3c-…",
  "conversation_title": "What are common symptoms of…",
  "user_message": { "role": "user", "content": "…", "sources": [], "safety_level": "none" },
  "assistant_message": {
    "role": "assistant",
    "content": "…",
    "sources": [{ "title": "Influenza (Seasonal Flu)", "publisher": "MediGuard curated summary", "url": "https://…", "snippet": "…" }],
    "safety_level": "info",
    "grounded": true,
    "provider": "offline-dev",
    "model": "extractive-local"
  },
  "safety": { "level": "info", "title": "…", "message": "…", "red_flags": [], "emergency_numbers": null },
  "ai_mode": "degraded",
  "notice": "Offline development mode is active…"
}
```

`safety.level` is one of `none`, `info`, `caution`, `urgent`, `emergency`. Emergency responses are produced by
the deterministic safety layer and returned as `ai_mode: "unavailable"`-style fixed guidance — the model is not
consulted.

---

## Symptoms

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/symptoms` | Bearer | Catalogue (`q`, `category`) |
| GET | `/symptoms/categories` | Bearer | Category names |
| GET | `/symptoms/{slug}` | Bearer | One symptom: common causes, self-care, urgent signs |
| POST | `/symptoms/check` | Bearer | Rule-based urgency assessment |

```bash
curl -X POST http://localhost:8000/api/v1/symptoms/check \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"symptom_slugs":["fever","dry-cough"],"duration":"few_days","severity":"moderate","has_fever":true}'
```

`duration` ∈ `today | few_days | week | weeks | months | unknown`; `severity` ∈ `mild | moderate | severe`;
`age_group` ∈ `child | adult | older_adult | unspecified`; `language` ∈ `en | hi | mr`.

The response returns `urgency` (level, headline, explanation, next steps, emergency numbers), matched symptoms,
red flags, general information, possible categories, self-care and when-to-seek-care lists — deliberately with
no diagnoses or probabilities.

---

## Disease library

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/diseases` | Bearer | Published entries (`q`, `category`) |
| GET | `/diseases/categories` | Bearer | Categories with counts |
| GET | `/diseases/{slug}` | Bearer | Full entry with references, related symptoms and review date |

Only `published` entries are visible here. References are curated publisher/URL pairs; nothing is generated.

---

## Documents

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/documents` | Bearer | List uploads (`q`, `status`, pagination) |
| POST | `/documents` | Bearer | Upload (`multipart/form-data`: `file`, `title`, `ai_consent`) |
| GET | `/documents/{id}` | Bearer | Detail with extracted text, lab values, summary |
| PATCH | `/documents/{id}` | Bearer | Rename |
| DELETE | `/documents/{id}` | Bearer | Delete file and derived data |
| GET | `/documents/{id}/file` | Bearer | Download the original (owner only) |
| POST | `/documents/{id}/confirm-values` | Bearer | Persist corrected lab values after user confirmation |
| POST | `/documents/explain-term` | Bearer | Plain-language glossary explanation |
| GET | `/documents/ocr-status` | Bearer | OCR availability and max upload size |

Extracted lab values are shown for review; they are only written to health records after explicit confirmation.
PDF and image files are validated by type and size; scanned pages require OCR, which degrades with a clear
message when Tesseract is unavailable.

---

## Health records

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health-records` | Bearer | List (`q`, `category`) |
| POST | `/health-records` | Bearer | Create (`title`, `category`, `notes`, `recorded_on`, `tags`, optional `document_id`) |
| PATCH | `/health-records/{id}` | Bearer | Update fields |
| DELETE | `/health-records/{id}` | Bearer | Delete |

`category` ∈ `report | lab_result | prescription | imaging | vaccination | consultation | note | other`.

---

## Notifications

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/notifications?unread_only=&limit=` | Bearer | List with unread count |
| POST | `/notifications/{id}/read` | Bearer | Mark one read |
| POST | `/notifications/read-all` | Bearer | Mark all read |
| DELETE | `/notifications/{id}` | Bearer | Remove |

---

## Feedback

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/feedback` | Bearer | Submit `{category, message, rating?}` |
| GET | `/feedback/me` | Bearer | Own feedback and admin notes |

---

## Admin (`role = admin`)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/admin/stats` | Users, conversations, documents, content counts, 7-day activity, safety events, feedback, AI mode |
| GET | `/admin/health` | Health plus recent error count and configuration warnings |
| GET | `/admin/users` | Search users; includes per-user conversation/document counts |
| PATCH | `/admin/users/{id}` | Change `role` or `is_active` (disabling revokes sessions) |
| GET | `/admin/diseases` | All entries regardless of status |
| POST | `/admin/diseases` | Create a draft entry |
| PATCH | `/admin/diseases/{id}` | Update, publish (`status: "published"` records review date), archive |
| POST | `/admin/diseases/{id}/reindex` | Re-chunk and re-embed a published entry |
| GET | `/admin/knowledge` | Knowledge sources with chunk counts |
| POST | `/admin/knowledge` | Ingest approved text (title, publisher, URL, licence note, content) |
| DELETE | `/admin/knowledge/{source_id}` | Delete a source and its chunks |
| POST | `/admin/knowledge/reindex` | Re-index all published content |
| GET | `/admin/feedback` | Feedback list (`status`) |
| PATCH | `/admin/feedback/{id}` | Resolve with an optional note (notifies the user) |
| GET | `/admin/error-logs` | Server errors (no request bodies or health content) |
| GET | `/admin/audit-logs` | Security events (sign-in, role changes, exports, deletions) |

Administrators cannot read other users' conversations, documents or health records through these endpoints.

---

## Rate limits

`AUTH_RATE_LIMIT_PER_MINUTE` (default 10) applies to login, register and password reset;
`API_RATE_LIMIT_PER_MINUTE` (default 120) applies to authenticated routes. Limits are per client IP and
in-memory, so they are per process. `429` responses include `Retry-After`.
