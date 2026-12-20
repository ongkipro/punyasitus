# Code Map — PunyaSitus

Start with the job below, then follow the route into its server loader, island and API.
Use `codemap --find billing` for ranked paths and `codemap --changed HEAD` for change impact.
When a covered path changes, update its note, run `codemap`, then `codemap --check --expect-profile project`.
The links also work without the CLI. This index describes ownership, not release status.

<!-- codemap:coverage
*
apps/*
packages/*
apps/web/src/*
apps/web/src/themes/*
apps/web/src/pages/*
apps/web/src/components/*
apps/web/src/components/admin/*
packages/plugins/*
!**/.*
!**/*.md
!**/*.json
-->

<!-- codemap:inventory:start (rendered by codemap; do not edit) -->

| Coverage pattern | Members |
|---|---|
| `*` | 6 |
| `apps/*` | 2 |
| `packages/*` | 5 |
| `apps/web/src/*` | 11 |
| `apps/web/src/themes/*` | 9 |
| `apps/web/src/pages/*` | 21 |
| `apps/web/src/components/*` | 8 |
| `apps/web/src/components/admin/*` | 21 |
| `packages/plugins/*` | 6 |

<!-- codemap:inventory:end -->

## Quick find

- [apps/web/src/components/admin/navigation.ts](apps/web/src/components/admin/navigation.ts): account, profile, subscription, dashboard, agency, affiliate and console menus. Keep sidebar, mobile drawer and keyboard search aligned.
- [apps/web/src/pages/dashboard](apps/web/src/pages/dashboard): tenant pages, posts, catalog, settings, media and leads. Open the handle directory, then the feature route.
- [apps/web/src/pages/account](apps/web/src/pages/account): personal profile, direct site memberships, security and connected apps. Account URLs have no tenant handle.
- [apps/web/src/components/admin/billing](apps/web/src/components/admin/billing): subscription UI, payment instructions, deadlines and history. Only server evidence changes payment status.
- [apps/web/src/themes/default/Layout.astro](apps/web/src/themes/default/Layout.astro): public theme shell, frame selection, head slots, analytics, consent and floating contact dock.
- [tests/task-093/tenant-themes.mjs](tests/task-093/tenant-themes.mjs): after a fresh web build, exercise real local tenant activation, published routes and lead delivery.

## Contracts and workflow

- [README.md](README.md): project orientation and local development commands.
- [AGENTS.md](AGENTS.md): repository boundaries, task contracts and required checks.
- [STATUS.md](STATUS.md): workflow state and external blockers; never infer production approval from tests.
- [TASKS.md](TASKS.md): dependency queue; follow the linked wave contract for allowed paths and verification.
- [PRD.md](PRD.md): canonical user-facing requirements. [PLAN.md](PLAN.md): runtime and data contracts.
- [DESIGN.md](DESIGN.md): UI states, mobile targets and public theme direction.
- [ARCHITECTURE.md](ARCHITECTURE.md): implementation boundaries. [DECISIONS.md](DECISIONS.md): decision and ADR index.
- [docs](docs): specifications, ADRs, API documentation, operations and release evidence; start at [docs/README.md](docs/README.md).
- [design](design): measured admin geometry; [design/admin-contract.json](design/admin-contract.json) drives browser checks.
- [infra](infra): Cloudflare topology, public domains and staging separation.

## Runtime and data

- [apps/status](apps/status): independent static incident status site; no application Worker bindings.
- [apps](apps): deployable applications. [apps/web](apps/web): Astro SSR Worker and React islands; [apps/web/README.md](apps/web/README.md) explains folder boundaries.
- [apps/web/src/worker](apps/web/src/worker): Worker entry, tenant Durable Object, queue consumers, cron and video processing. Preserve DCV pass-through.
- [apps/web/src/middleware](apps/web/src/middleware): host, consent-aware CSP, session and tenant access gates before route rendering.
- [apps/web/src/core](apps/web/src/core): shared tenant resolution, cache, public rendering and plugin dispatch; keep client-specific code out.
- [apps/web/src/core/tenant.ts](apps/web/src/core/tenant.ts): tenant gate and versioned edge cache. Browser HTML must revalidate after a publication.
- [apps/web/src/core/public-routes.ts](apps/web/src/core/public-routes.ts): public routing, slugs, publication snapshots and HTTP status.
- [packages](packages): workspace libraries. Keep domain rules independent of browser rendering.
- [packages/core](packages/core): schema validation, DTOs, limits, theme tokens and shared policy.
- [packages/auth](packages/auth): identity, membership, entitlements and access decisions. A handle is never authorization.
- [packages/db](packages/db): scoped repositories, publication revisions and migrations. Keep platform D1 and tenant DO changes separate.
- [packages/db/migrations/platform](packages/db/migrations/platform): control plane schema. [packages/db/migrations/tenant](packages/db/migrations/tenant): per-site content schema.
- [packages/integrations](packages/integrations): external service adapters. Use local test doubles for offline checks.

## Routes and UI

- [apps/web/src/pages](apps/web/src/pages): filesystem routing. Keep private helpers beside a route with an underscore prefix.
- [apps/web/src/pages/index.astro](apps/web/src/pages/index.astro): host-aware home; marketing apex and tenant homepage must never share content.
- [tenant slug route](apps/web/src/pages/[...slug].astro): static tenant pages resolved by published slug.
- [apps/web/src/pages/marketing](apps/web/src/pages/marketing): platform homepage, pricing, demos, help and legal pages.
- [apps/web/src/pages/auth](apps/web/src/pages/auth): registration, sign-in, verification, onboarding and consent.
- [apps/web/src/pages/agency](apps/web/src/pages/agency): agency client sites, add-ons and agency billing.
- [apps/web/src/pages/affiliate](apps/web/src/pages/affiliate): referral links, commissions and payout views.
- [apps/web/src/pages/console](apps/web/src/pages/console): operator-only monitoring, moderation, tenants and platform settings.
- [apps/web/src/pages/api](apps/web/src/pages/api): mutation handlers, webhooks and public lead/event intake; enforce permissions on the server.
- [apps/web/src/pages/pay](apps/web/src/pages/pay): platform payment routes, not a visitor shopping cart.
- [apps/web/src/pages/mcp](apps/web/src/pages/mcp): MCP transport using the same application services.
- [apps/web/src/pages/blog](apps/web/src/pages/blog): article lists, detail, authors, taxonomy archives and feed.
- [apps/web/src/pages/layanan](apps/web/src/pages/layanan): services and shared listing/detail views.
- [apps/web/src/pages/produk](apps/web/src/pages/produk): product showcase. [apps/web/src/pages/tour](apps/web/src/pages/tour): travel packages.
- [apps/web/src/pages/kendaraan](apps/web/src/pages/kendaraan): vehicle showroom and details.
- [apps/web/src/pages/robots.txt.ts](apps/web/src/pages/robots.txt.ts): crawler policy. [IndexNow key route](apps/web/src/pages/[indexnowKey].txt.ts): IndexNow verification.
- [apps/web/src/pages/sitemap.xml.ts](apps/web/src/pages/sitemap.xml.ts): sitemap entry. [apps/web/src/pages/sitemaps](apps/web/src/pages/sitemaps): grouped discovery endpoints.
- [apps/web/src/layouts](apps/web/src/layouts): admin and portal SSR wrappers; pass server-derived capabilities to islands.
- [apps/web/src/components](apps/web/src/components): shared presentation. Keep route-only components in their owning page folder.
- [apps/web/src/components/admin](apps/web/src/components/admin): shell, account menu, search and shared workspaces.
- [apps/web/src/components/admin/editor](apps/web/src/components/admin/editor): reusable CMS editor, draft autosave, dirty guard and conflict recovery.
- [apps/web/src/components/ui](apps/web/src/components/ui): Base UI primitives. No Radix or business rules.
- [apps/web/src/components/marketing](apps/web/src/components/marketing): platform marketing presentation and pricing cards.
- [apps/web/src/components/seo](apps/web/src/components/seo): shared head and public metadata. [apps/web/src/components/SEOHead.astro](apps/web/src/components/SEOHead.astro): metadata renderer.
- [apps/web/src/components/AnalyticsHead.astro](apps/web/src/components/AnalyticsHead.astro): consent-aware tracker loading. [apps/web/src/components/Consent.astro](apps/web/src/components/Consent.astro): privacy preferences.
- [apps/web/src/components/Maintenance.astro](apps/web/src/components/Maintenance.astro): maintenance response view.
- [apps/web/src/content](apps/web/src/content): help articles. [apps/web/src/scripts](apps/web/src/scripts): browser analytics.
- [apps/web/src/styles](apps/web/src/styles): isolated admin and public CSS. [apps/web/src/lib](apps/web/src/lib): shared UI utilities.
- [apps/web/src/dev](apps/web/src/dev): dev-only UI fixtures, not published tenant proof.

## Themes and plugins

- [apps/web/src/themes](apps/web/src/themes): visual extensions receive public DTOs. See [docs/themes/THEME-DEVELOPMENT.md](docs/themes/THEME-DEVELOPMENT.md).
- [apps/web/src/themes/default](apps/web/src/themes/default): shared shell, section catalog and public contact widgets.
- [apps/web/src/themes/compro](apps/web/src/themes/compro): corporate default. [apps/web/src/themes/sales](apps/web/src/themes/sales): professional and personal services.
- [apps/web/src/themes/catalog](apps/web/src/themes/catalog): product display. [apps/web/src/themes/dealer](apps/web/src/themes/dealer): showroom.
- [apps/web/src/themes/travel](apps/web/src/themes/travel): trips and departures. [apps/web/src/themes/resto](apps/web/src/themes/resto): outlets and hours.
- [apps/web/src/themes/premium](apps/web/src/themes/premium): paid theme implementations. [apps/web/src/themes/custom](apps/web/src/themes/custom): bespoke client themes.
- [packages/plugins](packages/plugins): functional extensions; see [docs/plugins/PLUGIN-DEVELOPMENT.md](docs/plugins/PLUGIN-DEVELOPMENT.md).
- [packages/plugins/src](packages/plugins/src): package exports. [packages/plugins/seo-ai-autopilot](packages/plugins/seo-ai-autopilot): SEO and discovery plugin.
- [packages/plugins/bio-links](packages/plugins/bio-links): public bio links. [packages/plugins/wa-cs-rotator](packages/plugins/wa-cs-rotator): WhatsApp routing.
- [packages/plugins/wp-importer](packages/plugins/wp-importer): WordPress imports as drafts. [packages/plugins/lead-notifier](packages/plugins/lead-notifier): lead notifications.

## Change recipes

- [apps/web/src/components/admin/AdminShell.tsx](apps/web/src/components/admin/AdminShell.tsx): a new destination needs an existing route, a server capability when restricted, and a keyboard/mobile path. Verify the active parent and child.
- [apps/web/src/pages/dashboard/[handle]/settings](apps/web/src/pages/dashboard/[handle]/settings): site profile, identity, notifications, domains, data and member administration. Never substitute account profile fields.
- [apps/web/src/pages/dashboard/[handle]/billing](apps/web/src/pages/dashboard/[handle]/billing): server-side subscription payer selection and recovery view. Check owner, agency client, member and suspended states.
- [apps/web/src/pages/dashboard/[handle]/posts](apps/web/src/pages/dashboard/[handle]/posts): post list filters, rich text, authors and taxonomy. Match initial SSR query and subsequent API requests.
- [apps/web/src/pages/dashboard/[handle]/pages](apps/web/src/pages/dashboard/[handle]/pages): static page editor, sections, homepage selection and publication.
- [apps/web/src/pages/dashboard/[handle]/catalog](apps/web/src/pages/dashboard/[handle]/catalog): shared offering editor and service, travel and vehicle workspaces.
- [apps/web/src/pages/dashboard/[handle]/appearance](apps/web/src/pages/dashboard/[handle]/appearance): customizer, theme library and preview. Verify a warm browser after activation, not just a fixture.
- [apps/web/src/pages/dashboard/[handle]/plugins](apps/web/src/pages/dashboard/[handle]/plugins): use the island imported by the route. The live store uses _PluginStoreClient; the runtime fixture also exercises _PluginStorefrontClient.
- [apps/web/src/pages/api/tenants](apps/web/src/pages/api/tenants): tenant APIs. Change validation and domain service first, then handler and UI. Keep API docs and the matching task tests in sync.

## Shared admin components

- [apps/web/src/components/admin/CommandMenu.tsx](apps/web/src/components/admin/CommandMenu.tsx): keyboard command search across allowed destinations and quick actions.
- [apps/web/src/components/admin/ConfirmDialog.tsx](apps/web/src/components/admin/ConfirmDialog.tsx): confirmation and sign-out dialogs; preserve focus and cancellation.
- [apps/web/src/components/admin/DataState.tsx](apps/web/src/components/admin/DataState.tsx): shared data loading and feedback UI.
- [apps/web/src/components/admin/LifecycleBanner.tsx](apps/web/src/components/admin/LifecycleBanner.tsx): trial, grace and locked notices; do not invent payment links.
- [apps/web/src/components/admin/ProfileDropdown.tsx](apps/web/src/components/admin/ProfileDropdown.tsx): shared topbar and sidebar account links, payer-only subscription shortcut and sign-out.
- [apps/web/src/components/admin/StatePanels.tsx](apps/web/src/components/admin/StatePanels.tsx): empty, error and conflict panels, including retry and filter reset.
- [apps/web/src/components/admin/custom-theme](apps/web/src/components/admin/custom-theme): custom design service packages and requests.
- [apps/web/src/components/admin/domain-guide](apps/web/src/components/admin/domain-guide): domain and email setup instructions.
- [apps/web/src/components/admin/help](apps/web/src/components/admin/help): contextual help and guidance.
- [apps/web/src/components/admin/incident](apps/web/src/components/admin/incident): active incident notices across dashboard routes.
- [apps/web/src/components/admin/kit](apps/web/src/components/admin/kit): shared metric cards, page headings, filters and semantic statuses.
- [apps/web/src/components/admin/media](apps/web/src/components/admin/media): asset library and media picker; enforce file limits in the upload flow.
- [apps/web/src/components/admin/onboarding](apps/web/src/components/admin/onboarding): business blueprints and guided first steps.
- [apps/web/src/components/admin/qr](apps/web/src/components/admin/qr): QR code tools for published links.
- [apps/web/src/components/admin/revisions](apps/web/src/components/admin/revisions): content history and draft restore.
- [apps/web/src/components/admin/seo](apps/web/src/components/admin/seo): optional SEO overrides and search appearance controls.
- [apps/web/src/components/admin/service-access](apps/web/src/components/admin/service-access): subscription access banners and suspended recovery shells; respect payer and agency context.

## Build and verification

- [package.json](package.json): root scripts. [pnpm-workspace.yaml](pnpm-workspace.yaml): workspace discovery. [pnpm-lock.yaml](pnpm-lock.yaml): resolved dependencies.
- [tsconfig.json](tsconfig.json): TypeScript workspace defaults.
- [apps/web/astro.config.mjs](apps/web/astro.config.mjs): SSR adapter, dev fixtures and bundler. [apps/web/wrangler.jsonc](apps/web/wrangler.jsonc): Worker bindings.
- [scripts](scripts): development, spec and release checks. [scripts/dev](scripts/dev): isolated local work and dry-run helpers.
- [tests](tests): task-scoped browser, unit and integration checks. [tests/setup](tests/setup): Vitest and workerd configuration.
- [tests/task-032](tests/task-032): admin navigation, keyboard and responsive fixture tests.
- [tests/task-033](tests/task-033): editor save, publication, conflict and preview flows.
- [tests/e2e-gate](tests/e2e-gate): multi-browser release checks on the built Worker. Rebuild after source changes.
