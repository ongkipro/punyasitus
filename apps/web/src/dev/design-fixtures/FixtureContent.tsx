import * as React from "react";
import { PlusIcon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  MetricCard,
  MetricGrid,
  PageHeader,
  SectionCard,
  StatusBadge,
  type StatusTone,
} from "@/components/admin/kit";
import {
  EmptyStatePanel,
  ErrorStatePanel,
  LoadingStatePanel,
  PermissionDeniedPanel,
  StaleConflictBanner,
} from "@/components/admin/StatePanels";
import type { FixtureState, SurfaceFixtureData } from "./data";

function mapBadgeVariantToTone(
  variant: SurfaceFixtureData["rows"][number]["statusVariant"],
): StatusTone {
  switch (variant) {
    case "success":
      return "success";
    case "warning":
      return "warning";
    case "info":
      return "info";
    case "destructive":
      return "destructive";
    default:
      return "muted";
  }
}

const DEMO_SPARKLINES: readonly (readonly number[])[] = [
  [4, 7, 5, 9, 12, 14, 18],
  [22, 31, 28, 45, 51, 58, 64],
  [8, 9, 10, 10, 11, 12, 12],
];

export interface FixtureContentProps {
  data: SurfaceFixtureData;
  state: FixtureState;
}

export function FixtureContent({ data, state }: FixtureContentProps) {
  const searchRef = React.useRef<HTMLInputElement>(null);
  const [query, setQuery] = React.useState("");
  const [activeStatus, setActiveStatus] = React.useState<string>("all");

  const statusOptions = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of data.rows) {
      counts.set(r.statusLabel, (counts.get(r.statusLabel) ?? 0) + 1);
    }
    return [
      { id: "all", label: "Semua", count: data.rows.length },
      ...Array.from(counts.entries()).map(([label, count]) => ({
        id: label,
        label,
        count,
      })),
    ];
  }, [data.rows]);

  const filteredRows = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.rows.filter((r) => {
      if (activeStatus !== "all" && r.statusLabel !== activeStatus) return false;
      if (!q) return true;
      return (
        r.primary.toLowerCase().includes(q) ||
        r.secondary.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.statusLabel.toLowerCase().includes(q)
      );
    });
  }, [data.rows, query, activeStatus]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={data.pageTitle}
        description={data.pageSubtitle}
        actions={
          <Button
            type="button"
            className="min-h-11 md:min-h-9"
            data-testid="primary-cta"
          >
            {(data.primaryActionLabel.startsWith("Tambah") ||
              data.primaryActionLabel.startsWith("Buat")) && (
              <PlusIcon className="size-4" aria-hidden="true" />
            )}
            <span>{data.primaryActionLabel}</span>
          </Button>
        }
      />

      {state === "conflict" && <StaleConflictBanner />}
      {state === "loading" && <LoadingStatePanel />}
      {state === "empty-first-run" && <EmptyStatePanel variant="first-run" />}
      {state === "empty-filtered" && <EmptyStatePanel variant="filtered" />}
      {state === "error" && <ErrorStatePanel />}
      {state === "permission-denied" && <PermissionDeniedPanel />}

      {(state === "ready" || state === "conflict") && (
        <>
          <section aria-label="Ringkasan metrik">
            <MetricGrid cols={3}>
              {data.kpis.map((kpi, idx) => (
                <MetricCard
                  key={kpi.label}
                  label={kpi.label}
                  value={kpi.value}
                  caption={kpi.note}
                  sparkline={DEMO_SPARKLINES[idx]}
                />
              ))}
            </MetricGrid>
          </section>

          <SectionCard
            title={data.tableTitle}
            description={data.tableDescription}
            flush
            action={
              <div className="relative w-full sm:w-64">
                <SearchIcon
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <label htmlFor="fixture-search" className="sr-only">
                  {data.searchPlaceholder}
                </label>
                <Input
                  ref={searchRef}
                  id="fixture-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={data.searchPlaceholder}
                  className="border-transparent bg-surface-subtle pl-9 hover:bg-surface-hover focus-visible:border-input focus-visible:bg-card"
                />
              </div>
            }
          >
            <div className="mb-3 flex flex-wrap gap-1" role="group" aria-label="Filter status">
              {statusOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={activeStatus === opt.id}
                  onClick={() => setActiveStatus(opt.id)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground aria-pressed:bg-muted aria-pressed:font-semibold aria-pressed:text-foreground md:min-h-8"
                >
                  {opt.label} <span className="text-xs tabular-nums">{opt.count}</span>
                </button>
              ))}
            </div>

            {filteredRows.length === 0 ? (
              <EmptyStatePanel
                variant="filtered"
                onReset={() => {
                  setQuery("");
                  setActiveStatus("all");
                  searchRef.current?.focus();
                }}
              />
            ) : (
              <>
                {/* Desktop borderless interactive table */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{data.columns[0]}</TableHead>
                        <TableHead>{data.columns[1]}</TableHead>
                        <TableHead>{data.columns[2]}</TableHead>
                        <TableHead className="text-right">{data.columns[3]}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredRows.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell>
                            <div className="font-medium text-foreground">{row.primary}</div>
                            <div className="text-xs text-muted-foreground">
                              {row.secondary}
                            </div>
                          </TableCell>
                          <TableCell className="text-muted-foreground">{row.category}</TableCell>
                          <TableCell>
                            <StatusBadge tone={mapBadgeVariantToTone(row.statusVariant)}>
                              {row.statusLabel}
                            </StatusBadge>
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground tabular-nums">
                            {row.meta}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile borderless soft-surface card list (zero horizontal overflow, airy spacing) */}
                <ul className="flex flex-col gap-2 md:hidden">
                  {filteredRows.map((row) => (
                    <li
                      key={row.id}
                      className="bg-surface-subtle flex flex-col gap-2 rounded-xl px-3.5 py-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="wrap-anywhere text-sm font-semibold text-foreground">
                            {row.primary}
                          </p>
                          <p className="wrap-anywhere text-xs text-muted-foreground">
                            {row.secondary}
                          </p>
                        </div>
                        <StatusBadge tone={mapBadgeVariantToTone(row.statusVariant)}>
                          {row.statusLabel}
                        </StatusBadge>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="wrap-anywhere">{row.category}</span>
                        <span className="shrink-0 tabular-nums">{row.meta}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
