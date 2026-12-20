import {
  splitMigrationStatements,
  type MigrationDescriptor,
} from "../connections/sql-splitter.ts";

/**
 * Bundled SQL matching `packages/db/migrations/tenant/0025_seo_redirects_and_404_monitor.sql`
 * byte-for-byte so Cloudflare `workerd` runtimes and integration tests can apply it
 * without filesystem access (TASK-062, REQ-067).
 */
export const SEO_REDIRECTS_MIGRATION_SQL = `-- PunyaSitus TenantStore (Per-Tenant SQLite Durable Object) — 0025_seo_redirects_and_404_monitor
-- Additive migration for TASK-062 (REQ-067, PLAN §15.7):
-- 1. \`seo_redirects\`: bounded same-host exact-path migration redirects (301/308, max 500/tenant, 1-hop flattened).
-- 2. \`seo_not_found_daily\`: privacy-preserving 404 monitor (normalized path + daily count only; zero query, IP, or UA).

CREATE TABLE IF NOT EXISTS seo_redirects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_path TEXT NOT NULL UNIQUE,
  target_path TEXT NOT NULL,
  target_kind TEXT NOT NULL DEFAULT 'path' CHECK (target_kind IN ('path', 'page', 'post', 'offering')),
  target_resource_id INTEGER,
  status_code INTEGER NOT NULL DEFAULT 301 CHECK (status_code IN (301, 308)),
  hit_count INTEGER NOT NULL DEFAULT 0 CHECK (hit_count >= 0),
  created_by TEXT,
  updated_by TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (source_path LIKE '/%'),
  CHECK (target_path LIKE '/%'),
  CHECK (source_path <> target_path)
);

CREATE INDEX IF NOT EXISTS seo_redirects_target_path_idx
  ON seo_redirects(target_path);

CREATE INDEX IF NOT EXISTS seo_redirects_updated_at_idx
  ON seo_redirects(updated_at DESC);

CREATE TABLE IF NOT EXISTS seo_not_found_daily (
  path TEXT NOT NULL,
  day_utc TEXT NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 1 CHECK (hit_count >= 1),
  last_seen_at INTEGER NOT NULL,
  PRIMARY KEY (path, day_utc),
  CHECK (path LIKE '/%'),
  CHECK (length(day_utc) = 10)
);

CREATE INDEX IF NOT EXISTS seo_not_found_daily_day_idx
  ON seo_not_found_daily(day_utc);

CREATE INDEX IF NOT EXISTS seo_not_found_daily_last_seen_idx
  ON seo_not_found_daily(last_seen_at DESC);
`;

export const SEO_REDIRECTS_MIGRATION: MigrationDescriptor = {
  version: 25,
  name: "0025_seo_redirects_and_404_monitor",
  sql: SEO_REDIRECTS_MIGRATION_SQL,
} as const;

export async function applySeoRedirectsMigration(tenantDb: D1Database): Promise<void> {
  const statements = splitMigrationStatements(SEO_REDIRECTS_MIGRATION_SQL);
  if (statements.length === 0) return;
  await tenantDb.batch(statements.map((sql) => tenantDb.prepare(sql)));
}

/**
 * Idempotent schema bootstrap for `0025_seo_redirects_and_404_monitor`.
 * Safe to invoke on TenantStore DOs that ran earlier base migrations only.
 */
export async function ensureSeoRedirectsSchema(tenantDb: D1Database): Promise<void> {
  const existing = await tenantDb
    .prepare(
      `SELECT name
       FROM sqlite_master
       WHERE type = 'table' AND name IN ('seo_redirects', 'seo_not_found_daily')`,
    )
    .all<{ readonly name: string }>();

  if ((existing.results?.length ?? 0) === 2) {
    return;
  }

  await applySeoRedirectsMigration(tenantDb);
}
