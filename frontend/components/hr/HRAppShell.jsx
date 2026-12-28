"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  Calendar,
  CheckSquare,
  ChevronRight,
  LayoutGrid,
  Menu,
  Search,
  UserCheck,
  UserPlus,
  UserRound,
  Users,
  Wallet,
  X
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { BrandLogoMark } from "@/components/AuthIllustrations";

export const HR_NAV_ITEMS = [
  { href: "/hr/dashboard", label: "Overview", icon: LayoutGrid, perms: ["hr.dashboard.view", "hr.read"] },
  { href: "/hr/employees", label: "Employees", icon: Users, perms: ["hr.employees.view", "hr.employees.manage", "hr.read"] },
  { href: "/hr/employees/new", label: "Add Employee", icon: UserPlus, perms: ["hr.employees.create", "hr.employees.manage", "employees.manage"] },
  { href: "/hr/leaves", label: "Leave Management", icon: Calendar, perms: ["hr.leaves.view", "hr.leaves.create", "hr.read"] },
  { href: "/hr/payroll", label: "Payroll", icon: Wallet, perms: ["hr.payroll.view", "hr.read"] },
  { href: "/hr/tasks", label: "Daily Tasks", icon: CheckSquare, perms: ["hr.tasks.view", "tasks.read"] },
  { href: "/hr/departments", label: "Departments", icon: Building2, perms: ["hr.departments.manage", "hr.employees.view", "hr.read"] },
  { href: "/hr/recruitment", label: "Recruitment", icon: UserCheck, perms: ["hr.recruitment.view", "hr.read"] },
  { href: "/hr/account", label: "My Account", icon: UserRound, perms: ["hr.dashboard.view", "hr.employees.view", "hr.leaves.view", "hr.tasks.view", "hr.read"] },
];

const MOBILE_BOTTOM_TABS = [
  { href: "/hr/dashboard", label: "Home", icon: LayoutGrid },
  { href: "/hr/employees", label: "People", icon: Users },
  { href: "/hr/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/hr/leaves", label: "Leaves", icon: Calendar },
  { href: "/hr/account", label: "Profile", icon: UserRound }
];

const ACCOUNT_MOBILE_TABS = [
  { href: "/hr/dashboard", label: "Home", icon: LayoutGrid },
  { href: "/hr/employees", label: "Employees", icon: Users },
  { href: "/hr/recruitment", label: "Recruitment", icon: UserCheck },
  { href: "/hr/account", label: "Profile", icon: UserRound }
];

export default function HRAppShell({ children, title, subtitle, actions = null, hidePageHeader = false, mobileHidePageHeader = false, floatingAction = null }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, hasPermission } = useAuth();
  const [modal, setModal] = useState(null); // null | "search" | "profile" | "more"
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/");
    }
  }, [loading, user, router]);

  useEffect(() => {
    setModal(null);
  }, [pathname]);

  if (loading || !user) {
    return (
      <main className="hr-loading-screen">
        <BrandLogoMark size={40} />
        <p>Loading MFG ERP HR Workspace…</p>
      </main>
    );
  }

  const visibleNav = HR_NAV_ITEMS.filter(
    (item) => hasPermission("*") || item.perms.some((p) => hasPermission(p))
  );
  const isAccountPage = pathname === "/hr/account" || pathname.startsWith("/hr/account/");

  const isNavActive = (href) => {
    if (href === "/hr/employees" && pathname === "/hr/employees/new") return false;
    return pathname === href || (href !== "/hr/dashboard" && pathname.startsWith(href + "/"));
  };

  const activeItem = visibleNav.find((item) => isNavActive(item.href));
  const breadcrumbLabel = title || activeItem?.label || "Overview";
  const initials = (user.fullName || user.email || "HR")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const filteredModules = visibleNav.filter((m) =>
    m.label.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div className={`hr-shell ${pathname === "/hr/employees" ? "hr-employee-directory-shell" : ""} ${pathname === "/hr/employees/new" ? "hr-employee-create-shell" : ""}`}>
      {/* Desktop Sidebar (#073d3b, 232px) */}
      <aside className="hr-sidebar" aria-label="Workspace navigation">
        <Link href="/hr/dashboard" className="hr-sidebar-brand">
          <span className="hr-brand-badge">
            <img src="/mfg-erp-mark.svg" alt="MFG ERP logo" />
          </span>
          <span className="hr-brand-meta">
            <strong>MFG ERP</strong>
            <span>HR Workspace</span>
          </span>
        </Link>

        <p className="hr-nav-section-label">Workspace</p>
        <nav className="hr-nav-list">
          <ul>
            {visibleNav.filter(({ href }) => href !== "/hr/employees/new").map(({ href, label, icon: Icon }) => {
              const active = isNavActive(href);
              return (
                <li key={href}>
                  <Link href={href} className={`hr-nav-link ${active ? "hr-nav-link-active" : ""}`}>
                    <Icon size={18} strokeWidth={1.8} />
                    <span>{label}</span>
                    {active && <span className="hr-nav-dot" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

      </aside>

      <div className="hr-main-wrap">
        {/* Top Toolbar */}
        <header className="hr-topbar">
          <div className="hr-topbar-inner">
            <div className="hr-topbar-mobile-brand">
              <Link href="/hr/dashboard" className="hr-topbar-mobile-brand">
                <span className="hr-brand-badge">
                  <img src="/mfg-erp-mark.svg" alt="MFG ERP logo" />
                </span>
                <span className="hr-brand-meta">
                  <strong>MFG ERP</strong>
                </span>
              </Link>
            </div>

            <div className="hr-breadcrumb">
              <LayoutGrid size={17} />
              <span>HR Workspace</span>
              <ChevronRight size={15} />
              <strong>{breadcrumbLabel}</strong>
            </div>

            <div className="hr-topbar-actions">
              <Link href="/hr/notifications" className="hr-tool-btn" aria-label="Notifications">
                <Bell size={19} />
                <span className="hr-bell-dot" />
              </Link>
            </div>
          </div>
        </header>

        <main className="hr-main-content">
          {!hidePageHeader && (title || actions) && (
            <header className={`hr-page-header ${mobileHidePageHeader ? "hr-page-header-mobile-hidden" : ""}`}>
              <div>
                {title && <h1>{title}</h1>}
                {subtitle && <p>{subtitle}</p>}
              </div>
              {actions && <div className="hr-page-actions">{actions}</div>}
            </header>
          )}
          {children}
        </main>
      </div>

      {floatingAction}

      {/* Mobile Bottom Navigation */}
      <nav aria-label="Mobile navigation" className="hr-mobile-bottom-nav">
        {isAccountPage ? (
          ACCOUNT_MOBILE_TABS.map(({ href, label, icon: Icon }) => {
            const active = isNavActive(href);
            return (
              <Link key={href} href={href} className={`hr-bottom-tab ${active ? "hr-bottom-tab-active" : ""}`}>
                <span className="hr-bottom-pill">
                  <Icon size={19} />
                </span>
                <span>{label}</span>
              </Link>
            );
          })
        ) : (
          <>
            {MOBILE_BOTTOM_TABS.map(({ href, label, icon: Icon }) => {
              const active = isNavActive(href);
              return (
                <Link key={href} href={href} className={`hr-bottom-tab ${active ? "hr-bottom-tab-active" : ""}`}>
                  <span className="hr-bottom-pill">
                    <Icon size={19} />
                  </span>
                  <span>{label}</span>
                </Link>
              );
            })}
          </>
        )}
      </nav>

      {/* Modals (Search / Profile / More Modules) */}
      {modal && (
        <div className="hr-modal-backdrop" onClick={() => setModal(null)}>
          <div className="hr-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="hr-modal-header">
              <h2>
                {modal === "search"
                  ? "Search workspace"
                  : modal === "profile"
                  ? "Profile"
                  : "HR Modules"}
              </h2>
              <button type="button" className="hr-tool-btn" onClick={() => setModal(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            {modal === "search" && (
              <>
                <input
                  autoFocus
                  className="hr-input"
                  placeholder="Jump to HR module…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <div className="hr-divide-list" style={{ marginTop: "12px" }}>
                  {filteredModules.map(({ href, label, icon: Icon }) => (
                    <Link key={href} href={href} className="hr-info-row">
                      <span className="hr-tile-icon hr-tile-sm hr-tone-mint">
                        <Icon size={17} />
                      </span>
                      <div className="hr-info-row-body">
                        <strong>{label}</strong>
                      </div>
                      <ChevronRight size={16} color="var(--hr-muted)" />
                    </Link>
                  ))}
                </div>
              </>
            )}

            {modal === "profile" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <span className="hr-avatar" style={{ width: "48px", height: "48px" }}>
                    {initials}
                  </span>
                  <div>
                    <strong style={{ display: "block" }}>{user.fullName || "HR User"}</strong>
                    <span style={{ fontSize: "13px", color: "var(--hr-muted)" }}>
                      {user.email} · {(user.roles || []).join(", ") || "Employee"}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {modal === "more" && (
              <>
                <Link href="/hr/account" className="hr-info-row hr-more-profile">
                  <span className="hr-avatar">{initials}</span>
                  <div className="hr-info-row-body">
                    <strong>{user.fullName || "HR User"}</strong>
                    <span>{user.email}</span>
                  </div>
                  <ChevronRight size={16} />
                </Link>
                <div className="hr-quick-grid">
                {visibleNav.map(({ href, label, icon: Icon }) => (
                  <Link key={href} href={href} className="hr-quick-tile">
                    <span className="hr-tile-icon hr-tile-sm hr-tone-mint">
                      <Icon size={17} />
                    </span>
                    <div>
                      <strong>{label}</strong>
                    </div>
                  </Link>
                ))}
                <Link href="/hr/notifications" className="hr-quick-tile">
                  <span className="hr-tile-icon hr-tile-sm hr-tone-amber">
                    <Bell size={17} />
                  </span>
                  <div>
                    <strong>Notifications</strong>
                  </div>
                </Link>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
