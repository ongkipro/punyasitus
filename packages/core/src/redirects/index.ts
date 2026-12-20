/**
 * Runtime-neutral SEO Redirect Manager & Privacy-Preserving 404 Monitor primitives
 * (TASK-062, REQ-067, PLAN §15.7, DEC-049).
 *
 * Hard invariants:
 * - Same-host exact-path sources only: NO protocol/host, NO query string, NO fragment,
 *   NO regex/wildcard characters, NO path traversal, NO reserved platform prefixes, NO `/`.
 * - Internal targets only: `/` or normalized internal path (NEVER external/scheme-relative URLs,
 *   NEVER query/fragment, NEVER regex/wildcard).
 * - Status codes strictly `301` (default) or `308`.
 * - Max `500` manual redirects per tenant; 501st fails closed.
 * - Loops (`A -> A`, `A -> B -> A`, `A -> B -> C -> A`) are rejected.
 * - Chains (`X -> A` + `A -> B` or `A -> B` + `B -> C`) flatten deterministically to 1 hop.
 * - 404 monitor stores ONLY normalized path + UTC day + count (NEVER query, IP, or UA),
 *   ignores static-asset extensions, caps at `200` distinct paths for `30` days.
 */

export const MAX_MANUAL_REDIRECTS = 500 as const;
export const MAX_404_MONITOR_PATHS = 200 as const;
export const NOT_FOUND_RETENTION_DAYS = 30 as const;
export const MAX_REDIRECT_PATH_LENGTH = 256 as const;
export const MAX_REDIRECT_CSV_BYTES = 262_144 as const;
export const MAX_REDIRECT_CSV_ROWS = 500 as const;

export const ALLOWED_REDIRECT_STATUS_CODES = [301, 308] as const;
export type RedirectStatusCode = (typeof ALLOWED_REDIRECT_STATUS_CODES)[number];

export const REDIRECT_TARGET_KINDS = ["path", "page", "post", "offering"] as const;
export type RedirectTargetKind = (typeof REDIRECT_TARGET_KINDS)[number];

export const RESERVED_REDIRECT_PREFIXES = [
  "/api",
  "/dashboard",
  "/agency",
  "/affiliate",
  "/console",
  "/auth",
  "/account",
  "/mcp",
  "/oauth2",
  "/.well-known",
  "/_astro",
  "/sitemap.xml",
  "/sitemaps",
  "/robots.txt",
  "/blog/feed.xml",
  "/pay",
] as const;

export const IGNORED_404_ASSET_EXTENSIONS: ReadonlySet<string> = new Set([
  ".css",
  ".js",
  ".mjs",
  ".cjs",
  ".map",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".avif",
  ".svg",
  ".ico",
  ".bmp",
  ".tif",
  ".tiff",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".otf",
  ".mp4",
  ".webm",
  ".mov",
  ".m4v",
  ".mp3",
  ".wav",
  ".ogg",
  ".wasm",
  ".br",
  ".gz",
  ".webmanifest",
]);

export type RedirectValidationErrorCode =
  | "EMPTY_PATH"
  | "PATH_TOO_LONG"
  | "EXTERNAL_URL_FORBIDDEN"
  | "QUERY_OR_FRAGMENT_FORBIDDEN"
  | "REGEX_OR_WILDCARD_FORBIDDEN"
  | "INVALID_PATH_SYNTAX"
  | "ROOT_SOURCE_FORBIDDEN"
  | "RESERVED_PATH_FORBIDDEN"
  | "INVALID_STATUS_CODE"
  | "SELF_LOOP"
  | "REDIRECT_LOOP"
  | "LIVE_ROUTE_CONFLICT"
  | "DUPLICATE_SOURCE"
  | "REDIRECT_LIMIT_EXCEEDED"
  | "CSV_INVALID";

export class RedirectValidationError extends Error {
  readonly code: RedirectValidationErrorCode;
  readonly field: string;

  constructor(code: RedirectValidationErrorCode, field: string, message: string) {
    super(message);
    this.name = "RedirectValidationError";
    this.code = code;
    this.field = field;
  }
}

// Disallow regex/wildcard metacharacters and control characters.
const REGEX_WILDCARD_RE = /[*^$()[\]{}|\\+]/;

function hasControlChar(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}
const EXTERNAL_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
const HOST_PREFIX_RE = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/|$)/i;
// Percent-encoding (`%`) is intentionally forbidden to prevent %2e/%2f/%00 traversal,
// reserved-prefix bypasses, and encoded redirect loops (R3 security invariant C1).
const VALID_PATH_CHAR_RE = /^\/[a-z0-9/_~.-]*$/;

function hasReservedPrefix(normalizedPath: string): boolean {
  for (const prefix of RESERVED_REDIRECT_PREFIXES) {
    if (normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`)) {
      return true;
    }
  }
  return false;
}

function normalizeCommonInternalPath(
  raw: string,
  field: "sourcePath" | "targetPath",
  options: { readonly allowRoot: boolean },
): string {
  if (typeof raw !== "string") {
    throw new RedirectValidationError("EMPTY_PATH", field, "Path wajib berupa teks.");
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new RedirectValidationError("EMPTY_PATH", field, "Path wajib diisi.");
  }
  if (hasControlChar(trimmed)) {
    throw new RedirectValidationError(
      "INVALID_PATH_SYNTAX",
      field,
      "Path tidak boleh mengandung karakter kontrol.",
    );
  }
  if (
    trimmed.startsWith("//") ||
    EXTERNAL_SCHEME_RE.test(trimmed) ||
    HOST_PREFIX_RE.test(trimmed)
  ) {
    throw new RedirectValidationError(
      "EXTERNAL_URL_FORBIDDEN",
      field,
      "Hanya path internal pada host yang sama yang diizinkan (tanpa domain atau protokol eksternal).",
    );
  }
  if (trimmed.includes("?") || trimmed.includes("#")) {
    throw new RedirectValidationError(
      "QUERY_OR_FRAGMENT_FORBIDDEN",
      field,
      "Query string (?) dan fragment (#) tidak diizinkan pada aturan redirect.",
    );
  }
  if (trimmed.includes("%")) {
    throw new RedirectValidationError(
      "INVALID_PATH_SYNTAX",
      field,
      "Karakter percent-encoding (%) tidak diizinkan; gunakan path biasa yang sudah dinormalisasi.",
    );
  }
  if (REGEX_WILDCARD_RE.test(trimmed)) {
    throw new RedirectValidationError(
      "REGEX_OR_WILDCARD_FORBIDDEN",
      field,
      "Regex dan wildcard (*, ^, $, (), [], {}, |, +, \\) tidak diizinkan; gunakan path persis.",
    );
  }
  if (/\s/.test(trimmed)) {
    throw new RedirectValidationError(
      "INVALID_PATH_SYNTAX",
      field,
      "Path tidak boleh mengandung spasi.",
    );
  }

  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  if (withLeadingSlash.includes("//")) {
    throw new RedirectValidationError(
      "INVALID_PATH_SYNTAX",
      field,
      "Path tidak boleh mengandung garis miring ganda (//).",
    );
  }

  const lower = withLeadingSlash.toLowerCase();
  const segments = lower.split("/").filter((seg, idx) => idx > 0 && seg.length > 0);
  for (const seg of segments) {
    if (seg === "." || seg === ".." || seg.includes("..")) {
      throw new RedirectValidationError(
        "INVALID_PATH_SYNTAX",
        field,
        "Path tidak boleh mengandung segmen relatif (. atau ..).",
      );
    }
  }

  const normalized = segments.length === 0 ? "/" : `/${segments.join("/")}`;
  if (normalized.length > MAX_REDIRECT_PATH_LENGTH) {
    throw new RedirectValidationError(
      "PATH_TOO_LONG",
      field,
      `Panjang path maksimal ${MAX_REDIRECT_PATH_LENGTH} karakter.`,
    );
  }
  if (!VALID_PATH_CHAR_RE.test(normalized)) {
    throw new RedirectValidationError(
      "INVALID_PATH_SYNTAX",
      field,
      "Path hanya boleh berisi huruf, angka, garis miring, tanda hubung, garis bawah, atau titik.",
    );
  }
  if (!options.allowRoot && normalized === "/") {
    throw new RedirectValidationError(
      "ROOT_SOURCE_FORBIDDEN",
      field,
      "Path beranda (/) tidak boleh dijadikan sumber redirect.",
    );
  }
  if (hasReservedPrefix(normalized)) {
    throw new RedirectValidationError(
      "RESERVED_PATH_FORBIDDEN",
      field,
      `Path sistem (${normalized}) dicadangkan oleh platform dan tidak boleh digunakan.`,
    );
  }

  return normalized;
}

export function normalizeRedirectSourcePath(raw: string): string {
  return normalizeCommonInternalPath(raw, "sourcePath", { allowRoot: false });
}

export function normalizeRedirectTargetPath(raw: string): string {
  return normalizeCommonInternalPath(raw, "targetPath", { allowRoot: true });
}

export function normalizeRedirectStatusCode(raw: unknown): RedirectStatusCode {
  if (raw === undefined || raw === null || raw === "") {
    return 301;
  }
  const num = typeof raw === "string" && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : raw;
  if (num === 301 || num === 308) {
    return num;
  }
  throw new RedirectValidationError(
    "INVALID_STATUS_CODE",
    "statusCode",
    "Kode status redirect harus 301 atau 308.",
  );
}

export interface ValidatedRedirectInput {
  readonly sourcePath: string;
  readonly targetPath: string;
  readonly statusCode: RedirectStatusCode;
  readonly targetKind: RedirectTargetKind;
  readonly targetResourceId: number | null;
}

export function validateRedirectRuleInput(input: {
  readonly sourcePath: string;
  readonly targetPath: string;
  readonly statusCode?: unknown;
  readonly targetKind?: unknown;
  readonly targetResourceId?: unknown;
}): ValidatedRedirectInput {
  const sourcePath = normalizeRedirectSourcePath(input.sourcePath);
  const targetPath = normalizeRedirectTargetPath(input.targetPath);
  const statusCode = normalizeRedirectStatusCode(input.statusCode);

  if (sourcePath === targetPath) {
    throw new RedirectValidationError(
      "SELF_LOOP",
      "targetPath",
      "Target redirect tidak boleh sama dengan path sumber.",
    );
  }

  const rawKind = input.targetKind ?? "path";
  const targetKind: RedirectTargetKind =
    typeof rawKind === "string" && (REDIRECT_TARGET_KINDS as readonly string[]).includes(rawKind)
      ? (rawKind as RedirectTargetKind)
      : "path";

  const targetResourceId =
    typeof input.targetResourceId === "number" &&
    Number.isSafeInteger(input.targetResourceId) &&
    input.targetResourceId > 0
      ? input.targetResourceId
      : null;

  return {
    sourcePath,
    targetPath,
    statusCode,
    targetKind,
    targetResourceId,
  };
}

export interface MinimalRedirectEdge {
  readonly id?: number;
  readonly sourcePath: string;
  readonly targetPath: string;
  readonly statusCode: RedirectStatusCode;
}

export interface FlattenedRedirectUpdate {
  readonly id?: number;
  readonly sourcePath: string;
  readonly previousTargetPath: string;
  readonly newTargetPath: string;
}

export interface RedirectGraphPlan {
  readonly sourcePath: string;
  readonly resolvedTargetPath: string;
  readonly flattenedFromTarget: string | null;
  readonly incomingRewrites: readonly FlattenedRedirectUpdate[];
}

/**
 * Validates that adding or updating `candidate` (optionally replacing `excludeId`)
 * creates zero loops, stays within `MAX_MANUAL_REDIRECTS`, and computes deterministic
 * single-hop flattening for both outgoing (`A -> B -> C` => `A -> C`) and incoming
 * (`X -> A` + `A -> B` => `X -> B`) chains.
 */
export function planRedirectGraphWithFlattening(
  existingRules: readonly MinimalRedirectEdge[],
  candidate: {
    readonly sourcePath: string;
    readonly targetPath: string;
    readonly excludeId?: number;
  },
  options: { readonly maxRedirects?: number } = {},
): RedirectGraphPlan {
  const maxRedirects = options.maxRedirects ?? MAX_MANUAL_REDIRECTS;
  const activeEdges = existingRules.filter((rule) =>
    candidate.excludeId !== undefined ? rule.id !== candidate.excludeId : true,
  );

  const bySource = new Map<string, MinimalRedirectEdge>();
  for (const edge of activeEdges) {
    bySource.set(edge.sourcePath, edge);
  }

  if (bySource.has(candidate.sourcePath)) {
    throw new RedirectValidationError(
      "DUPLICATE_SOURCE",
      "sourcePath",
      `Redirect untuk path sumber "${candidate.sourcePath}" sudah ada.`,
    );
  }

  if (activeEdges.length + 1 > maxRedirects) {
    throw new RedirectValidationError(
      "REDIRECT_LIMIT_EXCEEDED",
      "sourcePath",
      `Batas maksimal ${maxRedirects} redirect manual per situs telah tercapai.`,
    );
  }

  if (candidate.sourcePath === candidate.targetPath) {
    throw new RedirectValidationError(
      "SELF_LOOP",
      "targetPath",
      "Target redirect tidak boleh sama dengan path sumber.",
    );
  }

  // Follow outgoing chain from candidate.targetPath to detect cycles and flatten to final hop
  const visited = new Set<string>([candidate.sourcePath]);
  let cursor = candidate.targetPath;
  let hops = 0;

  while (true) {
    if (visited.has(cursor)) {
      throw new RedirectValidationError(
        "REDIRECT_LOOP",
        "targetPath",
        `Aturan "${candidate.sourcePath} -> ${candidate.targetPath}" membentuk loop redirect yang dilarang.`,
      );
    }
    visited.add(cursor);
    const next = bySource.get(cursor);
    if (!next) {
      break;
    }
    cursor = next.targetPath;
    hops += 1;
    if (hops > maxRedirects + 2) {
      throw new RedirectValidationError(
        "REDIRECT_LOOP",
        "targetPath",
        "Rantai redirect terdeteksi melingkar.",
      );
    }
  }

  const resolvedTargetPath = cursor;
  const flattenedFromTarget =
    resolvedTargetPath !== candidate.targetPath ? candidate.targetPath : null;

  // Flatten any existing rule whose target currently points to candidate.sourcePath
  const incomingRewrites: FlattenedRedirectUpdate[] = [];
  for (const edge of activeEdges) {
    if (edge.targetPath === candidate.sourcePath) {
      if (edge.sourcePath === resolvedTargetPath) {
        throw new RedirectValidationError(
          "REDIRECT_LOOP",
          "targetPath",
          `Aturan "${candidate.sourcePath} -> ${candidate.targetPath}" membentuk loop dengan "${edge.sourcePath}".`,
        );
      }
      incomingRewrites.push({
        id: edge.id,
        sourcePath: edge.sourcePath,
        previousTargetPath: edge.targetPath,
        newTargetPath: resolvedTargetPath,
      });
    }
  }

  return {
    sourcePath: candidate.sourcePath,
    resolvedTargetPath,
    flattenedFromTarget,
    incomingRewrites,
  };
}

// ---------------------------------------------------------------------------
// CSV Import Parser & Validator (`source,target[,status]`)
// ---------------------------------------------------------------------------

export interface RedirectCsvPreviewRow {
  readonly rowNumber: number;
  readonly rawSource: string;
  readonly rawTarget: string;
  readonly rawStatus: string;
  readonly state: "valid" | "flattened" | "invalid";
  readonly sourcePath: string | null;
  readonly targetPath: string | null;
  readonly statusCode: RedirectStatusCode | null;
  readonly flattenedFromTarget: string | null;
  readonly errorCode: RedirectValidationErrorCode | null;
  readonly errorMessage: string | null;
}

export interface RedirectCsvPreviewResult {
  readonly totalRows: number;
  readonly validCount: number;
  readonly flattenedCount: number;
  readonly invalidCount: number;
  readonly currentManualCount: number;
  readonly maxRedirects: number;
  readonly wouldExceedCap: boolean;
  readonly rows: readonly RedirectCsvPreviewRow[];
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function previewRedirectCsv(
  csvText: string,
  existingRules: readonly MinimalRedirectEdge[],
  liveRoutes: ReadonlySet<string>,
  options: { readonly maxRedirects?: number } = {},
): RedirectCsvPreviewResult {
  const maxRedirects = options.maxRedirects ?? MAX_MANUAL_REDIRECTS;
  if (typeof csvText !== "string" || !csvText.trim()) {
    throw new RedirectValidationError("CSV_INVALID", "csvText", "Isi CSV tidak boleh kosong.");
  }
  const byteLength = new TextEncoder().encode(csvText).byteLength;
  if (byteLength > MAX_REDIRECT_CSV_BYTES) {
    throw new RedirectValidationError(
      "CSV_INVALID",
      "csvText",
      `Ukuran CSV melebihi batas ${Math.round(MAX_REDIRECT_CSV_BYTES / 1024)} KiB.`,
    );
  }

  const rawLines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));

  if (rawLines.length === 0) {
    throw new RedirectValidationError("CSV_INVALID", "csvText", "Tidak ada baris data pada CSV.");
  }

  // Detect optional header row (`source,target` or `source_path,target_path`)
  let startIndex = 0;
  const firstCols = parseCsvLine(rawLines[0]!).map((c) => c.toLowerCase());
  if (
    firstCols.length >= 2 &&
    (firstCols[0] === "source" ||
      firstCols[0] === "source_path" ||
      firstCols[0] === "sumber" ||
      firstCols[0] === "from") &&
    (firstCols[1] === "target" ||
      firstCols[1] === "target_path" ||
      firstCols[1] === "tujuan" ||
      firstCols[1] === "to")
  ) {
    startIndex = 1;
  }

  const dataLines = rawLines.slice(startIndex);
  if (dataLines.length === 0) {
    throw new RedirectValidationError("CSV_INVALID", "csvText", "CSV hanya berisi header tanpa baris data.");
  }
  if (dataLines.length > MAX_REDIRECT_CSV_ROWS) {
    throw new RedirectValidationError(
      "CSV_INVALID",
      "csvText",
      `Maksimal ${MAX_REDIRECT_CSV_ROWS} baris per impor CSV.`,
    );
  }

  // Simulate progressive graph updates so loops/duplicates/cap inside the CSV are caught accurately
  const workingEdges: MinimalRedirectEdge[] = existingRules.map((e) => ({ ...e }));
  const rows: RedirectCsvPreviewRow[] = [];
  let validCount = 0;
  let flattenedCount = 0;
  let invalidCount = 0;
  let wouldExceedCap = false;

  for (let i = 0; i < dataLines.length; i += 1) {
    const rowNumber = startIndex + i + 1;
    const cols = parseCsvLine(dataLines[i]!);
    const rawSource = cols[0] ?? "";
    const rawTarget = cols[1] ?? "";
    const rawStatus = cols[2] ?? "301";

    if (cols.length < 2 || cols.length > 3) {
      invalidCount += 1;
      rows.push({
        rowNumber,
        rawSource,
        rawTarget,
        rawStatus,
        state: "invalid",
        sourcePath: null,
        targetPath: null,
        statusCode: null,
        flattenedFromTarget: null,
        errorCode: "CSV_INVALID",
        errorMessage: "Format baris harus source,target atau source,target,status (301/308).",
      });
      continue;
    }

    try {
      const validated = validateRedirectRuleInput({
        sourcePath: rawSource,
        targetPath: rawTarget,
        statusCode: rawStatus,
      });

      if (liveRoutes.has(validated.sourcePath)) {
        throw new RedirectValidationError(
          "LIVE_ROUTE_CONFLICT",
          "sourcePath",
          `Path "${validated.sourcePath}" sedang digunakan oleh halaman/konten aktif yang diterbitkan.`,
        );
      }

      const plan = planRedirectGraphWithFlattening(
        workingEdges,
        {
          sourcePath: validated.sourcePath,
          targetPath: validated.targetPath,
        },
        { maxRedirects },
      );

      // Apply simulated flattening to workingEdges for subsequent rows
      for (const rewrite of plan.incomingRewrites) {
        const idx = workingEdges.findIndex((e) => e.sourcePath === rewrite.sourcePath);
        if (idx >= 0) {
          workingEdges[idx] = {
            ...workingEdges[idx]!,
            targetPath: rewrite.newTargetPath,
          };
        }
      }
      workingEdges.push({
        sourcePath: plan.sourcePath,
        targetPath: plan.resolvedTargetPath,
        statusCode: validated.statusCode,
      });

      const isFlattened = Boolean(plan.flattenedFromTarget) || plan.incomingRewrites.length > 0;
      if (isFlattened) {
        flattenedCount += 1;
      }
      validCount += 1;

      rows.push({
        rowNumber,
        rawSource,
        rawTarget,
        rawStatus,
        state: isFlattened ? "flattened" : "valid",
        sourcePath: plan.sourcePath,
        targetPath: plan.resolvedTargetPath,
        statusCode: validated.statusCode,
        flattenedFromTarget: plan.flattenedFromTarget,
        errorCode: null,
        errorMessage: null,
      });
    } catch (err) {
      invalidCount += 1;
      const code: RedirectValidationErrorCode =
        err instanceof RedirectValidationError ? err.code : "CSV_INVALID";
      if (code === "REDIRECT_LIMIT_EXCEEDED") {
        wouldExceedCap = true;
      }
      rows.push({
        rowNumber,
        rawSource,
        rawTarget,
        rawStatus,
        state: "invalid",
        sourcePath: null,
        targetPath: null,
        statusCode: null,
        flattenedFromTarget: null,
        errorCode: code,
        errorMessage: err instanceof Error ? err.message : "Baris CSV tidak valid.",
      });
    }
  }

  return {
    totalRows: dataLines.length,
    validCount,
    flattenedCount,
    invalidCount,
    currentManualCount: existingRules.length,
    maxRedirects,
    wouldExceedCap,
    rows,
  };
}

// ---------------------------------------------------------------------------
// Privacy-Preserving 404 Monitor Path Normalization
// ---------------------------------------------------------------------------

/**
 * Formats an epoch timestamp (ms) into UTC `YYYY-MM-DD` for daily 404 aggregation.
 */
export function formatNotFoundUtcDay(epochMs: number): string {
  const d = new Date(Math.trunc(epochMs));
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns the inclusive UTC cutoff date string (`YYYY-MM-DD`) for the 30-day retention window.
 */
export function computeNotFoundCutoffDay(
  nowMs: number,
  retentionDays: number = NOT_FOUND_RETENTION_DAYS,
): string {
  const safeDays = Math.max(1, Math.trunc(retentionDays));
  const cutoffMs = Math.trunc(nowMs) - (safeDays - 1) * 24 * 60 * 60 * 1000;
  return formatNotFoundUtcDay(cutoffMs);
}

/**
 * Normalizes a tenant public 404 request pathname for privacy-preserving aggregation:
 * - Strips any query string or fragment (defense in depth — callers pass `url.pathname`).
 * - Lowercases, collapses repeated slashes, removes trailing slash (except `/`).
 * - Returns `null` for root `/`, reserved platform/system paths, control/traversal chars,
 *   or static-asset extensions (`.css`, `.js`, `.png`, `.webp`, `.ico`, `.woff2`, etc.).
 */
export function normalizeNotFoundMonitorPath(rawPathname: string): string | null {
  if (typeof rawPathname !== "string") return null;
  // Strip any query string or fragment strictly
  const stripped = rawPathname.split(/[?#]/, 1)[0]?.trim() ?? "";
  if (!stripped || hasControlChar(stripped)) return null;

  let path = stripped.startsWith("/") ? stripped : `/${stripped}`;
  path = path.replace(/\/{2,}/g, "/").toLowerCase();

  const segments = path.split("/").filter((s) => s.length > 0);
  if (segments.length === 0) return null; // Never log root `/`

  for (const seg of segments) {
    if (seg === "." || seg === ".." || seg.includes("..")) {
      return null;
    }
  }

  const normalized = `/${segments.join("/")}`;
  if (normalized.length > MAX_REDIRECT_PATH_LENGTH) {
    return null;
  }
  if (hasReservedPrefix(normalized)) {
    return null;
  }
  if (
    normalized === "/favicon.ico" ||
    normalized === "/apple-touch-icon.png" ||
    normalized === "/wp-login.php" ||
    normalized === "/xmlrpc.php" ||
    normalized.startsWith("/.env") ||
    normalized.startsWith("/.git") ||
    normalized.includes("%") ||
    !VALID_PATH_CHAR_RE.test(normalized)
  ) {
    return null;
  }

  const lastSegment = segments[segments.length - 1] ?? "";
  const dotIdx = lastSegment.lastIndexOf(".");
  if (dotIdx > 0) {
    const ext = lastSegment.slice(dotIdx);
    if (IGNORED_404_ASSET_EXTENSIONS.has(ext)) {
      return null;
    }
  }

  return normalized;
}
