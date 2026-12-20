import * as React from "react";
import {
  AlertCircleIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  Edit3Icon,
  FileSpreadsheetIcon,
  LockIcon,
  PlusIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import type { RedirectCsvPreviewResult } from "@punyasitus/core/redirects/index";
import type {
  FormerSlugRedirectRecord,
  PublishedInternalTargetOption,
  SeoRedirectRecord,
} from "@punyasitus/db/redirects/index";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

export interface RedirectsManagerClientProps {
  readonly tenantId: string;
  readonly handle: string;
  readonly primaryHost: string;
  readonly initialRedirects: readonly SeoRedirectRecord[];
  readonly initialFormerSlugs: readonly FormerSlugRedirectRecord[];
  readonly initialTargets: readonly PublishedInternalTargetOption[];
  readonly maxRedirects: number;
  readonly initialPrefillSource?: string;
}

interface ApiErrorBody {
  readonly error?: {
    readonly code?: string;
    readonly message?: string;
  };
}

export function RedirectsManagerClient({
  tenantId,
  handle,
  primaryHost,
  initialRedirects,
  initialFormerSlugs,
  initialTargets,
  maxRedirects,
  initialPrefillSource = "",
}: RedirectsManagerClientProps) {
  const [redirects, setRedirects] = React.useState<readonly SeoRedirectRecord[]>(initialRedirects);
  const [formerSlugs] = React.useState<readonly FormerSlugRedirectRecord[]>(initialFormerSlugs);
  const [targets] = React.useState<readonly PublishedInternalTargetOption[]>(initialTargets);

  // Create / edit form state
  const [editingId, setEditingId] = React.useState<number | null>(null);
  const [editingVersion, setEditingVersion] = React.useState<number>(1);
  const [sourcePath, setSourcePath] = React.useState<string>(initialPrefillSource);
  const [targetPath, setTargetPath] = React.useState<string>("/");
  const [statusCode, setStatusCode] = React.useState<301 | 308>(301);
  const [selectedPickerPath, setSelectedPickerPath] = React.useState<string>("/");

  // CSV import state
  const [csvText, setCsvText] = React.useState<string>("");
  const [csvPreview, setCsvPreview] = React.useState<RedirectCsvPreviewResult | null>(null);

  // Feedback state
  const [busy, setBusy] = React.useState<boolean>(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const apiBase = `/api/tenants/${encodeURIComponent(tenantId)}/redirects`;
  const seoBase = `/dashboard/${encodeURIComponent(handle)}/seo`;

  async function refreshRedirects() {
    const res = await fetch(apiBase, { credentials: "same-origin" });
    if (!res.ok) return;
    const data = (await res.json()) as { readonly redirects?: readonly SeoRedirectRecord[] };
    if (Array.isArray(data.redirects)) {
      setRedirects(data.redirects);
    }
  }

  function resetForm() {
    setEditingId(null);
    setEditingVersion(1);
    setSourcePath("");
    setTargetPath("/");
    setSelectedPickerPath("/");
    setStatusCode(301);
  }

  function startEdit(rule: SeoRedirectRecord) {
    setEditingId(rule.id);
    setEditingVersion(rule.version);
    setSourcePath(rule.sourcePath);
    setTargetPath(rule.targetPath);
    setSelectedPickerPath(
      targets.some((t) => t.path === rule.targetPath) ? rule.targetPath : "__custom__",
    );
    setStatusCode(rule.statusCode);
    setErrorMessage(null);
    setSuccessMessage(null);
  }

  async function handleSaveRule(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const matchedTarget = targets.find((t) => t.path === targetPath);
      const url = editingId !== null ? `${apiBase}/${editingId}` : apiBase;
      const method = editingId !== null ? "PATCH" : "POST";

      const payload: Record<string, unknown> = {
        sourcePath,
        targetPath,
        statusCode,
        targetKind: matchedTarget?.kind ?? "path",
        targetResourceId: matchedTarget?.resourceId ?? null,
      };
      if (editingId !== null) {
        payload.version = editingVersion;
      }

      const res = await fetch(url, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as ApiErrorBody & {
        readonly redirect?: SeoRedirectRecord;
        readonly flattenedFromTarget?: string | null;
        readonly incomingRewritesCount?: number;
      };

      if (!res.ok) {
        setErrorMessage(data.error?.message ?? "Gagal menyimpan aturan redirect.");
        return;
      }

      await refreshRedirects();
      const flattenNote = data.flattenedFromTarget
        ? ` Rantai diratakan langsung ke ${data.redirect?.targetPath ?? targetPath}.`
        : data.incomingRewritesCount && data.incomingRewritesCount > 0
          ? ` ${data.incomingRewritesCount} aturan lama otomatis diratakan ke 1 lompatan.`
          : "";
      setSuccessMessage(
        `${editingId !== null ? "Aturan redirect diperbarui" : "Aturan redirect ditambahkan"}.${flattenNote}`,
      );
      resetForm();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRule(rule: SeoRedirectRecord) {
    setBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch(`${apiBase}/${rule.id}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as ApiErrorBody;
        setErrorMessage(data.error?.message ?? "Gagal menghapus aturan redirect.");
        return;
      }
      await refreshRedirects();
      if (editingId === rule.id) {
        resetForm();
      }
      setSuccessMessage(`Aturan redirect ${rule.sourcePath} dihapus.`);
    } catch {
      setErrorMessage("Gagal menghapus aturan redirect.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePreviewCsv() {
    setBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`${apiBase}/import`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "preview", csvText }),
      });
      const data = (await res.json().catch(() => ({}))) as ApiErrorBody & {
        readonly preview?: RedirectCsvPreviewResult;
      };
      if (!res.ok || !data.preview) {
        setCsvPreview(null);
        setErrorMessage(data.error?.message ?? "Pratinjau CSV gagal.");
        return;
      }
      setCsvPreview(data.preview);
    } catch {
      setErrorMessage("Gagal memproses pratinjau CSV.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCommitCsv() {
    setBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`${apiBase}/import`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "commit", csvText }),
      });
      const data = (await res.json().catch(() => ({}))) as ApiErrorBody & {
        readonly importedCount?: number;
        readonly flattenedCount?: number;
      };
      if (!res.ok) {
        setErrorMessage(data.error?.message ?? "Impor CSV gagal.");
        return;
      }
      await refreshRedirects();
      setCsvText("");
      setCsvPreview(null);
      setSuccessMessage(
        `Berhasil mengimpor ${data.importedCount ?? 0} redirect${
          data.flattenedCount ? ` (${data.flattenedCount} diratakan ke 1 lompatan)` : ""
        }.`,
      );
    } catch {
      setErrorMessage("Gagal menyimpan impor CSV.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6" data-testid="seo-redirects-workspace">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Manajer Redirect SEO</h1>
          <p className="text-sm text-muted-foreground">
            Kelola pengalihan URL migrasi pada <code>{primaryHost}</code> (maksimal {maxRedirects}{" "}
            aturan manual, 1 lompatan, target internal).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" data-testid="redirect-quota-badge">
            {redirects.length} / {maxRedirects} aturan
          </Badge>
          <Button
            variant="outline"
            size="sm"
            className="min-h-11"
            render={<a href={`${seoBase}/not-found`} />}
          >
            Monitor 404
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="min-h-11"
            render={<a href={seoBase} />}
          >
            Visibilitas SEO
          </Button>
        </div>
      </div>

      {errorMessage && (
        <Alert variant="destructive" role="alert" data-testid="redirects-error-alert">
          <AlertCircleIcon className="size-4" />
          <AlertTitle>Validasi Redirect</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      {successMessage && (
        <Alert role="status" aria-live="polite" data-testid="redirects-success-alert">
          <CheckCircle2Icon className="size-4" />
          <AlertTitle>Berhasil</AlertTitle>
          <AlertDescription>{successMessage}</AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="manual" className="space-y-4">
        <TabsList className="flex w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="manual" className="min-h-11">
            Redirect Manual ({redirects.length})
          </TabsTrigger>
          <TabsTrigger value="csv" className="min-h-11" data-testid="tab-csv-import">
            Impor CSV
          </TabsTrigger>
          <TabsTrigger value="former-slugs" className="min-h-11" data-testid="tab-former-slugs">
            Slug Lama ({formerSlugs.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="manual" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {editingId !== null ? "Ubah Aturan Redirect" : "Tambah Redirect Baru"}
              </CardTitle>
              <CardDescription>
                Gunakan path persis pada host yang sama (misal <code>/profil-lama</code>). Regex,
                wildcard, query string, dan URL eksternal ditolak.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleSaveRule}
                className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12"
                data-testid="redirect-form"
              >
                <div className="space-y-1.5 lg:col-span-4">
                  <Label htmlFor="redirect-source-path">Path Sumber (URL Lama)</Label>
                  <Input
                    id="redirect-source-path"
                    name="sourcePath"
                    placeholder="/2024/05/artikel-lama"
                    value={sourcePath}
                    onChange={(e) => setSourcePath(e.target.value)}
                    required
                    className="min-h-11"
                  />
                </div>

                <div className="space-y-1.5 lg:col-span-3">
                  <Label htmlFor="redirect-target-picker">Pilih Halaman Tujuan</Label>
                  <select
                    id="redirect-target-picker"
                    value={selectedPickerPath}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedPickerPath(val);
                      if (val !== "__custom__") {
                        setTargetPath(val);
                      }
                    }}
                    className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {targets.map((opt) => (
                      <option key={`${opt.kind}-${opt.path}`} value={opt.path}>
                        [{opt.groupLabel}] {opt.label} ({opt.path})
                      </option>
                    ))}
                    <option value="__custom__">Path internal manual...</option>
                  </select>
                </div>

                <div className="space-y-1.5 lg:col-span-3">
                  <Label htmlFor="redirect-target-path">Path Tujuan (Internal)</Label>
                  <Input
                    id="redirect-target-path"
                    name="targetPath"
                    placeholder="/tentang-kami"
                    value={targetPath}
                    onChange={(e) => {
                      setTargetPath(e.target.value);
                      setSelectedPickerPath(
                        targets.some((t) => t.path === e.target.value)
                          ? e.target.value
                          : "__custom__",
                      );
                    }}
                    required
                    className="min-h-11"
                  />
                </div>

                <div className="space-y-1.5 lg:col-span-2">
                  <Label htmlFor="redirect-status-code">Kode HTTP</Label>
                  <select
                    id="redirect-status-code"
                    value={String(statusCode)}
                    onChange={(e) => setStatusCode(e.target.value === "308" ? 308 : 301)}
                    className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="301">301 Permanen</option>
                    <option value="308">308 Permanen</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-12">
                  <Button
                    type="submit"
                    disabled={busy}
                    className="min-h-11"
                    data-testid="redirect-submit-btn"
                  >
                    <PlusIcon className="mr-1.5 size-4" />
                    {editingId !== null ? "Simpan Perubahan" : "Simpan Redirect"}
                  </Button>
                  {editingId !== null && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetForm}
                      disabled={busy}
                      className="min-h-11"
                    >
                      Batal Ubah
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Daftar Redirect Aktif</CardTitle>
              <CardDescription>
                Dievaluasi sebelum halaman 404; rute aktif yang diterbitkan selalu menang.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {redirects.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground" data-testid="redirects-empty">
                  Belum ada redirect manual. Tambahkan aturan pertama di formulir atas atau impor
                  dari CSV.
                </p>
              ) : (
                <Table data-testid="redirects-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Path Sumber</TableHead>
                      <TableHead>Path Tujuan</TableHead>
                      <TableHead>Kode</TableHead>
                      <TableHead>Hit</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {redirects.map((rule) => (
                      <TableRow key={rule.id} data-testid={`redirect-row-${rule.id}`}>
                        <TableCell className="font-mono text-xs sm:text-sm">
                          {rule.sourcePath}
                        </TableCell>
                        <TableCell className="font-mono text-xs sm:text-sm">
                          <span className="inline-flex items-center gap-1.5">
                            <ArrowRightIcon className="size-3.5 text-muted-foreground" />
                            {rule.targetPath}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{rule.statusCode}</Badge>
                        </TableCell>
                        <TableCell>{rule.hitCount}</TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="min-h-11 min-w-11"
                              onClick={() => startEdit(rule)}
                              aria-label={`Ubah redirect ${rule.sourcePath}`}
                            >
                              <Edit3Icon className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="min-h-11 min-w-11 text-destructive"
                              onClick={() => handleDeleteRule(rule)}
                              aria-label={`Hapus redirect ${rule.sourcePath}`}
                            >
                              <Trash2Icon className="size-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="csv" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileSpreadsheetIcon className="size-4" />
                Impor CSV dengan Pratinjau
              </CardTitle>
              <CardDescription>
                Format <code>source,target</code> atau <code>source,target,status</code> (301/308).
                Setiap baris divalidasi sebelum disimpan.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="redirect-csv-input">Data CSV</Label>
                <Textarea
                  id="redirect-csv-input"
                  rows={6}
                  value={csvText}
                  onChange={(e) => {
                    setCsvText(e.target.value);
                    setCsvPreview(null);
                  }}
                  placeholder={"source,target,status\n/lama-a,/tentang-kami,301\n/lama-b,/blog,308"}
                  className="font-mono text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handlePreviewCsv}
                  disabled={busy || !csvText.trim()}
                  className="min-h-11"
                  data-testid="csv-preview-btn"
                >
                  Pratinjau CSV
                </Button>
                <Button
                  type="button"
                  onClick={handleCommitCsv}
                  disabled={
                    busy || !csvPreview || csvPreview.invalidCount > 0 || csvPreview.validCount === 0
                  }
                  className="min-h-11"
                  data-testid="csv-commit-btn"
                >
                  <UploadIcon className="mr-1.5 size-4" />
                  Simpan Impor ({csvPreview?.validCount ?? 0})
                </Button>
              </div>

              {csvPreview && (
                <div className="space-y-3" data-testid="csv-preview-results">
                  <div className="flex flex-wrap gap-2 text-xs">
                    <Badge variant="secondary">Total: {csvPreview.totalRows}</Badge>
                    <Badge variant="outline">Valid: {csvPreview.validCount}</Badge>
                    {csvPreview.flattenedCount > 0 && (
                      <Badge variant="outline">Diratakan 1-hop: {csvPreview.flattenedCount}</Badge>
                    )}
                    {csvPreview.invalidCount > 0 && (
                      <Badge variant="destructive">Error: {csvPreview.invalidCount}</Badge>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Baris</TableHead>
                          <TableHead>Sumber</TableHead>
                          <TableHead>Tujuan</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Keterangan</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {csvPreview.rows.map((row) => (
                          <TableRow key={row.rowNumber}>
                            <TableCell>{row.rowNumber}</TableCell>
                            <TableCell className="font-mono text-xs">
                              {row.sourcePath ?? row.rawSource}
                            </TableCell>
                            <TableCell className="font-mono text-xs">
                              {row.targetPath ?? row.rawTarget}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  row.state === "invalid"
                                    ? "destructive"
                                    : row.state === "flattened"
                                      ? "secondary"
                                      : "outline"
                                }
                              >
                                {row.state === "invalid"
                                  ? "Ditolak"
                                  : row.state === "flattened"
                                    ? "Diratakan"
                                    : String(row.statusCode ?? 301)}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {row.errorMessage ??
                                (row.flattenedFromTarget
                                  ? `Diratakan dari ${row.flattenedFromTarget} ke ${row.targetPath}`
                                  : "Siap diimpor")}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="former-slugs">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <LockIcon className="size-4" />
                Redirect Slug Lama Otomatis (Baca-Saja)
              </CardTitle>
              <CardDescription>
                Dikelola otomatis oleh sistem saat slug halaman, artikel, atau penawaran yang sudah
                terbit diubah (status HTTP 308).
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {formerSlugs.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Belum ada redirect slug lama otomatis.
                </p>
              ) : (
                <Table data-testid="former-slugs-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Konten</TableHead>
                      <TableHead>Slug Lama</TableHead>
                      <TableHead>Slug Aktif</TableHead>
                      <TableHead>Kode</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {formerSlugs.map((item) => (
                      <TableRow key={`${item.namespace}-${item.sourcePath}`}>
                        <TableCell className="text-sm font-medium">{item.resourceTitle}</TableCell>
                        <TableCell className="font-mono text-xs">{item.sourcePath}</TableCell>
                        <TableCell className="font-mono text-xs">{item.targetPath}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">308 Otomatis</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
