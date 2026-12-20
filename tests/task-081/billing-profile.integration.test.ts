import { env } from "cloudflare:workers";
import { applyPlatformMigrations } from "@punyasitus/db/connections";
import { ALL_PLATFORM_MIGRATIONS } from "@punyasitus/db/platform";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { handleTenantBillingProfileRequest } from "../../apps/web/src/pages/api/tenants/[tenantId]/billing/profile.ts";

const APP_ORIGIN = "https://app.punyasitus.com";
const NOW_MS = Date.UTC(2026, 11, 20, 10, 0, 0);

const TENANT_A = {
  id: "01JB6TENANT000000000000001",
  orgId: "org_b6_alpha",
  handle: "b6-alpha",
  ownerId: "user_b6_owner_a",
  editorId: "user_b6_editor_a",
};

const TENANT_B = {
  id: "01JB6TENANT000000000000002",
  orgId: "org_b6_beta",
  handle: "b6-beta",
  ownerId: "user_b6_owner_b",
};

function buildRuntimeEnv() {
  return {
    APP_ENV: "test",
    PLATFORM_DOMAIN: "punyasitus.com",
    SAAS_ZONE: "situsku.click",
    PLATFORM_DB: env.PLATFORM_DB,
  };
}

function makeRequest(path: string, method: "GET" | "PATCH", body?: unknown): Request {
  const headers = new Headers();
  if (method !== "GET") {
    headers.set("Origin", APP_ORIGIN);
    headers.set("Sec-Fetch-Site", "same-origin");
    headers.set("Content-Type", "application/json");
  }
  return new Request(`${APP_ORIGIN}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("B6 (DEC-049) workerd integration — Tenant Billing Profile API & Isolation", () => {
  beforeAll(async () => {
    await applyPlatformMigrations(env.PLATFORM_DB, ALL_PLATFORM_MIGRATIONS);
  });

  beforeEach(async () => {
    await env.PLATFORM_DB.batch([
      env.PLATFORM_DB.prepare("DELETE FROM tenant_billing_profiles"),
      env.PLATFORM_DB.prepare("DELETE FROM tenants"),
      env.PLATFORM_DB.prepare("DELETE FROM members"),
      env.PLATFORM_DB.prepare("DELETE FROM organizations"),
      env.PLATFORM_DB.prepare("DELETE FROM users"),
    ]);

    for (const [uid, email, name] of [
      [TENANT_A.ownerId, "b6-owner-a@example.test", "Owner A"],
      [TENANT_A.editorId, "b6-editor-a@example.test", "Editor A"],
      [TENANT_B.ownerId, "b6-owner-b@example.test", "Owner B"],
    ]) {
      await env.PLATFORM_DB.prepare(
        `INSERT INTO users (id, name, email, email_verified, two_factor_enabled, created_at, updated_at)
         VALUES (?, ?, ?, 1, 0, ?, ?)`,
      )
        .bind(uid, name, email, NOW_MS, NOW_MS)
        .run();
    }

    await env.PLATFORM_DB.batch([
      env.PLATFORM_DB.prepare(
        `INSERT INTO organizations (id, name, slug, created_at, updated_at) VALUES (?, 'Alpha Corp', ?, ?, ?)`,
      ).bind(TENANT_A.orgId, TENANT_A.handle, NOW_MS, NOW_MS),
      env.PLATFORM_DB.prepare(
        `INSERT INTO organizations (id, name, slug, created_at, updated_at) VALUES (?, 'Beta Corp', ?, ?, ?)`,
      ).bind(TENANT_B.orgId, TENANT_B.handle, NOW_MS, NOW_MS),
      env.PLATFORM_DB.prepare(
        `INSERT INTO members (id, organization_id, user_id, role, created_at) VALUES ('m_b6_oa', ?, ?, 'owner', ?)`,
      ).bind(TENANT_A.orgId, TENANT_A.ownerId, NOW_MS),
      env.PLATFORM_DB.prepare(
        `INSERT INTO members (id, organization_id, user_id, role, created_at) VALUES ('m_b6_ea', ?, ?, 'editor', ?)`,
      ).bind(TENANT_A.orgId, TENANT_A.editorId, NOW_MS),
      env.PLATFORM_DB.prepare(
        `INSERT INTO members (id, organization_id, user_id, role, created_at) VALUES ('m_b6_ob', ?, ?, 'owner', ?)`,
      ).bind(TENANT_B.orgId, TENANT_B.ownerId, NOW_MS),
      env.PLATFORM_DB.prepare(
        `INSERT INTO tenants (id, organization_id, handle, name, vertical, status, operator_hold, paid_through, cache_version, schema_version, created_at, updated_at)
         VALUES (?, ?, ?, 'Alpha Corp', 'compro', 'active', 0, ?, 1, 1, ?, ?)`,
      ).bind(TENANT_A.id, TENANT_A.orgId, TENANT_A.handle, NOW_MS + 30 * 86_400_000, NOW_MS, NOW_MS),
      env.PLATFORM_DB.prepare(
        `INSERT INTO tenants (id, organization_id, handle, name, vertical, status, operator_hold, paid_through, cache_version, schema_version, created_at, updated_at)
         VALUES (?, ?, ?, 'Beta Corp', 'compro', 'active', 0, ?, 1, 1, ?, ?)`,
      ).bind(TENANT_B.id, TENANT_B.orgId, TENANT_B.handle, NOW_MS + 30 * 86_400_000, NOW_MS, NOW_MS),
    ]);
  });

  it("enforces owner-only access, validates NPWP, persists OCC versions, and isolates tenants", async () => {
    const runtimeEnv = buildRuntimeEnv();

    // Editor denied 403
    const editorRes = await handleTenantBillingProfileRequest(
      TENANT_A.id,
      makeRequest(`/api/tenants/${TENANT_A.id}/billing/profile`, "GET"),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.editorId }, nowMs: NOW_MS },
    );
    expect(editorRes.status).toBe(403);

    // Foreign tenant denied neutral 404
    const foreignRes = await handleTenantBillingProfileRequest(
      TENANT_A.id,
      makeRequest(`/api/tenants/${TENANT_A.id}/billing/profile`, "GET"),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_B.ownerId }, nowMs: NOW_MS },
    );
    expect(foreignRes.status).toBe(404);

    // Missing version rejected with 422 (no silent last-write-wins bypass)
    const missingVersionRes = await handleTenantBillingProfileRequest(
      TENANT_A.id,
      makeRequest(`/api/tenants/${TENANT_A.id}/billing/profile`, "PATCH", {
        companyName: "PT Alpha",
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS },
    );
    expect(missingVersionRes.status).toBe(422);

    // Invalid NPWP rejected with 422
    const invalidRes = await handleTenantBillingProfileRequest(
      TENANT_A.id,
      makeRequest(`/api/tenants/${TENANT_A.id}/billing/profile`, "PATCH", {
        companyName: "PT Alpha",
        npwp: "1234",
        version: 0,
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS },
    );
    expect(invalidRes.status).toBe(422);

    // Owner saves valid company name + 15-digit NPWP
    const saveRes = await handleTenantBillingProfileRequest(
      TENANT_A.id,
      makeRequest(`/api/tenants/${TENANT_A.id}/billing/profile`, "PATCH", {
        companyName: "PT Alpha Nusantara",
        npwp: "01.234.567.8-901.000",
        billingAddress: "Jakarta Selatan",
        version: 0,
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS },
    );
    expect(saveRes.status).toBe(200);
    const saved = (await saveRes.json()) as {
      profile: { companyName: string; npwp: string; npwpFormatted: string; version: number };
    };
    expect(saved.profile.companyName).toBe("PT Alpha Nusantara");
    expect(saved.profile.npwp).toBe("012345678901000");
    expect(saved.profile.npwpFormatted).toBe("01.234.567.8-901.000");
    expect(saved.profile.version).toBe(1);

    // Stale OCC version rejected with 409
    const staleRes = await handleTenantBillingProfileRequest(
      TENANT_A.id,
      makeRequest(`/api/tenants/${TENANT_A.id}/billing/profile`, "PATCH", {
        companyName: "PT Alpha Stale",
        version: 0,
      }),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS + 1000 },
    );
    expect(staleRes.status).toBe(409);

    // Read back via GET
    const getRes = await handleTenantBillingProfileRequest(
      TENANT_A.id,
      makeRequest(`/api/tenants/${TENANT_A.id}/billing/profile`, "GET"),
      runtimeEnv,
      { authenticatedUser: { id: TENANT_A.ownerId }, nowMs: NOW_MS + 2000 },
    );
    expect(getRes.status).toBe(200);
    const fetched = (await getRes.json()) as { profile: { companyName: string; npwpFormatted: string } };
    expect(fetched.profile.companyName).toBe("PT Alpha Nusantara");
    expect(fetched.profile.npwpFormatted).toBe("01.234.567.8-901.000");
  });
});
