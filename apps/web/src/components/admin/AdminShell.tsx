import * as React from "react";
import {
  ActivityIcon,
  ArrowLeftIcon,
  BriefcaseIcon,
  Building2Icon,
  ExternalLinkIcon,
  FileTextIcon,
  GlobeIcon,
  HomeIcon,
  ImageIcon,
  InboxIcon,
  LayersIcon,
  LayoutGridIcon,
  Link2Icon,
  MegaphoneIcon,
  MenuIcon,
  NewspaperIcon,
  PaletteIcon,
  PanelLeftIcon,
  PlugIcon,
  ReceiptTextIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { CommandMenu, SearchTrigger } from "./CommandMenu";
import { LifecycleBanner } from "./LifecycleBanner";
import {
  getMobileBottomTabs,
  getQuickActions,
  getSecondaryDrawerLinks,
  getSidebarNavItems,
  type AdminSurface,
  type AgencyClientContext,
  type LifecycleStatus,
  type NavIconId,
  type NavItem,
} from "./navigation";
import { ProfileDropdown, SidebarNavUser } from "./ProfileDropdown";
import { ThemeSwitch, useAdminTheme } from "./ThemeSwitch";

const SIDEBAR_STORAGE_KEY = "ps-admin-sidebar-collapsed";

const ICON_MAP: Record<NavIconId, React.ComponentType<{ className?: string }>> = {
  home: HomeIcon,
  inbox: InboxIcon,
  briefcase: BriefcaseIcon,
  "file-text": FileTextIcon,
  newspaper: NewspaperIcon,
  image: ImageIcon,
  palette: PaletteIcon,
  plug: PlugIcon,
  settings: SettingsIcon,
  building: Building2Icon,
  receipt: ReceiptTextIcon,
  users: UsersIcon,
  link: Link2Icon,
  wallet: WalletIcon,
  megaphone: MegaphoneIcon,
  globe: GlobeIcon,
  layers: LayersIcon,
  "shield-check": ShieldCheckIcon,
  activity: ActivityIcon,
  more: MenuIcon,
  "layout-grid": LayoutGridIcon,
};

function NavIcon({ id, className }: { id: NavIconId; className?: string }) {
  const Icon = ICON_MAP[id];
  return <Icon className={cn("size-4 shrink-0", className)} aria-hidden="true" />;
}

function lifecycleBadgeLabel(status: LifecycleStatus): {
  label: string;
  variant: "secondary" | "outline" | "destructive";
} | null {
  switch (status) {
    case "trial":
      return { label: "Uji Coba", variant: "secondary" };
    case "grace":
      return { label: "Masa Tenggang", variant: "outline" };
    case "locked":
      return { label: "Terkunci", variant: "destructive" };
    case "suspended":
      return { label: "Ditangguhkan", variant: "destructive" };
    case "active":
    default:
      return null;
  }
}

export interface AdminShellProps {
  surface: AdminSurface;
  workspaceName: string;
  workspaceSubtitle?: string;
  activeNavId?: string;
  basePath?: string;
  offeringLabel?: string;
  unreadLeadsCount?: number;
  lifecycleStatus?: LifecycleStatus;
  lifecycleDaysRemaining?: number;
  lifecycleReason?: string;
  agencyClientContext?: AgencyClientContext;
  publicSiteHref?: string;
  userDisplayName?: string;
  userEmail?: string;
  userRoleLabel?: string;
  children?: React.ReactNode;
}

export function AdminShell({
  surface,
  workspaceName,
  workspaceSubtitle,
  activeNavId = "home",
  basePath = "",
  offeringLabel = "Layanan",
  unreadLeadsCount = 0,
  lifecycleStatus = "active",
  lifecycleDaysRemaining = 7,
  lifecycleReason,
  agencyClientContext,
  publicSiteHref,
  userDisplayName = "Pengguna",
  userEmail,
  userRoleLabel,
  children,
}: AdminShellProps) {
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [headerScrolled, setHeaderScrolled] = React.useState(false);
  const { theme, setTheme } = useAdminTheme();

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "1") setSidebarCollapsed(true);
    } catch {
      // Ignore storage restriction
    }
  }, []);

  const toggleSidebar = React.useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage restriction
      }
      return next;
    });
  }, []);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleSidebar]);

  React.useEffect(() => {
    const onScroll = () => {
      setHeaderScrolled((document.body.scrollTop || document.documentElement.scrollTop) > 10);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navItems = React.useMemo(
    () =>
      getSidebarNavItems(surface, {
        basePath,
        offeringLabel,
        unreadLeadsCount,
      }),
    [surface, basePath, offeringLabel, unreadLeadsCount],
  );

  const groupedNavItems = React.useMemo(() => {
    const groups: Array<{ title: string; items: NavItem[] }> = [];
    for (const item of navItems) {
      const groupTitle = item.group ?? "Menu";
      const existing = groups.find((g) => g.title === groupTitle);
      if (existing) {
        existing.items.push(item);
      } else {
        groups.push({ title: groupTitle, items: [item] });
      }
    }
    return groups;
  }, [navItems]);

  const mobileTabs = React.useMemo(
    () =>
      getMobileBottomTabs(surface, {
        basePath,
        unreadLeadsCount,
      }),
    [surface, basePath, unreadLeadsCount],
  );

  const secondaryLinks = React.useMemo(
    () => getSecondaryDrawerLinks(surface, basePath),
    [surface, basePath],
  );

  const quickActions = React.useMemo(
    () => getQuickActions(surface, basePath),
    [surface, basePath],
  );

  const isConsole = surface === "console";
  const resolvedRoleLabel =
    userRoleLabel ??
    (surface === "console"
      ? "Operator Platform"
      : surface === "agency"
        ? "Admin Agensi"
        : surface === "affiliate"
          ? "Mitra Afiliasi"
          : "Pemilik Situs");

  const statusBadge = surface === "dashboard" ? lifecycleBadgeLabel(lifecycleStatus) : null;

  return (
    <TooltipProvider delay={200}>
      <div
        data-admin-surface={surface}
        data-sidebar-state={sidebarCollapsed ? "collapsed" : "expanded"}
        className="min-h-dvh bg-background text-foreground"
      >
        <a
          href="#konten-utama"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
        >
          Lewati ke konten utama
        </a>

        <div className="flex min-h-dvh w-full">
          {/* Desktop collapsible sidebar (256px <-> 48px icon-rail) + Tablet icon-rail (48px) */}
          <aside
            data-slot="sidebar-container"
            data-collapsed={sidebarCollapsed ? "true" : "false"}
            aria-label="Navigasi utama"
            className={cn(
              "relative hidden shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-150 ease-out md:sticky md:top-0 md:flex md:h-dvh",
              sidebarCollapsed ? "md:w-12" : "md:w-12 lg:w-64",
            )}
          >
            <div
              className={cn(
                "flex h-16 items-center border-b border-sidebar-border px-2",
                sidebarCollapsed ? "justify-center" : "justify-center lg:justify-between lg:px-4",
              )}
            >
              <a
                href={basePath || "/"}
                className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-xs font-semibold text-sidebar-primary-foreground"
                >
                  {isConsole ? "OP" : "PS"}
                </span>
                {!sidebarCollapsed && (
                  <div className="hidden min-w-0 lg:block">
                    <p className="truncate text-sm font-semibold leading-tight text-sidebar-foreground">
                      {isConsole ? "PunyaSitus Ops" : workspaceName}
                    </p>
                    {workspaceSubtitle && (
                      <p className="truncate text-xs leading-tight text-muted-foreground">
                        {workspaceSubtitle}
                      </p>
                    )}
                  </div>
                )}
              </a>
            </div>

            <nav
              className={cn("flex-1 overflow-y-auto py-3", sidebarCollapsed ? "px-1.5" : "px-1.5 lg:px-3")}
              aria-label="Menu navigasi"
            >
              <div className="flex flex-col gap-4">
                {groupedNavItems.map((group) => (
                  <div key={group.title} className="flex flex-col gap-1">
                    {!sidebarCollapsed && (
                      <p className="hidden px-2.5 pb-0.5 text-xs font-medium text-muted-foreground lg:block">
                        {group.title}
                      </p>
                    )}
                    <ul className="flex flex-col gap-0.5">
                      {group.items.map((item) => {
                        const isActive = item.id === activeNavId;
                        const linkNode = (
                          <a
                            href={item.href}
                            aria-current={isActive ? "page" : undefined}
                            title={item.label}
                            aria-label={item.label}
                            className={cn(
                              "relative flex h-8 items-center rounded-md text-sm font-medium transition-colors",
                              sidebarCollapsed
                                ? "justify-center px-0"
                                : "justify-center px-0 lg:justify-between lg:px-2.5",
                              isActive
                                ? "bg-sidebar-accent text-sidebar-primary"
                                : "text-sidebar-foreground hover:bg-muted",
                            )}
                          >
                            {isActive && (
                              <span
                                aria-hidden="true"
                                className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-sm bg-sidebar-primary"
                              />
                            )}
                            <span className="flex min-w-0 items-center gap-2.5">
                              <NavIcon
                                id={item.icon}
                                className={
                                  isActive ? "text-sidebar-primary" : "text-muted-foreground"
                                }
                              />
                              {!sidebarCollapsed && (
                                <span className="hidden truncate lg:inline">{item.label}</span>
                              )}
                            </span>
                            {!sidebarCollapsed &&
                              typeof item.badgeCount === "number" &&
                              item.badgeCount > 0 && (
                                <span className="hidden rounded-md bg-primary px-1.5 py-0.5 text-xs font-medium text-primary-foreground tabular-nums lg:inline-flex">
                                  {item.badgeCount}
                                </span>
                              )}
                          </a>
                        );

                        return (
                          <li key={item.id}>
                            {sidebarCollapsed ? (
                              <Tooltip>
                                <TooltipTrigger render={linkNode} />
                                <TooltipContent side="right" sideOffset={8}>
                                  {item.label}
                                </TooltipContent>
                              </Tooltip>
                            ) : (
                              linkNode
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </nav>

            <div className="border-t border-sidebar-border p-2">
              <SidebarNavUser
                userDisplayName={userDisplayName}
                userEmail={userEmail}
                userRoleLabel={resolvedRoleLabel}
                collapsed={sidebarCollapsed}
              />
            </div>

            {/* Subtle interactive collapse rail along the right border (volum-admin SidebarRail pattern) */}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
              title={sidebarCollapsed ? "Perluas sidebar (Ctrl+B)" : "Ciutkan sidebar (Ctrl+B)"}
              className="absolute inset-y-0 -right-1 hidden w-2 cursor-ew-resize bg-transparent transition-colors hover:bg-border/60 lg:block"
            />
          </aside>

          {/* Right column: volum-default sticky header + optional agency context + main canvas */}
          <div className="flex min-w-0 flex-1 flex-col">
            <header
              data-slot="admin-topbar"
              className={cn(
                "sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-card/95 px-4 transition-shadow md:h-16 md:gap-3 md:px-6",
                headerScrolled && "shadow-xs",
              )}
            >
              <div className="flex min-w-0 items-center gap-2 md:gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  data-testid="sidebar-toggle-trigger"
                  onClick={toggleSidebar}
                  aria-label={sidebarCollapsed ? "Tampilkan sidebar penuh" : "Ciutkan sidebar"}
                  aria-expanded={!sidebarCollapsed}
                  aria-keyshortcuts="Meta+B Control+B"
                  className="hidden lg:inline-flex"
                >
                  <PanelLeftIcon className="size-4" aria-hidden="true" />
                </Button>
                <Separator orientation="vertical" className="hidden h-5 lg:block" />

                <div className="flex min-w-0 items-center gap-2">
                  {isConsole ? (
                    <>
                      <Badge variant="outline" data-testid="console-identity-badge">
                        Console Operasional Platform
                      </Badge>
                      <span className="hidden truncate text-xs text-muted-foreground xl:inline">
                        Akses istimewa — bukan penyamaran akun tenant
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="truncate text-sm font-semibold text-foreground md:text-base">
                        {workspaceName}
                      </span>
                      {statusBadge && (
                        <Badge variant={statusBadge.variant} className="hidden sm:inline-flex">
                          {statusBadge.label}
                        </Badge>
                      )}
                      {surface === "agency" && (
                        <Badge variant="secondary" className="hidden sm:inline-flex">
                          Portal Agensi
                        </Badge>
                      )}
                      {surface === "affiliate" && (
                        <Badge variant="secondary" className="hidden sm:inline-flex">
                          Portal Afiliasi
                        </Badge>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <SearchTrigger onOpen={() => setCommandOpen(true)} />

                {publicSiteHref && !isConsole && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="hidden min-h-8 sm:inline-flex"
                    render={
                      <a
                        href={publicSiteHref}
                        target="_blank"
                        rel="noopener noreferrer"
                      />
                    }
                  >
                    <span>Lihat situs</span>
                    <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
                  </Button>
                )}

                <ThemeSwitch theme={theme} onThemeChange={setTheme} />

                <ProfileDropdown
                  userDisplayName={userDisplayName}
                  userEmail={userEmail}
                  userRoleLabel={resolvedRoleLabel}
                />
              </div>
            </header>

            {agencyClientContext && !isConsole && (
              <div
                data-testid="agency-client-context-bar"
                role="region"
                aria-label="Konteks pengelolaan situs klien"
                className="flex flex-wrap items-center justify-between gap-2 border-b border-info-border bg-info-soft px-4 py-2 text-xs text-info md:px-6 md:text-sm"
              >
                <p className="min-w-0">
                  Anda sedang mengelola situs klien:{" "}
                  <strong className="font-semibold">
                    {agencyClientContext.clientName}
                  </strong>{" "}
                  <span className="font-mono text-xs">
                    ({agencyClientContext.clientHandle})
                  </span>
                </p>
                <a
                  href={agencyClientContext.returnHref}
                  className="inline-flex min-h-11 items-center gap-1.5 font-medium underline underline-offset-4 hover:opacity-80 md:min-h-8"
                >
                  <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
                  Kembali ke Portal Agensi
                </a>
              </div>
            )}

            <main
              id="konten-utama"
              tabIndex={-1}
              className="mx-auto w-full max-w-[80rem] flex-1 space-y-6 px-4 py-5 pb-24 focus:outline-none md:px-6 md:py-6 md:pb-8"
            >
              {!isConsole && (
                <LifecycleBanner
                  status={lifecycleStatus}
                  daysRemaining={lifecycleDaysRemaining}
                  reason={lifecycleReason}
                />
              )}
              {children}
            </main>
          </div>
        </div>

        {/* Keyboard-accessible Command Palette (⌘K / Ctrl+K) */}
        <CommandMenu
          open={commandOpen}
          onOpenChange={setCommandOpen}
          navItems={navItems}
          secondaryLinks={secondaryLinks}
          quickActions={quickActions}
          publicSiteHref={!isConsole ? publicSiteHref : undefined}
          onThemeChange={setTheme}
        />

        {/* Mobile (<768px) 5-slot bottom navigation bar + accessible "Lainnya" Sheet */}
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <nav
            data-slot="mobile-bottom-nav"
            aria-label="Navigasi seluler"
            className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-border bg-card md:hidden"
          >
            {mobileTabs.map((tab) => {
              const isActive = tab.id === activeNavId;
              if (tab.opensMoreDrawer) {
                return (
                  <SheetTrigger
                    key={tab.id}
                    data-testid="mobile-more-trigger"
                    aria-label="Menu lainnya"
                    className={cn(
                      "flex min-h-11 flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium transition-colors",
                      moreOpen
                        ? "text-primary"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <NavIcon id={tab.icon} className="size-4" />
                    <span className="max-w-full truncate">{tab.label}</span>
                  </SheetTrigger>
                );
              }

              return (
                <a
                  key={tab.id}
                  href={tab.href}
                  aria-label={tab.ariaLabel ?? tab.label}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-11 flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium transition-colors",
                    isActive
                      ? "text-primary"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span className="relative inline-flex items-center justify-center">
                    <NavIcon id={tab.icon} className="size-4" />
                    {typeof tab.badgeCount === "number" && tab.badgeCount > 0 && (
                      <span className="sr-only"> ({tab.badgeCount} belum dibaca)</span>
                    )}
                  </span>
                  <span className="max-w-full truncate">{tab.label}</span>
                </a>
              );
            })}
          </nav>

          <SheetContent side="bottom" data-testid="mobile-more-drawer">
            <SheetHeader>
              <SheetTitle>Menu Lainnya</SheetTitle>
              <SheetDescription>
                {isConsole
                  ? "Navigasi lengkap Console Operasional Platform"
                  : `Semua modul untuk ${workspaceName}`}
              </SheetDescription>
            </SheetHeader>
            <div className="overflow-y-auto px-4 pb-6">
              <ul className="flex flex-col gap-1">
                {navItems.map((item) => {
                  const isActive = item.id === activeNavId;
                  return (
                    <li key={item.id}>
                      <a
                        href={item.href}
                        onClick={() => setMoreOpen(false)}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "flex min-h-11 items-center justify-between rounded-md px-3 text-sm font-medium transition-colors",
                          isActive
                            ? "bg-muted text-primary"
                            : "text-foreground hover:bg-muted",
                        )}
                      >
                        <span className="flex items-center gap-2.5">
                          <NavIcon
                            id={item.icon}
                            className={isActive ? "text-primary" : "text-muted-foreground"}
                          />
                          <span>{item.label}</span>
                        </span>
                        {typeof item.badgeCount === "number" && item.badgeCount > 0 && (
                          <Badge variant="default" className="tabular-nums">
                            {item.badgeCount}
                          </Badge>
                        )}
                      </a>
                    </li>
                  );
                })}
              </ul>

              {secondaryLinks.length > 0 && (
                <>
                  <Separator className="my-3" />
                  <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">
                    Lanjutan
                  </p>
                  <ul className="flex flex-col gap-1">
                    {secondaryLinks.map((item) => (
                      <li key={item.id}>
                        <a
                          href={item.href}
                          onClick={() => setMoreOpen(false)}
                          className="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                        >
                          <NavIcon id={item.icon} className="text-muted-foreground" />
                          <span>{item.label}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {publicSiteHref && !isConsole && (
                <>
                  <Separator className="my-3" />
                  <a
                    href={publicSiteHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMoreOpen(false)}
                    className="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    <ExternalLinkIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                    <span>Lihat situs publik</span>
                  </a>
                </>
              )}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </TooltipProvider>
  );
}
