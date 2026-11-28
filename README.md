# DRYFTQ Central API

एक ही **central backend API layer** जो किसी भी frontend (Android, web, dashboard, third-party) को Postgres की सभी DRYFTQ tables से जोड़ता है। इसमें दो हिस्से हैं:

1. **Generic data API** — किसी भी table पर CRUD, filtering, sorting, pagination, schema discovery। नया frontend आए तो नया endpoint बनाने की ज़रूरत नहीं।
2. **Domain API** — DRYFTQ frontend (`MyFrontendApp`, Kotlin/Compose) के data classes के exactly मिलते-जुलते endpoints: login, roles, catalogs, observations, quality records, dashboards, drift alerts, notifications।

## Quick start

```powershell
cd C:\Users\krish\Desktop\backend
npm install
# .env already contains the Render Postgres URL. For a fresh machine:
# copy .env.example .env  → then set DATABASE_URL, JWT_SECRET, SEED_PASSWORD
npm run migrate     # creates extension tables/columns + demo data (idempotent)
npm start           # http://localhost:4000
npm run smoke       # optional: verifies all endpoints end-to-end
```

Demo login: `EMP-4482` / `Dryftq@123` (`SEED_PASSWORD` in `.env` से बदल सकते हैं)।

> `.env` में DB password है — इसे Git में न डालें। आपने connection string चैट में शेयर किया है, इसलिए production से पहले Render पर password rotate करना अच्छा होगा।

## How frontends use it

| Frontend need | Endpoint | DB table(s) |
|---|---|---|
| Login, role, profile, preferences | `/api/auth/login`, `/api/auth/me`, `/api/auth/role`, `/api/auth/preferences` | `users`, `user_roles`, `roles`, `user_preferences` |
| Plant / area / machine / shift / category / severity selectors | `/api/catalog/*` (aliases: `/api/plants`, `/api/machines`, …) | `organizations`, `areas`, `machines`, `shifts`, `observation_categories`, `severity_levels` |
| Operator dashboard, history, filters, counters | `/api/dashboard/operator`, `/api/observations?filter=pending|reviewed` | `operator_observations` |
| Observation wizard submit | `POST /api/observations` | `operator_observations`, `observation_status_history` |
| Observation detail, timeline, evidence, drift alert | `/api/observations/:id`, `/:id/timeline`, `/:id/evidence`, `/:id/drift-alerts` | `observation_evidence`, `observation_status_history`, `drift_alerts`, `alert_evidence` |
| Quality inspector dashboard / new record | `/api/quality-records`, `/api/dashboard/inspector`, `/api/quality-records/batches/list` | `quality_records` |
| Notifications | `/api/notifications`, `PATCH /api/notifications/:id/read` | `notifications` |
| **Anything else / new frontend** | `/api/data/:table`, `/api/meta/tables` | any public table |

All responses use the same envelope:

```json
{ "success": true, "data": ..., "meta": { "total": 3, "limit": 50, "offset": 0 } }
{ "success": false, "error": { "code": "BAD_REQUEST", "message": "..." } }
```

Domain endpoints need `Authorization: Bearer <token>` (obtained from `/api/auth/login`). Generic `/api/data` endpoints are open by default — set `API_KEY` in `.env` to require an `X-API-Key` header.

## Generic API examples (works for every table)

```http
GET    /api/meta/tables                                  # discover tables + columns
GET    /api/meta/tables/operator_observations
GET    /api/data/machines?status=ACTIVE&search=HSM&sort=-created_at&limit=10&count=true
GET    /api/data/quality_records?batch_number=BATCH-8921
GET    /api/data/users/60000000-0000-4000-8000-000000000001
POST   /api/data/observation_categories                  # body = row JSON (or array of rows)
PATCH  /api/data/observation_categories/VIBRATION        # body = changed fields
DELETE /api/data/observation_categories/VIBRATION
```

Reserved query params: `select`, `sort` (prefix `-` = descending), `limit`, `offset`, `count`, `search`. Every other query param becomes an equality filter; repeated params become `IN (...)`; `field=null` becomes `IS NULL`. Table/column names are verified against live schema introspection before being used in SQL. Password/token hash columns are always redacted on read and rejected on write.

## Domain API examples

```http
POST   /api/auth/login                 { "employeeId": "EMP-4482", "password": "Dryftq@123" }
PATCH  /api/auth/role                  { "role": "QUALITY_INSPECTOR" }
GET    /api/observations?filter=pending&mine=true
GET    /api/observations/OBS-2025-1187
POST   /api/observations               { "plant": "...", "machine": "...", "category": "Vibration", "description": "...", "severity": "HIGH", "hasPhoto": true }
PATCH  /api/observations/OBS-2025-1187/status  { "status": "UNDER_REVIEW", "note": "Assigned to engineering" }
POST   /api/quality-records            { "batchNumber": "BATCH-9042", "parameter": "Surface Roughness Ra (μm)", "measuredValue": "0.82 μm (Spec ≤ 1.0)" }
```

`GET /api/observations` returns the exact Kotlin `Observation` field names (`id`, `plant`, `area`, `machine`, `shift`, `timestamp`, `category`, `description`, `severity`, `status`, `hasPhoto`, `hasVideo`, `hasAudio`, `audioDuration`), plus extra ISO timestamps and `uuid`. `GET /api/quality-records` matches Kotlin `QualityRecord` fields the same way.

## Files

```
src/                 app.js, server.js, config.js, db.js, errors.js, utils.js
  routes/            data.js (generic), meta.js, auth.js, catalog.js,
                     observations.js, quality.js, dashboard.js, alerts.js
  services/          schema.js, lookups.js, profile.js, observations.js, quality.js
  middleware/        auth.js
sql/                 001_frontend_extensions.sql, 002_seed.sql
scripts/             migrate.js, smoke-test.js
```

The original 26 Render tables are untouched apart from additive `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` changes and new frontend-facing tables. The APK mock data (plants, machines, shifts, categories, `OBS-2025-1187/1186/1185`, `Q-2025-0543/0542`, timeline, evidence and correlated drift alert) is seeded into those tables by `npm run migrate`.

## Deployment (Render / any Node host)

- Build command: `npm install`
- Start command: `npm start`
- Environment variables: `DATABASE_URL`, `DB_SSL=true`, `PORT`, `JWT_SECRET`, `CORS_ORIGIN`, optional `API_KEY`
- Run `npm run migrate` once against the target DB (it is idempotent), then restart the service.
- Set `CORS_ORIGIN` to your frontend origin(s) instead of `*` in production.
