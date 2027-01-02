"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Filter,
  Flag,
  Folder,
  Layers,
  ListChecks,
  Search,
  ShoppingCart,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { EmptyState, ErrorBanner, LoadingSkeleton } from "@/components/hr/HrPrimitives";

function fmtDate(value) {
  if (!value) return "—";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function statusPillClass(status) {
  const s = String(status || "").toLowerCase();
  if (s === "completed") return "hr-wh-pill is-done";
  if (s === "in progress") return "hr-wh-pill is-prog";
  return "hr-wh-pill is-pend";
}

export default function EmployeeWorkHistoryPage() {
  const { employeeId } = useParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [range, setRange] = useState("30d");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [filterOpen, setFilterOpen] = useState(false);

  const [selectedClientId, setSelectedClientId] = useState(null);
  const [selectedProjectId, setSelectedProjectId] = useState(null);

  const load = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ range });
      const res = await apiFetch(`/hr/employees/${employeeId}/work-history?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err?.message || "Unable to load work history.");
    } finally {
      setLoading(false);
    }
  }, [employeeId, range]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onRealtime = (e) => {
      const evt = e?.detail?.event;
      if (
        evt === "sales:data:changed" ||
        evt === "hr:task:changed" ||
        evt === "sales:daily-work-log:changed"
      ) {
        load();
      }
    };
    window.addEventListener("mfg-realtime", onRealtime);
    return () => window.removeEventListener("mfg-realtime", onRealtime);
  }, [load]);

  const clients = useMemo(() => data?.clients || [], [data]);
  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      const matchSearch =
        !q || c.name.toLowerCase().includes(q) || c.clientCode.toLowerCase().includes(q);
      const matchStatus =
        statusFilter === "ALL" ||
        (statusFilter === "COMPLETED" && c.status === "Completed") ||
        (statusFilter === "IN_PROGRESS" && c.status === "In Progress") ||
        (statusFilter === "PENDING" && c.status === "Pending");
      return matchSearch && matchStatus;
    });
  }, [clients, search, statusFilter]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) || null,
    [clients, selectedClientId]
  );

  const selectedProject = useMemo(
    () => selectedClient?.projects?.find((p) => p.id === selectedProjectId) || null,
    [selectedClient, selectedProjectId]
  );

  const emp = data?.employee;
  const summary = data?.summary || {
    totalClients: 0,
    totalProjects: 0,
    totalOrders: 0,
    totalTasks: 0,
    completed: 0,
    pending: 0,
    overdue: 0,
  };

  const pageTitle = selectedProject
    ? "Project Details"
    : selectedClient
    ? "Client Work Status"
    : "Work History";

  const pageSubtitle = selectedProject
    ? `${selectedProject.projectCode} · ${selectedProject.name}`
    : selectedClient
    ? `${selectedClient.name} (${selectedClient.clientCode})`
    : "Complete work summary, clients and task status.";

  return (
    <HRAppShell title={pageTitle} subtitle={pageSubtitle}>
      <div className="hr-wh-wrap">
        {/* Top Back Navigation */}
        <div className="hr-wh-topbar">
          {selectedProject ? (
            <button
              type="button"
              onClick={() => setSelectedProjectId(null)}
              className="hr-wh-back-btn"
            >
              <ArrowLeft size={18} />
              <span>Back to Client Work Status</span>
            </button>
          ) : selectedClient ? (
            <button
              type="button"
              onClick={() => {
                setSelectedProjectId(null);
                setSelectedClientId(null);
              }}
              className="hr-wh-back-btn"
            >
              <ArrowLeft size={18} />
              <span>Back to Work History</span>
            </button>
          ) : (
            <Link href={`/hr/employees/${employeeId}`} className="hr-wh-back-btn">
              <ArrowLeft size={18} />
              <span>Back to Employee Profile</span>
            </Link>
          )}
        </div>

        <ErrorBanner message={error} onRetry={load} />

        {loading && !data ? (
          <section className="hr-card">
            <LoadingSkeleton rows={5} />
          </section>
        ) : selectedProject && selectedClient ? (
          /* ================= 3. PROJECT DETAILS VIEW ================= */
          <div className="hr-wh-stack">
            <section className="hr-wh-card hr-wh-proj-head">
              <div className="hr-wh-proj-head-left">
                <span className="hr-wh-folder-icon">
                  <Folder size={20} />
                </span>
                <div>
                  <h2>
                    {selectedProject.projectCode} – {selectedProject.name}
                  </h2>
                  <p>
                    Client: {selectedClient.name} ({selectedClient.clientCode})
                  </p>
                </div>
              </div>
              <span className={statusPillClass(selectedProject.status)}>
                {selectedProject.status}
              </span>
            </section>

            {/* Project Status Horizontal Stepper */}
            <section className="hr-wh-card">
              <h3 className="hr-wh-section-title">Project Status</h3>
              <div className="hr-wh-stepper">
                {(selectedProject.stages || []).map((st, idx) => {
                  const isDone = st.status === "COMPLETED";
                  const isProg = st.status === "IN_PROGRESS";
                  return (
                    <div key={st.id || st.stageKey} className="hr-wh-step">
                      {idx > 0 && (
                        <span
                          className={`hr-wh-step-line ${isDone || isProg ? "is-active" : ""}`}
                        />
                      )}
                      <span
                        className={`hr-wh-step-dot ${
                          isDone ? "is-done" : isProg ? "is-prog" : "is-pend"
                        }`}
                      >
                        {isDone ? <Check size={13} strokeWidth={3} /> : idx + 1}
                      </span>
                      <span className="hr-wh-step-label">{st.stageLabel}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Completion / Current Stage Banner */}
            {selectedProject.status === "Completed" ? (
              <section className="hr-wh-banner is-done">
                <span className="hr-wh-banner-icon">
                  <CheckCircle2 size={20} />
                </span>
                <div>
                  <strong>Project Completed</strong>
                  <p>All stages are completed and the project has been successfully closed.</p>
                </div>
              </section>
            ) : (
              <section className="hr-wh-banner is-prog">
                <span className="hr-wh-banner-icon">
                  <Clock size={20} />
                </span>
                <div>
                  <strong>Current Stage: {selectedProject.currentStage}</strong>
                  <p>
                    {selectedProject.progressPercent}% complete ·{" "}
                    {selectedProject.completedCount} of {selectedProject.tasksCount} stages
                    completed.
                  </p>
                </div>
              </section>
            )}

            {/* Key Details */}
            <section className="hr-wh-card">
              <h3 className="hr-wh-section-title">Key Details</h3>
              <div className="hr-wh-kv-list">
                <div className="hr-wh-kv-row">
                  <span className="hr-wh-kv-label">
                    <Calendar size={15} /> Start Date
                  </span>
                  <span className="hr-wh-kv-val">{fmtDate(selectedProject.startDate)}</span>
                </div>
                <div className="hr-wh-kv-row">
                  <span className="hr-wh-kv-label">
                    <Calendar size={15} /> Due Date
                  </span>
                  <span className="hr-wh-kv-val">{fmtDate(selectedProject.dueDate)}</span>
                </div>
                <div className="hr-wh-kv-row">
                  <span className="hr-wh-kv-label">
                    <TrendingUp size={15} /> Progress
                  </span>
                  <span className="hr-wh-kv-val" style={{ color: "#075e59" }}>
                    {selectedProject.progressPercent}%
                  </span>
                </div>
                <div className="hr-wh-kv-row">
                  <span className="hr-wh-kv-label">
                    <Target size={15} /> Current Stage
                  </span>
                  <span className="hr-wh-kv-val">{selectedProject.currentStage}</span>
                </div>
                <div className="hr-wh-kv-row">
                  <span className="hr-wh-kv-label">
                    <Flag size={15} /> Project Status
                  </span>
                  <span className={statusPillClass(selectedProject.status)}>
                    {selectedProject.status}
                  </span>
                </div>
              </div>
            </section>
          </div>
        ) : selectedClient ? (
          /* ================= 2. CLIENT WORK STATUS VIEW ================= */
          <div className="hr-wh-stack">
            <section className="hr-wh-card">
              <div className="hr-wh-client-hero">
                <span className="hr-wh-building-icon">
                  <Building2 size={20} />
                </span>
                <div>
                  <h2>{selectedClient.name}</h2>
                  <p>Client ID: {selectedClient.clientCode}</p>
                </div>
              </div>

              <div className="hr-wh-client-stats-3">
                <div className="hr-wh-mini-stat">
                  <Layers size={17} color="#075e59" />
                  <div>
                    <span>Project(s)</span>
                    <strong>{selectedClient.projectsCount}</strong>
                  </div>
                </div>
                <div className="hr-wh-mini-stat">
                  <ShoppingCart size={17} color="#075e59" />
                  <div>
                    <span>Order(s)</span>
                    <strong>{selectedClient.ordersCount}</strong>
                  </div>
                </div>
                <div className="hr-wh-mini-stat">
                  <ListChecks size={17} color="#075e59" />
                  <div>
                    <span>Total Tasks</span>
                    <strong>{selectedClient.totalTasks}</strong>
                  </div>
                </div>
              </div>
            </section>

            {/* Overall Progress Card */}
            <section className="hr-wh-card">
              <div className="hr-wh-prog-head">
                <h3>Overall Progress</h3>
                <strong>{selectedClient.progressPercent}%</strong>
              </div>
              <div className="hr-wh-bar-track">
                <div
                  className="hr-wh-bar-fill"
                  style={{ width: `${selectedClient.progressPercent}%` }}
                />
              </div>

              <div className="hr-wh-3box-grid">
                <div className="hr-wh-3box is-done">
                  <CheckCircle2 size={18} />
                  <strong>{selectedClient.completedTasks}</strong>
                  <span>Completed</span>
                </div>
                <div className="hr-wh-3box is-pend">
                  <Clock size={18} />
                  <strong>{selectedClient.pendingTasks}</strong>
                  <span>Pending</span>
                </div>
                <div className="hr-wh-3box is-over">
                  <AlertTriangle size={18} />
                  <strong>{selectedClient.overdueCount}</strong>
                  <span>Overdue</span>
                </div>
              </div>
            </section>

            {/* Project-wise Status */}
            <section className="hr-wh-section">
              <h3 className="hr-wh-section-title">Project-wise Status</h3>
              {selectedClient.projects.length === 0 ? (
                <div className="hr-wh-card">
                  <EmptyState
                    title="No projects yet"
                    description="Projects created for this client in Sales will appear here automatically."
                  />
                </div>
              ) : (
                <div className="hr-wh-list">
                  {selectedClient.projects.map((proj) => (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => setSelectedProjectId(proj.id)}
                      className="hr-wh-project-card"
                    >
                      <span className="hr-wh-folder-icon">
                        <Folder size={19} />
                      </span>
                      <div className="hr-wh-proj-mid">
                        <div className="hr-wh-proj-top">
                          <strong>
                            {proj.projectCode} – {proj.name}
                          </strong>
                        </div>
                        <p className="hr-wh-proj-orders">
                          Order: {proj.orderNumbers?.length ? proj.orderNumbers.join(", ") : "—"}
                        </p>
                        <div className="hr-wh-proj-counts">
                          <span>Tasks: {proj.tasksCount}</span>
                          <span>Completed: {proj.completedCount}</span>
                          <span>Pending: {proj.pendingCount}</span>
                        </div>
                      </div>
                      <span className={statusPillClass(proj.status)}>{proj.status}</span>
                      <ChevronRight size={18} color="#71817e" />
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Work Updates */}
            <section className="hr-wh-section">
              <h3 className="hr-wh-section-title">Recent Work Updates</h3>
              <div className="hr-wh-card">
                {selectedClient.recentUpdates?.length ? (
                  <div className="hr-wh-updates-list">
                    {selectedClient.recentUpdates.map((upd) => (
                      <div key={upd.id} className="hr-wh-update-row">
                        <span
                          className={`hr-wh-update-dot ${
                            upd.status === "Completed" ? "is-done" : "is-pend"
                          }`}
                        >
                          {upd.status === "Completed" ? (
                            <Check size={12} strokeWidth={3} />
                          ) : (
                            <Clock size={12} />
                          )}
                        </span>
                        <span className="hr-wh-update-text">
                          <strong>{fmtDate(upd.date)}</strong> – {upd.title}
                        </span>
                        <span className={statusPillClass(upd.status)}>{upd.status}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: 13.5, color: "#6a7874" }}>
                    No recent stage or follow-up updates yet.
                  </p>
                )}
              </div>
            </section>
          </div>
        ) : (
          /* ================= 1. WORK HISTORY OVERVIEW ================= */
          <div className="hr-wh-stack">
            {/* Employee Summary Header + Date Range */}
            <section className="hr-wh-card">
              <div className="hr-wh-emp-row">
                <div className="hr-wh-emp-left">
                  <span className="hr-wh-emp-avatar">
                    {(emp?.fullName || "E").charAt(0).toUpperCase()}
                  </span>
                  <div>
                    <h2>{emp?.fullName || "Employee"}</h2>
                    <p>
                      {emp?.employeeCode} · {emp?.designation} · {emp?.departmentCode}
                    </p>
                  </div>
                </div>

                <label className="hr-wh-range-select">
                  <Calendar size={15} color="#075e59" />
                  <select
                    aria-label="Date range"
                    value={range}
                    onChange={(e) => setRange(e.target.value)}
                  >
                    <option value="7d">Last 7 Days</option>
                    <option value="30d">Last 30 Days</option>
                    <option value="90d">Last 90 Days</option>
                    <option value="all">All Time</option>
                  </select>
                </label>
              </div>

              {/* 5 KPI Summary Strip */}
              <div className="hr-wh-kpi-5">
                <div className="hr-wh-kpi is-blue">
                  <Users size={17} />
                  <strong>{summary.totalClients}</strong>
                  <span>Clients</span>
                </div>
                <div className="hr-wh-kpi is-indigo">
                  <ListChecks size={17} />
                  <strong>{summary.totalTasks}</strong>
                  <span>Total Tasks</span>
                </div>
                <div className="hr-wh-kpi is-done">
                  <CheckCircle2 size={17} />
                  <strong>{summary.completed}</strong>
                  <span>Completed</span>
                </div>
                <div className="hr-wh-kpi is-pend">
                  <Clock size={17} />
                  <strong>{summary.pending}</strong>
                  <span>Pending</span>
                </div>
                <div className="hr-wh-kpi is-over">
                  <AlertTriangle size={17} />
                  <strong>{summary.overdue}</strong>
                  <span>Overdue</span>
                </div>
              </div>
            </section>

            {/* Client-wise Work Progress */}
            <section className="hr-wh-section">
              <div className="hr-wh-section-head">
                <h3 className="hr-wh-section-title">Client-wise Work Progress</h3>
                <span className="hr-wh-meta-counts">
                  {summary.totalProjects} Projects · {summary.totalOrders} Orders
                </span>
              </div>

              <div className="hr-wh-toolbar">
                <div className="hr-wh-search-wrap">
                  <Search size={16} />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search client..."
                    aria-label="Search client"
                  />
                </div>
                <div style={{ position: "relative" }}>
                  <button
                    type="button"
                    onClick={() => setFilterOpen((v) => !v)}
                    className="hr-wh-filter-btn"
                    aria-label="Filter clients by status"
                  >
                    <Filter size={16} />
                  </button>
                  {filterOpen && (
                    <div className="hr-wh-filter-pop">
                      {[
                        { key: "ALL", label: "All Clients" },
                        { key: "COMPLETED", label: "Completed" },
                        { key: "IN_PROGRESS", label: "In Progress" },
                        { key: "PENDING", label: "Pending" },
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          className={statusFilter === opt.key ? "is-active" : ""}
                          onClick={() => {
                            setStatusFilter(opt.key);
                            setFilterOpen(false);
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {filteredClients.length === 0 ? (
                <div className="hr-wh-card">
                  <EmptyState
                    title="No client work found"
                    description="Clients, projects, and orders created by or assigned to this employee will appear here automatically."
                  />
                </div>
              ) : (
                <div className="hr-wh-list">
                  {filteredClients.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedProjectId(null);
                        setSelectedClientId(c.id);
                      }}
                      className="hr-wh-client-card"
                    >
                      <div className="hr-wh-client-top">
                        <span className="hr-wh-building-icon">
                          <Building2 size={18} />
                        </span>
                        <div className="hr-wh-client-info">
                          <strong>{c.name}</strong>
                          <span>Client ID: {c.clientCode}</span>
                        </div>
                        <ChevronRight size={18} color="#71817e" />
                      </div>

                      <div className="hr-wh-client-prog-row">
                        <div className="hr-wh-bar-track">
                          <div
                            className="hr-wh-bar-fill"
                            style={{ width: `${c.progressPercent}%` }}
                          />
                        </div>
                        <strong>{c.progressPercent}%</strong>
                      </div>

                      <div className="hr-wh-client-counts">
                        <span>Projects: {c.projectsCount}</span>
                        <span>Orders: {c.ordersCount}</span>
                        <span>Tasks: {c.totalTasks}</span>
                        <span>Completed: {c.completedTasks}</span>
                        <span>Pending: {c.pendingTasks}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </HRAppShell>
  );
}
