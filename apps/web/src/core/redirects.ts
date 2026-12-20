import {
  findManualRedirectBySourcePath,
  incrementManualRedirectHitCountSafe,
  recordNotFoundHit,
} from "@punyasitus/db/redirects/index";
import { CACHE_VERSION_HEADER_NAME } from "./cache.ts";
import type { TenantContext } from "./tenant.ts";

/**
 * Public-runtime SEO Redirect Evaluator & Privacy-Preserving 404 Monitor Hook
 * (TASK-062, REQ-067, PLAN §15.7).
 *
 * Evaluation contract:
 * 1. Runs STRICTLY AFTER tenant host resolution, primary-host canonicalization, service gate
 *    (suspended/recovery/unknown hosts NEVER reach here), live published route matching, and
 *    automatic former-slug `308` resolution. Live routes ALWAYS win.
 * 2. Exact-path same-host manual redirect match (`seo_redirects`) returns `301` or `308`
 *    pointing to `${primaryOrigin}${targetPath}` (internal target only, never open redirect)
 *    with tenant cache-revision header and trial `noindex` header when applicable.
 * 3. If no manual redirect matches AND `request.method === "GET"`, records ONLY the normalized
 *    pathname in `seo_not_found_daily` (zero query string, IP, or User-Agent; static assets
 *    ignored; capped at 200 distinct paths for 30 days).
 */

export interface EvaluatePublicRedirectOr404Params {
  readonly request: Request;
  readonly tenant: TenantContext;
  readonly tenantDb: D1Database;
  readonly primaryOrigin: string;
  readonly pathname: string;
  readonly nowMs?: number;
}

export interface EvaluatedManualRedirect {
  readonly matched: true;
  readonly redirectId: number;
  readonly sourcePath: string;
  readonly targetPath: string;
  readonly statusCode: 301 | 308;
  readonly response: Response;
}

export interface EvaluatedNoRedirect {
  readonly matched: false;
  readonly recordedNotFound: boolean;
}

export type EvaluatePublicRedirectOr404Result = EvaluatedManualRedirect | EvaluatedNoRedirect;

export function buildManualRedirectResponse(params: {
  readonly primaryOrigin: string;
  readonly targetPath: string;
  readonly statusCode: 301 | 308;
  readonly tenant: TenantContext;
}): Response {
  const safeOrigin = params.primaryOrigin.replace(/\/+$/, "");
  const safeTarget = params.targetPath.startsWith("/")
    ? params.targetPath
    : `/${params.targetPath}`;

  const headers = new Headers({
    Location: `${safeOrigin}${safeTarget}`,
    "Cache-Control": "public, max-age=0, s-maxage=60, must-revalidate",
    "X-PunyaSitus-Surface": "tenant",
    [CACHE_VERSION_HEADER_NAME]: String(params.tenant.cacheVersion),
  });
  if (params.tenant.status === "trial") {
    headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return new Response(null, {
    status: params.statusCode,
    headers,
  });
}

export async function evaluatePublicRedirectOrRecord404(
  params: EvaluatePublicRedirectOr404Params,
): Promise<EvaluatePublicRedirectOr404Result> {
  const method = params.request.method.toUpperCase();

  // Manual redirect lookup (GET/HEAD only — never redirect POST/API; query strings are intentionally dropped per PLAN §15.7)
  if (method === "GET" || method === "HEAD") {
    try {
      const match = await findManualRedirectBySourcePath(params.tenantDb, params.pathname);
      if (match) {
        await incrementManualRedirectHitCountSafe(params.tenantDb, match.id);
        return {
          matched: true,
          redirectId: match.id,
          sourcePath: match.sourcePath,
          targetPath: match.targetPath,
          statusCode: match.statusCode,
          response: buildManualRedirectResponse({
            primaryOrigin: params.primaryOrigin,
            targetPath: match.targetPath,
            statusCode: match.statusCode,
            tenant: params.tenant,
          }),
        };
      }
    } catch {
      // Never turn a public 404 into a 500 on transient TenantStore read failure (B1).
    }
  }

  // Record privacy-preserving 404 monitor hit for GET requests only (never fail a 404 with 500)
  let recordedNotFound = false;
  if (method === "GET") {
    try {
      const rec = await recordNotFoundHit(params.tenantDb, params.pathname, params.nowMs);
      recordedNotFound = rec.recorded;
    } catch {
      recordedNotFound = false;
    }
  }

  return {
    matched: false,
    recordedNotFound,
  };
}
