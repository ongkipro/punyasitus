import {
  commitTenantRedirectCsvImport,
  previewTenantRedirectCsvImport,
} from "@punyasitus/db/redirects/index";
import type { APIRoute } from "astro";
import {
  authorizeTenantRedirectsRequest,
  buildSeoRuntimeEnv,
  createSeoRequestId,
  mapRedirectErrorToResponse,
  parseStrictSeoJsonBody,
  seoErrorResponse,
  seoJsonResponse,
  type TenantSeoHandlerOptions,
  type TenantSeoRuntimeEnv,
} from "./_shared.ts";

/**
 * Tenant Owner/Admin CSV Redirect Import API (TASK-062, REQ-067, PLAN §15.7):
 * - `POST /api/tenants/:tenantId/redirects/import`
 *   Body: `{ mode: "preview" | "commit", csvText: string }`
 */
export async function handleTenantRedirectImportRequest(
  tenantSelector: string,
  request: Request,
  runtimeEnv: TenantSeoRuntimeEnv,
  options: TenantSeoHandlerOptions = {},
): Promise<Response> {
  const requestId = options.requestId ?? createSeoRequestId();
  const method = request.method.toUpperCase();

  if (method !== "POST") {
    return seoErrorResponse(405, "METHOD_NOT_ALLOWED", "Metode HTTP tidak didukung.", requestId, undefined, {
      Allow: "POST",
    });
  }

  const auth = await authorizeTenantRedirectsRequest(
    tenantSelector,
    request,
    runtimeEnv,
    "write",
    { ...options, requestId },
  );
  if (!auth.ok) {
    return auth.response;
  }

  const parsed = await parseStrictSeoJsonBody(request, requestId);
  if (!parsed.ok) {
    return parsed.response;
  }

  const mode = parsed.body.mode === "commit" ? "commit" : "preview";
  const csvText = typeof parsed.body.csvText === "string" ? parsed.body.csvText : "";

  try {
    if (mode === "preview") {
      const preview = await previewTenantRedirectCsvImport(auth.ctx.tenantDb, csvText);
      return seoJsonResponse(200, {
        mode: "preview",
        preview,
        requestId,
      });
    }

    const result = await commitTenantRedirectCsvImport(auth.ctx.tenantDb, auth.ctx.platformDb, {
      tenantId: auth.ctx.member.tenantId,
      actorUserId: auth.ctx.member.userId,
      actorRole: auth.ctx.member.role,
      csvText,
      nowMs: options.nowMs,
    });
    return seoJsonResponse(200, {
      mode: "commit",
      ...result,
      requestId,
    });
  } catch (err) {
    return mapRedirectErrorToResponse(err, requestId);
  }
}

export const POST: APIRoute = ({ params, request, locals }) =>
  handleTenantRedirectImportRequest(params.tenantId ?? "", request, buildSeoRuntimeEnv(), {
    authenticatedUser: locals.authUser ? { id: locals.authUser.id } : null,
  });
