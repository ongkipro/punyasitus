import { MAX_MANUAL_REDIRECTS } from "@punyasitus/core/redirects/index";
import {
  createTenantRedirect,
  listFormerSlugRedirects,
  listManualRedirects,
  listPublishedInternalTargets,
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
 * Tenant Owner/Admin SEO Redirects Collection API (TASK-062, REQ-067, PLAN §15.7):
 * - `GET /api/tenants/:tenantId/redirects` — lists manual redirects, read-only former-slug 308s,
 *   published internal targets for picker, and 500-rule quota.
 * - `POST /api/tenants/:tenantId/redirects` — creates a bounded same-host 301/308 redirect
 *   with loop rejection, live-route conflict rejection, and 1-hop chain flattening.
 */
export async function handleTenantRedirectsCollectionRequest(
  tenantSelector: string,
  request: Request,
  runtimeEnv: TenantSeoRuntimeEnv,
  options: TenantSeoHandlerOptions = {},
): Promise<Response> {
  const requestId = options.requestId ?? createSeoRequestId();
  const method = request.method.toUpperCase();

  if (method !== "GET" && method !== "POST") {
    return seoErrorResponse(405, "METHOD_NOT_ALLOWED", "Metode HTTP tidak didukung.", requestId, undefined, {
      Allow: "GET, POST",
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
      const [manual, formerSlugs, targets] = await Promise.all([
        listManualRedirects(auth.ctx.tenantDb),
        listFormerSlugRedirects(auth.ctx.tenantDb),
        listPublishedInternalTargets(auth.ctx.tenantDb),
      ]);

      return seoJsonResponse(200, {
        redirects: manual,
        formerSlugs,
        targets,
        quota: {
          used: manual.length,
          max: MAX_MANUAL_REDIRECTS,
          remaining: Math.max(0, MAX_MANUAL_REDIRECTS - manual.length),
        },
        requestId,
      });
    }

    const parsed = await parseStrictSeoJsonBody(request, requestId);
    if (!parsed.ok) {
      return parsed.response;
    }

    const body = parsed.body;
    const created = await createTenantRedirect(auth.ctx.tenantDb, auth.ctx.platformDb, {
      tenantId: auth.ctx.member.tenantId,
      actorUserId: auth.ctx.member.userId,
      actorRole: auth.ctx.member.role,
      sourcePath: typeof body.sourcePath === "string" ? body.sourcePath : "",
      targetPath: typeof body.targetPath === "string" ? body.targetPath : "",
      statusCode: body.statusCode,
      targetKind: body.targetKind,
      targetResourceId: body.targetResourceId,
      nowMs: options.nowMs,
    });

    return seoJsonResponse(201, {
      redirect: created.redirect,
      flattenedFromTarget: created.flattenedFromTarget,
      incomingRewritesCount: created.incomingRewrites.length,
      cacheVersion: created.cacheVersion,
      requestId,
    });
  } catch (err) {
    return mapRedirectErrorToResponse(err, requestId);
  }
}

export const GET: APIRoute = ({ params, request, locals }) =>
  handleTenantRedirectsCollectionRequest(params.tenantId ?? "", request, buildSeoRuntimeEnv(), {
    authenticatedUser: locals.authUser ? { id: locals.authUser.id } : null,
  });

export const POST: APIRoute = ({ params, request, locals }) =>
  handleTenantRedirectsCollectionRequest(params.tenantId ?? "", request, buildSeoRuntimeEnv(), {
    authenticatedUser: locals.authUser ? { id: locals.authUser.id } : null,
  });
