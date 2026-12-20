import { BillingValidationError } from "./errors.ts";

/**
 * Optional Tenant Receipt Billing Profile validation & NPWP formatting
 * (B6 from `2026-11-18-gap-review.md`, DEC-049, REQ-081, PLAN §16.1).
 *
 * Rules:
 * - Company name, NPWP, and billing address are all optional.
 * - NPWP supports Indonesian 15-digit legacy NPWP (`XX.XXX.XXX.X-XXX.XXX`) and
 *   16-digit NIK/NPWP16 (`XXXX.XXXX.XXXX.XXXX`, PMK 112/2022).
 * - Non-PKP invariant (`DEC-010`/`DEC-047`): storing a billing profile NEVER enables
 *   PPN/VAT tax lines; receipts remain non-PKP service receipts.
 */

export const MAX_BILLING_COMPANY_NAME_LENGTH = 120 as const;
export const MAX_BILLING_ADDRESS_LENGTH = 240 as const;

const ALLOWED_NPWP_INPUT_RE = /^[0-9.\-\s]+$/;

function hasControlChars(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function normalizeBillingCompanyName(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") {
    throw new BillingValidationError(
      "INVALID_BILLING_COMPANY_NAME",
      "Nama perusahaan / badan usaha harus berupa teks.",
    );
  }
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  if (hasControlChars(cleaned)) {
    throw new BillingValidationError(
      "INVALID_BILLING_COMPANY_NAME",
      "Nama perusahaan tidak boleh mengandung karakter kontrol.",
    );
  }
  if (cleaned.length > MAX_BILLING_COMPANY_NAME_LENGTH) {
    throw new BillingValidationError(
      "INVALID_BILLING_COMPANY_NAME",
      `Nama perusahaan maksimal ${MAX_BILLING_COMPANY_NAME_LENGTH} karakter.`,
    );
  }
  return cleaned;
}

export function normalizeBillingAddress(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") {
    throw new BillingValidationError(
      "INVALID_BILLING_ADDRESS",
      "Alamat penagihan harus berupa teks.",
    );
  }
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  if (hasControlChars(cleaned)) {
    throw new BillingValidationError(
      "INVALID_BILLING_ADDRESS",
      "Alamat penagihan tidak boleh mengandung karakter kontrol.",
    );
  }
  if (cleaned.length > MAX_BILLING_ADDRESS_LENGTH) {
    throw new BillingValidationError(
      "INVALID_BILLING_ADDRESS",
      `Alamat penagihan maksimal ${MAX_BILLING_ADDRESS_LENGTH} karakter.`,
    );
  }
  return cleaned;
}

/**
 * Normalizes an Indonesian NPWP to raw digits (`15` or `16` digits) or `null` when empty.
 */
export function normalizeBillingNpwp(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") {
    throw new BillingValidationError(
      "INVALID_BILLING_NPWP",
      "NPWP harus berupa teks angka 15 atau 16 digit.",
    );
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!ALLOWED_NPWP_INPUT_RE.test(trimmed)) {
    throw new BillingValidationError(
      "INVALID_BILLING_NPWP",
      "NPWP hanya boleh berisi angka, titik, tanda hubung, atau spasi.",
    );
  }
  const digits = trimmed.replace(/[^0-9]/g, "");
  if (digits.length !== 15 && digits.length !== 16) {
    throw new BillingValidationError(
      "INVALID_BILLING_NPWP",
      "NPWP harus terdiri dari tepat 15 digit (NPWP lama) atau 16 digit (NPWP16 / NIK).",
    );
  }
  if (/^0+$/.test(digits)) {
    throw new BillingValidationError(
      "INVALID_BILLING_NPWP",
      "NPWP tidak boleh seluruhnya berisi angka nol.",
    );
  }
  return digits;
}

/**
 * Formats normalized 15- or 16-digit NPWP for Indonesian PDF receipt & UI display.
 */
export function formatBillingNpwpDisplay(digits: string | null | undefined): string | null {
  if (!digits) return null;
  const clean = digits.replace(/[^0-9]/g, "");
  if (clean.length === 15) {
    return `${clean.slice(0, 2)}.${clean.slice(2, 5)}.${clean.slice(5, 8)}.${clean.slice(8, 9)}-${clean.slice(9, 12)}.${clean.slice(12, 15)}`;
  }
  if (clean.length === 16) {
    return `${clean.slice(0, 4)}.${clean.slice(4, 8)}.${clean.slice(8, 12)}.${clean.slice(12, 16)}`;
  }
  return clean || null;
}

export interface NormalizedBillingProfileInput {
  readonly companyName: string | null;
  readonly npwp: string | null;
  readonly billingAddress: string | null;
}

export function validateBillingProfileInput(input: {
  readonly companyName?: unknown;
  readonly npwp?: unknown;
  readonly billingAddress?: unknown;
}): NormalizedBillingProfileInput {
  return {
    companyName: normalizeBillingCompanyName(input.companyName),
    npwp: normalizeBillingNpwp(input.npwp),
    billingAddress: normalizeBillingAddress(input.billingAddress),
  };
}
