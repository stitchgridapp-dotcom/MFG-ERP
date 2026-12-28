"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Activity, LogOut, RefreshCw } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { BrandLogoMark } from "@/components/AuthIllustrations";

export default function AppShell({
  children,
  healthStatus = null,
  onRefresh,
  refreshing = false
}) {
  const router = useRouter();
  const { user, loading, signOut } = useAuth();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <main className="dash-loading">
        <BrandLogoMark size={40} />
        <p>Opening your workspace…</p>
      </main>
    );
  }

  const isHealthy = healthStatus?.status === "ok" || healthStatus?.database === "up";

  return (
    <main className="dash-shell">
      <header className="dash-topbar">
        <div className="dash-brand">
          <BrandLogoMark size={36} />
          <div>
            <strong>MFG ERP</strong>
            <span>Connected Manufacturing Workspace</span>
          </div>
        </div>

        <div className="dash-actions">
          {healthStatus && (
            <span className={`dash-health ${isHealthy ? "dash-health-ok" : ""}`}>
              <Activity size={14} />
              API {healthStatus.status === "unreachable" ? "Offline" : "Connected"}
            </span>
          )}
          {onRefresh && (
            <button
              type="button"
              className="dash-icon-btn"
              onClick={onRefresh}
              disabled={refreshing}
              title="Refresh workspace"
            >
              <RefreshCw size={16} className={refreshing ? "spin" : ""} />
            </button>
          )}
          <button type="button" className="dash-logout-btn" onClick={signOut}>
            <LogOut size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <section className="dash-content">{children}</section>
    </main>
  );
}
