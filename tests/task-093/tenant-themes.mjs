/* global console, process, URLSearchParams */
import assert from "node:assert/strict";
import { createSeededM1Topology, httpRequest, launchM1Chromium } from "../e2e-gate/_m1-harness.mjs";

// Run after building the web Worker. Exercise the tenant route, not theme showcase fixtures.
const topology = await createSeededM1Topology({ prefix: "themes", withSecondTenant: false });
const { port, tenantA: tenant, seeded } = topology;
const origin = `http://127.0.0.1:${port}`;
const api = `/api/tenants/${tenant.handle}`;
const owner = { Cookie: tenant.cookie, Origin: origin, "Content-Type": "application/json" };
let browser;
try {
  browser = await launchM1Chromium();
  const page = await browser.newPage({ javaScriptEnabled: false });
  const site = `http://${tenant.host}:${port}`;
  for (const themeId of ["sales", "catalog", "travel", "resto", "dealer", "compro"]) {
    const library = await httpRequest(port, api + "/themes", { headers: owner });
    assert.equal(library.status, 200, "Read theme library");
    const { version } = JSON.parse(library.body);
    const activation = await httpRequest(port, api + "/themes/activate", {
      method: "POST", headers: owner, body: JSON.stringify({ themeId, expectedVersion: version, confirm: true }),
    });
    assert.equal(activation.status, 200, "Activate " + themeId);
    for (const route of ["/", seeded.articlePath, seeded.offeringPath]) {
      const raw = await httpRequest(port, route, { headers: { Host: tenant.host } });
      assert.match(raw.headers["cache-control"], /\bmax-age=0\b/, "Published HTML must revalidate");
      const response = await page.goto(site + route);
      assert.equal(response.status(), 200, themeId + route);
      assert.match(response.headers()["cache-control"], /\bmax-age=0\b/);
      assert.deepEqual(await page.locator("[data-ps-platform-theme]").evaluateAll(
        nodes => nodes.map(n => n.dataset.psPlatformTheme)), [themeId], route);
      assert.equal(await page.locator("head title").count(), 1);
      if (route !== "/") continue;
      assert.match(await page.locator("h1").first().innerText(), /Fondasi Digital/);
      for (const width of [360, 1440]) {
        await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
        assert(await page.locator("html").evaluate(el => el.scrollWidth <= el.clientWidth), themeId);
        if (process.env.THEME_SHOTS) {
          await page.screenshot({ path: `${process.env.THEME_SHOTS}/${themeId}-${width}.png` });
        }
      }
    }
  }
  const lead = await httpRequest(port, "/api/leads", {
    method: "POST",
    headers: { Host: tenant.host, "Content-Type": "application/x-www-form-urlencoded", "Sec-Fetch-Site": "same-origin" },
    body: new URLSearchParams({ name: "Uji Tema", phone: "081234567890", message: "Permintaan konsultasi setelah pergantian tema",
      privacyConsent: "on", sourcePath: "/", returnTo: "/" }).toString(),
  });
  assert.equal(lead.status, 303);
  assert.match(lead.headers.location, /leadStatus=accepted/);
  const inbox = await httpRequest(port, api + "/leads", { headers: owner });
  assert.equal(inbox.status, 200);
  assert.match(inbox.body, /Uji Tema/);
  console.log("PASS: six real theme activations, 18 published routes, lead persisted in owner's inbox");
} finally {
  await browser?.close();
  await topology.cleanup();
}
