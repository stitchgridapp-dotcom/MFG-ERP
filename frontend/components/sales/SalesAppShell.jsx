"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  CalendarClock,
  CheckSquare,
  ChevronRight,
  LayoutGrid,
  MapPin,
  Package,
  UserRound,
  Users
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { BrandLogoMark } from "@/components/AuthIllustrations";

export const SALES_NAV_ITEMS = [
  { href: "/sales/dashboard", label: "Dashboard", icon: LayoutGrid },
  { href: "/sales/clients", label: "Clients & Enquiries", icon: Users },
  { href: "/sales/follow-ups", label: "Meetings & Follow-ups", icon: CalendarClock },
  { href: "/sales/orders", label: "Order Management", icon: Package },
  { href: "/sales/tracking", label: "Order Tracking", icon: MapPin },
  { href: "/sales/tasks", label: "Daily Tasks", icon: CheckSquare },
  { href: "/sales/reports", label: "Sales Reports", icon: BarChart3 },
  { href: "/hr/account", label: "Profile & Notifications", icon: UserRound }
];

const SALES_MOBILE_TABS = [
  { href: "/sales/dashboard", label: "Home", icon: LayoutGrid },
  { href: "/sales/clients", label: "Clients", icon: Users },
  { href: "/sales/orders", label: "Orders", icon: Package },
  { href: "/sales/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/hr/account", label: "Profile", icon: UserRound }
];

export default function SalesAppShell({ children, title, subtitle, hidePageHeader = false }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <main className="hr-loading-screen">
        <BrandLogoMark size={40} />
        <p>Loading MFG ERP Sales Workspace…</p>
      </main>
    );
  }

  const isNavActive = (href) => pathname === href || pathname.startsWith(href + "/");
  const activeItem = SALES_NAV_ITEMS.find((item) => isNavActive(item.href));
  const breadcrumbLabel = title || activeItem?.label || "Dashboard";

  return (
    <div className="hr-shell">
      <aside className="hr-sidebar" aria-label="Sales navigation">
        <Link href="/sales/dashboard" className="hr-sidebar-brand">
          <span className="hr-brand-badge">
            <img src="/mfg-erp-mark.svg" alt="MFG ERP logo" />
          </span>
          <span className="hr-brand-meta">
            <strong>MFG ERP</strong>
            <span>Sales Workspace</span>
          </span>
        </Link>

        <p className="hr-nav-section-label">Workspace</p>
        <nav className="hr-nav-list">
          <ul>
            {SALES_NAV_ITEMS.map(({ href, label, icon: Icon }) => {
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
        <header className="hr-topbar">
          <div className="hr-topbar-inner">
            <Link href="/sales/dashboard" className="hr-topbar-mobile-brand">
              <span className="hr-brand-badge">
                <img src="/mfg-erp-mark.svg" alt="MFG ERP logo" />
              </span>
              <span className="hr-brand-meta">
                <strong>MFG ERP</strong>
              </span>
            </Link>

            <div className="hr-breadcrumb">
              <LayoutGrid size={17} />
              <span>Sales Workspace</span>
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
          {!hidePageHeader && (title || subtitle) && (
            <header className="hr-page-header">
              <div>
                {title && <h1>{title}</h1>}
                {subtitle && <p>{subtitle}</p>}
              </div>
            </header>
          )}
          {children}
        </main>
      </div>

      <nav aria-label="Sales mobile navigation" className="hr-mobile-bottom-nav">
        {SALES_MOBILE_TABS.map(({ href, label, icon: Icon }) => {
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
      </nav>
    </div>
  );
}
