export type AdminSurface = "dashboard" | "agency" | "affiliate" | "console";

export type LifecycleStatus =
  | "active"
  | "trial"
  | "grace"
  | "locked"
  | "suspended";

export type NavIconId =
  | "home"
  | "inbox"
  | "briefcase"
  | "file-text"
  | "newspaper"
  | "image"
  | "palette"
  | "plug"
  | "settings"
  | "building"
  | "receipt"
  | "users"
  | "link"
  | "wallet"
  | "megaphone"
  | "globe"
  | "layers"
  | "shield-check"
  | "activity"
  | "more"
  | "layout-grid";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: NavIconId;
  group?: string;
  badgeCount?: number;
}

export interface MobileTabItem {
  id: string;
  label: string;
  ariaLabel?: string;
  href?: string;
  icon: NavIconId;
  badgeCount?: number;
  opensMoreDrawer?: boolean;
}

export interface AgencyClientContext {
  agencyName: string;
  clientName: string;
  clientHandle: string;
  returnHref: string;
}

export function getSidebarNavItems(
  surface: AdminSurface,
  opts?: {
    basePath?: string;
    offeringLabel?: string;
    unreadLeadsCount?: number;
  },
): NavItem[] {
  const base = (opts?.basePath ?? "").replace(/\/+$/, "");
  const offeringLabel = opts?.offeringLabel?.trim() || "Layanan";
  const unread = opts?.unreadLeadsCount ?? 0;

  switch (surface) {
    case "dashboard":
      // Strict 9-item WordPress-familiar cap (DESIGN.md §3.1)
      return [
        { id: "home", label: "Beranda", href: base || "/", icon: "home", group: "Utama" },
        {
          id: "leads",
          label: "Pesan Masuk",
          href: `${base}/leads`,
          icon: "inbox",
          group: "Utama",
          badgeCount: unread > 0 ? unread : undefined,
        },
        {
          id: "offering",
          label: offeringLabel,
          href: `${base}/catalog`,
          icon: "briefcase",
          group: "Konten",
        },
        {
          id: "pages",
          label: "Halaman",
          href: `${base}/pages`,
          icon: "file-text",
          group: "Konten",
        },
        {
          id: "articles",
          label: "Artikel",
          href: `${base}/posts`,
          icon: "newspaper",
          group: "Konten",
        },
        {
          id: "media",
          label: "Media",
          href: `${base}/media`,
          icon: "image",
          group: "Konten",
        },
        {
          id: "theme",
          label: "Tema",
          href: `${base}/appearance`,
          icon: "palette",
          group: "Tampilan & Sistem",
        },
        {
          id: "plugins",
          label: "Plugin",
          href: `${base}/plugins`,
          icon: "plug",
          group: "Tampilan & Sistem",
        },
        {
          id: "settings",
          label: "Pengaturan",
          href: `${base}/settings`,
          icon: "settings",
          group: "Tampilan & Sistem",
        },
      ];

    case "agency":
      return [
        { id: "home", label: "Beranda", href: base || "/agency", icon: "home", group: "Portal Agensi" },
        {
          id: "clients",
          label: "Daftar Klien",
          href: `${base}/clients`,
          icon: "building",
          group: "Portal Agensi",
        },
        {
          id: "billing",
          label: "Tagihan & Kuota",
          href: `${base}/billing`,
          icon: "receipt",
          group: "Portal Agensi",
        },
        {
          id: "plugins",
          label: "Add-on Plugin",
          href: `${base}/plugins`,
          icon: "plug",
          group: "Portal Agensi",
        },
        {
          id: "settings",
          label: "Akun & Keamanan",
          href: "/account",
          icon: "settings",
          group: "Akun",
        },
      ];

    case "affiliate":
      return [
        { id: "home", label: "Beranda", href: base || "/affiliate", icon: "home", group: "Portal Afiliasi" },
        {
          id: "links",
          label: "Tautan Referral",
          href: `${base}#tautan`,
          icon: "link",
          group: "Portal Afiliasi",
        },
        {
          id: "commissions",
          label: "Komisi",
          href: `${base}#komisi`,
          icon: "receipt",
          group: "Portal Afiliasi",
        },
        {
          id: "payouts",
          label: "Pencairan",
          href: `${base}#pencairan`,
          icon: "wallet",
          group: "Portal Afiliasi",
        },
        {
          id: "settings",
          label: "Akun & Keamanan",
          href: "/account",
          icon: "settings",
          group: "Akun",
        },
      ];

    case "console":
      return [
        { id: "home", label: "Ringkasan", href: base || "/console", icon: "home", group: "Operasional" },
        {
          id: "tenants",
          label: "Tenant",
          href: `${base}/tenants`,
          icon: "building",
          group: "Operasional",
        },
        {
          id: "agencies",
          label: "Agensi",
          href: `${base}/agencies`,
          icon: "users",
          group: "Operasional",
        },
        {
          id: "affiliates",
          label: "Afiliasi",
          href: `${base}/affiliates`,
          icon: "link",
          group: "Operasional",
        },
        {
          id: "domains",
          label: "Domain & SSL",
          href: `${base}/domains`,
          icon: "globe",
          group: "Infrastruktur",
        },
        {
          id: "queues",
          label: "Antrean & Jobs",
          href: `${base}/jobs`,
          icon: "layers",
          group: "Infrastruktur",
        },
        {
          id: "audit",
          label: "Audit Log",
          href: `${base}/audit`,
          icon: "shield-check",
          group: "Keamanan & Sistem",
        },
        {
          id: "status",
          label: "Status Layanan",
          href: `${base}/health`,
          icon: "activity",
          group: "Keamanan & Sistem",
        },
        {
          id: "settings",
          label: "Pengaturan",
          href: `${base}/settings`,
          icon: "settings",
          group: "Keamanan & Sistem",
        },
      ];
  }
}

export function getMobileBottomTabs(
  surface: AdminSurface,
  opts?: {
    basePath?: string;
    unreadLeadsCount?: number;
  },
): MobileTabItem[] {
  const base = (opts?.basePath ?? "").replace(/\/+$/, "");
  const unread = opts?.unreadLeadsCount ?? 0;

  switch (surface) {
    case "dashboard":
      // Exact 5-slot mobile bottom bar (DESIGN.md §3.1) sized to never truncate at 360px
      return [
        { id: "home", label: "Beranda", href: base || "/", icon: "home" },
        {
          id: "offering",
          label: "Konten",
          href: `${base}/catalog`,
          icon: "layout-grid",
        },
        {
          id: "leads",
          label: "Pesan",
          ariaLabel: "Pesan masuk",
          href: `${base}/leads`,
          icon: "inbox",
          badgeCount: unread > 0 ? unread : undefined,
        },
        {
          id: "theme",
          label: "Tema",
          ariaLabel: "Tema dan Plugin",
          href: `${base}/appearance`,
          icon: "palette",
        },
        {
          id: "more",
          label: "Lainnya",
          icon: "more",
          opensMoreDrawer: true,
        },
      ];

    case "agency":
      return [
        { id: "home", label: "Ringkasan", href: base || "/agency", icon: "home" },
        {
          id: "clients",
          label: "Klien",
          href: `${base}/clients`,
          icon: "building",
        },
        {
          id: "billing",
          label: "Tagihan",
          href: `${base}/billing`,
          icon: "receipt",
        },
        {
          id: "plugins",
          label: "Plugin",
          href: `${base}/plugins`,
          icon: "plug",
        },
        {
          id: "more",
          label: "Lainnya",
          icon: "more",
          opensMoreDrawer: true,
        },
      ];

    case "affiliate":
      return [
        { id: "home", label: "Ringkasan", href: base || "/affiliate", icon: "home" },
        {
          id: "links",
          label: "Tautan",
          href: `${base}#tautan`,
          icon: "link",
        },
        {
          id: "commissions",
          label: "Komisi",
          href: `${base}#komisi`,
          icon: "receipt",
        },
        {
          id: "payouts",
          label: "Pencairan",
          href: `${base}#pencairan`,
          icon: "wallet",
        },
        {
          id: "more",
          label: "Lainnya",
          icon: "more",
          opensMoreDrawer: true,
        },
      ];

    case "console":
      return [
        { id: "home", label: "Ringkasan", href: base || "/console", icon: "home" },
        {
          id: "tenants",
          label: "Tenant",
          href: `${base}/tenants`,
          icon: "building",
        },
        {
          id: "domains",
          label: "Domain",
          href: `${base}/domains`,
          icon: "globe",
        },
        {
          id: "queues",
          label: "Antrean",
          href: `${base}/jobs`,
          icon: "layers",
        },
        {
          id: "more",
          label: "Lainnya",
          icon: "more",
          opensMoreDrawer: true,
        },
      ];
  }
}

export function getSecondaryDrawerLinks(
  surface: AdminSurface,
  basePath = "",
): NavItem[] {
  const base = basePath.replace(/\/+$/, "");
  if (surface === "dashboard") {
    return [
      { id: "seo", label: "SEO & Redirect", href: `${base}/seo`, icon: "globe" },
      { id: "insights", label: "Statistik", href: `${base}/insights`, icon: "activity" },
      { id: "menus", label: "Menu Navigasi", href: `${base}/menus`, icon: "layout-grid" },
      { id: "forms", label: "Formulir", href: `${base}/forms`, icon: "file-text" },
      { id: "billing", label: "Langganan", href: `${base}/billing`, icon: "receipt" },
      { id: "security", label: "Akun & Keamanan", href: "/account/security", icon: "shield-check" },
    ];
  }
  return [];
}

export function getQuickActions(
  surface: AdminSurface,
  basePath = "",
): NavItem[] {
  const base = basePath.replace(/\/+$/, "");
  if (surface === "dashboard" && base.startsWith("/dashboard/")) {
    return [
      { id: "new-page", label: "Buat Halaman Baru", href: `${base}/pages/new`, icon: "file-text" },
      { id: "new-post", label: "Tulis Artikel Baru", href: `${base}/posts/new`, icon: "newspaper" },
      { id: "new-offering", label: "Tambah Penawaran Baru", href: `${base}/catalog/new`, icon: "briefcase" },
      { id: "domains", label: "Kelola Domain Kustom", href: `${base}/settings/domains`, icon: "globe" },
    ];
  }
  if (surface === "console") {
    return [
      { id: "console-operators", label: "Kelola Operator Platform", href: "/console/operators", icon: "users" },
      { id: "console-incidents", label: "Pengumuman & Insiden", href: "/console/incidents", icon: "megaphone" },
      { id: "console-abuse", label: "Antrean Moderasi & Abuse", href: "/console/abuse", icon: "shield-check" },
    ];
  }
  return [];
}
