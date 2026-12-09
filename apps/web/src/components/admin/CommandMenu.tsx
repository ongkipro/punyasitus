import * as React from "react";
import {
  ArrowRightIcon,
  ExternalLinkIcon,
  LaptopIcon,
  MoonIcon,
  SearchIcon,
  SunIcon,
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
import type { AdminTheme } from "./ThemeSwitch";

export interface CommandEntry {
  readonly id: string;
  readonly group: string;
  readonly label: string;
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
 * Topbar search trigger button (`⌘K`) adopted from `volum-admin` (`Search`).
 */
export function SearchTrigger({
  onOpen,
  placeholder = "Cari menu...",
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
        "relative min-h-11 w-11 justify-center px-0 text-sm font-normal text-muted-foreground sm:w-44 sm:justify-start sm:px-3 sm:pr-12 md:min-h-8 lg:w-56",
        className,
      )}
    >
      <SearchIcon className="size-4 shrink-0" aria-hidden="true" />
      <span className="hidden truncate sm:inline">{placeholder}</span>
      <kbd className="pointer-events-none absolute right-1.5 hidden h-5 items-center gap-0.5 rounded border border-border bg-muted px-1.5 font-mono text-xs font-medium text-muted-foreground select-none sm:inline-flex">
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
  onThemeChange: (next: AdminTheme) => void;
}

/**
 * Accessible keyboard-driven `⌘K` command palette adopted from `volum-admin` (`CommandMenu`)
 * built natively on Base UI `@base-ui/react/dialog` without extra dependencies.
 */
export function CommandMenu({
  open,
  onOpenChange,
  navItems,
  secondaryLinks,
  quickActions = [],
  publicSiteHref,
  onThemeChange,
}: CommandMenuProps) {
  const [query, setQuery] = React.useState("");
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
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
    for (const item of navItems) {
      list.push({
        id: `nav-${item.id}`,
        group: "Navigasi Utama",
        label: item.label,
        keywords: `${item.id} ${item.href}`,
        href: item.href,
      });
    }
    for (const item of secondaryLinks) {
      list.push({
        id: `sec-${item.id}`,
        group: "Lanjutan & Akun",
        label: item.label,
        keywords: `${item.id} ${item.href}`,
        href: item.href,
      });
    }
    for (const item of quickActions) {
      list.push({
        id: `act-${item.id}`,
        group: "Aksi Cepat",
        label: item.label,
        keywords: `${item.id} ${item.href}`,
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
    list.push(
      {
        id: "theme-light",
        group: "Tema Tampilan",
        label: "Mode Terang",
        keywords: "light theme terang",
        onSelect: () => onThemeChange("light"),
      },
      {
        id: "theme-dark",
        group: "Tema Tampilan",
        label: "Mode Gelap",
        keywords: "dark theme gelap",
        onSelect: () => onThemeChange("dark"),
      },
      {
        id: "theme-system",
        group: "Tema Tampilan",
        label: "Ikuti Sistem",
        keywords: "system auto tema",
        onSelect: () => onThemeChange("system"),
      },
    );
    return list;
  }, [navItems, secondaryLinks, quickActions, publicSiteHref, onThemeChange]);

  const filtered = React.useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return allEntries;
    return allEntries.filter(
      (entry) =>
        entry.label.toLowerCase().includes(term) ||
        entry.group.toLowerCase().includes(term) ||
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
      if (entry.href) {
        if (entry.external) {
          window.open(entry.href, "_blank", "noopener,noreferrer");
        } else {
          window.location.assign(entry.href);
        }
      }
    },
    [onOpenChange],
  );

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % filtered.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filtered[selectedIndex];
      if (target) executeEntry(target);
    }
  };

  const grouped = React.useMemo(() => {
    const map = new Map<string, Array<{ entry: CommandEntry; flatIndex: number }>>();
    filtered.forEach((entry, flatIndex) => {
      const existing = map.get(entry.group);
      if (existing) {
        existing.push({ entry, flatIndex });
      } else {
        map.set(entry.group, [{ entry, flatIndex }]);
      }
    });
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="command-menu-dialog"
        showCloseButton={false}
        className="gap-0 overflow-hidden p-0 sm:max-w-lg"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Cari menu dan pintasan</DialogTitle>
          <DialogDescription>
            Ketik nama halaman, modul, atau pengaturan tema untuk langsung berpindah.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 border-b border-border px-3">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Cari halaman, pengaturan, atau tema..."
            aria-label="Cari halaman, pengaturan, atau tema"
            data-testid="command-menu-input"
            className="h-11 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
            Esc
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2" role="listbox" aria-label="Hasil pencarian">
          {grouped.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Tidak ada menu yang cocok dengan &ldquo;{query}&rdquo;.
            </p>
          ) : (
            grouped.map(([groupName, rows]) => (
              <div key={groupName} className="mb-2 last:mb-0">
                <p className="px-2 py-1 text-xs font-medium text-muted-foreground">{groupName}</p>
                <div className="flex flex-col gap-0.5">
                  {rows.map(({ entry, flatIndex }) => {
                    const isSelected = flatIndex === selectedIndex;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-testid={`command-item-${entry.id}`}
                        onMouseEnter={() => setSelectedIndex(flatIndex)}
                        onClick={() => executeEntry(entry)}
                        className={cn(
                          "flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
                          isSelected
                            ? "bg-accent text-accent-foreground"
                            : "text-foreground hover:bg-muted",
                        )}
                      >
                        {entry.id === "theme-light" ? (
                          <SunIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        ) : entry.id === "theme-dark" ? (
                          <MoonIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        ) : entry.id === "theme-system" ? (
                          <LaptopIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        ) : entry.external ? (
                          <ExternalLinkIcon
                            className="size-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        ) : (
                          <ArrowRightIcon
                            className="size-3.5 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">{entry.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
