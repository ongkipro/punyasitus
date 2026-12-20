import { RedirectValidationError } from "@punyasitus/core/redirects/index";
import { RedirectConflictError, RedirectNotFoundError } from "@punyasitus/db/redirects/index";
import {
  authorizeTenantSeoRequest,
  buildSeoRuntimeEnv,
  createSeoRequestId,
  parseStrictSeoJsonBody,
  seoErrorResponse,
  seoJsonResponse,
  type AuthorizeSeoApiResult,
  type TenantSeoHandlerOptions,
  type TenantSeoRuntimeEnv,
} from "../seo/_shared.ts";

export {
  buildSeoRuntimeEnv,
  createSeoRequestId,
  parseStrictSeoJsonBody,
  seoErrorResponse,
  seoJsonResponse,
  type TenantSeoHandlerOptions,
  type TenantSeoRuntimeEnv,
};

/**
 * Shared owner/admin-only authorization and error mapping for
 * `/api/tenants/:tenantId/redirects/**` and `/api/tenants/:tenantId/not-found/**`
 * (TASK-062, REQ-067, PLAN §15.7).
 *
 * Security contract:
 * - Only `owner` and `admin` roles are allowed; `editor` is strictly denied with `403 FORBIDDEN`.
 * - Non-members / foreign tenants receive neutral `404 NOT_FOUND` (from `authorizeTenantSeoRequest`).
 * - App host only (`app.punyasitus.com`); exact-Origin CSRF enforced on mutations.
 */
export async function authorizeTenantRedirectsRequest(
  tenantSelector: string,
  request: Request,
  runtimeEnv: TenantSeoRuntimeEnv,
  mode: "read" | "write",
  options: TenantSeoHandlerOptions = {},
): Promise<AuthorizeSeoApiResult> {
  const requestId = options.requestId ?? createSeoRequestId();
  const permission = mode === "read" ? "content:read" : "settings:write";
  const auth = await authorizeTenantSeoRequest(
    tenantSelector,
    request,
    runtimeEnv,
    permission,
    { ...options, requestId },
  );
  if (!auth.ok) {
    return auth;
  }

  // Strictly enforce owner/admin-only (editors cannot read or manage redirects / 404 monitor)
  if (auth.ctx.member.role !== "owner" && auth.ctx.member.role !== "admin") {
    return {
      ok: false,
      response: seoErrorResponse(
        403,
        "FORBIDDEN",
        "Hanya pemilik situs atau admin yang dapat mengelola redirect dan monitor 404.",
        requestId,
      ),
    };
  }

  return auth;
}

export function mapRedirectErrorToResponse(err: unknown, requestId: string): Response {
  if (err instanceof RedirectValidationError) {
    const status =
      err.code === "DUPLICATE_SOURCE" ||
      err.code === "LIVE_ROUTE_CONFLICT" ||
      err.code === "REDIRECT_LIMIT_EXCEEDED"
        ? 409
        : 422;
    return seoErrorResponse(status, err.code, err.message, requestId, [
      { field: err.field, code: err.code, message: err.message },
    ]);
  }
  if (err instanceof RedirectConflictError) {
    return seoErrorResponse(409, err.code, err.message, requestId);
  }
  if (err instanceof RedirectNotFoundError) {
    return seoErrorResponse(404, "NOT_FOUND", err.message, requestId);
  }
  return seoErrorResponse(
    500,
    "INTERNAL_ERROR",
    "Terjadi kesalahan saat memproses aturan redirect.",
    requestId,
  );
}
