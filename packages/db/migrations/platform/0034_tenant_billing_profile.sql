-- PunyaSitus PLATFORM_DB (Cloudflare D1) — 0034_tenant_billing_profile
-- Additive B6 receipt billing profile (optional company name, NPWP 15/16 digit, billing address)
-- and immutable snapshot columns on `payment_receipts` (DEC-049, REQ-081, PLAN §16.1).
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
