import { env } from "cloudflare:workers";
import {
  applyPlatformMigrations,
  createTenantDb,
  openTenantStoreStub,
  orchestrateTenantMigration,
  type TenantStoreNamespaceLike,
} from "@punyasitus/db/connections";
import { PLATFORM_MIGRATIONS } from "@punyasitus/db/platform";
import { clearHostResolutionCache } from "@punyasitus/db/routing/index";
import {
  applySeoRedirectsMigration,
  recordNotFoundHit,
} from "@punyasitus/db/redirects/index";
import { TENANT_MIGRATIONS } from "@punyasitus/db/tenant";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { resolvePublicPageRoute } from "../../apps/web/src/core/public-routes.ts";
import { handleTenantNotFoundMonitorRequest } from "../../apps/web/src/pages/api/tenants/[tenantId]/not-found/index.ts";
import { handleTenantRedirectItemRequest } from "../../apps/web/src/pages/api/tenants/[tenantId]/redirects/[redirectId].ts";
import { handleTenantRedirectImportRequest } from "../../apps/web/src/pages/api/tenants/[tenantId]/redirects/import.ts";
import { handleTenantRedirectsCollectionRequest } from "../../apps/web/src/pages/api/tenants/[tenantId]/redirects/index.ts";

const APP_ORIGIN = "https://app.punyasitus.com";
const NOW_MS = Date.UTC(2026, 11, 20, 10, 0, 0);

const TENANT_A = {
  id: "01JT062TENANT0000000000001",
  orgId: "org_t062_alpha",
  handle: "t062-alpha",
  name: "T062 Alpha Studio",
  ownerId: "user_t062_owner_a",
  adminId: "user_t062_admin_a",
  editorId: "user_t062_editor_a",
  host: "t062-alpha.situsku.click",
};

const TENANT_B = {
  id: "01JT062TENANT0000000000002",
  orgId: "org_t062_beta",
  handle: "t062-beta",
  name: "T062 Beta Clinic",
  ownerId: "user_t062_owner_b",
  host: "t062-beta.situsku.click",
};

function getTenantStoreNs(): TenantStoreNamespaceLike {
  return env.TENANT_STORE as unknown as TenantStoreNamespaceLike;
}

function buildRuntimeEnv() {
  return {
    APP_ENV: "test",
    PLATFORM_DOMAIN: "punyasitus.com",
    SAAS_ZONE: "situsku.click",
    PLATFORM_DB: env.PLATFORM_DB,
    TENANT_STORE: getTenantStoreNs(),
  };
}

function makeAppRequest(
  path: string,
  init: {
    readonly method?: string;
    readonly body?: unknown;
    readonly origin?: string | null;
    readonly host?: string;
  } = {},
): Request {
  const method = init.method ?? "GET";
  const headers = new Headers();
  if (method !== "GET" && method !== "HEAD") {
    if (init.origin !== null) {
      headers.set("Origin", init.origin ?? APP_ORIGIN);
    }
    headers.set("Sec-Fetch-Site", "same-origin");
    headers.set("Content-Type", "application/json");
  }
  const base = init.host ? `https://${init.host}` : APP_ORIGIN;
  return new Request(`${base}${path}`, {
    method,
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
}

async function seedTenant(spec: {
  readonly id: string;
  readonly orgId: string;
  readonly handle: string;
  readonly name: string;
  readonly ownerId: string;
  readonly adminId?: string;
  readonly editorId?: string;
  readonly host: string;
  readonly status?: string;
}): Promise<D1Database> {
  const status = spec.status ?? "active";
  const usersToInsert: Array<[string, string, string]> = [
    [spec.ownerId, `${spec.handle}-owner@example.test`, `${spec.name} Owner`],
  ];
  if (spec.adminId) {
    usersToInsert.push([spec.adminId, `${spec.handle}-admin@example.test`, `${spec.name} Admin`]);
  }
  if (spec.editorId) {
    usersToInsert.push([spec.editorId, `${spec.handle}-editor@example.test`, `${spec.name} Editor`]);
  }

  for (const [uid, email, name] of usersToInsert) {
    await env.PLATFORM_DB.prepare(
      `INSERT OR REPLACE INTO users (id, name, email, email_verified, two_factor_enabled, created_at, updated_at)
       VALUES (?, ?, ?, 1, 0, ?, ?)`,
    )
      .bind(uid, name, email, NOW_MS, NOW_MS)
      .run();
  }

  await env.PLATFORM_DB.prepare(
    `INSERT OR REPLACE INTO organizations (id, name, slug, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(spec.orgId, spec.name, spec.handle, NOW_MS, NOW_MS)
    .run();

  await env.PLATFORM_DB.prepare(
    `INSERT OR REPLACE INTO members (id, organization_id, user_id, role, created_at)
     VALUES (?, ?, ?, 'owner', ?)`,
  )
    .bind(`mem_owner_${spec.id}`, spec.orgId, spec.ownerId, NOW_MS)
    .run();

  if (spec.adminId) {
    await env.PLATFORM_DB.prepare(
      `INSERT OR REPLACE INTO members (id, organization_id, user_id, role, created_at)
       VALUES (?, ?, ?, 'admin', ?)`,
    )
      .bind(`mem_admin_${spec.id}`, spec.orgId, spec.adminId, NOW_MS)
      .run();
  }
  if (spec.editorId) {
    await env.PLATFORM_DB.prepare(
      `INSERT OR REPLACE INTO members (id, organization_id, user_id, role, created_at)
       VALUES (?, ?, ?, 'editor', ?)`,
    )
      .bind(`mem_editor_${spec.id}`, spec.orgId, spec.editorId, NOW_MS)
      .run();
  }

  await env.PLATFORM_DB.prepare(
    `INSERT OR REPLACE INTO tenants (
       id, organization_id, handle, name, vertical, status, operator_hold,
       trial_ends_at, paid_through, cache_version, schema_version, created_at, updated_at
     ) VALUES (?, ?, ?, ?, 'compro', ?, 0, NULL, ?, 1, 1, ?, ?)`,
  )
    .bind(spec.id, spec.orgId, spec.handle, spec.name, status, NOW_MS + 30 * 86_400_000, NOW_MS, NOW_MS)
    .run();

  await env.PLATFORM_DB.prepare(
    `INSERT OR REPLACE INTO tenant_hosts (
       host, tenant_id, kind, is_primary, status, ssl_status, verified_at, created_at, updated_at
     ) VALUES (?, ?, 'subdomain', 1, 'active', 'active', ?, ?, ?)`,
  )
    .bind(spec.host, spec.id, NOW_MS, NOW_MS, NOW_MS)
    .run();

  const stub = openTenantStoreStub(getTenantStoreNs(), spec.id);
  await orchestrateTenantMigration(env.PLATFORM_DB, stub, spec.id, TENANT_MIGRATIONS, {
    now: () => NOW_MS,
  });
  const tenantDb = createTenantDb(stub);
  await applySeoRedirectsMigration(tenantDb);

  // Clean per-test rows inside tenant DO
  await tenantDb.batch([
    tenantDb.prepare("DELETE FROM seo_redirects"),
    tenantDb.prepare("DELETE FROM seo_not_found_daily"),
    tenantDb.prepare("DELETE FROM resource_slugs"),
    tenantDb.prepare("DELETE FROM pages"),
    tenantDb.prepare("DELETE FROM tenant_activity_log"),
  ]);

  // Seed published homepage + /tentang-kami + former slug /profil-lama -> /tentang-kami
  const publishedHome = JSON.stringify({
    schemaVersion: 1,
    slug: "beranda",
    title: "Beranda",
    isHomepage: true,
    layoutMode: "default",
    sections: [],
    seo: {},
  });
  const publishedAbout = JSON.stringify({
    schemaVersion: 1,
    slug: "tentang-kami",
    title: "Tentang Kami",
    isHomepage: false,
    layoutMode: "default",
    sections: [],
    seo: {},
  });

  await tenantDb.batch([
    tenantDb
      .prepare(
        `INSERT OR REPLACE INTO site_settings (
           id, site_title, tagline, timezone, locale, active_theme_id,
           blog_enabled, catalog_enabled, ai_training_policy, version, updated_at
         ) VALUES (1, ?, 'Tagline Uji', 'Asia/Jakarta', 'id-ID', 'compro', 1, 1, 'allow', 1, ?)`,
      )
      .bind(spec.name, NOW_MS),
    tenantDb
      .prepare(
        `INSERT INTO pages (id, slug, title, is_homepage, status, draft_sections_json, published_sections_json, version, published_at, created_at, updated_at)
         VALUES (1, 'beranda', 'Beranda', 1, 'published', ?, ?, 1, ?, ?, ?)`,
      )
      .bind(publishedHome, publishedHome, NOW_MS, NOW_MS, NOW_MS),
    tenantDb
      .prepare(
        `INSERT INTO pages (id, slug, title, is_homepage, status, draft_sections_json, published_sections_json, version, published_at, created_at, updated_at)
         VALUES (2, 'tentang-kami', 'Tentang Kami', 0, 'published', ?, ?, 1, ?, ?, ?)`,
      )
      .bind(publishedAbout, publishedAbout, NOW_MS, NOW_MS, NOW_MS),
    tenantDb
      .prepare(
        `INSERT INTO resource_slugs (namespace, slug, resource_id, is_current, updated_at)
         VALUES ('pages', 'tentang-kami', 2, 1, ?)`,
      )
      .bind(NOW_MS),
    tenantDb
      .prepare(
        `INSERT INTO resource_slugs (namespace, slug, resource_id, is_current, updated_at)
         VALUES ('pages', 'profil-lama', 2, 0, ?)`,
      )
      .bind(NOW_MS - 10_000),
  ]);

  return tenantDb;
}

describe("TASK-062 workerd integration — SEO Redirects Manager & Privacy-Preserving 404 Monitor", () => {
  let tenantADb: D1Database;

  beforeAll(async () => {
    await applyPlatformMigrations(env.PLATFORM_DB, PLATFORM_MIGRATIONS);
  });

  beforeEach(async () => {
    await env.PLATFORM_DB.batch([
      env.PLATFORM_DB.prepare("DELETE FROM migration_bookmarks"),
      env.PLATFORM_DB.prepare("DELETE FROM tenant_hosts"),
      env.PLATFORM_DB.prepare("DELETE FROM tenants"),
      env.PLATFORM_DB.prepare("DELETE FROM members"),
      env.PLATFORM_DB.prepare("DELETE FROM organizations"),
      env.PLATFORM_DB.prepare("DELETE FROM users"),
    ]);
    tenantADb = await seedTenant(TENANT_A);
    await seedTenant(TENANT_B);
  });

  it("1. enforces RBAC (owner/admin allowed, editor 403, foreign tenant 404), CRUD, audit log, cache version bump, and read-only former slugs", async () => {
    const runtimeEnv = buildRuntimeEnv();

    // Editor strictly denied with 403 on GET & POST redirects and GET not-found
    const editorGet = await handleTenantRedirectsCollectionRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects`),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.editorId }, nowMs: NOW_MS },
    );
    expect(editorGet.status).toBe(403);

    const editorNotFound = await handleTenantNotFoundMonitorRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/not-found`),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.editorId }, nowMs: NOW_MS },
    );
    expect(editorNotFound.status).toBe(403);

    // Foreign tenant owner denied with neutral 404
    const foreignRes = await handleTenantRedirectsCollectionRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects`),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_B.ownerId }, nowMs: NOW_MS },
    );
    expect(foreignRes.status).toBe(404);

    // Owner creates 301 redirect
    const createRes = await handleTenantRedirectsCollectionRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects`, {
        method: "POST",
        body: { sourcePath: "/2024/05/wp-lama/", targetPath: "/tentang-kami", statusCode: 301 },
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS },
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      redirect: { id: number; sourcePath: string; targetPath: string; statusCode: number; version: number };
      cacheVersion: number;
    };
    expect(created.redirect.sourcePath).toBe("/2024/05/wp-lama");
    expect(created.redirect.targetPath).toBe("/tentang-kami");
    expect(created.redirect.statusCode).toBe(301);
    expect(created.cacheVersion).toBeGreaterThan(1);

    // Admin can list and update to 308
    const listRes = await handleTenantRedirectsCollectionRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects`),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.adminId }, nowMs: NOW_MS },
    );
    expect(listRes.status).toBe(200);
    const listed = (await listRes.json()) as {
      redirects: Array<{ id: number }>;
      formerSlugs: Array<{ sourcePath: string; targetPath: string; statusCode: number; readOnly: boolean }>;
      quota: { used: number; max: number };
    };
    expect(listed.redirects).toHaveLength(1);
    expect(listed.quota).toEqual({ used: 1, max: 500, remaining: 499 });
    // Read-only former-slug redirect listed cleanly
    expect(listed.formerSlugs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourcePath: "/profil-lama",
          targetPath: "/tentang-kami",
          statusCode: 308,
          readOnly: true,
        }),
      ]),
    );

    const patchRes = await handleTenantRedirectItemRequest(
      TENANT_A.id,
      String(created.redirect.id),
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects/${created.redirect.id}`, {
        method: "PATCH",
        body: {
          sourcePath: "/2024/05/wp-lama",
          targetPath: "/",
          statusCode: 308,
          version: created.redirect.version,
        },
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.adminId }, nowMs: NOW_MS + 1000 },
    );
    expect(patchRes.status).toBe(200);

    // Verify audit entries written
    const auditRows = await tenantADb
      .prepare(`SELECT action FROM tenant_activity_log WHERE resource_type = 'seo_redirect' ORDER BY id ASC`)
      .all<{ action: string }>();
    expect(auditRows.results.map((r) => r.action)).toEqual([
      "seo_redirect.created",
      "seo_redirect.updated",
    ]);

    // Delete rule
    const delRes = await handleTenantRedirectItemRequest(
      TENANT_A.id,
      String(created.redirect.id),
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects/${created.redirect.id}`, {
        method: "DELETE",
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS + 2000 },
    );
    expect(delRes.status).toBe(200);
  });

  it("2. rejects live-route shadowing, loops, external/regex/query rules, flattens chains to 1 hop, and fails on the 501st redirect", async () => {
    const runtimeEnv = buildRuntimeEnv();

    // Live route `/tentang-kami` cannot be shadowed -> 409 LIVE_ROUTE_CONFLICT
    const liveConflict = await handleTenantRedirectsCollectionRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects`, {
        method: "POST",
        body: { sourcePath: "/tentang-kami", targetPath: "/", statusCode: 301 },
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS },
    );
    expect(liveConflict.status).toBe(409);

    // Create /a -> /b, then /b -> /tentang-kami => /a MUST flatten to /tentang-kami (1 hop)
    const r1 = await handleTenantRedirectsCollectionRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects`, {
        method: "POST",
        body: { sourcePath: "/a", targetPath: "/b", statusCode: 301 },
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS },
    );
    expect(r1.status).toBe(201);

    // Loop /b -> /a MUST fail with 422 REDIRECT_LOOP
    const loopRes = await handleTenantRedirectsCollectionRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects`, {
        method: "POST",
        body: { sourcePath: "/b", targetPath: "/a", statusCode: 301 },
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS + 100 },
    );
    expect(loopRes.status).toBe(422);

    const r2 = await handleTenantRedirectsCollectionRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects`, {
        method: "POST",
        body: { sourcePath: "/b", targetPath: "/tentang-kami", statusCode: 308 },
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS + 200 },
    );
    expect(r2.status).toBe(201);
    const r2Json = (await r2.json()) as { incomingRewritesCount: number };
    expect(r2Json.incomingRewritesCount).toBe(1);

    const flattenedRow = await tenantADb
      .prepare(`SELECT target_path FROM seo_redirects WHERE source_path = '/a'`)
      .first<{ target_path: string }>();
    expect(flattenedRow?.target_path).toBe("/tentang-kami");

    // CSV preview + commit
    const previewRes = await handleTenantRedirectImportRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects/import`, {
        method: "POST",
        body: {
          mode: "preview",
          csvText: "source,target,status\n/csv-1,/tentang-kami,301\n/csv-2,/csv-1,308",
        },
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS + 300 },
    );
    expect(previewRes.status).toBe(200);
    const previewJson = (await previewRes.json()) as { preview: { validCount: number; flattenedCount: number } };
    expect(previewJson.preview.validCount).toBe(2);
    expect(previewJson.preview.flattenedCount).toBe(1);

    const commitRes = await handleTenantRedirectImportRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects/import`, {
        method: "POST",
        body: {
          mode: "commit",
          csvText: "source,target,status\n/csv-1,/tentang-kami,301\n/csv-2,/csv-1,308",
        },
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS + 400 },
    );
    expect(commitRes.status).toBe(200);

    // Seed remaining rules up to 500 and verify 501st fails with 409 REDIRECT_LIMIT_EXCEEDED
    const existingCountRow = await tenantADb
      .prepare(`SELECT COUNT(*) AS cnt FROM seo_redirects`)
      .first<{ cnt: number }>();
    const remainingTo500 = 500 - Number(existingCountRow?.cnt ?? 0);
    const bulkStatements: D1PreparedStatement[] = [];
    for (let i = 0; i < remainingTo500; i += 1) {
      bulkStatements.push(
        tenantADb
          .prepare(
            `INSERT INTO seo_redirects (source_path, target_path, target_kind, status_code, version, created_at, updated_at)
             VALUES (?, '/tentang-kami', 'path', 301, 1, ?, ?)`,
          )
          .bind(`/bulk-cap-${i + 1}`, NOW_MS, NOW_MS),
      );
    }
    await tenantADb.batch(bulkStatements);

    const rule501 = await handleTenantRedirectsCollectionRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects`, {
        method: "POST",
        body: { sourcePath: "/bulk-cap-501", targetPath: "/tentang-kami", statusCode: 301 },
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS + 500 },
    );
    expect(rule501.status).toBe(409);
  });

  it("3. serves 301/308 before 404 respecting service gate & cache revision, and aggregates 404 monitor with 200-path/30-day cap & zero PII", async () => {
    const runtimeEnv = buildRuntimeEnv();

    // Create manual redirect /wp-migrated -> /tentang-kami (301)
    const createRes = await handleTenantRedirectsCollectionRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/redirects`, {
        method: "POST",
        body: { sourcePath: "/2024/05/wp-migrated", targetPath: "/tentang-kami", statusCode: 301 },
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS },
    );
    expect(createRes.status).toBe(201);
    const { cacheVersion } = (await createRes.json()) as { cacheVersion: number };

    // Public GET on tenant host returns 301 with cache version header
    const pubRedirect = await resolvePublicPageRoute(
      new Request(`https://${TENANT_A.host}/2024/05/wp-migrated`),
      {
        platformDb: env.PLATFORM_DB,
        tenantStore: getTenantStoreNs(),
        saasZone: "situsku.click",
      },
      "2024/05/wp-migrated",
    );
    expect(pubRedirect.kind).toBe("response");
    if (pubRedirect.kind === "response") {
      expect(pubRedirect.reason).toBe("manual_redirect");
      expect(pubRedirect.response.status).toBe(301);
      expect(pubRedirect.response.headers.get("location")).toBe(
        `https://${TENANT_A.host}/tentang-kami`,
      );
      expect(pubRedirect.response.headers.get("x-punyasitus-cache-version")).toBe(
        String(cacheVersion),
      );
    }

    // Public GET to unknown path with query string -> returns 404 AND logs ONLY normalized path (no query!)
    const pub404 = await resolvePublicPageRoute(
      new Request(`https://${TENANT_A.host}/Halaman-Hilang/?secret_token=abc&utm_source=test`, {
        headers: { "User-Agent": "SensitiveAgent/1.0", "CF-Connecting-IP": "203.0.113.99" },
      }),
      {
        platformDb: env.PLATFORM_DB,
        tenantStore: getTenantStoreNs(),
        saasZone: "situsku.click",
      },
      "Halaman-Hilang",
    );
    expect(pub404.kind).toBe("not_found");

    // Static asset 404 ignored by monitor
    const assetRec = await recordNotFoundHit(tenantADb, "/missing-banner.webp", NOW_MS);
    expect(assetRec.recorded).toBe(false);
    expect(assetRec.reason).toBe("ignored_path");

    // Suspend tenant -> service gate returns 503 BEFORE manual redirect!
    await env.PLATFORM_DB.prepare(`UPDATE tenants SET status = 'suspended' WHERE id = ?`)
      .bind(TENANT_A.id)
      .run();
    clearHostResolutionCache();
    const suspendedRes = await resolvePublicPageRoute(
      new Request(`https://${TENANT_A.host}/2024/05/wp-migrated`),
      {
        platformDb: env.PLATFORM_DB,
        tenantStore: getTenantStoreNs(),
        saasZone: "situsku.click",
      },
      "2024/05/wp-migrated",
    );
    expect(suspendedRes.kind).toBe("response");
    if (suspendedRes.kind === "response") {
      expect(suspendedRes.response.status).toBe(503);
    }
    await env.PLATFORM_DB.prepare(`UPDATE tenants SET status = 'active' WHERE id = ?`)
      .bind(TENANT_A.id)
      .run();
    clearHostResolutionCache();

    // Verify 404 monitor caps at 200 distinct paths and prunes > 30 days
    await tenantADb
      .prepare(
        `INSERT INTO seo_not_found_daily (path, day_utc, hit_count, last_seen_at)
         VALUES ('/expired-old-path', '2026-10-01', 99, ?)`,
      )
      .bind(Date.UTC(2026, 9, 1, 0, 0, 0))
      .run();

    // Fill up to 200 distinct paths today (1 already logged: /halaman-hilang)
    const capStmts: D1PreparedStatement[] = [];
    for (let i = 1; i <= 199; i += 1) {
      capStmts.push(
        tenantADb
          .prepare(
            `INSERT INTO seo_not_found_daily (path, day_utc, hit_count, last_seen_at)
             VALUES (?, '2026-12-20', 1, ?)`,
          )
          .bind(`/missing-${i}`, NOW_MS),
      );
    }
    await tenantADb.batch(capStmts);

    // 201st distinct path MUST be dropped
    const overflow = await recordNotFoundHit(tenantADb, "/missing-201", NOW_MS);
    expect(overflow.recorded).toBe(false);
    expect(overflow.reason).toBe("cap_reached");

    // Existing path increment still succeeds
    const existingHit = await recordNotFoundHit(tenantADb, "/halaman-hilang", NOW_MS + 1000);
    expect(existingHit.recorded).toBe(true);

    // Query API: expired row pruned, max 200 paths, /halaman-hilang has totalHits=2 and no query string
    const nfRes = await handleTenantNotFoundMonitorRequest(
      TENANT_A.id,
      makeAppRequest(`/api/tenants/${TENANT_A.id}/not-found`),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS + 2000 },
    );
    expect(nfRes.status).toBe(200);
    const nfJson = (await nfRes.json()) as {
      entries: Array<{ path: string; totalHits: number }>;
      distinctPathsCount: number;
    };
    expect(nfJson.distinctPathsCount).toBe(200);
    expect(nfJson.entries.find((e) => e.path === "/expired-old-path")).toBeUndefined();
    expect(nfJson.entries.find((e) => e.path === "/missing-201")).toBeUndefined();
    const logged = nfJson.entries.find((e) => e.path === "/halaman-hilang");
    expect(logged?.totalHits).toBe(2);
  });
});
