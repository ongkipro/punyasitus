import * as React from "react";
import {
  ActivityIcon,
  ArrowLeftIcon,
  BriefcaseIcon,
  Building2Icon,
  ChevronRightIcon,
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
  PlusIcon,
  ReceiptTextIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { StatusBadge, type StatusTone } from "./kit";
import { LifecycleBanner } from "./LifecycleBanner";
import {
  getMobileBottomTabs,
  getQuickActions,
  getSecondaryDrawerLinks,
  getSidebarNavItems,
  resolveSidebarSelection,
  type AdminSurface,
  type AgencyClientContext,
  type LifecycleStatus,
  type NavIconId,
  type NavItem,
} from "./navigation";
import { ProfileDropdown, SidebarNavUser } from "./ProfileDropdown";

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

function lifecycleStatusMeta(status: LifecycleStatus): {
  label: string;
  tone: StatusTone;
} | null {
  switch (status) {
    case "trial":
      return { label: "Uji Coba", tone: "warning" };
    case "grace":
      return { label: "Masa Tenggang", tone: "caution" };
    case "locked":
      return { label: "Terkunci", tone: "destructive" };
    case "suspended":
      return { label: "Ditangguhkan", tone: "destructive" };
    case "active":
    default:
      return null;
  }
}

function SidebarNavEntry({
  item,
  activeNavId,
  activeChildHref,
  sidebarCollapsed,
}: {
  item: NavItem;
  activeNavId: string;
  activeChildHref: string | undefined;
  sidebarCollapsed: boolean;
}) {
  const isBranchActive = item.id === activeNavId;
  const isDirectlyActive = isBranchActive && (!activeChildHref || sidebarCollapsed);
  const [open, setOpen] = React.useState(isBranchActive);

  React.useEffect(() => {
    if (isBranchActive) setOpen(true);
  }, [isBranchActive]);

  const hasChildren = Boolean(item.children && item.children.length > 0) && !sidebarCollapsed;

  const accessibleLabel =
    typeof item.badgeCount === "number" && item.badgeCount > 0
      ? `${item.label} (${item.badgeCount > 99 ? "99+" : item.badgeCount} belum dibaca)`
      : item.label;

  const linkNode = (
    <a
      href={item.href}
      aria-current={isDirectlyActive ? "page" : undefined}
      title={item.label}
      aria-label={accessibleLabel}
      className={cn(
        "group/nav relative flex h-8 flex-1 min-w-0 items-center rounded-lg text-sm transition-[color,background-color,box-shadow] duration-150",
        sidebarCollapsed
          ? "justify-center px-0"
          : "justify-center px-0 lg:justify-between lg:px-2.5",
        hasChildren && "lg:pr-7",
        isDirectlyActive
          ? "bg-card font-medium text-sidebar-foreground shadow-[0_1px_2px_rgba(16,24,40,0.06)]"
          : isBranchActive
            ? "font-medium text-sidebar-foreground hover:bg-black/[0.04]"
            : "font-normal text-sidebar-foreground/75 hover:bg-black/[0.04] hover:text-sidebar-foreground",
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <NavIcon
          id={item.icon}
          className={cn(
            "transition-colors duration-150",
            isDirectlyActive || isBranchActive
              ? "text-sidebar-foreground"
              : "text-muted-foreground group-hover/nav:text-sidebar-foreground",
          )}
        />
        {!sidebarCollapsed && <span className="hidden truncate lg:inline">{item.label}</span>}
      </span>
      {!sidebarCollapsed && typeof item.badgeCount === "number" && item.badgeCount > 0 && (
        <span className="hidden rounded-full bg-primary px-1.5 py-0.5 text-xs leading-none font-semibold text-primary-foreground tabular-nums lg:inline-flex">
          {item.badgeCount > 99 ? "99+" : item.badgeCount}
        </span>
      )}
    </a>
  );

  if (sidebarCollapsed) {
    return (
      <li>
        <Tooltip>
          <TooltipTrigger render={linkNode} />
          <TooltipContent side="right" sideOffset={8}>
            {item.label}
          </TooltipContent>
        </Tooltip>
      </li>
    );
  }

  if (!hasChildren || !item.children) {
    return <li>{linkNode}</li>;
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen} render={<li className="flex flex-col" />}>
      <div className="relative flex items-center">
        {linkNode}
        <CollapsibleTrigger
          render={
            <button
              type="button"
              aria-label={open ? `Tutup sub-menu ${item.label}` : `Buka sub-menu ${item.label}`}
              className="absolute right-1 hidden size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring lg:inline-flex"
            />
          }
        >
          <ChevronRightIcon
            aria-hidden="true"
            className={cn(
              "size-3.5 transition-transform duration-150",
              open && "rotate-90",
            )}
          />
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent className="hidden lg:block">
        <ul className="mt-1 ml-3 flex flex-col gap-0.5 pl-3">
          {item.children.map((child) => {
            const childActive = child.href === activeChildHref;
            return (
              <li key={child.id}>
                <a
                  href={child.href}
                  aria-current={childActive ? "page" : undefined}
                  className={cn(
                    "flex h-7 items-center rounded-lg px-2.5 text-xs transition-[color,background-color,box-shadow] duration-150",
                    childActive
                      ? "bg-card font-medium text-sidebar-foreground shadow-[0_1px_2px_rgba(16,24,40,0.06)]"
                      : "text-muted-foreground hover:bg-black/[0.04] hover:text-sidebar-foreground",
                  )}
                >
                  <span className="truncate">{child.label}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

export interface AdminShellProps {
  surface: AdminSurface;
  workspaceName: string;
  workspaceSubtitle?: string;
  pageTitle?: string;
  activeNavId?: string;
  basePath?: string;
  billingHref?: string;
  offeringLabel?: string;
  unreadLeadsCount?: number;
  lifecycleStatus?: LifecycleStatus;
  lifecycleDaysRemaining?: number;
  lifecycleReason?: string;
  agencyClientContext?: AgencyClientContext;
  publicSiteHref?: string;
  hideMobileBottomNav?: boolean;
  userDisplayName?: string;
  userEmail?: string;
  userRoleLabel?: string;
  children?: React.ReactNode;
}

export function AdminShell({
  surface,
  workspaceName,
  workspaceSubtitle,
  pageTitle,
  activeNavId = "home",
  basePath = "",
  billingHref,
  offeringLabel = "Layanan",
  unreadLeadsCount = 0,
  lifecycleStatus = "active",
  lifecycleDaysRemaining = 7,
  lifecycleReason,
  agencyClientContext,
  publicSiteHref,
  hideMobileBottomNav = false,
  userDisplayName = "Pengguna",
  userEmail,
  userRoleLabel,
  children,
}: AdminShellProps) {
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [tabletRail, setTabletRail] = React.useState(false);
  const [headerScrolled, setHeaderScrolled] = React.useState(false);
  const [currentPath, setCurrentPath] = React.useState("");

  React.useEffect(() => {
    const syncPath = () => setCurrentPath(window.location.pathname + window.location.hash);
    syncPath();
    window.addEventListener("hashchange", syncPath);
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "1") setSidebarCollapsed(true);
    } catch {
      // Ignore storage restriction
    }
    return () => window.removeEventListener("hashchange", syncPath);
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
    const desktop = window.matchMedia("(min-width: 64rem)");
    const syncRail = () => setTabletRail(!desktop.matches);
    syncRail();
    desktop.addEventListener("change", syncRail);
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b") {
        if (event.defaultPrevented || !desktop.matches) return;
        const target = event.target;
        if (target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"))) return;
        event.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      desktop.removeEventListener("change", syncRail);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [toggleSidebar]);

  React.useEffect(() => {
    const onScroll = () => {
      setHeaderScrolled((document.body.scrollTop || document.documentElement.scrollTop) > 8);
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
        billingHref,
        unreadLeadsCount,
      }),
    [surface, basePath, offeringLabel, unreadLeadsCount, billingHref],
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
    () => getSecondaryDrawerLinks(surface, basePath, billingHref),
    [surface, basePath, billingHref],
  );

  const quickActions = React.useMemo(
    () => getQuickActions(surface, basePath),
    [surface, basePath],
  );

  const anchor = navItems.find((item) => item.href.includes("#") && item.href === currentPath);
  const { parentId, child } = resolveSidebarSelection(navItems, currentPath.split("#")[0] ?? "", anchor?.id ?? activeNavId);
  const activeNavItem = child ?? navItems.find((item) => item.id === parentId);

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

  const statusMeta = surface === "dashboard" && basePath !== "/account" ? lifecycleStatusMeta(lifecycleStatus) : null;
  const breadcrumbLabel = pageTitle ?? activeNavItem?.label;

  return (
    <TooltipProvider delay={180}>
      <div
        data-admin-surface={surface}
        data-sidebar-state={sidebarCollapsed ? "collapsed" : "expanded"}
        className="min-h-dvh bg-sidebar text-foreground"
      >
        <a
          href="#konten-utama"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
        >
          Lewati ke konten utama
        </a>

        <div className="flex min-h-dvh w-full">
          {/* Desktop collapsible sidebar (256px <-> 48px icon-rail) + Tablet icon-rail (48px) on #FAFAFA canvas */}
          <aside
            data-slot="sidebar-container"
            data-collapsed={sidebarCollapsed ? "true" : "false"}
            aria-label="Navigasi utama"
            className={cn(
              "relative hidden shrink-0 flex-col bg-sidebar transition-[width] duration-150 ease-out md:sticky md:top-0 md:flex md:h-dvh",
              sidebarCollapsed ? "md:w-12" : "md:w-12 lg:w-64",
            )}
          >
            <div
              className={cn(
                "flex h-14 items-center px-2",
                sidebarCollapsed ? "justify-center" : "justify-center lg:justify-between lg:px-3.5",
              )}
            >
              <a
                href={basePath || "/"}
                className="flex min-w-0 items-center gap-2.5 rounded-lg p-1 transition-colors hover:bg-sidebar-accent/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span
                  data-brand-logo=""
                  aria-hidden="true"
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold tracking-tight",
                    isConsole
                      ? "bg-primary text-primary-foreground"
                      : "bg-brand text-brand-foreground",
                  )}
                >
                  {isConsole ? "OP" : surface === "agency" ? "AG" : surface === "affiliate" ? "AF" : "PS"}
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
              className={cn(
                "flex-1 overflow-y-auto py-2",
                sidebarCollapsed ? "px-1.5" : "px-1.5 lg:px-3",
              )}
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
                      {group.items.map((item) => (
                        <SidebarNavEntry
                          key={item.id}
                          item={item}
                          activeNavId={parentId}
                          activeChildHref={child?.href}
                          sidebarCollapsed={tabletRail || sidebarCollapsed}
                        />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </nav>

            <div className="p-2">
              <SidebarNavUser
                isConsole={isConsole}
                billingHref={billingHref}
                userDisplayName={userDisplayName}
                userEmail={userEmail}
                userRoleLabel={resolvedRoleLabel}
                collapsed={sidebarCollapsed}
              />
            </div>

            {/* Subtle interactive collapse rail (volum-admin SidebarRail pattern) */}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
              title={sidebarCollapsed ? "Perluas sidebar (Ctrl+B)" : "Ciutkan sidebar (Ctrl+B)"}
              className="absolute inset-y-0 -right-1 hidden w-2 cursor-ew-resize bg-transparent transition-colors hover:bg-border-strong/50 lg:block"
            />
          </aside>

          {/* Right Inset Workspace Panel (borderless white rounded-2xl floating cleanly on #F4F5F7 canvas) */}
          <div className="flex min-w-0 flex-1 flex-col md:p-2 md:pl-0">
            <div
              data-slot="sidebar-inset"
              className="flex min-h-full min-w-0 flex-1 flex-col bg-card md:overflow-x-clip md:rounded-2xl md:shadow-[0_1px_2px_rgba(16,24,40,0.05)]"
            >
              <header
                data-slot="admin-topbar"
                className={cn(
                  "sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 bg-card/95 px-4 backdrop-blur-xs transition-shadow duration-150 md:rounded-t-2xl md:gap-3 md:px-6",
                  headerScrolled && "shadow-[0_1px_2px_rgba(16,24,40,0.05)]",
                )}
              >
                <div className="flex min-w-0 items-center gap-2 md:gap-2.5">
                  {/* Mobile brand mark */}
                  <a
                    href={basePath || "/"}
                    aria-label={workspaceName}
                    className="-mx-1.5 inline-flex size-11 shrink-0 items-center justify-center md:hidden"
                  >
                    <span
                      data-brand-logo=""
                      aria-hidden="true"
                      className={cn(
                        "flex size-8 items-center justify-center rounded-lg text-xs font-bold",
                        isConsole
                          ? "bg-primary text-primary-foreground"
                          : "bg-brand text-brand-foreground",
                      )}
                    >
                      {isConsole ? "OP" : surface === "agency" ? "AG" : surface === "affiliate" ? "AF" : "PS"}
                    </span>
                  </a>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    data-testid="sidebar-toggle-trigger"
                    onClick={toggleSidebar}
                    aria-label={sidebarCollapsed ? "Tampilkan sidebar penuh" : "Ciutkan sidebar"}
                    aria-expanded={!sidebarCollapsed}
                    aria-keyshortcuts="Meta+B Control+B"
                    className="hidden text-muted-foreground hover:text-foreground lg:inline-flex"
                  >
                    <PanelLeftIcon className="size-4" aria-hidden="true" />
                  </Button>

                  <div className="flex min-w-0 items-center gap-2">
                    {isConsole ? (
                      <>
                        <Badge
                          variant="secondary"
                          data-testid="console-identity-badge"
                          className="font-medium text-foreground"
                        >
                          Console Operasional Platform
                        </Badge>
                        {breadcrumbLabel && breadcrumbLabel !== "Ringkasan" && (
                          <span className="hidden items-center gap-1.5 text-sm text-muted-foreground md:inline-flex">
                            <ChevronRightIcon className="size-3.5" aria-hidden="true" />
                            <span className="truncate font-medium text-foreground">
                              {breadcrumbLabel}
                            </span>
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="truncate text-sm font-semibold text-foreground">
                          {workspaceName}
                        </span>
                        {breadcrumbLabel && breadcrumbLabel !== workspaceName && (
                          <span className="hidden items-center gap-1.5 text-sm text-muted-foreground md:inline-flex">
                            <ChevronRightIcon className="size-3.5" aria-hidden="true" />
                            <span className="truncate text-muted-foreground">
                              {breadcrumbLabel}
                            </span>
                          </span>
                        )}
                        {statusMeta && (
                          <StatusBadge tone={statusMeta.tone} className="hidden sm:inline-flex">
                            {statusMeta.label}
                          </StatusBadge>
                        )}
                        {surface === "agency" && (
                          <StatusBadge tone="violet" className="hidden sm:inline-flex">
                            Portal Agensi
                          </StatusBadge>
                        )}
                        {surface === "affiliate" && (
                          <StatusBadge tone="info" className="hidden sm:inline-flex">
                            Portal Afiliasi
                          </StatusBadge>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                  <SearchTrigger onOpen={() => setCommandOpen(true)} />

                  {surface === "dashboard" && quickActions.length > 0 && (
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label="Buat baru"
                            className="hidden sm:inline-flex"
                          />
                        }
                      >
                        <PlusIcon className="size-3.5" aria-hidden="true" />
                        <span>Buat</span>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="min-w-52">
                        <DropdownMenuGroup>
                          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
                            Aksi Cepat
                          </DropdownMenuLabel>
                        </DropdownMenuGroup>
                        <DropdownMenuSeparator />
                        <DropdownMenuGroup>
                          {quickActions.map((act) => (
                            <DropdownMenuItem key={act.id} render={<a href={act.href} />}>
                              <NavIcon id={act.icon} className="size-4 text-muted-foreground" />
                              <span>{act.label}</span>
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}

                  {publicSiteHref && !isConsole && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="hidden md:inline-flex"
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

                  <ProfileDropdown
                    isConsole={isConsole}
                    billingHref={billingHref}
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
                    className="inline-flex min-h-11 items-center gap-1.5 font-medium underline underline-offset-4 transition-opacity hover:opacity-80 md:min-h-8"
                  >
                    <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
                    <span>Kembali ke Portal Agensi</span>
                  </a>
                </div>
              )}

              <main
                id="konten-utama"
                tabIndex={-1}
                className={cn(
                  "mx-auto flex w-full max-w-[80rem] flex-1 flex-col gap-5 px-4 py-5 focus:outline-none md:px-6 md:py-6 md:pb-8",
                  hideMobileBottomNav ? "pb-8" : "pb-24",
                )}
              >
                {!isConsole && (
                  <LifecycleBanner
                    billingHref={billingHref}
                    status={lifecycleStatus}
                    daysRemaining={lifecycleDaysRemaining}
                    reason={lifecycleReason}
                  />
                )}
                {children}
              </main>
            </div>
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
        />

        {/* Mobile (<768px) borderless 5-slot bottom navigation bar (Talenta/iOS pill highlight) + grouped "Lainnya" Sheet */}
        {!hideMobileBottomNav && (
          <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
            <nav
              data-slot="mobile-bottom-nav"
              aria-label="Navigasi seluler"
              className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_3px_rgba(16,24,40,0.06)] backdrop-blur-xs md:hidden"
            >
              {mobileTabs.map((tab) => {
                const isActive = tab.id === parentId;
                if (tab.opensMoreDrawer) {
                  return (
                    <SheetTrigger
                      key={tab.id}
                      data-testid="mobile-more-trigger"
                      aria-label="Menu lainnya"
                      className={cn(
                        "relative flex min-h-11 flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium transition-colors",
                        moreOpen
                          ? "text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span
                        className={cn(
                          "inline-flex items-center justify-center rounded-full px-3 py-1 transition-colors",
                          moreOpen && "bg-surface-hover",
                        )}
                      >
                        <NavIcon id={tab.icon} className="size-4" />
                      </span>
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
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "relative inline-flex items-center justify-center rounded-full px-3 py-1 transition-colors",
                        isActive && "bg-surface-hover",
                      )}
                    >
                      <NavIcon id={tab.icon} className="size-4" />
                      {typeof tab.badgeCount === "number" && tab.badgeCount > 0 && (
                        <>
                          <span
                            aria-hidden="true"
                            className="absolute -top-0.5 right-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[12px] leading-4 font-semibold text-primary-foreground tabular-nums"
                          >
                            {tab.badgeCount > 9 ? "9+" : tab.badgeCount}
                          </span>
                          <span className="sr-only"> ({tab.badgeCount} belum dibaca)</span>
                        </>
                      )}
                    </span>
                    <span className="max-w-full truncate">{tab.label}</span>
                  </a>
                );
              })}
            </nav>

            <SheetContent
              side="bottom"
              data-testid="mobile-more-drawer"
              className="max-h-[85dvh] rounded-t-2xl border-0"
            >
              <SheetHeader className="pb-2">
                <SheetTitle>Semua Modul</SheetTitle>
                <SheetDescription>
                  {isConsole
                    ? "Navigasi lengkap Console Operasional Platform"
                    : `${workspaceName}${workspaceSubtitle ? ` · ${workspaceSubtitle}` : ""}`}
                </SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6">
                {/* Quick Actions grid (Talenta pattern, borderless soft tiles) */}
                {quickActions.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <p className="px-1 text-xs font-medium text-muted-foreground">Aksi Cepat</p>
                    <div className="grid grid-cols-2 gap-2">
                      {quickActions.slice(0, 4).map((act) => (
                        <a
                          key={act.id}
                          href={act.href}
                          onClick={() => setMoreOpen(false)}
                          className="flex min-h-11 items-center gap-2 rounded-xl bg-surface-subtle px-3 py-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-hover"
                        >
                          <NavIcon id={act.icon} className="size-4 text-muted-foreground" />
                          <span className="line-clamp-1">{act.label}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Grouped Navigation Directory (borderless soft groups) */}
                {groupedNavItems.map((group) => (
                  <div key={group.title} className="flex flex-col gap-1.5">
                    <p className="px-1 text-xs font-medium text-muted-foreground">
                      {group.title}
                    </p>
                    <ul className="flex flex-col gap-0.5 rounded-xl bg-surface-subtle p-1">
                      {group.items.map((item) => {
                        const isActive = item.id === parentId;
                        return (
                          <li key={item.id}>
                            <a
                              href={item.href}
                              onClick={() => setMoreOpen(false)}
                              aria-current={isActive ? "page" : undefined}
                              className={cn(
                                "flex min-h-11 items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring",
                                isActive
                                  ? "bg-card font-semibold text-foreground shadow-[0_1px_2px_rgba(16,24,40,0.06)]"
                                  : "font-medium text-foreground hover:bg-card/70",
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <NavIcon
                                  id={item.icon}
                                  className={isActive ? "text-foreground" : "text-muted-foreground"}
                                />
                                <span className="truncate">{item.label}</span>
                              </span>
                              <span className="flex shrink-0 items-center gap-2">
                                {typeof item.badgeCount === "number" && item.badgeCount > 0 && (
                                  <Badge variant="default" className="tabular-nums">
                                    {item.badgeCount}
                                  </Badge>
                                )}
                                <ChevronRightIcon
                                  className="size-4 text-muted-foreground"
                                  aria-hidden="true"
                                />
                              </span>
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}

                {secondaryLinks.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <p className="px-1 text-xs font-medium text-muted-foreground">
                      {isConsole ? "Modul operasional" : "Menu lainnya dan akun"}
                    </p>
                    <ul className="flex flex-col gap-0.5 rounded-xl bg-surface-subtle p-1">
                      {secondaryLinks.map((item) => (
                        <li key={item.id}>
                          <a
                            href={item.href}
                            aria-current={item.href === child?.href ? "page" : undefined}
                            onClick={() => setMoreOpen(false)}
                            className="flex min-h-11 items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-card/70 aria-current:bg-card aria-current:font-semibold"
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <NavIcon id={item.icon} className="text-muted-foreground" />
                              <span className="truncate">{item.label}</span>
                            </span>
                            <ChevronRightIcon
                              className="size-4 text-muted-foreground"
                              aria-hidden="true"
                            />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {publicSiteHref && !isConsole && (
                  <a
                    href={publicSiteHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMoreOpen(false)}
                    className="flex min-h-11 items-center justify-between rounded-xl bg-surface-subtle px-3.5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-surface-hover"
                  >
                    <span className="flex items-center gap-2.5">
                      <ExternalLinkIcon
                        className="size-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span>Lihat situs publik</span>
                    </span>
                    <ChevronRightIcon
                      className="size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </a>
                )}
              </div>
            </SheetContent>
          </Sheet>
        )}
      </div>
    </TooltipProvider>
  );
}
