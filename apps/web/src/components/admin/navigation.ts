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

export interface NavSubItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
}

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: NavIconId;
  group?: string;
  badgeCount?: number;
  children?: readonly NavSubItem[];
}

export function resolveSidebarSelection(items: NavItem[], path: string, fallbackId: string) {
  let parentId = fallbackId;
  let child: NavSubItem | undefined;
  for (const item of items) {
    for (const candidate of item.children ?? []) {
      // Nested destinations like /themes/custom take precedence over /themes.
      if (child && child.href.length >= candidate.href.length) continue;
      if (path === candidate.href || path.startsWith(candidate.href + "/")) {
        parentId = item.id;
        child = candidate;
      }
    }
  }
  return { parentId, child };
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

// Personal account routes never inherit tenant paths such as /account/catalog.
const accountLinks: NavItem[] = [
  { id: "profile", label: "Profil", href: "/account", icon: "users", group: "Akun Saya" },
  { id: "security", label: "Keamanan", href: "/account/security", icon: "shield-check", group: "Akun Saya" },
  { id: "apps", label: "Aplikasi", href: "/account/connected-apps", icon: "link", group: "Akun Saya" },
  { id: "sites", label: "Situs Saya", href: "/account#situs", icon: "globe", group: "Situs" },
  { id: "create", label: "Buat Situs", href: "/auth/onboarding", icon: "layout-grid", group: "Situs" },
];

export function getSidebarNavItems(
  surface: AdminSurface,
  opts?: {
    basePath?: string;
    offeringLabel?: string;
    billingHref?: string;
    unreadLeadsCount?: number;
  },
): NavItem[] {
  const base = (opts?.basePath ?? "").replace(/\/+$/, "");
  const offeringLabel = opts?.offeringLabel?.trim() || "Layanan";
  const unread = opts?.unreadLeadsCount ?? 0;

  switch (surface) {
    case "dashboard":
      if (base === "/account") return accountLinks;
      // Strict 9-item WordPress-familiar cap (DESIGN.md §3.2) with collapsible sub-routes
      return [
        {
          id: "home",
          label: "Beranda",
          href: base || "/",
          icon: "home",
          group: "Utama",
          children: base
            ? [{ id: "insights", label: "Wawasan & Statistik", href: `${base}/insights` }]
            : undefined,
        },
        {
          id: "leads",
          label: "Pesan Masuk",
          href: `${base}/leads`,
          icon: "inbox",
          group: "Utama",
          badgeCount: unread > 0 ? unread : undefined,
          children: base
            ? [{ id: "forms", label: "Formulir Kustom", href: `${base}/forms` }]
            : undefined,
        },
        {
          id: "offering",
          label: offeringLabel,
          href: `${base}/catalog`,
          icon: "briefcase",
          group: "Konten",
          children: base
            ? [
                { id: "catalog-categories", label: "Kategori", href: `${base}/catalog/categories` },
                { id: "catalog-trash", label: "Sampah Penawaran", href: `${base}/catalog/trash` },
              ]
            : undefined,
        },
        {
          id: "pages",
          label: "Halaman",
          href: `${base}/pages`,
          icon: "file-text",
          group: "Konten",
          children: base
            ? [
                { id: "menus", label: "Menu Navigasi", href: `${base}/menus` },
                { id: "pages-trash", label: "Sampah Halaman", href: `${base}/pages/trash` },
              ]
            : undefined,
        },
        {
          id: "articles",
          label: "Artikel",
          href: `${base}/posts`,
          icon: "newspaper",
          group: "Konten",
          children: base
            ? [
                { id: "posts-categories", label: "Kategori Artikel", href: `${base}/posts/categories` },
                { id: "posts-tags", label: "Tag", href: `${base}/posts/tags` },
                { id: "posts-trash", label: "Sampah Artikel", href: `${base}/posts/trash` },
                { id: "posts-authors", label: "Penulis", href: `${base}/posts/authors` },
              ]
            : undefined,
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
          children: base
            ? [
                { id: "theme-library", label: "Katalog Tema", href: `${base}/appearance/themes` },
                { id: "theme-custom", label: "Tema Kustom", href: `${base}/appearance/themes/custom` },
                { id: "theme-presets", label: "Preset Bawaan", href: `${base}/appearance/presets` },
              ]
            : undefined,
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
          children: base
            ? [
                { id: "business", label: "Profil Bisnis", href: `${base}/settings/business` },
                { id: "identity", label: "Identitas Situs", href: `${base}/settings/identity` },
                { id: "settings-domains", label: "Domain Kustom", href: `${base}/settings/domains` },
                { id: "outlets", label: "Cabang & Gerai", href: `${base}/outlets` },
                { id: "seo", label: "SEO & Visibilitas", href: `${base}/seo` },
                { id: "seo-redirects", label: "Redirect SEO", href: `${base}/seo/redirects` },
                { id: "seo-not-found", label: "Monitor 404", href: `${base}/seo/not-found` },
                { id: "settings-analytics", label: "Analitik & GTM", href: `${base}/settings/analytics` },
                { id: "settings-members", label: "Anggota Tim", href: `${base}/settings/members` },
                ...(opts?.billingHref ? [{ id: "billing", label: "Langganan & Tagihan", href: opts.billingHref }] : []),
                { id: "notifications", label: "Notifikasi", href: `${base}/settings/notifications` },
                { id: "activity", label: "Log Aktivitas", href: `${base}/settings/activity` },
                { id: "data", label: "Data Situs", href: `${base}/settings/data` },
                { id: "setup-service", label: "Layanan Terima Beres", href: `${base}/setup-service` },
              ]
            : undefined,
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
      // 9 top-level jobs with collapsible children covering all 18+ console modules (zero second nav bar!)
      return [
        {
          id: "home",
          label: "Ringkasan",
          href: base || "/console",
          icon: "home",
          group: "Operasional",
          children: [
            { id: "funnel", label: "Funnel Konversi", href: `${base || "/console"}/funnel` },
            { id: "provisioning", label: "Provisioning", href: `${base || "/console"}/provisioning` },
          ],
        },
        {
          id: "tenants",
          label: "Tenant",
          href: `${base}/tenants`,
          icon: "building",
          group: "Operasional",
          children: [
            { id: "screening", label: "Penyaringan Konten", href: `${base || "/console"}/abuse/screening` },
            { id: "abuse", label: "Moderasi & Abuse", href: `${base || "/console"}/abuse` },
            { id: "custom-themes", label: "Tema Kustom", href: `${base || "/console"}/custom-themes` },
            { id: "plugins", label: "Katalog Plugin", href: `${base || "/console"}/plugins` },
          ],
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
          children: [
            { id: "billing", label: "Penagihan & Paket", href: `${base || "/console"}/billing` },
            { id: "coupons", label: "Kupon & Promo", href: `${base || "/console"}/coupons` },
          ],
        },
        {
          id: "audit",
          label: "Audit Log",
          href: `${base}/audit`,
          icon: "shield-check",
          group: "Keamanan & Sistem",
          children: [
            { id: "operators", label: "Operator Platform", href: `${base || "/console"}/operators` },
            { id: "incidents", label: "Insiden & Banner", href: `${base || "/console"}/incidents` },
          ],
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
      if (base === "/account") return accountLinks;
      // Exact 5-slot mobile bottom bar (DESIGN.md §3.2) sized to never truncate at 360px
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
  billingHref?: string,
): NavItem[] {
  if (surface !== "dashboard" && surface !== "console") return [];
  const base = basePath.replace(/\/+$/, "");
  if (base === "/account") return [];
  // Use the same child routes as desktop so mobile cannot drift or bypass payer visibility.
  const links = getSidebarNavItems(surface, { basePath: base, billingHref }).flatMap((item) =>
    (item.children ?? []).map((child) => ({ ...child, icon: item.icon })),
  );
  if (surface === "dashboard") {
    links.push({ id: "profile", label: "Akun Saya", href: "/account", icon: "users" });
    links.push({ id: "security", label: "Keamanan Akun", href: "/account/security", icon: "shield-check" });
  }
  return links;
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
      { id: "new-form", label: "Buat Formulir Baru", href: `${base}/forms/new`, icon: "layout-grid" },
    ];
  }
  if (surface === "console") {
    return [
      { id: "console-operators", label: "Kelola Operator Platform", href: "/console/operators", icon: "users" },
      { id: "console-incidents", label: "Pengumuman & Insiden", href: "/console/incidents", icon: "megaphone" },
      { id: "console-abuse", label: "Antrean Moderasi & Abuse", href: "/console/abuse", icon: "shield-check" },
      { id: "console-billing", label: "Penagihan & Kupon", href: "/console/billing", icon: "receipt" },
    ];
  }
  return [];
}
