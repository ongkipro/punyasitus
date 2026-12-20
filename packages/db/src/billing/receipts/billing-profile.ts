import {
  formatBillingNpwpDisplay,
  validateBillingProfileInput,
} from "@punyasitus/core/billing/billing-profile";
import { BillingConflictError } from "@punyasitus/core/billing/errors";
import {
  applyPlatformMigrations,
  type MigrationDescriptor,
} from "../../connections/migrations.ts";

/**
 * Optional Tenant Receipt Billing Profile Repository (`PLATFORM_DB` D1; B6, DEC-049, REQ-081).
 * Stores optional company name, Indonesian NPWP (15 or 16 digit), and billing address so
 * newly issued PDF receipts include bookkeeping details without violating the non-PKP rule.
 */

export const TENANT_BILLING_PROFILE_MIGRATION_SQL = `-- PunyaSitus PLATFORM_DB (Cloudflare D1) — 0034_tenant_billing_profile
-- Additive B6 receipt billing profile (optional company name, NPWP 15/16 digit, billing address)
-- and immutable snapshot columns on \`payment_receipts\` (DEC-049, REQ-081, PLAN §16.1).
-- Preserves non-PKP rule (DEC-010/DEC-047): never adds a PPN/tax line.

CREATE TABLE IF NOT EXISTS tenant_billing_profiles (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  company_name TEXT,
  npwp TEXT,
  billing_address TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

ALTER TABLE payment_receipts ADD COLUMN billing_company_name TEXT;
ALTER TABLE payment_receipts ADD COLUMN billing_npwp TEXT;

CREATE TRIGGER IF NOT EXISTS payment_receipts_billing_profile_immutable
BEFORE UPDATE ON payment_receipts
WHEN (
  NEW.billing_company_name IS NOT OLD.billing_company_name
  OR NEW.billing_npwp IS NOT OLD.billing_npwp
)
BEGIN
  SELECT RAISE(ABORT, 'payment_receipts billing profile snapshot is immutable');
END;
`;

export const TENANT_BILLING_PROFILE_MIGRATION: MigrationDescriptor = {
  version: 34,
  name: "0034_tenant_billing_profile",
  sql: TENANT_BILLING_PROFILE_MIGRATION_SQL,
} as const;

export interface TenantBillingProfileRecord {
  readonly tenantId: string;
  readonly companyName: string | null;
  readonly npwp: string | null;
  readonly npwpFormatted: string | null;
  readonly billingAddress: string | null;
  readonly version: number;
  readonly updatedBy: string | null;
  readonly updatedAtMs: number | null;
}

export async function ensureTenantBillingProfileSchema(
  db: D1Database,
  now: () => number = Date.now,
): Promise<void> {
  const existing = await db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tenant_billing_profiles' LIMIT 1`,
    )
    .first<{ readonly name: string }>();

  if (existing) {
    return;
  }

  // If `payment_receipts` already exists, apply full 0034 migration; otherwise create table safely.
  const hasReceipts = await db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'payment_receipts' LIMIT 1`)
    .first<{ readonly name: string }>();

  if (hasReceipts) {
    try {
      await applyPlatformMigrations(db, [TENANT_BILLING_PROFILE_MIGRATION], now);
      return;
    } catch {
      // Fallback if columns already exist from partial run
    }
  }

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS tenant_billing_profiles (
         tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
         company_name TEXT,
         npwp TEXT,
         billing_address TEXT,
         version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
         updated_by TEXT,
         created_at INTEGER NOT NULL,
         updated_at INTEGER NOT NULL
       )`,
    )
    .run();
}

export async function getTenantBillingProfile(
  db: D1Database,
  tenantId: string,
): Promise<TenantBillingProfileRecord> {
  const cleanTenantId = tenantId.trim();
  try {
    const row = await db
      .prepare(
        `SELECT tenant_id, company_name, npwp, billing_address, version, updated_by, updated_at
         FROM tenant_billing_profiles
         WHERE tenant_id = ?
         LIMIT 1`,
      )
      .bind(cleanTenantId)
      .first<{
        readonly tenant_id: string;
        readonly company_name: string | null;
        readonly npwp: string | null;
        readonly billing_address: string | null;
        readonly version: number;
        readonly updated_by: string | null;
        readonly updated_at: number;
      }>();

    if (!row) {
      return {
        tenantId: cleanTenantId,
        companyName: null,
        npwp: null,
        npwpFormatted: null,
        billingAddress: null,
        version: 0,
        updatedBy: null,
        updatedAtMs: null,
      };
    }

    return {
      tenantId: row.tenant_id,
      companyName: row.company_name,
      npwp: row.npwp,
      npwpFormatted: formatBillingNpwpDisplay(row.npwp),
      billingAddress: row.billing_address,
      version: Number(row.version),
      updatedBy: row.updated_by,
      updatedAtMs: Number(row.updated_at),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Only fall back to empty profile on pre-0034 schemas missing the table; rethrow real D1 errors.
    if (/no such table:\s*tenant_billing_profiles/i.test(msg)) {
      return {
        tenantId: cleanTenantId,
        companyName: null,
        npwp: null,
        npwpFormatted: null,
        billingAddress: null,
        version: 0,
        updatedBy: null,
        updatedAtMs: null,
      };
    }
    throw err;
  }
}

export async function upsertTenantBillingProfile(
  db: D1Database,
  params: {
    readonly tenantId: string;
    readonly actorUserId: string;
    readonly companyName?: unknown;
    readonly npwp?: unknown;
    readonly billingAddress?: unknown;
    readonly expectedVersion?: number;
    readonly nowMs?: number;
  },
): Promise<TenantBillingProfileRecord> {
  const nowMs = Math.trunc(params.nowMs ?? Date.now());
  await ensureTenantBillingProfileSchema(db, () => nowMs);
  const validated = validateBillingProfileInput({
    companyName: params.companyName,
    npwp: params.npwp,
    billingAddress: params.billingAddress,
  });

  const cleanTenantId = params.tenantId.trim();
  const current = await getTenantBillingProfile(db, cleanTenantId);

  if (
    params.expectedVersion !== undefined &&
    current.version !== params.expectedVersion
  ) {
    throw new BillingConflictError(
      "CONFLICT",
      "VERSION_CONFLICT",
      "Profil pembukuan kuitansi telah diperbarui oleh sesi lain. Muat ulang halaman lalu coba lagi.",
    );
  }

  if (current.version === 0) {
    try {
      await db
        .prepare(
          `INSERT INTO tenant_billing_profiles (
             tenant_id, company_name, npwp, billing_address, version, updated_by, created_at, updated_at
           ) VALUES (?, ?, ?, ?, 1, ?, ?, ?)`,
        )
        .bind(
          cleanTenantId,
          validated.companyName,
          validated.npwp,
          validated.billingAddress,
          params.actorUserId,
          nowMs,
          nowMs,
        )
        .run();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/UNIQUE constraint failed:\s*tenant_billing_profiles\.tenant_id/i.test(msg)) {
        throw new BillingConflictError(
          "CONFLICT",
          "VERSION_CONFLICT",
          "Profil pembukuan kuitansi telah dibuat oleh sesi lain. Muat ulang halaman lalu coba lagi.",
        );
      }
      throw err;
    }
  } else {
    const res = await db
      .prepare(
        `UPDATE tenant_billing_profiles
         SET company_name = ?, npwp = ?, billing_address = ?,
             version = version + 1, updated_by = ?, updated_at = ?
         WHERE tenant_id = ? AND version = ?`,
      )
      .bind(
        validated.companyName,
        validated.npwp,
        validated.billingAddress,
        params.actorUserId,
        nowMs,
        cleanTenantId,
        current.version,
      )
      .run();

    if ((res.meta?.changes ?? 0) !== 1) {
      throw new BillingConflictError(
        "CONFLICT",
        "VERSION_CONFLICT",
        "Profil pembukuan kuitansi telah diperbarui oleh sesi lain.",
      );
    }
  }

  return getTenantBillingProfile(db, cleanTenantId);
}
