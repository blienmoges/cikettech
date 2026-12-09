"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import LangButton from "../../components/LangButton";
import ThemeToggle from "../../components/ThemeToggle";
import { clearAdminToken } from "../../lib/api";
import { canRead, canViewPath, homePathFor, moduleForPath, type Permissions } from "../../lib/permissions";
import { SessionProvider } from "./_enterprise/session";
import {
  UserIcon,
  ChevronDownIcon,
  DashboardGridIcon,
  BoxIcon,
  CalendarIcon,
  ProjectsIcon,
  TrophyIcon,
  ImageIcon,
  DownloadIcon,
  GlobeIcon,
  QuestionIcon,
  BarChartIcon,
  BrainIcon,
  LogoutIcon,
  SearchIcon,
  PeopleIcon,
  TagIcon,
  AlertCircleIcon,
  ArchiveIcon,
  ClipboardIcon,
  DocDollarIcon,
  CheckCircleIcon,
  DocIcon,
  ClockIcon,
  GearIcon,
  ShieldLockIcon,
  ShieldIcon,
  CloseIcon,
} from "../../components/admin-icons";

type NavItem = { label: string; href: string; icon: () => React.JSX.Element; module: string };
type NavGroup = { label: string; items: NavItem[] };
type Workspace = "enterprise" | "website";

/** Enterprise: one top-level link plus collapsible groups. */
const ENTERPRISE_HOME: NavItem = { label: "Overview", href: "/admin/overview", icon: DashboardGridIcon, module: "overview" };
const ENTERPRISE_GROUPS: NavGroup[] = [
  {
    label: "Sales",
    items: [
      { label: "Customers", href: "/admin/customers", icon: PeopleIcon, module: "customers" },
      { label: "Sales", href: "/admin/sales", icon: TagIcon, module: "sales" },
      { label: "Projects", href: "/admin/business-projects", icon: ProjectsIcon, module: "business_projects" },
    ],
  },
  {
    label: "Inventory",
    items: [
      { label: "Stock", href: "/admin/inventory", icon: BoxIcon, module: "inventory" },
      { label: "Stock Alerts", href: "/admin/inventory/alerts", icon: AlertCircleIcon, module: "inventory" },
      { label: "Warehouses", href: "/admin/warehouses", icon: ArchiveIcon, module: "warehouses" },
      { label: "Suppliers", href: "/admin/suppliers", icon: GlobeIcon, module: "suppliers" },
      { label: "Purchases", href: "/admin/purchases", icon: ClipboardIcon, module: "purchases" },
    ],
  },
  {
    label: "Finance",
    items: [
      { label: "Invoices", href: "/admin/invoices", icon: DocDollarIcon, module: "invoices" },
      { label: "Payments", href: "/admin/payments", icon: CheckCircleIcon, module: "payments" },
      { label: "Expenses", href: "/admin/expenses", icon: DocIcon, module: "expenses" },
      { label: "Profit & Loss", href: "/admin/finance", icon: BarChartIcon, module: "finance_reports" },
    ],
  },
  {
    label: "People",
    items: [
      { label: "Employees", href: "/admin/employees", icon: UserIcon, module: "employees" },
      { label: "Attendance", href: "/admin/attendance", icon: ClockIcon, module: "attendance" },
      { label: "Leave", href: "/admin/leave", icon: CalendarIcon, module: "leave" },
      { label: "Payroll", href: "/admin/payroll", icon: DocDollarIcon, module: "payroll" },
    ],
  },
  {
    label: "Admin",
    items: [
      { label: "Reports", href: "/admin/reports", icon: BarChartIcon, module: "reports" },
      { label: "Settings", href: "/admin/enterprise-settings", icon: GearIcon, module: "enterprise_settings" },
      { label: "Users", href: "/admin/users", icon: ShieldLockIcon, module: "users" },
      { label: "Audit Logs", href: "/admin/audit-logs", icon: ShieldIcon, module: "audit_logs" },
    ],
  },
];

/** Website content management: a short flat list. */
const WEBSITE_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/admin/dashboard", icon: DashboardGridIcon, module: "website" },
  { label: "Products", href: "/admin/products", icon: BoxIcon, module: "website" },
  { label: "News", href: "/admin/news", icon: CalendarIcon, module: "website" },
  { label: "Projects", href: "/admin/projects", icon: ProjectsIcon, module: "website" },
  { label: "Awards", href: "/admin/awards", icon: TrophyIcon, module: "website" },
  { label: "Images", href: "/admin/images", icon: ImageIcon, module: "website" },
  { label: "Downloads", href: "/admin/downloads", icon: DownloadIcon, module: "website" },
  { label: "Languages", href: "/admin/languages", icon: GlobeIcon, module: "website" },
  { label: "Inquiries", href: "/admin/inquiries", icon: QuestionIcon, module: "website" },
  { label: "Analytics", href: "/admin/analytics", icon: BarChartIcon, module: "website" },
  { label: "AI Knowledge Base", href: "/admin/knowledge-base", icon: BrainIcon, module: "website" },
];

function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function isOnPath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function AdminPortalShell({
  children,
  user,
  permissions,
}: {
  children: React.ReactNode;
  user: { email: string; name: string; role: string };
  permissions: Permissions;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isAdmin = user.role === "Administrator";
  const visible = (item: NavItem) => isAdmin || canRead(permissions, item.module);

  const enterpriseHome = visible(ENTERPRISE_HOME) ? ENTERPRISE_HOME : null;
  const groups = ENTERPRISE_GROUPS
    .map((group) => ({ ...group, items: group.items.filter(visible) }))
    .filter((group) => group.items.length > 0);
  const websiteItems = WEBSITE_ITEMS.filter(visible);
  const hasEnterprise = Boolean(enterpriseHome) || groups.length > 0;
  const hasWebsite = websiteItems.length > 0;

  // The most specific matching link is active (e.g. Stock Alerts over Stock).
  const allHrefs = [
    ...(enterpriseHome ? [enterpriseHome.href] : []),
    ...groups.flatMap((group) => group.items.map((item) => item.href)),
    ...websiteItems.map((item) => item.href),
  ];
  const activeHref = allHrefs.filter((href) => isOnPath(pathname, href)).sort((a, b) => b.length - a.length)[0];

  // Workspace follows the current page; the switch overrides it until you navigate.
  const pageWorkspace: Workspace = moduleForPath(pathname) === "website" ? "website" : "enterprise";
  const [workspaceChoice, setWorkspaceChoice] = useState<{ workspace: Workspace; at: string } | null>(null);
  let workspace: Workspace = workspaceChoice?.at === pathname ? workspaceChoice.workspace : pageWorkspace;
  if (workspace === "website" && !hasWebsite) workspace = "enterprise";
  if (workspace === "enterprise" && !hasEnterprise) workspace = "website";

  // A group is open if it holds the current page, unless the user toggled it.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const isGroupOpen = (group: NavGroup) =>
    toggled[group.label] ?? group.items.some((item) => item.href === activeHref);

  // Mobile drawer: open only for the page it was opened on, so it closes on navigation.
  const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null);
  const menuOpen = menuOpenAt === pathname;

  const allowed = canViewPath(permissions, user.role, pathname);

  async function logOut() {
    await fetch("/api/admin/session", { method: "DELETE" });
    clearAdminToken();
    router.push("/admin/login");
  }

  function renderLink(item: NavItem) {
    const Icon = item.icon;
    const active = item.href === activeHref;
    return (
      <Link key={item.href} href={item.href} className={`side-link${active ? " active" : ""}`} aria-current={active ? "page" : undefined}>
        <Icon />
        <span>{item.label}</span>
      </Link>
    );
  }

  return (
    <div className="admin-shell side-shell">
      {menuOpen && <button type="button" className="side-backdrop" aria-label="Close menu" onClick={() => setMenuOpenAt(null)} />}
      <aside className={`side${menuOpen ? " open" : ""}`} aria-label="Main navigation">
        <div className="side-brand">
          <Image src="/CIKET1.PNG" alt="CIKETTECH" width={36} height={36} priority />
          <div>
            <strong>CIKETTECH</strong>
            <span>Admin Portal</span>
          </div>
          <button type="button" className="side-close" aria-label="Close menu" onClick={() => setMenuOpenAt(null)}>
            <CloseIcon />
          </button>
        </div>

        {hasEnterprise && hasWebsite && (
          <div className="side-switch" role="tablist" aria-label="Workspace">
            {(["enterprise", "website"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={workspace === value}
                className={workspace === value ? "selected" : undefined}
                onClick={() => setWorkspaceChoice({ workspace: value, at: pathname })}
              >
                {value === "enterprise" ? "Enterprise" : "Website"}
              </button>
            ))}
          </div>
        )}

        <nav className="side-nav">
          {workspace === "enterprise" ? (
            <>
              {enterpriseHome && renderLink(enterpriseHome)}
              {groups.map((group) => {
                const open = isGroupOpen(group);
                const containsActive = group.items.some((item) => item.href === activeHref);
                return (
                  <div className={`side-group${open ? " open" : ""}`} key={group.label}>
                    <button
                      type="button"
                      className={`side-group-toggle${containsActive ? " has-active" : ""}`}
                      aria-expanded={open}
                      onClick={() => setToggled((current) => ({ ...current, [group.label]: !open }))}
                    >
                      <span>{group.label}</span>
                      <ChevronDownIcon />
                    </button>
                    {open && <div className="side-group-items">{group.items.map(renderLink)}</div>}
                  </div>
                );
              })}
            </>
          ) : (
            websiteItems.map(renderLink)
          )}
        </nav>

        <div className="side-footer">
          <Link href="/admin/settings" className="side-user">
            <span className="side-avatar">{(user.name || user.email).charAt(0).toUpperCase()}</span>
            <span>
              <strong>{user.name || user.email}</strong>
              <small>{user.role}</small>
            </span>
          </Link>
          <button type="button" className="side-logout" onClick={logOut} aria-label="Log out" title="Log out">
            <LogoutIcon />
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <button type="button" className="side-menu-btn" aria-label="Open menu" onClick={() => setMenuOpenAt(pathname)}>
            <MenuIcon />
          </button>
          <label className="admin-topbar-search">
            <SearchIcon />
            <span className="sr-only">Search admin portal</span>
            <input type="search" placeholder="Search..." aria-label="Search admin portal" />
          </label>
          <div className="admin-topbar-actions">
            <ThemeToggle className="admin-lang-btn" />
            <LangButton className="admin-lang-btn" />
          </div>
        </header>

        <SessionProvider value={{ role: user.role, email: user.email, permissions }}>
          <div className="admin-content">
            {allowed ? children : (
              <section className="admin-card ent-no-access" role="alert">
                <ShieldLockIcon />
                <h1>You don&apos;t have access to this page</h1>
                <p>Your role ({user.role}) can&apos;t open this part of the portal. Ask an Administrator if you need access.</p>
                <Link className="primary-button admin-new-btn" href={homePathFor(user.role)}>Go to my start page</Link>
              </section>
            )}
          </div>
        </SessionProvider>
      </div>
    </div>
  );
}
