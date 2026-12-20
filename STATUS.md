# Status — punyasitus

Updated: 2026-12-21
Status: Active
State: INTEGRATING
Review-Risk: R3
Independent-Review: PASS
Primary-Worker: omp-gemini-4-neon
Independent-Reviewer: claude-cli-sonnet
Independent-Review-Head: 82d80a9

## Now

**110 / 110 roadmap tasks (100.0% of all M1 + M2 scope, including `TASK-062` & gap-review item `B6` per `DEC-049`) + Pre-Live Security & CLS Hardening (`SEC-001..SEC-006`, `M1-FU-01..08`) + Claude Sonnet R3 `VERDICT: APPROVE` (`f76c84b`, checkpoint `82d80a9`) verified locally on `main` (unpushed):**
- **Wave 0–6 (85/85 — 100% M1):** Complete core multi-tenant SaaS platform (`TASK-063` M1 Integration Checkpoint `086b018`).
- **Wave 7 (23/23 — 100% M2, `DEC-049`):** Complete M2 verticals, **`TASK-062` SEO Redirects & 404 Monitor (`REQ-067`, tenant migration `0025`, owner/admin APIs, `base-nova` UI, public 301/308 & 200-path/30d 404 monitor)**, **`B6` Optional Receipt Bookkeeping Profile (`REQ-081`, platform migration `0034`, 15/16-digit NPWP, immutable receipt snapshots, wrapped non-PKP PDF)**, AI writing/onboarding, Insights, Tenant MCP + OAuth 2.1, Agency Portal, Affiliate program, Plugin Store, Vehicle Showroom, M2 Vertical Presets, and all 5 Frozen-Core official plugins.
- **Wave 8 (2/2 — 100% Security & Release Gates):** `TASK-078` (OWASP ASVS 5.0 L2, `382`-route surface inventory, 50-endpoint cross-tenant BOLA, `0` DAST alerts, ZAP baseline workflow) and `TASK-038` (110/110 static release gate, strict zero-waiver 5-run mobile lab `LCP p50=532ms / CLS p50=0 / p95=0 / max=0`, isolated SQLite + `workerd` backup/restore & `DEC-022` tombstone replay drill `rtoMs=2154ms`, valid `RELEASE.md`).
- **Final Local Verification (`f76c84b`, 2026-12-21):** `pnpm spec:check` (110 REQs / 110 tasks / 124 MD files / 15 tests PASS), `codemap --check` (89 members / 1586 files PASS), `pnpm lint` (0 errors), `pnpm typecheck` (786 files, 0 errors), `pnpm test:unit` (112/112 files, 1,109/1,109 PASS), `pnpm test:integration` (97/97 `workerd` files, 474/474 PASS incl. `task-046` wall-clock fix), `pnpm build` (Astro SSR Worker + Wrangler dry-run PASS), `pnpm test:security` (382 routes, 50 BOLA, 0 DAST alerts PASS), `tests/task-062/e2e.mjs` (360/768/1440px Playwright PASS), `tests/performance/release-lab.mjs` (strict 0-waiver CLS=0 PASS), `actionlint` (4/4 workflows PASS), and R3 independent review (`ai-ask review gemini` -> `claude-cli-sonnet`: `VERDICT: APPROVE`).
- **Prior Hosted GitHub Actions Baseline (`6a4d6c1` & `b66183f`):** `4 / 4 SUCCESS` (`CI`, `Security Assurance` incl. OWASP ZAP Baseline `PASS: 65 / FAIL: 0 / WARN: 0`, `Staged Release Dry-Run`, `Production Release Gate` incl. Chromium/Firefox/WebKit 54 screenshots). Local `f76c84b`..HEAD is not pushed to `origin/main` yet; push awaits owner authorization.

## Next

1. **External Staging, Provider & Legal Gates (`EXT-01..EXT-10` — ONLY remaining pre-launch gates):** `EXT-01` is PARTIAL (2026-12-15): staging D1 `punyasitus-platform-staging` (apply `0034_tenant_billing_profile.sql` on next authorized staging run) and Queues `punyasitus-jobs-staging`/`-dlq-staging` exist on the `punyasitus` account and `wrangler.jsonc` declares `env.staging` (dry-run PASS); R2 awaits owner enablement in the dashboard; nothing is deployed. Execute only with explicit owner authorization against live Cloudflare Workers Paid, SaaS zone (`situsku.click` DCV/O2O/Trust+), Google OAuth, Cloudflare Email Sending (`notif.punyasitus.com`), AutoLaris relay, Indonesian legal/PSE/UU PDP review (`DEC-047`), and live staging ZAP full active scan.
2. **Optional Push to `origin/main`:** Push local `main` commits when Paduka Ongki explicitly authorizes pushing so hosted GitHub Actions re-verifies `4 / 4` workflows on the 110/110 head.

## Blockers

None for local Wave 1 development (mocks and local `workerd` cover it). Pre-staging/pre-launch gates remain tracked below:

- Staging accounts and infrastructure (PLAN section 1): Cloudflare Workers Paid with `punyasitus-*` resources, both zones and a separate staging SaaS zone with the Trust+ IP check, Google OAuth client, Email Service DNS on `notif.punyasitus.com`, Telegram bot token, AutoLaris merchant approval and the static-IP relay host. Needed from `TASK-003`/`TASK-055` live checks onward.
- Legal and tax (DEC-047): PSE Lingkup Privat, Terms and Privacy with the UU 27/2022 review, UU KUP Art. 28(11), Kepmen Komdigi 127/128 text. Evidence required before `TASK-038`.
- Live verifications in the table below.

<!-- Keep Now/Next/Blockers within the first 80 lines and this file under 12 KB; history goes to BUILD-LOG.md. -->

## Delivery state machine

Allowed forward path:

`PLANNED -> READY -> IMPLEMENTING -> VERIFYING -> REVIEWING -> INTEGRATING -> PRODUCTION_READY -> AWAITING_DEPLOY_APPROVAL -> DEPLOYED -> SMOKE_TESTING -> VERIFIED`

Use `BLOCKED` only as an interruption state. Record the blocker and exact state to resume. Do not skip verification/review/integration states. `production-gate` proves the transition from `INTEGRATING` to `PRODUCTION_READY`; it never deploys.

`RELEASE.md` owns release-specific truth: release ID, base, declared risk, rollback reference/command, backup proof, and readiness status. `Review-Risk` is the highest semantic risk found during review. `production-gate` computes effective release risk as max(`RELEASE.md` Declared-Risk, deterministic `diff-risk`, `Review-Risk`). R3/R4 require `Independent-Review: PASS`, a reviewer distinct from `Primary-Worker`, and `Independent-Review-Head` bound to the reviewed release content. Only review-attestation files may change after that commit.

`OBSERVABILITY.md` owns post-deploy verification probes. After deployment, transition to `SMOKE_TESTING` and run `release-check`. Every configured observability probe must pass before transition to `VERIFIED`.

## Pending live verification

These were researched against official documentation on 2026-11-18 (see `BUILD-LOG.md`), but reading cannot prove them. Each is proven only by a live run with a real test domain and a real Cloudflare account. Until then, treat them as unverified and do not claim them in sales or launch material.

| Item | Why reading is not enough | Proven by | Needs |
|---|---|---|---|
| Certificate issuance through the Worker (HTTP DCV pass-through, zero-downtime migration with pre-issued certificate) | Cloudflare does not document how an originless Worker fallback passes validation paths through; `return fetch(request)` is an assumption also carried by `adsbook.id` | `TASK-023` spike, `TASK-045`, `TASK-003` | A disposable test domain, the staging SaaS zone with its own fallback origin |
| O2O with a real customer Cloudflare zone (routing, `301` primary redirect, interaction with the customer's own redirect rules) | Two zones run in sequence; behavior depends on the customer's zone settings, which no document can predict | `TASK-045`, `TASK-039` | A second Cloudflare account acting as the customer, with a proxied CNAME |
| Cloudflare Email Sending delivery (inbox placement, SPF/DKIM/DMARC alignment, behavior while the product is in beta) | Deliverability depends on reputation and receiving providers; the product is in public beta | `TASK-077` staging send | `notif.punyasitus.com` onboarded to Email Service; test inboxes at Gmail, Outlook and an Indonesian provider |
