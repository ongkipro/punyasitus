import { describe, expect, it } from "vitest";
import {
  BillingValidationError,
  formatBillingNpwpDisplay,
  normalizeBillingCompanyName,
  normalizeBillingNpwp,
  validateBillingProfileInput,
} from "@punyasitus/core/billing/index";
import {
  RECEIPT_NON_PKP_NOTICE,
  generateReceiptPdf,
  inspectReceiptPdf,
} from "@punyasitus/core/billing/receipt-pdf";

describe("B6 (DEC-049) Unit — Receipt Billing Profile (Company Name & NPWP) + Non-PKP PDF", () => {
  it("normalizes and formats 15-digit legacy NPWP and 16-digit NPWP16/NIK and rejects invalid values", () => {
    expect(normalizeBillingNpwp("01.234.567.8-901.000")).toBe("012345678901000");
    expect(formatBillingNpwpDisplay("012345678901000")).toBe("01.234.567.8-901.000");

    expect(normalizeBillingNpwp("3174 0102 0304 0005")).toBe("3174010203040005");
    expect(formatBillingNpwpDisplay("3174010203040005")).toBe("3174.0102.0304.0005");

    expect(normalizeBillingNpwp("")).toBeNull();
    expect(normalizeBillingNpwp(null)).toBeNull();
    expect(normalizeBillingCompanyName("  PT   Maju  Nusantara  ")).toBe("PT Maju Nusantara");

    for (const bad of ["12345", "000000000000000", "0000000000000000", "ABC123456789012"]) {
      expect(() => normalizeBillingNpwp(bad), `expected NPWP "${bad}" to fail`).toThrow(
        BillingValidationError,
      );
    }

    const validated = validateBillingProfileInput({
      companyName: "PT Karya Digital",
      npwp: "01.234.567.8-901.000",
      billingAddress: "Jl. Sudirman No. 1, Jakarta",
    });
    expect(validated).toEqual({
      companyName: "PT Karya Digital",
      npwp: "012345678901000",
      billingAddress: "Jl. Sudirman No. 1, Jakarta",
    });
  });

  it("renders company name and formatted NPWP on PDF receipt while strictly preserving non-PKP rule", async () => {
    const generated = await generateReceiptPdf({
      documentKind: "receipt",
      receiptNumber: "PS-2026-000042",
      issuedAtMs: Date.UTC(2026, 11, 20, 10, 0, 0),
      payerKind: "tenant",
      payerName: "Budi Santoso",
      payerEmail: "budi@karyadigital.id",
      payerCompanyName: "PT Karya Digital Nusantara",
      payerNpwp: "012345678901000",
      tenantName: "Karya Digital",
      tenantHandle: "karya-digital",
      obligationId: "obl_b6_001",
      settlementId: "set_b6_001",
      planCode: "yearly",
      periodStartMs: Date.UTC(2026, 11, 20, 0, 0, 0),
      periodEndMs: Date.UTC(2027, 11, 20, 0, 0, 0),
      baseAmountIdr: 1_790_000,
      discountAmountIdr: 0,
      channelFeeIdr: 4_500,
      totalAmountIdr: 1_794_500,
      paymentChannel: "VA (BCA)",
      providerReference: "AL-TRX-001",
    });

    const inspected = await inspectReceiptPdf(generated.bytes);
    expect(inspected.pageCount).toBe(1);
    expect(generated.renderedLines).toContain("PT Karya Digital Nusantara");
    expect(generated.renderedLines).toContain("u.p. Budi Santoso");
    expect(generated.renderedLines).toContain("NPWP: 01.234.567.8-901.000");
    expect(generated.nonPkpNotice).toBe(RECEIPT_NON_PKP_NOTICE);
    expect(generated.renderedLines.join("\n")).not.toMatch(/PPN\s+1[12]%/i);
  });
});
