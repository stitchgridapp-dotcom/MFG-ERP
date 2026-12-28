"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner, LoadingSkeleton, StatusBadge } from "@/components/hr/HrPrimitives";
import {
  CalendarDays, CheckCircle2, CircleX, Download, Eye, Filter,
  Plus, Search, Send, ChevronRight, X
} from "lucide-react";

const DEPT_ORDER = [
  "Sales",
  "Sampling",
  "Sourcing",
  "Production",
  "Dispatch",
  "Inventory",
  "Accounts",
  "HR",
  "Tech",
  "Karigar"
];

const formatDepartmentLabel = (name = "") => {
  const trimmed = String(name).trim();
  if (!trimmed) return "";
  if (trimmed.toUpperCase() === "HR") return "HR";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
};

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const toIso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const dateText = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
      })
    : "—";

const initials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((v) => v[0])
    .join("")
    .toUpperCase() || "EM";

function getMondayToSundayRange(anchorIso) {
  const anchor = new Date(`${anchorIso || todayIso()}T12:00:00`);
  const day = anchor.getDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + diffToMonday);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  return { from: toIso(monday), to: toIso(sunday), monday, sunday };
}

function getMonthRange(anchorIso) {
  const anchor = new Date(`${anchorIso || todayIso()}T12:00:00`);
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  return { from: toIso(start), to: toIso(end), start, end };
}

export default function LeavesView({ view = "all", statusFilter = "" }) {
  const [rows, setRows] = useState([]);
  const [types, setTypes] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [summary, setSummary] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showApply, setShowApply] = useState(false);

  // Only one toolbar popover open at a time: null | "date" | "export" | "department"
  const [activePopover, setActivePopover] = useState(null);
  const toolbarRef = useRef(null);

  // Calendar Date Filter state
  const [dateMode, setDateMode] = useState("specific"); // "specific" | "range"
  const [draftDate, setDraftDate] = useState(todayIso);
  const [draftStartDate, setDraftStartDate] = useState(todayIso);
  const [draftEndDate, setDraftEndDate] = useState(todayIso);
  const [appliedDateFilter, setAppliedDateFilter] = useState(null); // null | { mode, date, start, end }

  // Export CSV state
  const [exportPeriod, setExportPeriod] = useState("month"); // "month" | "week"
  const [exportDate, setExportDate] = useState(todayIso);
  const [exporting, setExporting] = useState(false);

  // Department Filter state
  const [draftDepartmentIds, setDraftDepartmentIds] = useState([]);
  const [appliedDepartmentIds, setAppliedDepartmentIds] = useState([]);

  // Search, Status & Calendar View state
  const [search, setSearch] = useState("");
  const [selectedStatus, setSelectedStatus] = useState(statusFilter || "");
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ leaveTypeId: "", startDate: "", endDate: "", reason: "" });
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const requestListRef = useRef(null);

  // Close active popover on outside click or Escape key
  useEffect(() => {
    if (!activePopover) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setActivePopover(null);
    };
    const onPointerDown = (e) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target)) {
        setActivePopover(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [activePopover]);

  const orderedDepartments = useMemo(() => {
    const rank = new Map(DEPT_ORDER.map((name, idx) => [name.toLowerCase(), idx]));
    return [...departments].sort((a, b) => {
      const ra = rank.has(a.name?.toLowerCase()) ? rank.get(a.name.toLowerCase()) : 99;
      const rb = rank.has(b.name?.toLowerCase()) ? rank.get(b.name.toLowerCase()) : 99;
      return ra - rb || String(a.name).localeCompare(String(b.name));
    });
  }, [departments]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ pageSize: "100" });
      const effectiveStatus = selectedStatus || statusFilter;
      if (effectiveStatus) params.set("status", effectiveStatus);
      if (search.trim()) params.set("search", search.trim());
      if (appliedDepartmentIds.length) params.set("departmentIds", appliedDepartmentIds.join(","));
      if (appliedDateFilter) {
        if (appliedDateFilter.mode === "specific") {
          params.set("from", appliedDateFilter.date);
          params.set("to", appliedDateFilter.date);
        } else {
          params.set("from", appliedDateFilter.start);
          params.set("to", appliedDateFilter.end);
        }
      }

      const [requestData, typeData, departmentData, summaryData] = await Promise.all([
        apiFetch(`/hr/leaves?${params.toString()}`),
        apiFetch("/hr/leaves/types"),
        apiFetch("/hr/departments"),
        apiFetch("/hr/leaves/summary")
      ]);
      setRows(requestData.items || []);
      setTypes(typeData || []);
      setDepartments(departmentData || []);
      setSummary(summaryData || { total: 0, pending: 0, approved: 0, rejected: 0 });
    } catch (err) {
      setError(err.message || "Unable to load leave requests.");
    } finally {
      setLoading(false);
    }
  }, [search, selectedStatus, statusFilter, appliedDepartmentIds, appliedDateFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const displayRows = useMemo(
    () =>
      [...rows].sort(
        (a, b) =>
          new Date(b.createdAt || b.startDate || 0).getTime() -
          new Date(a.createdAt || a.startDate || 0).getTime()
      ),
    [rows]
  );

  const exportRange = useMemo(() => {
    if (exportPeriod === "week") return getMondayToSundayRange(exportDate);
    return getMonthRange(exportDate);
  }, [exportPeriod, exportDate]);

  async function handleDownloadCsv() {
    setExporting(true);
    setError("");
    try {
      const params = new URLSearchParams({
        from: exportRange.from,
        to: exportRange.to
      });
      const effectiveStatus = selectedStatus || statusFilter;
      if (effectiveStatus) params.set("status", effectiveStatus);
      if (search.trim()) params.set("search", search.trim());
      if (appliedDepartmentIds.length) params.set("departmentIds", appliedDepartmentIds.join(","));

      const exportRows = await apiFetch(`/hr/leaves/export?${params.toString()}`);
      const quote = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
      const csv = [
        ["Employee", "Employee ID", "Department", "Leave Type", "Start Date", "End Date", "Days", "Reason", "Applied On", "Status"],
        ...(exportRows || []).map((r) => [
          r.employee?.fullName,
          r.employee?.employeeCode,
          r.employee?.department?.name,
          r.leaveType?.name,
          dateText(r.startDate),
          dateText(r.endDate),
          r.totalDays,
          r.reason,
          dateText(r.createdAt),
          r.status
        ])
      ]
        .map((line) => line.map(quote).join(","))
        .join("\n");

      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `leave-requests-${exportPeriod}-${exportRange.from}-to-${exportRange.to}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setActivePopover(null);
    } catch (err) {
      setError(err.message || "Unable to export leave requests.");
    } finally {
      setExporting(false);
    }
  }

  async function submitLeave(e) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await apiFetch("/hr/leaves", { method: "POST", body: JSON.stringify(form) });
      setShowApply(false);
      setForm({ leaveTypeId: "", startDate: "", endDate: "", reason: "" });
      await load();
    } catch (err) {
      setError(err.message || "Unable to submit leave request.");
    } finally {
      setSubmitting(false);
    }
  }

  const cards = [
    { label: "Total Requests", value: summary.total, icon: CalendarDays, tone: "blue", status: "" },
    { label: "Pending Requests", value: summary.pending, icon: Send, tone: "amber", status: "PENDING" },
    { label: "Approved Requests", value: summary.approved, icon: CheckCircle2, tone: "green", status: "APPROVED" },
    { label: "Rejected Requests", value: summary.rejected, icon: CircleX, tone: "red", status: "REJECTED" }
  ];

  const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
  const calendarStart = new Date(monthStart);
  calendarStart.setDate(1 - monthStart.getDay());
  const calendarDays = Array.from({ length: 42 }, (_, i) => {
    const day = new Date(calendarStart);
    day.setDate(calendarStart.getDate() + i);
    const key = toIso(day);
    const entries = rows.filter(
      (r) => key >= String(r.startDate).slice(0, 10) && key <= String(r.endDate).slice(0, 10)
    );
    return { day, key, entries };
  });
  const selectedEntries = rows.filter(
    (r) => selectedDate >= String(r.startDate).slice(0, 10) && selectedDate <= String(r.endDate).slice(0, 10)
  );

  const appliedDeptObjects = orderedDepartments.filter((d) => appliedDepartmentIds.includes(d.id));

  return (
    <HRAppShell
      title="Leave Management"
      subtitle="Review and manage employee leaves."
      actions={
        <button type="button" className="hr-btn-primary leave-apply-btn" onClick={() => setShowApply(true)}>
          <Plus size={17} /> Apply Leave
        </button>
      }
    >
      <div className="leave-workspace">
        <section className="leave-stat-grid" aria-label="Leave request summaries">
          {cards.map(({ label, value, icon: Icon, tone, status }) => (
            <button
              type="button"
              aria-pressed={selectedStatus === status}
              onClick={() => setSelectedStatus(status)}
              className={`leave-stat-card tone-${tone} ${selectedStatus === status ? "is-selected" : ""}`}
              key={label}
            >
              <span className="leave-stat-icon">
                <Icon size={22} />
              </span>
              <div>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            </button>
          ))}
        </section>

        {/* Toolbar + Floating Popovers */}
        <div className="leave-toolbar-wrap" ref={toolbarRef}>
          <section className="leave-filter-bar leave-filter-bar-compact">
            <label className="leave-search">
              <Search size={18} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by employee name or ID..."
              />
            </label>

            <button
              type="button"
              className={`hr-btn-secondary leave-date-trigger ${
                activePopover === "date" || appliedDateFilter ? "has-filter" : ""
              }`}
              onClick={() => setActivePopover((p) => (p === "date" ? null : "date"))}
              aria-label="Filter by date"
              aria-expanded={activePopover === "date"}
              title="Filter by Date"
            >
              <CalendarDays size={19} />
            </button>

            <button
              type="button"
              className={`hr-btn-secondary leave-export-btn ${
                activePopover === "export" ? "has-filter" : ""
              }`}
              onClick={() => setActivePopover((p) => (p === "export" ? null : "export"))}
              aria-label="Export leave requests"
              aria-expanded={activePopover === "export"}
              title="Export Leave Requests"
            >
              <Download size={18} />
            </button>

            <button
              type="button"
              className={`hr-btn-secondary leave-department-filter ${
                activePopover === "department" || appliedDepartmentIds.length ? "has-filter" : ""
              }`}
              onClick={() => {
                setDraftDepartmentIds(appliedDepartmentIds);
                setActivePopover((p) => (p === "department" ? null : "department"));
              }}
              aria-label="Filter by department"
              aria-expanded={activePopover === "department"}
              title="Filter by department"
            >
              <Filter size={18} />
            </button>
          </section>

          {/* 1. Calendar Date Filter Popover */}
          {activePopover === "date" && (
            <div className="leave-popover leave-popover-date" role="dialog" aria-label="Filter by Date">
              <div className="leave-popover-head">
                <strong>Filter by Date</strong>
                <button type="button" className="leave-popover-close" onClick={() => setActivePopover(null)} aria-label="Close">
                  <X size={17} />
                </button>
              </div>

              <div className="leave-segmented" role="group" aria-label="Date filter mode">
                <button
                  type="button"
                  className={dateMode === "specific" ? "active" : ""}
                  onClick={() => setDateMode("specific")}
                >
                  Specific Date
                </button>
                <button
                  type="button"
                  className={dateMode === "range" ? "active" : ""}
                  onClick={() => setDateMode("range")}
                >
                  Date Range
                </button>
              </div>

              {dateMode === "specific" ? (
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Select date</span>
                  <input
                    type="date"
                    value={draftDate}
                    onChange={(e) => setDraftDate(e.target.value)}
                  />
                </label>
              ) : (
                <div className="leave-popover-range-grid">
                  <label className="leave-popover-field">
                    <span className="leave-popover-label">Start Date</span>
                    <input
                      type="date"
                      value={draftStartDate}
                      onChange={(e) => setDraftStartDate(e.target.value)}
                    />
                  </label>
                  <label className="leave-popover-field">
                    <span className="leave-popover-label">End Date</span>
                    <input
                      type="date"
                      min={draftStartDate || undefined}
                      value={draftEndDate}
                      onChange={(e) => setDraftEndDate(e.target.value)}
                    />
                  </label>
                </div>
              )}

              <div className="leave-popover-footer">
                <button
                  type="button"
                  className="leave-popover-clear"
                  onClick={() => {
                    const today = todayIso();
                    setDraftDate(today);
                    setDraftStartDate(today);
                    setDraftEndDate(today);
                    setAppliedDateFilter(null);
                    setActivePopover(null);
                  }}
                >
                  Clear
                </button>
                <button
                  type="button"
                  className="leave-popover-apply"
                  onClick={() => {
                    if (dateMode === "specific") {
                      setAppliedDateFilter({ mode: "specific", date: draftDate });
                    } else {
                      const start = draftStartDate <= draftEndDate ? draftStartDate : draftEndDate;
                      const end = draftStartDate <= draftEndDate ? draftEndDate : draftStartDate;
                      setAppliedDateFilter({ mode: "range", start, end });
                    }
                    setActivePopover(null);
                  }}
                >
                  Apply Date
                </button>
              </div>
            </div>
          )}

          {/* 2. Export Leave Requests Popover */}
          {activePopover === "export" && (
            <div className="leave-popover leave-popover-export" role="dialog" aria-label="Export Leave Requests">
              <div className="leave-popover-head">
                <div className="leave-export-title">
                  <span className="leave-export-title-icon">
                    <Download size={19} />
                  </span>
                  <div>
                    <strong>Export Leave Requests</strong>
                    <p>Download leave records as CSV.</p>
                  </div>
                </div>
                <button type="button" className="leave-popover-close" onClick={() => setActivePopover(null)} aria-label="Close">
                  <X size={17} />
                </button>
              </div>

              <div className="leave-popover-field">
                <span className="leave-popover-label">Export period</span>
                <div className="leave-segmented" role="group" aria-label="Export period">
                  <button
                    type="button"
                    className={exportPeriod === "month" ? "active" : ""}
                    onClick={() => setExportPeriod("month")}
                  >
                    <CalendarDays size={15} /> Month
                  </button>
                  <button
                    type="button"
                    className={exportPeriod === "week" ? "active" : ""}
                    onClick={() => setExportPeriod("week")}
                  >
                    <CalendarDays size={15} /> Week
                  </button>
                </div>
              </div>

              <label className="leave-popover-field">
                <span className="leave-popover-label">
                  {exportPeriod === "week" ? "Select date (Monday–Sunday)" : "Select month"}
                </span>
                {exportPeriod === "week" ? (
                  <input
                    type="date"
                    value={exportDate}
                    onChange={(e) => e.target.value && setExportDate(e.target.value)}
                  />
                ) : (
                  <input
                    type="month"
                    value={exportDate.slice(0, 7)}
                    onChange={(e) => e.target.value && setExportDate(`${e.target.value}-01`)}
                  />
                )}
              </label>

              <div className="leave-export-range-preview">
                <span>Calculated range:</span>
                <strong>
                  {dateText(exportRange.from)} – {dateText(exportRange.to)}
                </strong>
              </div>

              <button
                type="button"
                className="leave-export-download-btn"
                onClick={handleDownloadCsv}
                disabled={exporting}
              >
                <Download size={17} />
                <span>{exporting ? "Preparing CSV..." : "Download CSV"}</span>
              </button>
            </div>
          )}

          {/* 3. Department Filter Popover */}
          {activePopover === "department" && (
            <div className="leave-popover leave-popover-dept" role="dialog" aria-label="Filter by department">
              <div className="leave-popover-head">
                <strong>Filter by department</strong>
                <button type="button" className="leave-popover-close" onClick={() => setActivePopover(null)} aria-label="Close">
                  <X size={17} />
                </button>
              </div>

              <div className="leave-department-options">
                {orderedDepartments.map((d) => (
                  <label className="leave-department-option" key={d.id}>
                    <input
                      type="checkbox"
                      checked={draftDepartmentIds.includes(d.id)}
                      onChange={(e) =>
                        setDraftDepartmentIds((current) =>
                          e.target.checked
                            ? [...current, d.id]
                            : current.filter((id) => id !== d.id)
                        )
                      }
                    />
                    <span>{formatDepartmentLabel(d.name)}</span>
                  </label>
                ))}
              </div>

              <div className="leave-popover-footer">
                <button
                  type="button"
                  className="leave-popover-clear"
                  onClick={() => {
                    setDraftDepartmentIds([]);
                    setAppliedDepartmentIds([]);
                    setActivePopover(null);
                  }}
                >
                  Clear
                </button>
                <button
                  type="button"
                  className="leave-popover-apply-mint"
                  onClick={() => {
                    setAppliedDepartmentIds(draftDepartmentIds);
                    setActivePopover(null);
                  }}
                >
                  Apply Filter ({draftDepartmentIds.length})
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Active Filters Bar above leave list */}
        {(appliedDateFilter || appliedDeptObjects.length > 0) && (
          <div className="leave-active-filters" aria-label="Active filters">
            {appliedDateFilter && (
              <span className="leave-active-chip">
                <CalendarDays size={14} />
                <span>
                  {appliedDateFilter.mode === "specific"
                    ? `Date: ${dateText(appliedDateFilter.date)}`
                    : `Range: ${dateText(appliedDateFilter.start)} – ${dateText(appliedDateFilter.end)}`}
                </span>
                <button
                  type="button"
                  aria-label="Remove date filter"
                  onClick={() => setAppliedDateFilter(null)}
                >
                  <X size={13} />
                </button>
              </span>
            )}
            {appliedDeptObjects.map((d) => (
              <span className="leave-active-chip" key={d.id}>
                <span>Department: {formatDepartmentLabel(d.name)}</span>
                <button
                  type="button"
                  aria-label={`Remove ${d.name} filter`}
                  onClick={() => setAppliedDepartmentIds((ids) => ids.filter((id) => id !== d.id))}
                >
                  <X size={13} />
                </button>
              </span>
            ))}
            <button
              type="button"
              className="leave-active-clear-all"
              onClick={() => {
                setAppliedDateFilter(null);
                setAppliedDepartmentIds([]);
                setDraftDepartmentIds([]);
              }}
            >
              Clear all
            </button>
          </div>
        )}

        <ErrorBanner message={error} onRetry={load} />

        {showApply && (
          <div className="leave-modal-backdrop" onClick={() => setShowApply(false)}>
            <form className="leave-apply-modal" onSubmit={submitLeave} onClick={(e) => e.stopPropagation()}>
              <div className="leave-modal-head">
                <div>
                  <h2>Apply for Leave</h2>
                  <p>Submit a leave request for review.</p>
                </div>
                <button type="button" className="leave-icon-btn" onClick={() => setShowApply(false)} aria-label="Close">
                  <X size={19} />
                </button>
              </div>
              <label>
                Leave Type *
                <select required value={form.leaveTypeId} onChange={(e) => setForm({ ...form, leaveTypeId: e.target.value })}>
                  <option value="">Select leave type</option>
                  {types.filter((t) => t.isActive).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
              <div className="leave-modal-date-grid">
                <label>Start Date *<input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></label>
                <label>End Date *<input type="date" min={form.startDate || undefined} required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></label>
              </div>
              <label>Reason *<textarea required rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Enter reason for leave..." /></label>
              <div className="leave-modal-actions">
                <button type="button" className="hr-btn-secondary" onClick={() => setShowApply(false)}>Cancel</button>
                <button type="submit" className="hr-btn-primary" disabled={submitting}>{submitting ? "Submitting..." : "Submit Request"}</button>
              </div>
            </form>
          </div>
        )}

        {view === "calendar" && !loading ? (
          <section className="leave-calendar-layout">
            <div className="leave-calendar-card hr-card">
              <div className="leave-calendar-heading">
                <div>
                  <h2>{calendarMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h2>
                  <p>Approved employee leave schedule</p>
                </div>
                <div>
                  <button type="button" className="leave-icon-btn" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))} aria-label="Previous month">‹</button>
                  <button type="button" className="hr-btn-secondary" onClick={() => { setCalendarMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); setSelectedDate(todayIso()); }}>Today</button>
                  <button type="button" className="leave-icon-btn" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))} aria-label="Next month">›</button>
                </div>
              </div>
              <div className="leave-calendar-grid">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <strong className="leave-calendar-weekday" key={d}>{d}</strong>)}
                {calendarDays.map(({ day, key, entries }) => (
                  <button type="button" key={key} onClick={() => setSelectedDate(key)} className={`leave-calendar-day ${day.getMonth() !== calendarMonth.getMonth() ? "outside" : ""} ${selectedDate === key ? "selected" : ""} ${entries.length ? "has-leave" : ""}`}>
                    <span>{day.getDate()}</span>
                    {entries.length > 0 && <i title={`${entries.length} leave(s)`} />}
                  </button>
                ))}
              </div>
              <div className="leave-calendar-legend"><i /> Approved leave scheduled</div>
            </div>
            <div className="leave-calendar-agenda hr-card">
              <h2>{dateText(selectedDate)}</h2>
              <p>Employees on approved leave</p>
              {selectedEntries.length ? selectedEntries.map((r) => (
                <Link href={`/hr/leaves/${r.id}`} className="leave-agenda-row" key={r.id}>
                  <span className="leave-avatar">{initials(r.employee?.fullName)}</span>
                  <span><strong>{r.employee?.fullName}</strong><small>{r.leaveType?.name} · {r.totalDays} day(s)</small></span>
                  <ChevronRight size={17} />
                </Link>
              )) : (
                <div className="leave-empty"><CalendarDays size={24} /><strong>No approved leave</strong><span>No employee leave is scheduled for this date.</span></div>
              )}
            </div>
          </section>
        ) : loading ? (
          <div className="hr-card"><LoadingSkeleton rows={5} /></div>
        ) : (
          <>
            <div className="leave-list-heading">
              <h2>
                {appliedDateFilter
                  ? appliedDateFilter.mode === "specific"
                    ? dateText(appliedDateFilter.date)
                    : `${dateText(appliedDateFilter.start)} – ${dateText(appliedDateFilter.end)}`
                  : `${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" })} (Today)`}
              </h2>
              <span>{appliedDateFilter ? "Leave requests for selected date" : "Newest requests appear first"}</span>
            </div>
            <div className="leave-table-wrap hr-card" ref={requestListRef}>
              <table className="leave-table">
                <thead>
                  <tr>
                    <th>#</th><th>Employee</th><th>Department</th><th>Leave Type</th><th>Duration</th><th>Reason</th><th>Applied On</th><th>Status</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {displayRows.map((r, i) => (
                    <tr key={r.id}>
                      <td>{i + 1}</td>
                      <td>
                        <div className="leave-employee-cell">
                          <span className="leave-avatar">{initials(r.employee?.fullName)}</span>
                          <span><strong>{r.employee?.fullName || "Employee"}</strong><small>{r.employee?.employeeCode || "—"}</small></span>
                        </div>
                      </td>
                      <td>{r.employee?.department?.name || "—"}</td>
                      <td><span className="leave-type-chip">{r.leaveType?.name || "Leave"}</span></td>
                      <td><strong>{dateText(r.startDate)} – {dateText(r.endDate)}</strong><small>{r.totalDays} day(s)</small></td>
                      <td>{r.reason || "—"}</td>
                      <td>{dateText(r.createdAt)}</td>
                      <td><StatusBadge status={r.status} /></td>
                      <td>
                        <Link className="leave-view-btn" href={`/hr/leaves/${r.id}`} aria-label={`View leave request for ${r.employee?.fullName}`}>
                          <Eye size={18} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {displayRows.length === 0 && (
                <div className="leave-empty">
                  <CalendarDays size={28} />
                  <strong>No leave requests found</strong>
                  <span>Requests matching these filters will appear here.</span>
                </div>
              )}
            </div>
            <div className="leave-mobile-list" ref={requestListRef}>
              {displayRows.map((r) => (
                <Link href={`/hr/leaves/${r.id}`} className="leave-mobile-card" key={r.id}>
                  <div className="leave-mobile-card-top">
                    <span className="leave-avatar">{initials(r.employee?.fullName)}</span>
                    <div className="leave-mobile-employee">
                      <strong>{r.employee?.fullName || "Employee"}</strong>
                      <small>{r.employee?.employeeCode} · {r.employee?.department?.name || "—"}</small>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="leave-mobile-dates"><CalendarDays size={16} /><strong>{dateText(r.startDate)} – {dateText(r.endDate)}</strong></div>
                  <div className="leave-mobile-meta"><span>{r.leaveType?.name}</span><span>{r.totalDays} day(s)</span></div>
                  <p>{r.reason}</p>
                  <span className="leave-mobile-open">View request <ChevronRight size={16} /></span>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </HRAppShell>
  );
}
