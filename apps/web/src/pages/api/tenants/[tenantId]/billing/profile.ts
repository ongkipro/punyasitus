import {
  getTenantBillingProfile,
  upsertTenantBillingProfile,
} from "@punyasitus/db/billing/receipts/billing-profile";
import type { APIRoute } from "astro";
import { buildBillingRuntimeEnv } from "./index.ts";
import {
  authorizeTenantBillingRequest,
  billingErrorResponse,
  billingJsonResponse,
  createRequestId,
  mapBillingDomainErrorToResponse,
  parseStrictBillingJsonBody,
  type TenantBillingHandlerOptions,
  type TenantBillingRuntimeEnv,
} from "./_shared.ts";

/**
 * Tenant Payer-Only Receipt Billing Profile Endpoint (B6, DEC-049, REQ-081):
 * - `GET   /api/tenants/:tenantId/billing/profile` — reads optional company name, NPWP (15/16 digit), and billing address.
 * - `PATCH /api/tenants/:tenantId/billing/profile` — saves optional bookkeeping details for future PDF receipts
 *   (preserves non-PKP rule: never adds a PPN/tax line and never mutates previously issued receipts).
 */
const ALLOWED_BILLING_PROFILE_KEYS = new Set([
  "companyName",
  "npwp",
  "billingAddress",
  "version",
]);

export async function handleTenantBillingProfileRequest(
  tenantId: string,
  request: Request,
  runtimeEnv: TenantBillingRuntimeEnv,
  options: TenantBillingHandlerOptions = {},
): Promise<Response> {
  const method = request.method.toUpperCase();
  const requestId = options.requestId ?? createRequestId();

  if (method !== "GET" && method !== "PATCH") {
    return billingErrorResponse(
      405,
      "BAD_REQUEST",
      "Metode HTTP tidak didukung.",
      requestId,
      undefined,
      { Allow: "GET, PATCH" },
    );
  }

  const auth = await authorizeTenantBillingRequest(
    tenantId,
    request,
    runtimeEnv,
    method === "GET" ? "billing:read" : "billing:pay",
    { ...options, requestId },
  );
  if (!auth.ok) {
    return auth.response;
  }

  try {
    if (method === "GET") {
      const profile = await getTenantBillingProfile(auth.ctx.platformDb, auth.ctx.member.tenantId);
      return billingJsonResponse(200, {
        profile,
        requestId,
      });
    }

    const parsed = await parseStrictBillingJsonBody(
      request,
      ALLOWED_BILLING_PROFILE_KEYS,
      requestId,
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const body = parsed.body;
    if (
      typeof body.version !== "number" ||
      !Number.isSafeInteger(body.version) ||
      body.version < 0
    ) {
      return billingErrorResponse(
        422,
        "VALIDATION_ERROR",
        "Field version (integer >= 0) wajib dikirim untuk mencegah penimpaan data.",
        requestId,
        [{ field: "version", code: "REQUIRED", message: "version must be an integer >= 0." }],
      );
    }

    const profile = await upsertTenantBillingProfile(auth.ctx.platformDb, {
      tenantId: auth.ctx.member.tenantId,
      actorUserId: auth.ctx.member.userId,
      companyName: body.companyName,
      npwp: body.npwp,
      billingAddress: body.billingAddress,
      expectedVersion: body.version,
      nowMs: options.nowMs,
    });

    return billingJsonResponse(200, {
      profile,
      requestId,
    });
  } catch (err) {
    return mapBillingDomainErrorToResponse(err, requestId);
  }
}

export const GET: APIRoute = ({ params, request, locals }) =>
  handleTenantBillingProfileRequest(params.tenantId ?? "", request, buildBillingRuntimeEnv(), {
    authenticatedUser: locals.authUser ? { id: locals.authUser.id } : null,
  });

export const PATCH: APIRoute = ({ params, request, locals }) =>
  handleTenantBillingProfileRequest(params.tenantId ?? "", request, buildBillingRuntimeEnv(), {
    authenticatedUser: locals.authUser ? { id: locals.authUser.id } : null,
  });
