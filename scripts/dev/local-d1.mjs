// Local-only PLATFORM_DB helpers (PLAN section 1: `pnpm db:migrate` / `pnpm db:seed`
// target explicit local/test state only). Every wrangler call passes `--local`; this
// file never reaches a remote D1 database.
//
//   node scripts/dev/local-d1.mjs migrate [--persist-to <dir>]
//   node scripts/dev/local-d1.mjs seed    [--persist-to <dir>]   (migrates first)
import { spawnSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const webDir = path.join(root, "apps/web");
// Same state directory as `astro dev` (astro.config.mjs persistState) and `pnpm dev:wrangler`.
export const DEFAULT_PERSIST_DIR = path.join(webDir, ".wrangler/state");

// Synthetic two-tenant fixtures (zero production data). Alpha keeps the ids the
// e2e dev-server probe already relies on.
const SYNTHETIC_TENANTS = [
  { orgId: "org_probe_alpha", tenantId: "01JFX00000000000000000000A", handle: "alpha-studio", name: "Alpha Studio", vertical: "compro" },
  { orgId: "org_probe_beta", tenantId: "01JFX00000000000000000000B", handle: "beta-klinik", name: "Beta Klinik", vertical: "compro" },
];

export function cleanChildEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const key of Object.keys(env)) {
    if (key === "AI_AGENT" || key === "CLAUDECODE" || key === "CODEX_SANDBOX" || key.startsWith("ANTIGRAVITY_")) {
      delete env[key];
    }
  }
  return env;
}

function wranglerLocal(args, persistToDir, label) {
  const run = spawnSync("pnpm", ["exec", "wrangler", "d1", ...args, "punyasitus-platform", "--local", "--persist-to", persistToDir], {
    cwd: webDir,
    env: cleanChildEnv(),
    encoding: "utf8",
  });
  if (run.status !== 0) {
    throw new Error(`D1 ${label} failed for ${persistToDir}:\n${run.stdout}\n${run.stderr}`);
  }
}

export function migrateLocalPlatformDb(persistToDir = DEFAULT_PERSIST_DIR) {
  wranglerLocal(["migrations", "apply"], persistToDir, "migrate");
}

export function seedLocalPlatformDb(persistToDir = DEFAULT_PERSIST_DIR) {
  migrateLocalPlatformDb(persistToDir);
  const now = Date.now();
  const sql = SYNTHETIC_TENANTS.flatMap((t) => [
    `INSERT OR IGNORE INTO organizations (id, name, slug, created_at, updated_at) VALUES ('${t.orgId}', '${t.name}', '${t.handle}', ${now}, ${now});`,
    `INSERT OR REPLACE INTO tenants (id, organization_id, handle, name, vertical, status, operator_hold, cache_version, schema_version, version, created_at, updated_at) VALUES ('${t.tenantId}', '${t.orgId}', '${t.handle}', '${t.name}', '${t.vertical}', 'active', 0, 1, 1, 1, ${now}, ${now});`,
    `INSERT OR REPLACE INTO tenant_hosts (host, tenant_id, kind, status, ssl_status, is_primary, verified_at, version, created_at, updated_at) VALUES ('${t.handle}.situsku.click', '${t.tenantId}', 'subdomain', 'active', 'active', 1, ${now}, 1, ${now}, ${now});`,
  ]).join(" ");
  wranglerLocal(["execute", "--command", sql], persistToDir, "seed");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [mode, flag, dir] = process.argv.slice(2);
  const persistTo = flag === "--persist-to" && dir ? path.resolve(dir) : DEFAULT_PERSIST_DIR;
  if (mode === "migrate") migrateLocalPlatformDb(persistTo);
  else if (mode === "seed") seedLocalPlatformDb(persistTo);
  else {
    console.error("Usage: node scripts/dev/local-d1.mjs <migrate|seed> [--persist-to <dir>]");
    process.exit(2);
  }
  console.log(`Local PLATFORM_DB ${mode} OK (${path.relative(root, persistTo) || persistTo})`);
}
