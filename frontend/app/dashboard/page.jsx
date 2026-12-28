"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Boxes,
  CheckCircle2,
  ClipboardList,
  PackageCheck,
  ShieldCheck,
  Users
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import AppShell from "@/components/layout/AppShell";

export default function DashboardPage() {
  const { user, loading, hasPermission } = useAuth();
  const [health, setHealth] = useState(null);
  const [overview, setOverview] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [notifications, setNotifications] = useState({ items: [], unreadCount: 0 });
  const [refreshing, setRefreshing] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!user) return;
    const jobs = [
      apiFetch("/health").then(setHealth).catch(() => setHealth({ status: "unreachable" }))
    ];

    if (hasPermission("reports.read")) {
      jobs.push(
        apiFetch("/erp/reports/overview").then(setOverview).catch(() => setOverview(null))
      );
    }

    if (hasPermission("tasks.read")) {
      jobs.push(
        apiFetch("/tasks")
          .then((data) =>
            setTasks(Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [])
          )
          .catch(() => setTasks([]))
      );
    }

    if (hasPermission("notifications.read")) {
      jobs.push(
        apiFetch("/erp/notifications?pageSize=5")
          .then((data) =>
            setNotifications({
              items: data?.items || [],
              unreadCount: data?.unreadCount || 0
            })
          )
          .catch(() => setNotifications({ items: [], unreadCount: 0 }))
      );
    }

    await Promise.all(jobs);
  }, [user, hasPermission]);

  useEffect(() => {
    if (!loading && user) {
      loadWorkspace();
    }
  }, [loading, user, loadWorkspace]);

  async function handleRefresh() {
    setRefreshing(true);
    await loadWorkspace();
    setRefreshing(false);
  }

  const metrics = overview
    ? [
        {
          icon: PackageCheck,
          label: "Sales Orders",
          value: overview.orders?.total ?? 0,
          sub: `${overview.orders?.open ?? 0} open`
        },
        {
          icon: Users,
          label: "Active Employees",
          value: overview.activeEmployees ?? 0,
          sub: "Workforce"
        },
        {
          icon: Boxes,
          label: "Active Materials",
          value: overview.activeMaterials ?? 0,
          sub: `${overview.dispatches ?? 0} dispatches`
        },
        {
          icon: CheckCircle2,
          label: "Completed Payments",
          value: `₹${Number(overview.completedPayments || 0).toLocaleString("en-IN")}`,
          sub: `${overview.invoices?.count ?? 0} invoices`
        }
      ]
    : [];

  return (
    <AppShell healthStatus={health} onRefresh={handleRefresh} refreshing={refreshing}>
      {user && (
        <>
          <div className="dash-welcome-card">
            <div>
              <p className="dash-eyebrow">AUTHENTICATED SESSION</p>
              <h1>Welcome back, {user.fullName || user.email}</h1>
              <p className="dash-subtitle">
                Signed in as <strong>{user.email}</strong> · Roles:{" "}
                <span>{(user.roles || []).join(", ") || "Employee"}</span>
              </p>
            </div>
            <div className="dash-badge">
              <ShieldCheck size={18} />
              <span>JWT + Refresh Rotation Active</span>
            </div>
          </div>

          {metrics.length > 0 ? (
            <div className="dash-metrics-grid">
              {metrics.map(({ icon: Icon, label, value, sub }) => (
                <article key={label} className="dash-metric">
                  <Icon size={20} />
                  <div>
                    <span>{label}</span>
                    <strong>{value}</strong>
                    <small>{sub}</small>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="dash-info-banner">
              <ShieldCheck size={18} />
              <span>
                Your account is authenticated. Operational KPIs appear automatically when{" "}
                <code>reports.read</code> permission is assigned.
              </span>
            </div>
          )}

          {((user.roles || []).includes("OWNER") || (user.roles || []).includes("ADMIN") || (user.permissions || []).includes("users.manage")) && (
            <section className="dash-panel owner-management-entry">
              <div><h2>User &amp; Role Management</h2><p className="dash-empty">Create Admin and HR accounts and manage company access.</p></div>
              <a className="dash-logout-btn" href="/dashboard/users">Manage users</a>
            </section>
          )}

          <div className="dash-panels">
            <section className="dash-panel">
              <header>
                <ClipboardList size={18} />
                <h2>Daily Tasks</h2>
              </header>
              {tasks.length === 0 ? (
                <p className="dash-empty">No daily tasks assigned or visible for your role.</p>
              ) : (
                <ul className="dash-list">
                  {tasks.slice(0, 6).map((task) => (
                    <li key={task.id}>
                      <strong>{task.title || task.summary || "Task"}</strong>
                      <span>{task.status || "PENDING"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="dash-panel">
              <header>
                <Bell size={18} />
                <h2>Notifications ({notifications.unreadCount})</h2>
              </header>
              {notifications.items.length === 0 ? (
                <p className="dash-empty">You are all caught up.</p>
              ) : (
                <ul className="dash-list">
                  {notifications.items.map((item) => (
                    <li key={item.id}>
                      <strong>{item.title || item.message || "Notification"}</strong>
                      <span>{item.readAt ? "Read" : "Unread"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </AppShell>
  );
}
