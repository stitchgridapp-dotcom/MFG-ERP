"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  CalendarClock,
  CheckSquare,
  ChevronRight,
  UserCheck,
  Users
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import HRAppShell from "@/components/hr/HRAppShell";
import {
  EmptyState,
  ErrorBanner,
  HeroArt,
  LoadingSkeleton,
  StatCard,
  TileIcon,
  WorkforceChart
} from "@/components/hr/HrPrimitives";

export default function HRDashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [activities, setActivities] = useState([]);
  const [pendingLeaves, setPendingLeaves] = useState([]);
  const [trends, setTrends] = useState([]);
  const [period, setPeriod] = useState(6);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [s, d, a, t, l] = await Promise.all([
        apiFetch("/hr/dashboard/summary"),
        apiFetch("/hr/dashboard/department-distribution"),
        apiFetch("/hr/dashboard/recent-activities"),
        apiFetch(`/hr/dashboard/workforce-trends?months=${period}`),
        apiFetch("/hr/leaves?status=PENDING&pageSize=3").catch(() => ({ items: [] }))
      ]);
      setSummary(s);
      setDepartments(d || []);
      setActivities(a || []);
      setTrends(t || []);
      setPendingLeaves(l?.items || []);
    } catch (err) {
      setError(err.message || "Unable to load HR Dashboard.");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  const firstName = (user?.fullName || "Team").split(" ")[0];
  return (
    <HRAppShell hidePageHeader>
      {/* Hero Banner matching code.zip */}
      <section className="hr-hero-banner">
        <HeroArt />
        <div className="hr-hero-content">
          <span className="hr-hero-pill">
            <i />
            PEOPLE OPERATIONS
          </span>
          <h1>Welcome back, {firstName}</h1>
          <p>Here&apos;s what&apos;s happening across your workforce today.</p>
        </div>
        <span className="hr-hero-date">
          <Calendar size={15} />
          {new Date().toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
            year: "numeric"
          })}
        </span>
      </section>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <>
          {/* Primary 4 KPI Cards (code.zip layout — overlaps hero on mobile) */}
          <section aria-label="Key workforce metrics" className="hr-kpi-grid hr-kpi-grid-overlap">
            <StatCard
              label="Total Employees"
              value={summary?.totalEmployees ?? 0}
              hint="Current workforce"
              icon={Users}
              tone="mint"
              trend
              href="/hr/employees"
            />
            <StatCard
              label="Active Employees"
              value={summary?.activeEmployees ?? 0}
              hint={
                summary?.totalEmployees
                  ? `${Math.round((summary.activeEmployees / summary.totalEmployees) * 100)}% of workforce`
                  : "0% of workforce"
              }
              icon={UserCheck}
              tone="blue"
              href="/hr/employees?status=ACTIVE"
            />
            <StatCard
              label="Pending Leaves"
              value={summary?.pendingLeaves ?? 0}
              hint={summary?.pendingLeaves ? "Needs review" : "All caught up"}
              icon={CalendarClock}
              tone="amber"
              href="/hr/leaves/pending"
            />
            <StatCard
              label="Open Daily Tasks"
              value={summary?.openTasks ?? 0}
              hint="Active & assigned"
              icon={CheckSquare}
              tone="blue"
              href="/hr/tasks"
            />
          </section>

          {/* Workforce overview */}
          <WorkforceChart series={trends} period={period} onPeriod={setPeriod} />

          {/* Pending approvals and recent activity */}
          <div className="hr-dash-split">
            <section className="hr-panel">
              <div className="hr-card-header">
                <div>
                  <h2>Pending approvals</h2>
                  <p className="hr-card-subtitle">
                    {summary?.pendingLeaves
                      ? `${summary.pendingLeaves} leave requests need review`
                      : "All caught up"}
                  </p>
                </div>
                <Link href="/hr/leaves/pending" className="hr-text-action">
                  Review all <ChevronRight size={15} />
                </Link>
              </div>
              {pendingLeaves.length === 0 ? (
                <EmptyState title="No pending leave requests" />
              ) : (
                <div className="hr-divide-list">
                  {pendingLeaves.map((req) => (
                    <Link key={req.id} href={`/hr/leaves/${req.id}`} className="hr-info-row">
                      <TileIcon icon={CalendarClock} tone="amber" small />
                      <div className="hr-info-row-body">
                        <strong>{req.employee?.fullName}</strong>
                        <span>
                          {req.leaveType?.name} · {req.totalDays}d
                        </span>
                      </div>
                      <ChevronRight size={16} color="var(--hr-muted)" />
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section className="hr-panel">
              <div className="hr-card-header">
                <div>
                  <h2>Recent activity</h2>
                  <p className="hr-card-subtitle">Latest workspace changes</p>
                </div>
              </div>
              {activities.length === 0 ? (
                <EmptyState title="No recent activity" />
              ) : (
                <div className="hr-divide-list">
                  {activities.slice(0, 4).map((log) => (
                    <div key={log.id} className="hr-info-row">
                      <TileIcon icon={UserCheck} tone="mint" small />
                      <div className="hr-info-row-body">
                        <strong>
                          {log.action} {log.entityType}
                        </strong>
                        <span>{log.actor?.fullName || "System"}</span>
                      </div>
                      <span style={{ fontSize: "12px", color: "var(--hr-muted)" }}>
                        {new Date(log.createdAt).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

          </div>

          {/* Department-wise Employee Distribution */}
          <section className="hr-panel hr-department-panel">
            <div className="hr-card-header hr-department-header">
              <div>
                <h2>Department Distribution</h2>
                <p className="hr-card-subtitle">Employee count by department</p>
              </div>
            </div>
            {departments.length === 0 ? (
              <EmptyState title="No departments found" />
            ) : (() => {
              const palette = ["#087F6B", "#62D9B5", "#F4C400", "#2798E8", "#A879E8", "#59CFE0", "#9AA3AA", "#E69A63", "#D77BAA", "#7B91C8"];
              const total = departments.reduce((sum, d) => sum + (Number(d.employeeCount) || 0), 0);
              let cursor = 0;
              const segments = departments.map((d, index) => {
                const count = Math.max(0, Number(d.employeeCount) || 0);
                const start = cursor;
                cursor += total ? (count / total) * 100 : 0;
                return { ...d, count, color: palette[index % palette.length], start, end: cursor };
              });
              const donut = total
                ? `conic-gradient(${segments.map((d) => `${d.color} ${d.start}% ${d.end}%`).join(", ")})`
                : "conic-gradient(#E7ECEB 0% 100%)";
              const maxCount = Math.max(1, ...segments.map((d) => d.count));
              return (
                <div className="hr-department-layout">
                  <div className="hr-department-donut-wrap">
                    <div className="hr-department-donut" style={{ background: donut }}>
                      <div className="hr-department-donut-center">
                        <strong>{total}</strong>
                        <span>Employees</span>
                      </div>
                    </div>
                  </div>
                  <div className="hr-department-list">
                    <div className="hr-department-list-head">
                      <span>Department</span>
                      <span>Employees</span>
                      <span aria-hidden="true"></span>
                    </div>
                    {segments.map((d) => (
                      <div className="hr-department-row" key={d.id}>
                        <span className="hr-department-dot" style={{ background: d.color }} />
                        <strong title={d.name}>{d.name}</strong>
                        <b>{d.count}</b>
                        <span className="hr-department-track">
                          <span style={{ width: `${(d.count / maxCount) * 100}%`, background: d.color }} />
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </section>
        </>
      )}
    </HRAppShell>
  );
}
