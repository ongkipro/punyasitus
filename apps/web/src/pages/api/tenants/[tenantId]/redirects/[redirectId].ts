import { deleteTenantRedirect, updateTenantRedirect } from "@punyasitus/db/redirects/index";
import type { APIRoute } from "astro";
import { extractRequiredExpectedVersion } from "../seo/_shared.ts";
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
 * Tenant Owner/Admin Single Redirect Item API (TASK-062, REQ-067):
 * - `PATCH /api/tenants/:tenantId/redirects/:redirectId` — updates redirect rule with OCC `version`.
 * - `DELETE /api/tenants/:tenantId/redirects/:redirectId` — removes redirect rule and bumps cache version.
 */
function parsePositiveIntId(raw: string): number | null {
  if (!/^\d+$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export async function handleTenantRedirectItemRequest(
  tenantSelector: string,
  rawRedirectId: string,
  request: Request,
  runtimeEnv: TenantSeoRuntimeEnv,
  options: TenantSeoHandlerOptions = {},
): Promise<Response> {
  const requestId = options.requestId ?? createSeoRequestId();
  const method = request.method.toUpperCase();

  if (method !== "PATCH" && method !== "DELETE") {
    return seoErrorResponse(405, "METHOD_NOT_ALLOWED", "Metode HTTP tidak didukung.", requestId, undefined, {
      Allow: "PATCH, DELETE",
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

  const redirectId = parsePositiveIntId(rawRedirectId);
  if (redirectId === null) {
    return seoErrorResponse(404, "NOT_FOUND", "Aturan redirect tidak ditemukan.", requestId);
  }

  try {
    if (method === "DELETE") {
      const removed = await deleteTenantRedirect(auth.ctx.tenantDb, auth.ctx.platformDb, {
        tenantId: auth.ctx.member.tenantId,
        actorUserId: auth.ctx.member.userId,
        actorRole: auth.ctx.member.role,
        redirectId,
        nowMs: options.nowMs,
      });
      return seoJsonResponse(200, {
        deleted: removed.deleted,
        cacheVersion: removed.cacheVersion,
        requestId,
      });
    }

    const parsed = await parseStrictSeoJsonBody(request, requestId);
    if (!parsed.ok) {
      return parsed.response;
    }

    const versionCheck = extractRequiredExpectedVersion(parsed.body, requestId);
    if (!versionCheck.ok) {
      return versionCheck.response;
    }

    const body = parsed.body;
    const updated = await updateTenantRedirect(auth.ctx.tenantDb, auth.ctx.platformDb, {
      tenantId: auth.ctx.member.tenantId,
      actorUserId: auth.ctx.member.userId,
      actorRole: auth.ctx.member.role,
      redirectId,
      sourcePath: typeof body.sourcePath === "string" ? body.sourcePath : "",
      targetPath: typeof body.targetPath === "string" ? body.targetPath : "",
      statusCode: body.statusCode,
      targetKind: body.targetKind,
      targetResourceId: body.targetResourceId,
      expectedVersion: versionCheck.expectedVersion,
      nowMs: options.nowMs,
    });

    return seoJsonResponse(200, {
      redirect: updated.redirect,
      flattenedFromTarget: updated.flattenedFromTarget,
      incomingRewritesCount: updated.incomingRewrites.length,
      cacheVersion: updated.cacheVersion,
      requestId,
    });
  } catch (err) {
    return mapRedirectErrorToResponse(err, requestId);
  }
}

export const PATCH: APIRoute = ({ params, request, locals }) =>
  handleTenantRedirectItemRequest(
    params.tenantId ?? "",
    params.redirectId ?? "",
    request,
    buildSeoRuntimeEnv(),
    { authenticatedUser: locals.authUser ? { id: locals.authUser.id } : null },
  );

export const DELETE: APIRoute = ({ params, request, locals }) =>
  handleTenantRedirectItemRequest(
    params.tenantId ?? "",
    params.redirectId ?? "",
    request,
    buildSeoRuntimeEnv(),
    { authenticatedUser: locals.authUser ? { id: locals.authUser.id } : null },
  );
