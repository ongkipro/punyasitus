import * as React from "react";
import { ArrowUpRightIcon, ShieldCheckIcon, Trash2Icon } from "lucide-react";
import type { NotFoundMonitorEntry } from "@punyasitus/db/redirects/index";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface NotFoundMonitorClientProps {
  readonly tenantId: string;
  readonly handle: string;
  readonly primaryHost: string;
  readonly initialEntries: readonly NotFoundMonitorEntry[];
  readonly retentionDays: number;
  readonly maxPaths: number;
}

function formatWibDate(epochMs: number): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Jakarta",
    }).format(new Date(epochMs));
  } catch {
    return new Date(epochMs).toISOString();
  }
}

export function NotFoundMonitorClient({
  tenantId,
  handle,
  primaryHost,
  initialEntries,
  retentionDays,
  maxPaths,
}: NotFoundMonitorClientProps) {
  const [entries, setEntries] = React.useState<readonly NotFoundMonitorEntry[]>(initialEntries);
  const [busyPath, setBusyPath] = React.useState<string | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const seoBase = `/dashboard/${encodeURIComponent(handle)}/seo`;
  const apiUrl = `/api/tenants/${encodeURIComponent(tenantId)}/not-found`;

  async function handleDismiss(path: string) {
    setBusyPath(path);
    setStatusMessage(null);
    try {
      const res = await fetch(apiUrl, {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path }),
      });
      if (res.ok) {
        setEntries((prev) => prev.filter((item) => item.path !== path));
        setStatusMessage(`Path ${path} dihapus dari daftar 404.`);
      }
    } finally {
      setBusyPath(null);
    }
  }

  return (
    <div className="space-y-6" data-testid="seo-not-found-workspace">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Monitor 404</h1>
          <p className="text-sm text-muted-foreground">
            Daftar path yang tidak ditemukan pada <code>{primaryHost}</code> selama {retentionDays}{" "}
            hari terakhir (maksimal {maxPaths} path unik).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" data-testid="not-found-count-badge">
            {entries.length} / {maxPaths} path
          </Badge>
          <Button
            variant="outline"
            size="sm"
            className="min-h-11"
            render={<a href={`${seoBase}/redirects`} />}
          >
            Manajer Redirect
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

      <Alert>
        <ShieldCheckIcon className="size-4" />
        <AlertTitle>Ramah Privasi (UU PDP)</AlertTitle>
        <AlertDescription>
          Monitor ini hanya menyimpan path ternormalisasi dan jumlah kunjungan harian. Tidak ada
          query string, alamat IP, maupun User-Agent pengunjung yang disimpan; file aset statis
          (gambar, CSS, JS) diabaikan otomatis.
        </AlertDescription>
      </Alert>

      {statusMessage && (
        <Alert role="status" aria-live="polite">
          <AlertDescription>{statusMessage}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Path 404 Terbanyak</CardTitle>
          <CardDescription>
            Klik &ldquo;Buat redirect&rdquo; untuk mengalihkan URL lama ke halaman aktif.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {entries.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground" data-testid="not-found-empty">
              Belum ada kunjungan 404 yang tercatat dalam {retentionDays} hari terakhir.
            </p>
          ) : (
            <Table data-testid="not-found-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Path</TableHead>
                  <TableHead>Total Hit</TableHead>
                  <TableHead>Hari Terlihat</TableHead>
                  <TableHead>Terakhir Dilihat</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((entry) => (
                  <TableRow key={entry.path}>
                    <TableCell className="font-mono text-xs sm:text-sm">{entry.path}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{entry.totalHits}</Badge>
                    </TableCell>
                    <TableCell>{entry.daysSeen} hari</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatWibDate(entry.lastSeenAtMs)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="default"
                          className="min-h-11"
                          render={
                            <a
                              href={`${seoBase}/redirects?source=${encodeURIComponent(entry.path)}`}
                              data-testid="create-redirect-from-404"
                            />
                          }
                        >
                          Buat redirect
                          <ArrowUpRightIcon className="ml-1 size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="min-h-11 min-w-11"
                          disabled={busyPath === entry.path}
                          onClick={() => handleDismiss(entry.path)}
                          aria-label={`Abaikan path ${entry.path}`}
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
    </div>
  );
}
