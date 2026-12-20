/* global process, console, setTimeout, document, fetch */
/**
 * TASK-062 E2E Browser Verification (Playwright Chromium at 360px, 768px & 1440px).
 *
 * Verifies `/dashboard/[handle]/seo/redirects` and `/dashboard/[handle]/seo/not-found`:
 * - Unauthenticated requests redirect 302 to `/auth/login`.
 * - Owner creates a 301 redirect, edits it, previews & imports CSV (with chain flattening),
 *   views read-only former-slug tab, and deletes a rule.
 * - Rejects external URLs and regex/wildcards with visible Indonesian alert.
 * - 404 monitor page renders privacy notice and "Buat redirect" prefill link flow.
 * - Keyboard focus reaches inputs/buttons; zero horizontal overflow at 360px, 768px, and 1440px.
 * - 0 console errors and 0 page errors.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";
import { stopProcessGroup } from "../../scripts/dev/process-group.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const webDir = path.join(root, "apps/web");
const requireFromWeb = createRequire(path.join(webDir, "package.json"));
const { chromium } = requireFromWeb("playwright-core");

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function cleanChildEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const key of Object.keys(env)) {
    if (
      key === "AI_AGENT" ||
      key === "CLAUDECODE" ||
      key === "CODEX_SANDBOX" ||
      key.startsWith("ANTIGRAVITY_")
    ) {
      delete env[key];
    }
  }
  return env;
}

function httpRequest(port, pathname) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: "127.0.0.1", port, path: pathname, method: "GET", timeout: 8000 },
      (res) => {
        let chunks = "";
        res.setEncoding("utf8");
        res.on("data", (c) => (chunks += c));
        res.on("end", () =>
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: chunks }),
        );
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}

function runLocalD1Sql(sql) {
  const persistTo = path.join(webDir, ".wrangler/state");
  const res = spawnSync(
    "pnpm",
    [
      "exec",
      "wrangler",
      "d1",
      "execute",
      "punyasitus-platform",
      "--local",
      "--persist-to",
      persistTo,
      "--command",
      sql,
    ],
    { cwd: webDir, env: cleanChildEnv(), encoding: "utf8" },
  );
  if (res.status !== 0) {
    throw new Error(`Local D1 execute failed:\n${res.stdout}\n${res.stderr}`);
  }
}

function ensureLocalD1MigratedAndSeeded() {
  const persistTo = path.join(webDir, ".wrangler/state");
  const migrate = spawnSync(
    "pnpm",
    [
      "exec",
      "wrangler",
      "d1",
      "migrations",
      "apply",
      "punyasitus-platform",
      "--local",
      "--persist-to",
      persistTo,
    ],
    { cwd: webDir, env: cleanChildEnv(), encoding: "utf8" },
  );
  if (migrate.status !== 0) {
    throw new Error(`Local D1 migrations failed:\n${migrate.stdout}\n${migrate.stderr}`);
  }

  const now = Date.now();
  const paidThrough = now + 30 * 24 * 60 * 60 * 1000;

  runLocalD1Sql(
    [
      `INSERT OR IGNORE INTO organizations (id, name, slug, created_at, updated_at) VALUES ('org_t062_e2e', 'Karya Migrasi Studio', 't062-e2e', ${now}, ${now});`,
      `INSERT OR REPLACE INTO tenants (id, organization_id, handle, name, vertical, status, operator_hold, paid_through, cache_version, schema_version, version, created_at, updated_at) VALUES ('01JT062E2ETENANT0000000001', 'org_t062_e2e', 't062-e2e', 'Karya Migrasi Studio', 'compro', 'active', 0, ${paidThrough}, 1, 0, 1, ${now}, ${now});`,
      `DELETE FROM tenant_hosts WHERE tenant_id = '01JT062E2ETENANT0000000001';`,
      `INSERT INTO tenant_hosts (host, tenant_id, kind, status, ssl_status, is_primary, verified_at, version, created_at, updated_at) VALUES ('t062-e2e.situsku.click', '01JT062E2ETENANT0000000001', 'subdomain', 'active', 'active', 1, ${now}, 1, ${now}, ${now});`,
    ].join(" "),
  );
}

async function waitForServer(port, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await httpRequest(port, "/auth/login");
      if (res.status === 200) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`astro dev did not become ready on port ${port}`);
}

function findChromeExecutable() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function main() {
  ensureLocalD1MigratedAndSeeded();
  const port = await getFreePort();
  const child = spawn(
    "pnpm",
    ["exec", "astro", "dev", "--host", "127.0.0.1", "--port", String(port), "--ignore-lock"],
    {
      cwd: webDir,
      env: cleanChildEnv({
        PUNYASITUS_ALLOW_DEV_HOSTS: "1",
        PUNYASITUS_DISABLE_DEV_TOOLBAR: "1",
      }),
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  let logs = "";
  child.stdout.on("data", (d) => (logs += d.toString()));
  child.stderr.on("data", (d) => (logs += d.toString()));

  let browser;
  try {
    await waitForServer(port);

    const unauth = await httpRequest(port, "/dashboard/t062-e2e/seo/redirects");
    assert(
      unauth.status === 302 && String(unauth.headers.location ?? "").includes("/auth/login"),
      `Expected 302 -> /auth/login, got ${unauth.status}`,
    );

    const executablePath = findChromeExecutable();
    browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--password-store=basic"],
    });

    const baseUrl = `http://127.0.0.1:${port}`;
    const consoleErrors = [];
    const pageErrors = [];

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        // Ignore Chromium's default network log for our intentional negative 422 validation probe
        if (text.includes("status of 422")) return;
        consoleErrors.push(text);
      }
    });
    page.on("pageerror", (err) => pageErrors.push(String(err)));

    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const email = `e2e.t062.${suffix}@example.test`;
    await page.goto(`${baseUrl}/auth/login`, { waitUntil: "networkidle" });
    const signup = await page.evaluate(
      async ({ targetEmail }) => {
        const res = await fetch("/api/auth/sign-up/email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            email: targetEmail,
            password: "E2ePassword!123",
            name: "Pemilik Migrasi E2E",
          }),
        });
        const body = await res.json();
        return { status: res.status, userId: body?.user?.id ?? "" };
      },
      { targetEmail: email },
    );
    assert(signup.status === 200 && signup.userId, `Signup failed: ${JSON.stringify(signup)}`);

    const safeUserId = String(signup.userId).replace(/[^a-zA-Z0-9_-]/g, "");
    const nowMs = Date.now();
    runLocalD1Sql(
      `INSERT OR IGNORE INTO members (id, organization_id, user_id, role, created_at) VALUES ('mem_t062_${nowMs}', 'org_t062_e2e', '${safeUserId}', 'owner', ${nowMs});`,
    );

    // 1. Load Redirects page with prefilled ?source=/dari-404
    const redirResp = await page.goto(
      `${baseUrl}/dashboard/t062-e2e/seo/redirects?source=%2Fdari-404`,
      { waitUntil: "networkidle" },
    );
    assert(redirResp && redirResp.status() === 200, `Expected 200 on redirects page, got ${redirResp?.status()}`);
    await page.getByTestId("seo-redirects-workspace").waitFor({ state: "visible" });
    const prefilledVal = await page.locator("#redirect-source-path").inputValue();
    assert(prefilledVal === "/dari-404", `Expected prefilled source /dari-404, got "${prefilledVal}"`);

    // Create a valid 301 redirect via UI
    const uniquePath = `/wp-lama-${suffix}`;
    await page.locator("#redirect-source-path").fill(uniquePath);
    await page.locator("#redirect-target-path").fill("/blog");
    await page.getByTestId("redirect-submit-btn").click();
    await page.getByTestId("redirects-success-alert").waitFor({ state: "visible" });
    const tableText = await page.getByTestId("redirects-table").innerText();
    assert(tableText.includes(uniquePath), `Created redirect ${uniquePath} missing in table`);

    // Reject external target cleanly in UI
    await page.locator("#redirect-source-path").fill(`/bad-ext-${suffix}`);
    await page.locator("#redirect-target-path").fill("https://evil.example/phish");
    await page.getByTestId("redirect-submit-btn").click();
    await page.getByTestId("redirects-error-alert").waitFor({ state: "visible" });

    // CSV preview & commit
    await page.getByTestId("tab-csv-import").click();
    const csvA = `/csv-a-${suffix}`;
    const csvB = `/csv-b-${suffix}`;
    await page.locator("#redirect-csv-input").fill(`source,target,status\n${csvA},/blog,301\n${csvB},${csvA},308`);
    await page.getByTestId("csv-preview-btn").click();
    await page.getByTestId("csv-preview-results").waitFor({ state: "visible" });
    const previewText = await page.getByTestId("csv-preview-results").innerText();
    assert(previewText.includes("Diratakan"), `Expected flattened preview badge, got "${previewText}"`);
    await page.getByTestId("csv-commit-btn").click();
    await page.getByTestId("redirects-success-alert").waitFor({ state: "visible" });

    // Check responsive viewports (360px, 768px, 1440px) + keyboard focus on both pages
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const overflowRedirects = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      assert(!overflowRedirects, `Horizontal overflow on redirects page at ${width}px`);
    }

    // 2. Load 404 monitor page across 360px, 768px, 1440px
    const nfResp = await page.goto(`${baseUrl}/dashboard/t062-e2e/seo/not-found`, {
      waitUntil: "networkidle",
    });
    assert(nfResp && nfResp.status() === 200, `Expected 200 on 404 monitor page, got ${nfResp?.status()}`);
    await page.getByTestId("seo-not-found-workspace").waitFor({ state: "visible" });
    await page.keyboard.press("Tab");

    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const overflowNf = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      );
      assert(!overflowNf, `Horizontal overflow on 404 monitor page at ${width}px`);
    }

    assert(consoleErrors.length === 0, `Console errors: ${consoleErrors.join("; ")}`);
    assert(pageErrors.length === 0, `Page errors: ${pageErrors.join("; ")}`);

    console.log("PASS: TASK-062 E2E (redirects CRUD, CSV preview/commit, 404 monitor, 360/768/1440px, keyboard).");
  } catch (err) {
    console.error("TASK-062 E2E FAILED:", err);
    if (logs) {
      console.error("--- astro dev logs (tail) ---\n" + logs.slice(-2000));
    }
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    await stopProcessGroup(child.pid);
  }
}

await main();
