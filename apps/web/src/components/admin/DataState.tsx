import * as React from "react";
import { AlertCircleIcon, InboxIcon, SearchXIcon, ShieldAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type DataStateVariant =
  | "loading"
  | "empty"
  | "filtered-empty"
  | "error"
  | "forbidden";

export interface DataStateProps {
  variant: DataStateVariant;
  title?: string;
  description?: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  skeletonRows?: number;
  className?: string;
}

const DEFAULTS: Record<
  Exclude<DataStateVariant, "loading">,
  { title: string; description: string; actionLabel?: string }
> = {
  empty: {
    title: "Belum ada data",
    description: "Data akan tampil di sini setelah Anda membuat atau mengimpor entri pertama.",
  },
  "filtered-empty": {
    title: "Tidak ada hasil yang cocok",
    description: "Coba ubah kata kunci pencarian atau hapus filter yang sedang aktif.",
    actionLabel: "Reset filter",
  },
  error: {
    title: "Gagal memuat data",
    description: "Terjadi gangguan sementara saat mengambil data. Silakan coba lagi.",
    actionLabel: "Coba lagi",
  },
  forbidden: {
    title: "Akses dibatasi",
    description:
      "Peran akun Anda tidak memiliki izin untuk membuka sumber daya ini. Hubungi Pemilik Situs atau Admin untuk meminta akses.",
  },
};

const ICONS: Record<
  Exclude<DataStateVariant, "loading">,
  React.ComponentType<{ className?: string }>
> = {
  empty: InboxIcon,
  "filtered-empty": SearchXIcon,
  error: AlertCircleIcon,
  forbidden: ShieldAlertIcon,
};

/**
 * Unified 5-variant operational state panel adopted from `volum-admin` (`DataState`),
 * adapted to PunyaSitus Bahasa Indonesia copy and flat `base-nova` tokens.
 */
export function DataState({
  variant,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
  skeletonRows = 5,
  className,
}: DataStateProps) {
  if (variant === "loading") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        aria-label={title ?? "Memuat data"}
        data-state-panel="loading"
        className={cn("flex flex-col gap-2.5 py-4", className)}
      >
        {Array.from({ length: skeletonRows }, (_, index) => (
          <Skeleton key={index} className="h-9 w-full" />
        ))}
        <span className="sr-only">{title ?? "Memuat data"}</span>
      </div>
    );
  }

  const Icon = ICONS[variant];
  const resolvedTitle = title ?? DEFAULTS[variant].title;
  const resolvedDescription = description ?? DEFAULTS[variant].description;
  const resolvedActionLabel = actionLabel ?? DEFAULTS[variant].actionLabel;

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      data-state-panel={variant}
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-10 text-center",
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "size-7 text-muted-foreground",
          variant === "error" && "text-destructive",
          variant === "forbidden" && "text-destructive",
        )}
      />
      <p className="text-sm font-semibold text-foreground">{resolvedTitle}</p>
      <p className="max-w-md text-xs text-muted-foreground">{resolvedDescription}</p>
      {resolvedActionLabel && actionHref ? (
        <Button
          variant="outline"
          size="sm"
          className="mt-2 min-h-11 md:min-h-8"
          render={<a href={actionHref} />}
        >
          {resolvedActionLabel}
        </Button>
      ) : resolvedActionLabel && onAction ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-2 min-h-11 md:min-h-8"
          onClick={onAction}
        >
          {resolvedActionLabel}
        </Button>
      ) : null}
    </div>
  );
}
