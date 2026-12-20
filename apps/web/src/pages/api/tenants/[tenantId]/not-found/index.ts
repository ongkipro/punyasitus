import {
  dismissNotFoundMonitorPath,
  listNotFoundMonitorEntries,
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
} from "../redirects/_shared.ts";

/**
 * Tenant Owner/Admin Privacy-Preserving 404 Monitor API (TASK-062, REQ-067, PLAN §15.7):
 * - `GET /api/tenants/:tenantId/not-found` — aggregated 404 paths (last 30d, cap 200; zero query/IP/UA).
 * - `DELETE /api/tenants/:tenantId/not-found` — dismisses a normalized path from the monitor.
 */
export async function handleTenantNotFoundMonitorRequest(
  tenantSelector: string,
  request: Request,
  runtimeEnv: TenantSeoRuntimeEnv,
  options: TenantSeoHandlerOptions = {},
): Promise<Response> {
  const requestId = options.requestId ?? createSeoRequestId();
  const method = request.method.toUpperCase();

  if (method !== "GET" && method !== "DELETE") {
    return seoErrorResponse(405, "METHOD_NOT_ALLOWED", "Metode HTTP tidak didukung.", requestId, undefined, {
      Allow: "GET, DELETE",
    });
  }

  const auth = await authorizeTenantRedirectsRequest(
    tenantSelector,
    request,
    runtimeEnv,
    method === "GET" ? "read" : "write",
    { ...options, requestId },
  );
  if (!auth.ok) {
    return auth.response;
  }

  try {
    if (method === "GET") {
      const snapshot = await listNotFoundMonitorEntries(auth.ctx.tenantDb, options.nowMs);
      return seoJsonResponse(200, {
        ...snapshot,
        requestId,
      });
    }

    const parsed = await parseStrictSeoJsonBody(request, requestId);
    if (!parsed.ok) {
      return parsed.response;
    }
    const rawPath = typeof parsed.body.path === "string" ? parsed.body.path : "";
    const dismissed = await dismissNotFoundMonitorPath(auth.ctx.tenantDb, rawPath);
    return seoJsonResponse(200, {
      dismissed,
      requestId,
    });
  } catch (err) {
    return mapRedirectErrorToResponse(err, requestId);
  }
}

export const GET: APIRoute = ({ params, request, locals }) =>
  handleTenantNotFoundMonitorRequest(params.tenantId ?? "", request, buildSeoRuntimeEnv(), {
    authenticatedUser: locals.authUser ? { id: locals.authUser.id } : null,
  });

export const DELETE: APIRoute = ({ params, request, locals }) =>
  handleTenantNotFoundMonitorRequest(params.tenantId ?? "", request, buildSeoRuntimeEnv(), {
    authenticatedUser: locals.authUser ? { id: locals.authUser.id } : null,
  });
