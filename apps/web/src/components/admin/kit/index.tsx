import * as React from "react";
import {
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CopyIcon,
  MinusIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/*  StatusBadge — Monday-grade semantic dot + label pill (WCAG >= 4.5:1)      */
/* -------------------------------------------------------------------------- */

export type StatusTone =
  | "success"
  | "info"
  | "warning"
  | "caution"
  | "destructive"
  | "violet"
  | "muted";

const DOT_CLASS: Record<StatusTone, string> = {
  success: "bg-success",
  info: "bg-info",
  warning: "bg-warning",
  caution: "bg-caution",
  destructive: "bg-destructive",
  violet: "bg-violet",
  muted: "bg-muted-foreground",
};

const BADGE_VARIANT: Record<
  StatusTone,
  "success" | "info" | "warning" | "caution" | "destructive" | "violet" | "secondary"
> = {
  success: "success",
  info: "info",
  warning: "warning",
  caution: "caution",
  destructive: "destructive",
  violet: "violet",
  muted: "secondary",
};

export interface StatusBadgeProps {
  tone: StatusTone;
  children: React.ReactNode;
  pulse?: boolean;
  className?: string;
}

export function StatusBadge({
  tone,
  children,
  pulse = false,
  className,
}: StatusBadgeProps) {
  return (
    <Badge
      variant={BADGE_VARIANT[tone]}
      className={cn("gap-1.5 font-medium", className)}
    >
      <span
        data-status-dot=""
        aria-hidden="true"
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          DOT_CLASS[tone],
          pulse && "motion-safe:animate-pulse",
        )}
      />
      <span>{children}</span>
    </Badge>
  );
}

/* -------------------------------------------------------------------------- */
/*  PageHeader — Single page H1, optional status badge & right action bar     */
/* -------------------------------------------------------------------------- */

export interface PageHeaderProps {
  title: string;
  description?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
  className?: string;
}

export function PageHeader({
  title,
  description,
  badge,
  actions,
  backHref,
  backLabel = "Kembali",
  className,
}: PageHeaderProps) {
  return (
    <div
      data-slot="page-header"
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        {backHref && (
          <a
            href={backHref}
            data-inline-link=""
            className="inline-flex w-fit items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronRightIcon className="size-3.5 rotate-180" aria-hidden="true" />
            <span>{backLabel}</span>
          </a>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl leading-tight font-bold tracking-[-0.02em] text-foreground">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="max-w-3xl text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          {actions}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  SectionCard — Flat bordered card with crisp header & optional flush body  */
/* -------------------------------------------------------------------------- */

export interface SectionCardProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  flush?: boolean;
  id?: string;
  className?: string;
  children: React.ReactNode;
}

export function SectionCard({
  title,
  description,
  action,
  footer,
  flush = false,
  id,
  className,
  children,
}: SectionCardProps) {
  const headingId = id ? `${id}-heading` : undefined;
  return (
    <section
      id={id}
      role="region"
      aria-labelledby={headingId}
      className={cn("min-w-0 flex flex-col gap-3", className)}
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-0.5">
          <h2 id={headingId} className="text-base font-semibold tracking-[-0.01em] text-foreground">
            {title}
          </h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {action && <div className="w-full shrink-0 sm:w-auto">{action}</div>}
      </div>
      <div className={cn("min-w-0", !flush && "rounded-xl bg-surface-subtle p-4 md:p-5")}>
        {children}
      </div>
      {footer && <div className="pt-1">{footer}</div>}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  MetricGrid & MetricCard — volum-admin / Linear segmented stat strip       */
/* -------------------------------------------------------------------------- */

export interface MetricTrend {
  readonly value: number;
  readonly label?: string;
  readonly goodWhen?: "up" | "down";
}

export function TrendPill({ trend }: { trend: MetricTrend }) {
  const up = trend.value > 0;
  const flat = trend.value === 0;
  const good = flat ? null : (trend.goodWhen ?? "up") === "up" ? up : !up;
  const Icon = flat ? MinusIcon : up ? ArrowUpRightIcon : ArrowDownRightIcon;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums",
        good === true
          ? "bg-success-soft text-success"
          : good === false
            ? "bg-destructive-soft text-destructive"
            : "bg-secondary text-muted-foreground",
      )}
      aria-label={`${up ? "naik" : flat ? "tetap" : "turun"} ${Math.abs(trend.value)}%${trend.label ? ` ${trend.label}` : ""}`}
    >
      <Icon className="size-3" aria-hidden="true" />
      <span>
        {up ? "+" : ""}
        {trend.value.toLocaleString("id-ID")}%
      </span>
    </span>
  );
}

export interface MetricCardProps {
  label: string;
  value: React.ReactNode;
  caption?: React.ReactNode;
  trend?: MetricTrend | null;
  sparkline?: readonly number[];
  href?: string;
  icon?: LucideIcon;
  tone?: "default" | "warn" | "destructive" | "success";
  testId?: string;
}

function MiniSparkBars({ values }: { values: readonly number[] }) {
  const max = Math.max(...values, 1);
  return (
    <div
      aria-hidden="true"
      className="flex h-6 items-end gap-0.5"
    >
      {values.map((v, idx) => {
        const pct = Math.max(18, Math.round((v / max) * 100));
        const isLast = idx === values.length - 1;
        return (
          <span
            key={idx}
            style={{ height: `${pct}%` }}
            className={cn(
              "w-1.5 rounded-sm transition-colors duration-150",
              isLast
                ? "bg-foreground"
                : "bg-foreground/15 group-hover/metric:bg-foreground/30",
            )}
          />
        );
      })}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  caption,
  trend,
  sparkline,
  href,
  icon: Icon,
  tone = "default",
  testId,
}: MetricCardProps) {
  const valueToneClass =
    tone === "destructive"
      ? "text-destructive"
      : tone === "warn"
        ? "text-warning"
        : tone === "success"
          ? "text-success"
          : "text-foreground";

  const inner = (
    <div
      data-metric=""
      data-testid={testId}
      className={cn(
        "group/metric flex h-full flex-col justify-between rounded-xl p-4 md:p-5",
        href ? "ps-interactive-card" : "bg-surface-subtle",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
          {Icon && (
            <Icon
              className="size-4 shrink-0 text-muted-foreground transition-colors group-hover/metric:text-foreground"
              aria-hidden="true"
            />
          )}
          <span className="wrap-anywhere">{label}</span>
        </span>
        {trend ? (
          <TrendPill trend={trend} />
        ) : href ? (
          <ChevronRightIcon
            className="size-3.5 shrink-0 text-muted-foreground/50 transition-[color,transform] duration-150 group-hover/metric:translate-x-0.5 group-hover/metric:text-foreground"
            aria-hidden="true"
          />
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div
          className={cn(
            "min-w-0 wrap-anywhere text-xl leading-tight font-bold tracking-[-0.02em] tabular-nums sm:text-2xl",
            valueToneClass,
          )}
        >
          {value}
        </div>
        {sparkline && sparkline.length > 0 && <MiniSparkBars values={sparkline} />}
      </div>

      {caption && (
        <p className="mt-2 wrap-anywhere text-xs text-muted-foreground tabular-nums">
          {caption}
        </p>
      )}
    </div>
  );

  if (href) {
    return (
      <a
        href={href}
        data-metric-link=""
        className="group/metric block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {inner}
      </a>
    );
  }

  return inner;
}

export function MetricGrid({
  children,
  cols = 4,
  className,
}: {
  children: React.ReactNode;
  cols?: 2 | 3 | 4;
  className?: string;
}) {
  return (
    <div
      data-slot="metric-grid"
      className={cn(
        "grid grid-cols-2 gap-3",
        "ps-metrics",
        cols === 4
          ? "lg:grid-cols-4"
          : cols === 3
            ? "lg:grid-cols-3 [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1"
            : "sm:grid-cols-2",
        className,
      )}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  CopyButton — Linear/Vercel tactile copy button with check morph           */
/* -------------------------------------------------------------------------- */

export interface CopyButtonProps {
  value: string;
  label?: string;
  copiedLabel?: string;
  size?: "xs" | "sm" | "default";
  className?: string;
}

export function CopyButton({
  value,
  label = "Salin",
  copiedLabel = "Tersalin",
  size = "sm",
  className,
}: CopyButtonProps) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size={size}
      onClick={handleCopy}
      className={cn(
        copied && "border-success-border bg-success-soft text-success",
        className,
      )}
    >
      {copied ? (
        <CheckIcon className="size-3.5" aria-hidden="true" />
      ) : (
        <CopyIcon className="size-3.5" aria-hidden="true" />
      )}
      <span>{copied ? copiedLabel : label}</span>
    </Button>
  );
}

/* -------------------------------------------------------------------------- */
/*  ToggleRow — Wise / TokoPhi accessible setting switch row (>= 44px touch)  */
/* -------------------------------------------------------------------------- */

export interface ToggleRowProps {
  id: string;
  title: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

export function ToggleRow({
  id,
  title,
  description,
  checked,
  onCheckedChange,
  disabled = false,
  className,
}: ToggleRowProps) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-lg border border-border bg-card px-3.5 py-3 transition-colors hover:border-border-strong hover:bg-muted/30",
        disabled && "cursor-not-allowed opacity-60 hover:border-border hover:bg-card",
        className,
      )}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium text-foreground">{title}</span>
        {description && (
          <span className="text-xs text-muted-foreground">{description}</span>
        )}
      </span>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
      />
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/*  NativeSelect — Styled native <select> matching base-nova Input geometry   */
/* -------------------------------------------------------------------------- */

export interface NativeSelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  wrapperClassName?: string;
}

export function NativeSelect({
  className,
  wrapperClassName,
  children,
  ...props
}: NativeSelectProps) {
  return (
    <div className={cn("relative inline-flex w-full items-center", wrapperClassName)}>
      <select
        data-slot="select-trigger"
        className={cn(
          "h-11 w-full appearance-none rounded-md border border-input bg-card py-1.5 pr-8 pl-3 text-base text-foreground transition-colors outline-none hover:border-border-strong focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 aria-invalid:border-destructive md:h-9 md:text-sm",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 size-4 text-muted-foreground"
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  FilterChip — Linear/Talenta removable active filter pill                  */
/* -------------------------------------------------------------------------- */

export function FilterChip({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <button
      type="button"
      data-compact-chip=""
      onClick={onRemove}
      className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-secondary px-2.5 text-xs font-medium text-foreground transition-colors hover:border-border-strong hover:bg-muted"
    >
      <span>{label}</span>
      <XIcon className="size-3 text-muted-foreground" aria-hidden="true" />
    </button>
  );
}
