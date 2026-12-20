import { getOfferingPublicBasePath, type CatalogOfferingType } from "@punyasitus/core/catalog/index";
import {
  MAX_404_MONITOR_PATHS,
  MAX_MANUAL_REDIRECTS,
  NOT_FOUND_RETENTION_DAYS,
  RedirectValidationError,
  computeNotFoundCutoffDay,
  formatNotFoundUtcDay,
  normalizeNotFoundMonitorPath,
  normalizeRedirectSourcePath,
  planRedirectGraphWithFlattening,
  previewRedirectCsv,
  validateRedirectRuleInput,
  type FlattenedRedirectUpdate,
  type MinimalRedirectEdge,
  type RedirectCsvPreviewResult,
  type RedirectStatusCode,
  type RedirectTargetKind,
} from "@punyasitus/core/redirects/index";
import { bumpTenantCacheVersion } from "../publication/index.ts";
import { ensureSeoRedirectsSchema } from "./migrations.ts";

export {
  SEO_REDIRECTS_MIGRATION,
  SEO_REDIRECTS_MIGRATION_SQL,
  applySeoRedirectsMigration,
  ensureSeoRedirectsSchema,
} from "./migrations.ts";

/**
 * Tenant-scoped SEO Redirects & Privacy-Preserving 404 Monitor Repository
 * (`TenantStore` SQLite DO + `PLATFORM_DB` cache_version bump; TASK-062, REQ-067, PLAN §15.7).
 */

export class RedirectNotFoundError extends Error {
  readonly code = "NOT_FOUND" as const;
  constructor(message = "Aturan redirect tidak ditemukan.") {
    super(message);
    this.name = "RedirectNotFoundError";
  }
}

export class RedirectConflictError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "RedirectConflictError";
    this.code = code;
  }
}

export interface SeoRedirectRecord {
  readonly id: number;
  readonly sourcePath: string;
  readonly targetPath: string;
  readonly targetKind: RedirectTargetKind;
  readonly targetResourceId: number | null;
  readonly statusCode: RedirectStatusCode;
  readonly hitCount: number;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly version: number;
  readonly createdAtMs: number;
  readonly updatedAtMs: number;
}

export interface FormerSlugRedirectRecord {
  readonly namespace: string;
  readonly resourceId: number;
  readonly resourceTitle: string;
  readonly sourcePath: string;
  readonly targetPath: string;
  readonly statusCode: 308;
  readonly readOnly: true;
  readonly createdAtMs: number;
}

export interface PublishedInternalTargetOption {
  readonly kind: RedirectTargetKind;
  readonly resourceId: number | null;
  readonly label: string;
  readonly path: string;
  readonly groupLabel: string;
}

export interface NotFoundMonitorEntry {
  readonly path: string;
  readonly totalHits: number;
  readonly daysSeen: number;
  readonly lastSeenAtMs: number;
  readonly hasManualRedirect: boolean;
}

interface RawSeoRedirectRow {
  readonly id: number;
  readonly source_path: string;
  readonly target_path: string;
  readonly target_kind: string;
  readonly target_resource_id: number | null;
  readonly status_code: number;
  readonly hit_count: number;
  readonly created_by: string | null;
  readonly updated_by: string | null;
  readonly version: number;
  readonly created_at: number;
  readonly updated_at: number;
}

function mapRedirectRow(row: RawSeoRedirectRow): SeoRedirectRecord {
  return {
    id: Number(row.id),
    sourcePath: row.source_path,
    targetPath: row.target_path,
    targetKind: (row.target_kind as RedirectTargetKind) || "path",
    targetResourceId: row.target_resource_id !== null ? Number(row.target_resource_id) : null,
    statusCode: Number(row.status_code) === 308 ? 308 : 301,
    hitCount: Number(row.hit_count ?? 0),
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    version: Number(row.version),
    createdAtMs: Number(row.created_at),
    updatedAtMs: Number(row.updated_at),
  };
}

async function recordRedirectActivitySafe(
  tenantDb: D1Database,
  params: {
    readonly actorUserId: string;
    readonly actorRole?: string;
    readonly action: string;
    readonly resourceId: number | null;
    readonly summary: string;
    readonly nowMs: number;
  },
): Promise<void> {
  try {
    await tenantDb
      .prepare(
        `INSERT INTO tenant_activity_log (
           actor_user_id, actor_role, action, resource_type, resource_id, summary, created_at
         ) VALUES (?, ?, ?, 'seo_redirect', ?, ?, ?)`,
      )
      .bind(
        params.actorUserId,
        params.actorRole ?? "owner",
        params.action,
        params.resourceId !== null ? String(params.resourceId) : null,
        params.summary,
        Math.trunc(params.nowMs),
      )
      .run();
  } catch {
    // Older test fixtures without tenant_activity_log table stay resilient
  }
}

/**
 * Collects all currently live published public paths on the tenant site.
 * Live routes ALWAYS win over manual redirects (PLAN §15.7).
 */
export async function listLivePublicPathsForTenant(tenantDb: D1Database): Promise<Set<string>> {
  const live = new Set<string>(["/"]);

  // Check site_settings flags (blog_enabled, catalog_enabled)
  try {
    const settings = await tenantDb
      .prepare(`SELECT blog_enabled, catalog_enabled FROM site_settings WHERE id = 1 LIMIT 1`)
      .first<{ readonly blog_enabled: number; readonly catalog_enabled: number }>();
    if (!settings || Number(settings.blog_enabled) !== 0) {
      live.add("/blog");
    }
    if (!settings || Number(settings.catalog_enabled) !== 0) {
      live.add("/layanan");
      live.add("/produk");
      live.add("/tour");
      live.add("/kendaraan");
    }
  } catch {
    live.add("/blog");
    live.add("/layanan");
    live.add("/produk");
    live.add("/tour");
    live.add("/kendaraan");
  }

  // Published non-trashed pages (fail closed on DB errors — never weaken live-route protection)
  const pageRows = await tenantDb
    .prepare(
      `SELECT slug, is_homepage
       FROM pages
       WHERE status = 'published'
         AND deleted_at IS NULL
         AND published_sections_json IS NOT NULL`,
    )
    .all<{ readonly slug: string; readonly is_homepage: number }>();
  for (const row of pageRows.results ?? []) {
    if (Number(row.is_homepage) === 1) {
      live.add("/");
    } else if (row.slug) {
      live.add(`/${row.slug.toLowerCase()}`);
    }
  }

  // Published non-trashed blog posts
  const postRows = await tenantDb
    .prepare(
      `SELECT slug
       FROM posts
       WHERE status = 'published'
         AND deleted_at IS NULL
         AND published_body_json IS NOT NULL`,
    )
    .all<{ readonly slug: string }>();
  for (const row of postRows.results ?? []) {
    if (row.slug) {
      live.add(`/blog/${row.slug.toLowerCase()}`);
    }
  }

  // Published non-trashed offerings
  const offeringRows = await tenantDb
    .prepare(
      `SELECT offering_type, slug
       FROM offerings
       WHERE status = 'published'
         AND deleted_at IS NULL
         AND published_snapshot_json IS NOT NULL`,
    )
    .all<{ readonly offering_type: CatalogOfferingType; readonly slug: string }>();
  for (const row of offeringRows.results ?? []) {
    if (row.slug) {
      const base = getOfferingPublicBasePath(row.offering_type);
      live.add(`${base}/${row.slug.toLowerCase()}`);
    }
  }

  // Published outlets (/gerai and /gerai/<slug>) if optional outlets table exists
  try {
    const outletRows = await tenantDb
      .prepare(`SELECT slug FROM outlets WHERE status = 'published'`)
      .all<{ readonly slug: string }>();
    if ((outletRows.results?.length ?? 0) > 0) {
      live.add("/gerai");
      for (const row of outletRows.results ?? []) {
        if (row.slug) {
          live.add(`/gerai/${row.slug.toLowerCase()}`);
        }
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/no such table:\s*outlets/i.test(msg)) {
      throw err;
    }
  }

  return live;
}

/**
 * Lists published internal target options for the admin redirect target picker.
 */
export async function listPublishedInternalTargets(
  tenantDb: D1Database,
): Promise<readonly PublishedInternalTargetOption[]> {
  const targets: PublishedInternalTargetOption[] = [
    { kind: "path", resourceId: null, label: "Beranda (/)", path: "/", groupLabel: "Utama" },
    { kind: "path", resourceId: null, label: "Daftar Blog (/blog)", path: "/blog", groupLabel: "Utama" },
    { kind: "path", resourceId: null, label: "Daftar Layanan (/layanan)", path: "/layanan", groupLabel: "Utama" },
    { kind: "path", resourceId: null, label: "Katalog Produk (/produk)", path: "/produk", groupLabel: "Utama" },
    { kind: "path", resourceId: null, label: "Paket Tur (/tour)", path: "/tour", groupLabel: "Utama" },
    { kind: "path", resourceId: null, label: "Showroom Kendaraan (/kendaraan)", path: "/kendaraan", groupLabel: "Utama" },
    { kind: "path", resourceId: null, label: "Daftar Gerai (/gerai)", path: "/gerai", groupLabel: "Utama" },
  ];

  try {
    const pageRows = await tenantDb
      .prepare(
        `SELECT id, slug, title, is_homepage
         FROM pages
         WHERE status = 'published'
           AND deleted_at IS NULL
           AND published_sections_json IS NOT NULL
         ORDER BY is_homepage DESC, title ASC
         LIMIT 200`,
      )
      .all<{ readonly id: number; readonly slug: string; readonly title: string; readonly is_homepage: number }>();
    for (const row of pageRows.results ?? []) {
      if (Number(row.is_homepage) === 1) continue;
      targets.push({
        kind: "page",
        resourceId: Number(row.id),
        label: row.title || row.slug,
        path: `/${row.slug.toLowerCase()}`,
        groupLabel: "Halaman",
      });
    }
  } catch {
    // Resilient
  }

  try {
    const postRows = await tenantDb
      .prepare(
        `SELECT id, slug, title
         FROM posts
         WHERE status = 'published'
           AND deleted_at IS NULL
           AND published_body_json IS NOT NULL
         ORDER BY updated_at DESC
         LIMIT 200`,
      )
      .all<{ readonly id: number; readonly slug: string; readonly title: string }>();
    for (const row of postRows.results ?? []) {
      targets.push({
        kind: "post",
        resourceId: Number(row.id),
        label: row.title || row.slug,
        path: `/blog/${row.slug.toLowerCase()}`,
        groupLabel: "Artikel Blog",
      });
    }
  } catch {
    // Resilient
  }

  try {
    const offeringRows = await tenantDb
      .prepare(
        `SELECT id, offering_type, slug, title
         FROM offerings
         WHERE status = 'published'
           AND deleted_at IS NULL
           AND published_snapshot_json IS NOT NULL
         ORDER BY updated_at DESC
         LIMIT 200`,
      )
      .all<{
        readonly id: number;
        readonly offering_type: CatalogOfferingType;
        readonly slug: string;
        readonly title: string;
      }>();
    for (const row of offeringRows.results ?? []) {
      const base = getOfferingPublicBasePath(row.offering_type);
      targets.push({
        kind: "offering",
        resourceId: Number(row.id),
        label: row.title || row.slug,
        path: `${base}/${row.slug.toLowerCase()}`,
        groupLabel: "Penawaran",
      });
    }
  } catch {
    // Resilient
  }

  return targets;
}

/**
 * Lists automatic read-only former-slug `308` redirects from `resource_slugs` (`REQ-061`).
 * Only includes former slugs whose target resource is currently published and not trashed.
 */
export async function listFormerSlugRedirects(
  tenantDb: D1Database,
): Promise<readonly FormerSlugRedirectRecord[]> {
  const results: FormerSlugRedirectRecord[] = [];

  try {
    const rows = await tenantDb
      .prepare(
        `SELECT rs.namespace, rs.slug AS old_slug, rs.resource_id, rs.updated_at AS created_at
         FROM resource_slugs rs
         WHERE rs.is_current = 0
         ORDER BY rs.updated_at DESC
         LIMIT 200`,
      )
      .all<{
        readonly namespace: string;
        readonly old_slug: string;
        readonly resource_id: number;
        readonly created_at: number;
      }>();

    for (const row of rows.results ?? []) {
      const ns = row.namespace;
      const resourceId = Number(row.resource_id);
      if (ns === "pages") {
        const page = await tenantDb
          .prepare(
            `SELECT slug, title, is_homepage
             FROM pages
             WHERE id = ? AND status = 'published' AND deleted_at IS NULL AND published_sections_json IS NOT NULL
             LIMIT 1`,
          )
          .bind(resourceId)
          .first<{ readonly slug: string; readonly title: string; readonly is_homepage: number }>();
        if (page) {
          results.push({
            namespace: ns,
            resourceId,
            resourceTitle: page.title || page.slug,
            sourcePath: `/${row.old_slug.toLowerCase()}`,
            targetPath: Number(page.is_homepage) === 1 ? "/" : `/${page.slug.toLowerCase()}`,
            statusCode: 308,
            readOnly: true,
            createdAtMs: Number(row.created_at),
          });
        }
      } else if (ns === "blog") {
        const post = await tenantDb
          .prepare(
            `SELECT slug, title
             FROM posts
             WHERE id = ? AND status = 'published' AND deleted_at IS NULL AND published_body_json IS NOT NULL
             LIMIT 1`,
          )
          .bind(resourceId)
          .first<{ readonly slug: string; readonly title: string }>();
        if (post) {
          results.push({
            namespace: ns,
            resourceId,
            resourceTitle: post.title || post.slug,
            sourcePath: `/blog/${row.old_slug.toLowerCase()}`,
            targetPath: `/blog/${post.slug.toLowerCase()}`,
            statusCode: 308,
            readOnly: true,
            createdAtMs: Number(row.created_at),
          });
        }
      } else if (ns === "layanan" || ns === "produk" || ns === "tour" || ns === "kendaraan") {
        const offering = await tenantDb
          .prepare(
            `SELECT slug, title, offering_type
             FROM offerings
             WHERE id = ? AND status = 'published' AND deleted_at IS NULL AND published_snapshot_json IS NOT NULL
             LIMIT 1`,
          )
          .bind(resourceId)
          .first<{
            readonly slug: string;
            readonly title: string;
            readonly offering_type: CatalogOfferingType;
          }>();
        if (offering) {
          const base = getOfferingPublicBasePath(offering.offering_type);
          results.push({
            namespace: ns,
            resourceId,
            resourceTitle: offering.title || offering.slug,
            sourcePath: `/${ns}/${row.old_slug.toLowerCase()}`,
            targetPath: `${base}/${offering.slug.toLowerCase()}`,
            statusCode: 308,
            readOnly: true,
            createdAtMs: Number(row.created_at),
          });
        }
      }
    }
  } catch {
    // Resilient if resource_slugs not yet present
  }

  return results;
}

export async function listManualRedirects(
  tenantDb: D1Database,
): Promise<readonly SeoRedirectRecord[]> {
  await ensureSeoRedirectsSchema(tenantDb);
  const rows = await tenantDb
    .prepare(
      `SELECT id, source_path, target_path, target_kind, target_resource_id,
              status_code, hit_count, created_by, updated_by, version, created_at, updated_at
       FROM seo_redirects
       ORDER BY updated_at DESC, id DESC`,
    )
    .all<RawSeoRedirectRow>();
  return (rows.results ?? []).map(mapRedirectRow);
}

export async function findManualRedirectById(
  tenantDb: D1Database,
  id: number,
): Promise<SeoRedirectRecord | null> {
  await ensureSeoRedirectsSchema(tenantDb);
  const row = await tenantDb
    .prepare(
      `SELECT id, source_path, target_path, target_kind, target_resource_id,
              status_code, hit_count, created_by, updated_by, version, created_at, updated_at
       FROM seo_redirects
       WHERE id = ?
       LIMIT 1`,
    )
    .bind(id)
    .first<RawSeoRedirectRow>();
  return row ? mapRedirectRow(row) : null;
}

/**
 * Fast public-runtime lookup for an exact normalized path (`301`/`308` before 404).
 * Returns `null` if the table is not yet initialized or no rule matches.
 */
export async function findManualRedirectBySourcePath(
  tenantDb: D1Database,
  rawPathname: string,
): Promise<{
  readonly id: number;
  readonly sourcePath: string;
  readonly targetPath: string;
  readonly statusCode: RedirectStatusCode;
} | null> {
  let normalized: string;
  try {
    normalized = normalizeRedirectSourcePath(rawPathname);
  } catch {
    return null;
  }

  try {
    const row = await tenantDb
      .prepare(
        `SELECT id, source_path, target_path, status_code
         FROM seo_redirects
         WHERE source_path = ?
         LIMIT 1`,
      )
      .bind(normalized)
      .first<{
        readonly id: number;
        readonly source_path: string;
        readonly target_path: string;
        readonly status_code: number;
      }>();

    if (!row) return null;
    return {
      id: Number(row.id),
      sourcePath: row.source_path,
      targetPath: row.target_path,
      statusCode: Number(row.status_code) === 308 ? 308 : 301,
    };
  } catch {
    // Table not migrated yet on older DO -> fall through to 404 cleanly
    return null;
  }
}

export async function incrementManualRedirectHitCountSafe(
  tenantDb: D1Database,
  redirectId: number,
): Promise<void> {
  try {
    await tenantDb
      .prepare(`UPDATE seo_redirects SET hit_count = hit_count + 1 WHERE id = ?`)
      .bind(redirectId)
      .run();
  } catch {
    // Non-blocking hit counter
  }
}

export interface CreateTenantRedirectResult {
  readonly redirect: SeoRedirectRecord;
  readonly flattenedFromTarget: string | null;
  readonly incomingRewrites: readonly FlattenedRedirectUpdate[];
  readonly cacheVersion: number;
}

export async function createTenantRedirect(
  tenantDb: D1Database,
  platformDb: D1Database,
  params: {
    readonly tenantId: string;
    readonly actorUserId: string;
    readonly actorRole?: string;
    readonly sourcePath: string;
    readonly targetPath: string;
    readonly statusCode?: unknown;
    readonly targetKind?: unknown;
    readonly targetResourceId?: unknown;
    readonly nowMs?: number;
  },
): Promise<CreateTenantRedirectResult> {
  await ensureSeoRedirectsSchema(tenantDb);
  const nowMs = Math.trunc(params.nowMs ?? Date.now());
  const actorRole = params.actorRole ?? "owner";
  const validated = validateRedirectRuleInput(params);

  const liveRoutes = await listLivePublicPathsForTenant(tenantDb);
  if (liveRoutes.has(validated.sourcePath)) {
    throw new RedirectValidationError(
      "LIVE_ROUTE_CONFLICT",
      "sourcePath",
      `Path "${validated.sourcePath}" sedang digunakan oleh halaman/konten aktif yang diterbitkan.`,
    );
  }

  const existing = await listManualRedirects(tenantDb);
  const plan = planRedirectGraphWithFlattening(
    existing,
    {
      sourcePath: validated.sourcePath,
      targetPath: validated.targetPath,
    },
    { maxRedirects: MAX_MANUAL_REDIRECTS },
  );

  // Atomic cap-guarded INSERT first; incoming rewrites & audit execute only if INSERT succeeded (C4, C5).
  const statements: D1PreparedStatement[] = [
    tenantDb
      .prepare(
        `INSERT INTO seo_redirects (
           source_path, target_path, target_kind, target_resource_id,
           status_code, hit_count, created_by, updated_by, version, created_at, updated_at
         )
         SELECT ?, ?, ?, ?, ?, 0, ?, ?, 1, ?, ?
         WHERE (SELECT COUNT(*) FROM seo_redirects) < ?`,
      )
      .bind(
        plan.sourcePath,
        plan.resolvedTargetPath,
        plan.flattenedFromTarget ? "path" : validated.targetKind,
        plan.flattenedFromTarget ? null : validated.targetResourceId,
        validated.statusCode,
        params.actorUserId,
        params.actorUserId,
        nowMs,
        nowMs,
        MAX_MANUAL_REDIRECTS,
      ),
  ];

  for (const rewrite of plan.incomingRewrites) {
    statements.push(
      tenantDb
        .prepare(
          `UPDATE seo_redirects
           SET target_path = ?, target_kind = 'path', target_resource_id = NULL,
               updated_by = ?, version = version + 1, updated_at = ?
           WHERE id = ?
             AND EXISTS (SELECT 1 FROM seo_redirects WHERE source_path = ?)`,
        )
        .bind(rewrite.newTargetPath, params.actorUserId, nowMs, rewrite.id!, plan.sourcePath),
    );
  }

  // Remove resolved path from 404 monitor and record atomic audit row in the same batch
  statements.push(
    tenantDb.prepare(`DELETE FROM seo_not_found_daily WHERE path = ?`).bind(plan.sourcePath),
    tenantDb
      .prepare(
        `INSERT INTO tenant_activity_log (
           actor_user_id, actor_role, action, resource_type, resource_id, summary, created_at
         )
         SELECT ?, ?, 'seo_redirect.created', 'seo_redirect', CAST(id AS TEXT), ?, ?
         FROM seo_redirects
         WHERE source_path = ?
         LIMIT 1`,
      )
      .bind(
        params.actorUserId,
        actorRole,
        `Buat redirect ${validated.statusCode}: ${plan.sourcePath} -> ${plan.resolvedTargetPath}`,
        nowMs,
        plan.sourcePath,
      ),
  );

  let insertResult: D1Result | undefined;
  try {
    const batchResults = await tenantDb.batch(statements);
    insertResult = batchResults[0];
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/UNIQUE constraint failed/i.test(msg)) {
      throw new RedirectValidationError(
        "DUPLICATE_SOURCE",
        "sourcePath",
        `Redirect untuk path sumber "${plan.sourcePath}" sudah ada.`,
      );
    }
    throw err;
  }

  if ((insertResult?.meta?.changes ?? 0) !== 1) {
    throw new RedirectValidationError(
      "REDIRECT_LIMIT_EXCEEDED",
      "sourcePath",
      `Batas maksimal ${MAX_MANUAL_REDIRECTS} redirect manual per situs telah tercapai.`,
    );
  }

  const createdRow = await tenantDb
    .prepare(
      `SELECT id, source_path, target_path, target_kind, target_resource_id,
              status_code, hit_count, created_by, updated_by, version, created_at, updated_at
       FROM seo_redirects
       WHERE source_path = ?
       LIMIT 1`,
    )
    .bind(plan.sourcePath)
    .first<RawSeoRedirectRow>();

  if (!createdRow) {
    throw new Error("Failed to read newly inserted redirect row.");
  }

  const redirect = mapRedirectRow(createdRow);
  const cacheVersion = await bumpTenantCacheVersion(platformDb, params.tenantId, nowMs);
  return {
    redirect,
    flattenedFromTarget: plan.flattenedFromTarget,
    incomingRewrites: plan.incomingRewrites,
    cacheVersion,
  };
}

export async function updateTenantRedirect(
  tenantDb: D1Database,
  platformDb: D1Database,
  params: {
    readonly tenantId: string;
    readonly actorUserId: string;
    readonly actorRole?: string;
    readonly redirectId: number;
    readonly sourcePath: string;
    readonly targetPath: string;
    readonly statusCode?: unknown;
    readonly targetKind?: unknown;
    readonly targetResourceId?: unknown;
    readonly expectedVersion: number;
    readonly nowMs?: number;
  },
): Promise<CreateTenantRedirectResult> {
  await ensureSeoRedirectsSchema(tenantDb);
  const nowMs = Math.trunc(params.nowMs ?? Date.now());
  const actorRole = params.actorRole ?? "owner";
  const current = await findManualRedirectById(tenantDb, params.redirectId);
  if (!current) {
    throw new RedirectNotFoundError();
  }
  if (current.version !== params.expectedVersion) {
    throw new RedirectConflictError(
      "VERSION_CONFLICT",
      "Aturan redirect telah diubah oleh sesi lain. Muat ulang halaman sebelum menyimpan.",
    );
  }

  const validated = validateRedirectRuleInput({
    ...params,
    statusCode: params.statusCode ?? current.statusCode,
  });
  const liveRoutes = await listLivePublicPathsForTenant(tenantDb);
  if (liveRoutes.has(validated.sourcePath)) {
    throw new RedirectValidationError(
      "LIVE_ROUTE_CONFLICT",
      "sourcePath",
      `Path "${validated.sourcePath}" sedang digunakan oleh halaman/konten aktif yang diterbitkan.`,
    );
  }

  const existing = await listManualRedirects(tenantDb);
  const plan = planRedirectGraphWithFlattening(
    existing,
    {
      sourcePath: validated.sourcePath,
      targetPath: validated.targetPath,
      excludeId: current.id,
    },
    { maxRedirects: MAX_MANUAL_REDIRECTS },
  );

  // Version-guarded main UPDATE runs FIRST; incoming rewrites & audit ONLY run when the OCC guard incremented version (C3, C5).
  const nextVersion = params.expectedVersion + 1;
  const statements: D1PreparedStatement[] = [
    tenantDb
      .prepare(
        `UPDATE seo_redirects
         SET source_path = ?, target_path = ?, target_kind = ?, target_resource_id = ?,
             status_code = ?, updated_by = ?, version = ?, updated_at = ?
         WHERE id = ? AND version = ?`,
      )
      .bind(
        plan.sourcePath,
        plan.resolvedTargetPath,
        plan.flattenedFromTarget ? "path" : validated.targetKind,
        plan.flattenedFromTarget ? null : validated.targetResourceId,
        validated.statusCode,
        params.actorUserId,
        nextVersion,
        nowMs,
        current.id,
        params.expectedVersion,
      ),
  ];

  for (const rewrite of plan.incomingRewrites) {
    statements.push(
      tenantDb
        .prepare(
          `UPDATE seo_redirects
           SET target_path = ?, target_kind = 'path', target_resource_id = NULL,
               updated_by = ?, version = version + 1, updated_at = ?
           WHERE id = ?
             AND EXISTS (SELECT 1 FROM seo_redirects WHERE id = ? AND version = ? AND updated_at = ?)`,
        )
        .bind(
          rewrite.newTargetPath,
          params.actorUserId,
          nowMs,
          rewrite.id!,
          current.id,
          nextVersion,
          nowMs,
        ),
    );
  }

  statements.push(
    tenantDb
      .prepare(
        `INSERT INTO tenant_activity_log (
           actor_user_id, actor_role, action, resource_type, resource_id, summary, created_at
         )
         SELECT ?, ?, 'seo_redirect.updated', 'seo_redirect', ?, ?, ?
         WHERE EXISTS (SELECT 1 FROM seo_redirects WHERE id = ? AND version = ? AND updated_at = ?)`,
      )
      .bind(
        params.actorUserId,
        actorRole,
        String(current.id),
        `Ubah redirect ${validated.statusCode}: ${plan.sourcePath} -> ${plan.resolvedTargetPath}`,
        nowMs,
        current.id,
        nextVersion,
        nowMs,
      ),
  );

  const results = await tenantDb.batch(statements);
  const updateResult = results[0];
  if ((updateResult?.meta?.changes ?? 0) !== 1) {
    throw new RedirectConflictError(
      "VERSION_CONFLICT",
      "Aturan redirect telah diubah oleh sesi lain. Muat ulang halaman sebelum menyimpan.",
    );
  }

  const updated = await findManualRedirectById(tenantDb, current.id);
  if (!updated) {
    throw new RedirectNotFoundError();
  }

  const cacheVersion = await bumpTenantCacheVersion(platformDb, params.tenantId, nowMs);
  return {
    redirect: updated,
    flattenedFromTarget: plan.flattenedFromTarget,
    incomingRewrites: plan.incomingRewrites,
    cacheVersion,
  };
}

export async function deleteTenantRedirect(
  tenantDb: D1Database,
  platformDb: D1Database,
  params: {
    readonly tenantId: string;
    readonly actorUserId: string;
    readonly actorRole?: string;
    readonly redirectId: number;
    readonly nowMs?: number;
  },
): Promise<{ readonly deleted: SeoRedirectRecord; readonly cacheVersion: number }> {
  await ensureSeoRedirectsSchema(tenantDb);
  const nowMs = Math.trunc(params.nowMs ?? Date.now());
  const actorRole = params.actorRole ?? "owner";
  const existing = await findManualRedirectById(tenantDb, params.redirectId);
  if (!existing) {
    throw new RedirectNotFoundError();
  }

  const [del] = await tenantDb.batch([
    tenantDb.prepare(`DELETE FROM seo_redirects WHERE id = ?`).bind(params.redirectId),
    tenantDb
      .prepare(
        `INSERT INTO tenant_activity_log (
           actor_user_id, actor_role, action, resource_type, resource_id, summary, created_at
         )
         SELECT ?, ?, 'seo_redirect.deleted', 'seo_redirect', ?, ?, ?
         WHERE changes() = 1`,
      )
      .bind(
        params.actorUserId,
        actorRole,
        String(existing.id),
        `Hapus redirect ${existing.statusCode}: ${existing.sourcePath} -> ${existing.targetPath}`,
        nowMs,
      ),
  ]);
  if ((del?.meta?.changes ?? 0) !== 1) {
    throw new RedirectNotFoundError();
  }

  const cacheVersion = await bumpTenantCacheVersion(platformDb, params.tenantId, nowMs);
  return { deleted: existing, cacheVersion };
}

export async function previewTenantRedirectCsvImport(
  tenantDb: D1Database,
  csvText: string,
): Promise<RedirectCsvPreviewResult> {
  await ensureSeoRedirectsSchema(tenantDb);
  const [existing, liveRoutes] = await Promise.all([
    listManualRedirects(tenantDb),
    listLivePublicPathsForTenant(tenantDb),
  ]);
  return previewRedirectCsv(csvText, existing, liveRoutes, {
    maxRedirects: MAX_MANUAL_REDIRECTS,
  });
}

export interface CommitRedirectCsvImportResult {
  readonly importedCount: number;
  readonly flattenedCount: number;
  readonly skippedInvalidCount: number;
  readonly cacheVersion: number;
  readonly preview: RedirectCsvPreviewResult;
}

export async function commitTenantRedirectCsvImport(
  tenantDb: D1Database,
  platformDb: D1Database,
  params: {
    readonly tenantId: string;
    readonly actorUserId: string;
    readonly actorRole?: string;
    readonly csvText: string;
    readonly nowMs?: number;
  },
): Promise<CommitRedirectCsvImportResult> {
  await ensureSeoRedirectsSchema(tenantDb);
  const nowMs = Math.trunc(params.nowMs ?? Date.now());
  const actorRole = params.actorRole ?? "owner";
  const [existing, liveRoutes] = await Promise.all([
    listManualRedirects(tenantDb),
    listLivePublicPathsForTenant(tenantDb),
  ]);

  const preview = previewRedirectCsv(params.csvText, existing, liveRoutes, {
    maxRedirects: MAX_MANUAL_REDIRECTS,
  });

  if (preview.invalidCount > 0) {
    throw new RedirectValidationError(
      "CSV_INVALID",
      "csvText",
      `Terdapat ${preview.invalidCount} baris CSV yang tidak valid. Perbaiki baris tersebut sebelum menyimpan impor.`,
    );
  }

  // Re-plan sequentially against live working set to generate exact SQL batch
  const workingEdges: MinimalRedirectEdge[] = existing.map((r) => ({ ...r }));
  const pendingUpdates = new Map<string, string>(); // sourcePath -> updated targetPath
  const inserts: Array<{
    readonly sourcePath: string;
    readonly targetPath: string;
    readonly statusCode: RedirectStatusCode;
  }> = [];

  for (const row of preview.rows) {
    if (row.state === "invalid" || !row.sourcePath || !row.targetPath || !row.statusCode) {
      continue;
    }
    const plan = planRedirectGraphWithFlattening(
      workingEdges,
      { sourcePath: row.sourcePath, targetPath: row.targetPath },
      { maxRedirects: MAX_MANUAL_REDIRECTS },
    );

    for (const rewrite of plan.incomingRewrites) {
      const idx = workingEdges.findIndex((e) => e.sourcePath === rewrite.sourcePath);
      if (idx >= 0) {
        workingEdges[idx] = { ...workingEdges[idx]!, targetPath: rewrite.newTargetPath };
      }
      if (rewrite.id !== undefined) {
        pendingUpdates.set(rewrite.sourcePath, rewrite.newTargetPath);
      } else {
        const pendingInsert = inserts.find((ins) => ins.sourcePath === rewrite.sourcePath);
        if (pendingInsert) {
          inserts[inserts.indexOf(pendingInsert)] = {
            ...pendingInsert,
            targetPath: rewrite.newTargetPath,
          };
        }
      }
    }

    workingEdges.push({
      sourcePath: plan.sourcePath,
      targetPath: plan.resolvedTargetPath,
      statusCode: row.statusCode,
    });
    inserts.push({
      sourcePath: plan.sourcePath,
      targetPath: plan.resolvedTargetPath,
      statusCode: row.statusCode,
    });
  }

  const statements: D1PreparedStatement[] = [];
  for (const [sourcePath, newTargetPath] of pendingUpdates.entries()) {
    statements.push(
      tenantDb
        .prepare(
          `UPDATE seo_redirects
           SET target_path = ?, target_kind = 'path', target_resource_id = NULL,
               updated_by = ?, version = version + 1, updated_at = ?
           WHERE source_path = ?`,
        )
        .bind(newTargetPath, params.actorUserId, nowMs, sourcePath),
    );
  }
  for (const ins of inserts) {
    statements.push(
      tenantDb
        .prepare(
          `INSERT INTO seo_redirects (
             source_path, target_path, target_kind, target_resource_id,
             status_code, hit_count, created_by, updated_by, version, created_at, updated_at
           ) VALUES (?, ?, 'path', NULL, ?, 0, ?, ?, 1, ?, ?)`,
        )
        .bind(
          ins.sourcePath,
          ins.targetPath,
          ins.statusCode,
          params.actorUserId,
          params.actorUserId,
          nowMs,
          nowMs,
        ),
    );
    statements.push(
      tenantDb.prepare(`DELETE FROM seo_not_found_daily WHERE path = ?`).bind(ins.sourcePath),
    );
  }

  if (statements.length > 0) {
    await tenantDb.batch(statements);
  }

  await recordRedirectActivitySafe(tenantDb, {
    actorUserId: params.actorUserId,
    actorRole,
    action: "seo_redirect.csv_imported",
    resourceId: null,
    summary: `Impor CSV ${inserts.length} redirect (${preview.flattenedCount} diratakan ke 1 lompatan)`,
    nowMs,
  });

  const cacheVersion = await bumpTenantCacheVersion(platformDb, params.tenantId, nowMs);
  return {
    importedCount: inserts.length,
    flattenedCount: preview.flattenedCount,
    skippedInvalidCount: preview.invalidCount,
    cacheVersion,
    preview,
  };
}

// ---------------------------------------------------------------------------
// Privacy-Preserving 404 Monitor (`seo_not_found_daily`)
// ---------------------------------------------------------------------------

export interface RecordNotFoundResult {
  readonly recorded: boolean;
  readonly reason: "recorded" | "ignored_path" | "cap_reached" | "schema_unavailable";
  readonly normalizedPath: string | null;
}

/**
 * Records a normalized GET 404 pathname per UTC day without storing query string, IP, or UA.
 * Prunes entries older than 30 days and drops new distinct paths once 200 paths are tracked.
 */
export async function recordNotFoundHit(
  tenantDb: D1Database,
  rawPathname: string,
  nowMs: number = Date.now(),
): Promise<RecordNotFoundResult> {
  const normalizedPath = normalizeNotFoundMonitorPath(rawPathname);
  if (!normalizedPath) {
    return { recorded: false, reason: "ignored_path", normalizedPath: null };
  }

  const safeNowMs = Math.trunc(nowMs);
  const dayUtc = formatNotFoundUtcDay(safeNowMs);
  const cutoffDay = computeNotFoundCutoffDay(safeNowMs, NOT_FOUND_RETENTION_DAYS);

  try {
    await ensureSeoRedirectsSchema(tenantDb);

    // Prune expired rows (> 30 days old)
    await tenantDb
      .prepare(`DELETE FROM seo_not_found_daily WHERE day_utc < ?`)
      .bind(cutoffDay)
      .run();

    // Check if path is already tracked within active 30-day window
    const existing = await tenantDb
      .prepare(`SELECT 1 AS present FROM seo_not_found_daily WHERE path = ? AND day_utc >= ? LIMIT 1`)
      .bind(normalizedPath, cutoffDay)
      .first<{ readonly present: number }>();

    if (!existing) {
      const countRow = await tenantDb
        .prepare(`SELECT COUNT(DISTINCT path) AS cnt FROM seo_not_found_daily WHERE day_utc >= ?`)
        .bind(cutoffDay)
        .first<{ readonly cnt: number }>();
      const distinctCount = Number(countRow?.cnt ?? 0);
      if (distinctCount >= MAX_404_MONITOR_PATHS) {
        return { recorded: false, reason: "cap_reached", normalizedPath };
      }
    }

    await tenantDb
      .prepare(
        `INSERT INTO seo_not_found_daily (path, day_utc, hit_count, last_seen_at)
         VALUES (?, ?, 1, ?)
         ON CONFLICT(path, day_utc) DO UPDATE SET
           hit_count = seo_not_found_daily.hit_count + 1,
           last_seen_at = CASE
             WHEN excluded.last_seen_at > seo_not_found_daily.last_seen_at
             THEN excluded.last_seen_at
             ELSE seo_not_found_daily.last_seen_at
           END`,
      )
      .bind(normalizedPath, dayUtc, safeNowMs)
      .run();

    return { recorded: true, reason: "recorded", normalizedPath };
  } catch {
    return { recorded: false, reason: "schema_unavailable", normalizedPath };
  }
}

export interface NotFoundMonitorSnapshot {
  readonly entries: readonly NotFoundMonitorEntry[];
  readonly retentionDays: number;
  readonly maxPaths: number;
  readonly distinctPathsCount: number;
}

export async function listNotFoundMonitorEntries(
  tenantDb: D1Database,
  nowMs: number = Date.now(),
): Promise<NotFoundMonitorSnapshot> {
  const safeNowMs = Math.trunc(nowMs);
  await ensureSeoRedirectsSchema(tenantDb);
  const cutoffDay = computeNotFoundCutoffDay(safeNowMs, NOT_FOUND_RETENTION_DAYS);

  // Prune expired rows before listing
  await tenantDb
    .prepare(`DELETE FROM seo_not_found_daily WHERE day_utc < ?`)
    .bind(cutoffDay)
    .run();

  const [aggRows, manualRedirects] = await Promise.all([
    tenantDb
      .prepare(
        `SELECT path,
                SUM(hit_count) AS total_hits,
                COUNT(DISTINCT day_utc) AS days_seen,
                MAX(last_seen_at) AS last_seen_at
         FROM seo_not_found_daily
         WHERE day_utc >= ?
         GROUP BY path
         ORDER BY total_hits DESC, last_seen_at DESC
         LIMIT ?`,
      )
      .bind(cutoffDay, MAX_404_MONITOR_PATHS)
      .all<{
        readonly path: string;
        readonly total_hits: number;
        readonly days_seen: number;
        readonly last_seen_at: number;
      }>(),
    listManualRedirects(tenantDb),
  ]);

  const manualSourceSet = new Set(manualRedirects.map((r) => r.sourcePath));
  const entries: NotFoundMonitorEntry[] = (aggRows.results ?? []).map((row) => ({
    path: row.path,
    totalHits: Number(row.total_hits ?? 0),
    daysSeen: Number(row.days_seen ?? 0),
    lastSeenAtMs: Number(row.last_seen_at ?? 0),
    hasManualRedirect: manualSourceSet.has(row.path),
  }));

  return {
    entries,
    retentionDays: NOT_FOUND_RETENTION_DAYS,
    maxPaths: MAX_404_MONITOR_PATHS,
    distinctPathsCount: entries.length,
  };
}

export async function dismissNotFoundMonitorPath(
  tenantDb: D1Database,
  rawPath: string,
): Promise<boolean> {
  await ensureSeoRedirectsSchema(tenantDb);
  const normalized = normalizeNotFoundMonitorPath(rawPath);
  if (!normalized) return false;
  const res = await tenantDb
    .prepare(`DELETE FROM seo_not_found_daily WHERE path = ?`)
    .bind(normalized)
    .run();
  return (res.meta?.changes ?? 0) > 0;
}
