import { z } from "zod";
import type { DomainSchemaModule, RouteContract } from "./common.ts";

const NonEmptyStringSchema = z.string().trim().min(1);
const PositiveIntSchema = z.number().int().positive();

/**
 * OpenAPI 3.1.1 schemas & route contracts for TASK-062 (REQ-067):
 * - `/api/tenants/{tenantId}/redirects`
 * - `/api/tenants/{tenantId}/redirects/{redirectId}`
 * - `/api/tenants/{tenantId}/redirects/import`
 * - `/api/tenants/{tenantId}/not-found`
 */

const RedirectStatusCodeSchema = z.union([z.literal(301), z.literal(308)]);

const RedirectRuleSchema = z.object({
  id: PositiveIntSchema,
  sourcePath: NonEmptyStringSchema,
  targetPath: NonEmptyStringSchema,
  targetKind: z.enum(["path", "page", "post", "offering"]),
  targetResourceId: PositiveIntSchema.nullable(),
  statusCode: RedirectStatusCodeSchema,
  hitCount: z.number().int().min(0),
  version: PositiveIntSchema,
  createdAtMs: z.number().int(),
  updatedAtMs: z.number().int(),
});

const FormerSlugRedirectSchema = z.object({
  namespace: NonEmptyStringSchema,
  resourceId: PositiveIntSchema,
  resourceTitle: z.string(),
  sourcePath: NonEmptyStringSchema,
  targetPath: NonEmptyStringSchema,
  statusCode: z.literal(308),
  readOnly: z.literal(true),
  createdAtMs: z.number().int(),
});

const RedirectCreateRequestSchema = z.object({
  sourcePath: NonEmptyStringSchema,
  targetPath: NonEmptyStringSchema,
  statusCode: RedirectStatusCodeSchema.optional(),
  targetKind: z.enum(["path", "page", "post", "offering"]).optional(),
  targetResourceId: PositiveIntSchema.nullable().optional(),
});

const RedirectUpdateRequestSchema = RedirectCreateRequestSchema.extend({
  version: PositiveIntSchema,
});

const RedirectListResponseSchema = z.object({
  redirects: z.array(RedirectRuleSchema),
  formerSlugs: z.array(FormerSlugRedirectSchema),
  targets: z.array(
    z.object({
      kind: z.enum(["path", "page", "post", "offering"]),
      resourceId: PositiveIntSchema.nullable(),
      label: z.string(),
      path: NonEmptyStringSchema,
      groupLabel: z.string(),
    }),
  ),
  quota: z.object({
    used: z.number().int().min(0),
    max: z.number().int().positive(),
    remaining: z.number().int().min(0),
  }),
  requestId: NonEmptyStringSchema,
});

const RedirectMutationResponseSchema = z.object({
  redirect: RedirectRuleSchema,
  flattenedFromTarget: z.string().nullable(),
  incomingRewritesCount: z.number().int().min(0),
  cacheVersion: z.number().int().min(1),
  requestId: NonEmptyStringSchema,
});

const RedirectDeleteResponseSchema = z.object({
  deleted: RedirectRuleSchema,
  cacheVersion: z.number().int().min(1),
  requestId: NonEmptyStringSchema,
});

const RedirectCsvImportRequestSchema = z.object({
  mode: z.enum(["preview", "commit"]),
  csvText: NonEmptyStringSchema,
});

const RedirectCsvImportResponseSchema = z.object({
  mode: z.enum(["preview", "commit"]),
  importedCount: z.number().int().min(0).optional(),
  flattenedCount: z.number().int().min(0).optional(),
  skippedInvalidCount: z.number().int().min(0).optional(),
  cacheVersion: z.number().int().min(1).optional(),
  preview: z.object({
    totalRows: z.number().int().min(0),
    validCount: z.number().int().min(0),
    flattenedCount: z.number().int().min(0),
    invalidCount: z.number().int().min(0),
    currentManualCount: z.number().int().min(0),
    maxRedirects: z.number().int().positive(),
    wouldExceedCap: z.boolean(),
    rows: z.array(z.record(z.string(), z.unknown())),
  }),
  requestId: NonEmptyStringSchema,
});

const NotFoundMonitorListResponseSchema = z.object({
  entries: z.array(
    z.object({
      path: NonEmptyStringSchema,
      totalHits: z.number().int().min(1),
      daysSeen: z.number().int().min(1),
      lastSeenAtMs: z.number().int(),
      hasManualRedirect: z.boolean(),
    }),
  ),
  retentionDays: z.number().int().positive(),
  maxPaths: z.number().int().positive(),
  distinctPathsCount: z.number().int().min(0),
  requestId: NonEmptyStringSchema,
});

const NotFoundDismissRequestSchema = z.object({
  path: NonEmptyStringSchema,
});

const NotFoundDismissResponseSchema = z.object({
  dismissed: z.boolean(),
  requestId: NonEmptyStringSchema,
});

const tenantIdParam = {
  name: "tenantId",
  in: "path" as const,
  required: true,
  description: "Tenant ULID or handle selector (authorized against live PLATFORM_DB membership).",
  schema: NonEmptyStringSchema,
};

const redirectIdParam = {
  name: "redirectId",
  in: "path" as const,
  required: true,
  description: "Positive integer identifier of the manual redirect rule.",
  schema: PositiveIntSchema,
};

const REDIRECT_ROUTES: readonly RouteContract[] = [
  {
    path: "/api/tenants/{tenantId}/redirects",
    method: "get",
    operationId: "listTenantSeoRedirects",
    tag: "CMS",
    summary: "List manual SEO redirects, read-only former-slug 308s, and internal target options (Owner/Admin only).",
    surface: "app",
    auth: "app_session",
    requiredRoles: ["owner", "admin"],
    parameters: [tenantIdParam],
    successStatus: 200,
    successSchemaId: "RedirectListResponse",
    errorStatuses: [401, 403, 404],
  },
  {
    path: "/api/tenants/{tenantId}/redirects",
    method: "post",
    operationId: "createTenantSeoRedirect",
    tag: "CMS",
    summary: "Create a bounded same-host 301/308 redirect rule with loop check and 1-hop flattening (Owner/Admin only).",
    surface: "app",
    auth: "app_session",
    requiredRoles: ["owner", "admin"],
    parameters: [tenantIdParam],
    requestBodySchemaId: "RedirectCreateRequest",
    successStatus: 201,
    successSchemaId: "RedirectMutationResponse",
    errorStatuses: [401, 403, 404, 409, 422],
  },
  {
    path: "/api/tenants/{tenantId}/redirects/{redirectId}",
    method: "patch",
    operationId: "updateTenantSeoRedirect",
    tag: "CMS",
    summary: "Update an existing manual SEO redirect rule with optimistic concurrency version (Owner/Admin only).",
    surface: "app",
    auth: "app_session",
    requiredRoles: ["owner", "admin"],
    parameters: [tenantIdParam, redirectIdParam],
    requestBodySchemaId: "RedirectUpdateRequest",
    successStatus: 200,
    successSchemaId: "RedirectMutationResponse",
    errorStatuses: [401, 403, 404, 409, 422],
  },
  {
    path: "/api/tenants/{tenantId}/redirects/{redirectId}",
    method: "delete",
    operationId: "deleteTenantSeoRedirect",
    tag: "CMS",
    summary: "Delete a manual SEO redirect rule and bump tenant cache revision (Owner/Admin only).",
    surface: "app",
    auth: "app_session",
    requiredRoles: ["owner", "admin"],
    parameters: [tenantIdParam, redirectIdParam],
    successStatus: 200,
    successSchemaId: "RedirectDeleteResponse",
    errorStatuses: [401, 403, 404],
  },
  {
    path: "/api/tenants/{tenantId}/redirects/import",
    method: "post",
    operationId: "importTenantSeoRedirectsCsv",
    tag: "CMS",
    summary: "Preview or commit CSV bulk migration redirects (source,target[,status]; Owner/Admin only).",
    surface: "app",
    auth: "app_session",
    requiredRoles: ["owner", "admin"],
    parameters: [tenantIdParam],
    requestBodySchemaId: "RedirectCsvImportRequest",
    successStatus: 200,
    successSchemaId: "RedirectCsvImportResponse",
    errorStatuses: [401, 403, 404, 409, 422],
  },
  {
    path: "/api/tenants/{tenantId}/not-found",
    method: "get",
    operationId: "listTenantNotFoundMonitor",
    tag: "CMS",
    summary: "List privacy-preserving aggregated 404 paths over the last 30 days (cap 200; Owner/Admin only).",
    surface: "app",
    auth: "app_session",
    requiredRoles: ["owner", "admin"],
    parameters: [tenantIdParam],
    successStatus: 200,
    successSchemaId: "NotFoundMonitorListResponse",
    errorStatuses: [401, 403, 404],
  },
  {
    path: "/api/tenants/{tenantId}/not-found",
    method: "delete",
    operationId: "dismissTenantNotFoundPath",
    tag: "CMS",
    summary: "Dismiss a normalized 404 path from the monitor list (Owner/Admin only).",
    surface: "app",
    auth: "app_session",
    requiredRoles: ["owner", "admin"],
    parameters: [tenantIdParam],
    requestBodySchemaId: "NotFoundDismissRequest",
    successStatus: 200,
    successSchemaId: "NotFoundDismissResponse",
    errorStatuses: [401, 403, 404, 422],
  },
];

export const REDIRECTS_DOMAIN_MODULE: DomainSchemaModule = {
  schemas: {
    RedirectRule: RedirectRuleSchema,
    FormerSlugRedirect: FormerSlugRedirectSchema,
    RedirectCreateRequest: RedirectCreateRequestSchema,
    RedirectUpdateRequest: RedirectUpdateRequestSchema,
    RedirectListResponse: RedirectListResponseSchema,
    RedirectMutationResponse: RedirectMutationResponseSchema,
    RedirectDeleteResponse: RedirectDeleteResponseSchema,
    RedirectCsvImportRequest: RedirectCsvImportRequestSchema,
    RedirectCsvImportResponse: RedirectCsvImportResponseSchema,
    NotFoundMonitorListResponse: NotFoundMonitorListResponseSchema,
    NotFoundDismissRequest: NotFoundDismissRequestSchema,
    NotFoundDismissResponse: NotFoundDismissResponseSchema,
  },
  routes: REDIRECT_ROUTES,
};
