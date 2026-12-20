import * as React from "react";
import {
  ArrowRightIcon,
  ExternalLinkIcon,
  SearchIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { NavItem } from "./navigation";

export interface CommandEntry {
  readonly id: string;
  readonly group: string;
  readonly label: string;
  readonly parentLabel?: string;
  readonly keywords?: string;
  readonly href?: string;
  readonly external?: boolean;
  readonly onSelect?: () => void;
}

export interface SearchTriggerProps {
  onOpen: () => void;
  placeholder?: string;
  className?: string;
}

/**
 * Topbar / sidebar search trigger button (`⌘K`) in Linear/volum-admin style.
 */
export function SearchTrigger({
  onOpen,
  placeholder = "Cari menu atau aksi...",
  className,
}: SearchTriggerProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      data-testid="command-search-trigger"
      aria-label="Cari menu dan pintasan (Ctrl+K)"
      aria-keyshortcuts="Meta+K Control+K"
      onClick={onOpen}
      className={cn(
        "relative min-h-11 w-11 justify-center rounded-lg border-0 bg-surface-subtle px-0 text-sm font-normal text-muted-foreground hover:bg-surface-hover hover:text-foreground sm:w-48 sm:justify-start sm:px-3 sm:pr-12 md:min-h-8 lg:w-60",
        className,
      )}
    >
      <SearchIcon className="size-4 shrink-0" aria-hidden="true" />
      <span className="hidden truncate sm:inline">{placeholder}</span>
      <kbd className="pointer-events-none absolute right-1.5 hidden h-5 items-center gap-0.5 rounded bg-card px-1.5 font-mono text-xs font-medium text-muted-foreground shadow-[0_1px_2px_rgba(16,24,40,0.06)] select-none sm:inline-flex">
        <span>⌘</span>K
      </kbd>
    </Button>
  );
}

export interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  navItems: readonly NavItem[];
  secondaryLinks: readonly NavItem[];
  quickActions?: readonly NavItem[];
  publicSiteHref?: string;
}

/**
 * Keyboard-first `⌘K` command palette (Linear / volum-admin style),
 * built natively on Base UI `@base-ui/react/dialog` with fuzzy search across
 * all primary, sub-tree, secondary, and quick-action routes.
 */
export function CommandMenu({
  open,
  onOpenChange,
  navItems,
  secondaryLinks,
  quickActions = [],
  publicSiteHref,
}: CommandMenuProps) {
  const [query, setQuery] = React.useState("");
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        const target = event.target as HTMLElement | null;
        if (
          !open &&
          target &&
          (target.isContentEditable ||
            target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT")
        ) {
          return;
        }
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const allEntries = React.useMemo<readonly CommandEntry[]>(() => {
    const list: CommandEntry[] = [];
    const seenHrefs = new Set<string>();

    for (const item of quickActions) {
      list.push({
        id: `act-${item.id}`,
        group: "Aksi Cepat",
        label: item.label,
        keywords: `${item.id} ${item.href} buat tambah`,
        href: item.href,
      });
    }

    if (publicSiteHref) {
      list.push({
        id: "public-site",
        group: "Aksi Cepat",
        label: "Buka situs publik di tab baru",
        keywords: `preview website ${publicSiteHref}`,
        href: publicSiteHref,
        external: true,
      });
    }

    for (const item of navItems) {
      seenHrefs.add(item.href);
      list.push({
        id: `nav-${item.id}`,
        group: item.group ?? "Navigasi Utama",
        label: item.label,
        keywords: `${item.id} ${item.href}`,
        href: item.href,
      });
      if (item.children) {
        for (const child of item.children) {
          seenHrefs.add(child.href);
          list.push({
            id: `sub-${item.id}-${child.id}`,
            group: item.group ?? "Navigasi Utama",
            label: child.label,
            parentLabel: item.label,
            keywords: `${item.label} ${child.id} ${child.href}`,
            href: child.href,
          });
        }
      }
    }

    for (const item of secondaryLinks) {
      if (seenHrefs.has(item.href)) continue;
      seenHrefs.add(item.href);
      list.push({
        id: `sec-${item.id}`,
        group: "Modul & Akun",
        label: item.label,
        keywords: `${item.id} ${item.href}`,
        href: item.href,
      });
    }

    return list;
  }, [navItems, secondaryLinks, quickActions, publicSiteHref]);

  const filtered = React.useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return allEntries;
    return allEntries.filter(
      (entry) =>
        entry.label.toLowerCase().includes(term) ||
        entry.group.toLowerCase().includes(term) ||
        (entry.parentLabel?.toLowerCase().includes(term) ?? false) ||
        (entry.keywords?.toLowerCase().includes(term) ?? false),
    );
  }, [allEntries, query]);

  React.useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const executeEntry = React.useCallback(
    (entry: CommandEntry) => {
      onOpenChange(false);
      if (entry.onSelect) {
        entry.onSelect();
        return;
      }
      if (!entry.href) return;
      if (entry.external) {
        window.open(entry.href, "_blank", "noopener,noreferrer");
      } else {
        window.location.assign(entry.href);
      }
    },
    [onOpenChange],
  );

  const grouped = React.useMemo(() => {
    const map = new Map<string, CommandEntry[]>();
    for (const entry of filtered) {
      const bucket = map.get(entry.group);
      if (bucket) {
        bucket.push(entry);
      } else {
        map.set(entry.group, [entry]);
      }
    }
    return Array.from(map.entries());
  }, [filtered]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((prev) =>
        filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length,
      );
    } else if (event.key === "Enter") {
      const active = filtered[selectedIndex];
      if (active) {
        event.preventDefault();
        executeEntry(active);
      }
    }
  };

  let flatIdx = -1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        data-testid="command-menu-dialog"
        className="max-w-lg gap-0 overflow-hidden p-0"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Pencarian Cepat &amp; Pintasan</DialogTitle>
          <DialogDescription>
            Cari halaman navigasi atau jalankan aksi cepat dengan keyboard.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ketik nama halaman atau aksi cepat..."
            aria-label="Cari menu atau aksi cepat"
            className="h-9 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground sm:inline-block">
            ESC
          </kbd>
        </div>

        <div
          role="listbox"
          aria-label="Hasil pencarian perintah"
          className="max-h-80 overflow-y-auto p-2"
        >
          {grouped.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              Tidak ada menu atau aksi yang cocok untuk &ldquo;{query}&rdquo;.
            </p>
          ) : (
            grouped.map(([groupName, entries]) => (
              <div key={groupName} className="mb-2 last:mb-0">
                <p className="px-2.5 py-1 text-xs font-medium text-muted-foreground">
                  {groupName}
                </p>
                <div className="flex flex-col gap-0.5">
                  {entries.map((entry) => {
                    flatIdx += 1;
                    const idx = flatIdx;
                    const isSelected = idx === selectedIndex;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={() => executeEntry(entry)}
                        className={cn(
                          "flex min-h-10 w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
                          isSelected
                            ? "bg-muted font-medium text-foreground"
                            : "text-foreground/85 hover:bg-muted/60",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <ArrowRightIcon
                            className={cn(
                              "size-3.5 shrink-0 transition-transform duration-150",
                              isSelected
                                ? "translate-x-0.5 text-foreground"
                                : "text-muted-foreground/70",
                            )}
                            aria-hidden="true"
                          />
                          {entry.parentLabel && (
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {entry.parentLabel} /
                            </span>
                          )}
                          <span className="truncate">{entry.label}</span>
                        </span>
                        {entry.external && (
                          <ExternalLinkIcon
                            className="size-3.5 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-muted/40 px-3.5 py-2 text-xs text-muted-foreground">
          <span>↑↓ pilih · Enter buka</span>
          <span>⌘K buka/tutup · ⌘B sidebar</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
