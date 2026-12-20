import { describe, expect, it } from "vitest";
import {
  MAX_MANUAL_REDIRECTS,
  RedirectValidationError,
  computeNotFoundCutoffDay,
  formatNotFoundUtcDay,
  normalizeNotFoundMonitorPath,
  normalizeRedirectSourcePath,
  normalizeRedirectTargetPath,
  planRedirectGraphWithFlattening,
  previewRedirectCsv,
  validateRedirectRuleInput,
  type MinimalRedirectEdge,
} from "@punyasitus/core/redirects/index";

describe("TASK-062 Unit — SEO Redirects Validation, 1-Hop Flattening, CSV Preview & 404 Normalizer", () => {
  it("normalizes exact same-host paths and rejects regex, wildcard, external, query, fragment, root, and reserved paths", () => {
    expect(normalizeRedirectSourcePath("/Old-Page/")).toBe("/old-page");
    expect(normalizeRedirectSourcePath("2024/05/Artikel-Lama/")).toBe("/2024/05/artikel-lama");
    expect(normalizeRedirectTargetPath("/")).toBe("/");
    expect(normalizeRedirectTargetPath("/Blog/Artikel-Baru/")).toBe("/blog/artikel-baru");

    const invalidSources = [
      "",
      "/",
      "https://evil.example/phish",
      "//evil.example/phish",
      "example.com/old",
      "/old?utm=1",
      "/old#section",
      "/blog/*",
      "/blog/(.*)",
      "/blog/[0-9]+",
      "/blog/^old$",
      "/old/../secret",
      "/x/%2e%2e/a",
      "/%2e%2e/api/leads",
      "/%2fadmin",
      "/old%00null",
      "/api/leads",
      "/dashboard/demo",
      "/.well-known/acme-challenge/abc",
      "/robots.txt",
      "/sitemap.xml",
    ];
    for (const bad of invalidSources) {
      expect(() => normalizeRedirectSourcePath(bad), `expected source "${bad}" to fail`).toThrow(
        RedirectValidationError,
      );
    }

    const invalidTargets = [
      "",
      "https://external.example/",
      "http://external.example/x",
      "//external.example/x",
      "javascript:alert(1)",
      "data:text/html,hi",
      "/target?foo=bar",
      "/target#hash",
      "/target/*",
      "/../etc/passwd",
      "/x/%2e%2e/a",
      "/%2e%2e/dashboard",
      "/dashboard/demo",
    ];
    for (const bad of invalidTargets) {
      expect(() => normalizeRedirectTargetPath(bad), `expected target "${bad}" to fail`).toThrow(
        RedirectValidationError,
      );
    }
  });

  it("validates 301/308 status codes and rejects self-loops", () => {
    const rule = validateRedirectRuleInput({
      sourcePath: "/lama",
      targetPath: "/baru",
    });
    expect(rule.statusCode).toBe(301);

    const rule308 = validateRedirectRuleInput({
      sourcePath: "/lama-2",
      targetPath: "/",
      statusCode: 308,
    });
    expect(rule308.statusCode).toBe(308);

    expect(() =>
      validateRedirectRuleInput({ sourcePath: "/lama", targetPath: "/baru", statusCode: 302 }),
    ).toThrow(RedirectValidationError);

    expect(() =>
      validateRedirectRuleInput({ sourcePath: "/sama/", targetPath: "/SAMA" }),
    ).toThrow(RedirectValidationError);
  });

  it("rejects direct and transitive loops and flattens outgoing and incoming chains to 1 hop", () => {
    const existing: MinimalRedirectEdge[] = [
      { id: 1, sourcePath: "/a", targetPath: "/b", statusCode: 301 },
      { id: 2, sourcePath: "/b", targetPath: "/c", statusCode: 301 },
    ];

    // Direct loop B -> A rejected
    expect(() =>
      planRedirectGraphWithFlattening(
        [{ id: 1, sourcePath: "/a", targetPath: "/b", statusCode: 301 }],
        { sourcePath: "/b", targetPath: "/a" },
      ),
    ).toThrow(/loop/i);

    // Transitive loop C -> A rejected
    expect(() =>
      planRedirectGraphWithFlattening(existing, { sourcePath: "/c", targetPath: "/a" }),
    ).toThrow(/loop/i);

    // Outgoing flattening: /x -> /a where /a -> /b -> /c flattens to /x -> /c
    const outgoing = planRedirectGraphWithFlattening(existing, {
      sourcePath: "/x",
      targetPath: "/a",
    });
    expect(outgoing.resolvedTargetPath).toBe("/c");
    expect(outgoing.flattenedFromTarget).toBe("/a");

    // Incoming flattening: adding /c -> /final rewrites /b -> /c into /b -> /final
    const incoming = planRedirectGraphWithFlattening(
      [{ id: 2, sourcePath: "/b", targetPath: "/c", statusCode: 301 }],
      { sourcePath: "/c", targetPath: "/final" },
    );
    expect(incoming.resolvedTargetPath).toBe("/final");
    expect(incoming.incomingRewrites).toEqual([
      {
        id: 2,
        sourcePath: "/b",
        previousTargetPath: "/c",
        newTargetPath: "/final",
      },
    ]);
  });

  it("enforces the 500-redirect hard cap (501st fails)", () => {
    const fiveHundred: MinimalRedirectEdge[] = Array.from({ length: MAX_MANUAL_REDIRECTS }, (_, i) => ({
      id: i + 1,
      sourcePath: `/old-${i + 1}`,
      targetPath: "/target",
      statusCode: 301 as const,
    }));

    expect(() =>
      planRedirectGraphWithFlattening(fiveHundred, {
        sourcePath: "/old-501",
        targetPath: "/target",
      }),
    ).toThrow(/500/);
  });

  it("previews CSV imports with row validation, live-route rejection, loop rejection, and chain flattening", () => {
    const csv = [
      "source,target,status",
      "/wp-old-1,/tentang-kami,301",
      "/wp-old-2,/wp-old-1,308",
      "/live-page,/tentang-kami,301",
      "/bad-external,https://evil.com/x,301",
      "/bad-wild/*,/tentang-kami,301",
      "/tentang-kami,/wp-old-1,301",
    ].join("\n");

    const preview = previewRedirectCsv(csv, [], new Set(["/", "/live-page", "/tentang-kami"]));
    expect(preview.totalRows).toBe(6);
    expect(preview.validCount).toBe(2);
    expect(preview.flattenedCount).toBe(1);
    expect(preview.invalidCount).toBe(4);
    expect(preview.rows[0]?.state).toBe("valid");
    expect(preview.rows[1]?.state).toBe("flattened");
    expect(preview.rows[1]?.targetPath).toBe("/tentang-kami");
    expect(preview.rows[2]?.errorCode).toBe("LIVE_ROUTE_CONFLICT");
    expect(preview.rows[3]?.errorCode).toBe("EXTERNAL_URL_FORBIDDEN");
    expect(preview.rows[4]?.errorCode).toBe("REGEX_OR_WILDCARD_FORBIDDEN");
    expect(preview.rows[5]?.errorCode).toBe("LIVE_ROUTE_CONFLICT");
  });

  it("normalizes 404 monitor paths, strips queries/fragments, ignores static assets, and computes 30-day UTC cutoffs", () => {
    expect(normalizeNotFoundMonitorPath("/Old-Article/?fbclid=123#top")).toBe("/old-article");
    expect(normalizeNotFoundMonitorPath("/2024//05/Promo/")).toBe("/2024/05/promo");
    expect(normalizeNotFoundMonitorPath("/missing.html")).toBe("/missing.html");

    // Static assets, root, and system paths ignored
    expect(normalizeNotFoundMonitorPath("/")).toBeNull();
    expect(normalizeNotFoundMonitorPath("/assets/app.css")).toBeNull();
    expect(normalizeNotFoundMonitorPath("/bundle.js")).toBeNull();
    expect(normalizeNotFoundMonitorPath("/photo.webp")).toBeNull();
    expect(normalizeNotFoundMonitorPath("/font.woff2")).toBeNull();
    expect(normalizeNotFoundMonitorPath("/favicon.ico")).toBeNull();
    expect(normalizeNotFoundMonitorPath("/_astro/chunk.mjs")).toBeNull();
    expect(normalizeNotFoundMonitorPath("/api/leads")).toBeNull();

    const nowMs = Date.UTC(2026, 11, 21, 12, 0, 0);
    expect(formatNotFoundUtcDay(nowMs)).toBe("2026-12-21");
    expect(computeNotFoundCutoffDay(nowMs, 30)).toBe("2026-11-22");
  });
});
