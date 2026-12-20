# SEO Redirects & 404 Monitor API (`TASK-062`, `REQ-067`)

Owner- and admin-only endpoints on `app.punyasitus.com` for bounded same-host migration redirects and privacy-preserving 404 monitoring (`PLAN.md` §15.7, `DEC-049`).

## Security & Invariants

- **Surface:** `app.punyasitus.com` only; tenant/marketing/console hosts return `404`.
- **RBAC:** `owner` and `admin` only. `editor` receives `403 FORBIDDEN`. Non-members / foreign tenants receive neutral `404 NOT_FOUND`.
- **CSRF:** Exact-`Origin` verification on `POST`, `PATCH`, `DELETE`.
- **Bounds:** Exact same-host paths only (no host, protocol, query, fragment, regex, or wildcard); internal targets only; status `301` or `308`; max `500` manual redirects per tenant; loops rejected; chains automatically flattened to 1 hop; live published routes always win and cannot be shadowed.
- **Cache & Audit:** Every mutation records a `tenant_activity_log` entry and bumps `tenants.cache_version`.
- **404 Monitor Privacy:** Stores ONLY normalized path + UTC day + hit count. Never stores query strings, IP addresses, or User-Agents. Ignores static-asset extensions. Retained for 30 days, capped at 200 distinct paths per tenant.

## Endpoints

- `GET /api/tenants/{tenantId}/redirects` — list manual redirects, read-only former-slug `308` redirects, published internal target options, and quota (`used / 500`).
- `POST /api/tenants/{tenantId}/redirects` — create a manual `301`/`308` redirect.
- `PATCH /api/tenants/{tenantId}/redirects/{redirectId}` — update a redirect (requires optimistic concurrency `version`).
- `DELETE /api/tenants/{tenantId}/redirects/{redirectId}` — delete a redirect.
- `POST /api/tenants/{tenantId}/redirects/import` — CSV bulk import (`mode: "preview" | "commit"`, `csvText`).
- `GET /api/tenants/{tenantId}/not-found` — list aggregated 404 paths (last 30 days, max 200).
- `DELETE /api/tenants/{tenantId}/not-found` — dismiss a normalized 404 path.
