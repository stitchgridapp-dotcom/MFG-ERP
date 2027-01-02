"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  Filter,
  Layers,
  Plus,
  Search,
  X
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner, LoadingSkeleton } from "@/components/hr/HrPrimitives";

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

const toIso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const todayIso = () => toIso(new Date());
const yesterdayIso = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toIso(d);
};

const formatDisplayDate = (value) => {
  if (!value) return "—";
  const iso = String(value).slice(0, 10);
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const formatDisplayTime = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
};

const formatDepartmentLabel = (name = "") => {
  const trimmed = String(name).trim();
  if (!trimmed) return "";
  if (trimmed.toUpperCase() === "HR") return "HR";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
};

const initials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "EM";

export default function TasksView({ view = "today", employeeId = null }) {
  const initialTab = view === "all" ? "all" : "today";
  const [activeTab, setActiveTab] = useState(initialTab);
  const [selectedDate, setSelectedDate] = useState(() => todayIso());
  const [reports, setReports] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [selectedDepartmentId, setSelectedDepartmentId] = useState("");
  const [draftDepartmentIds, setDraftDepartmentIds] = useState([]);
  const [appliedDepartmentIds, setAppliedDepartmentIds] = useState([]);
  const [sortOrder, setSortOrder] = useState("newest");
  const [filterOpen, setFilterOpen] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [selectedSalesLog, setSelectedSalesLog] = useState(null);
  const [workDateMenuOpen, setWorkDateMenuOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitForm, setSubmitForm] = useState({
    reportDate: todayIso(),
    summary: ""
  });

  const filterWrapRef = useRef(null);
  const desktopDateInputRef = useRef(null);
  const mobileDateInputRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (filterWrapRef.current && !filterWrapRef.current.contains(e.target)) {
        setFilterOpen(false);
      }
    }
    function handleEsc(e) {
      if (e.key === "Escape") setFilterOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const orderedDepartments = useMemo(() => {
    const rank = (name = "") => {
      const idx = DEPT_ORDER.findIndex((d) => d.toLowerCase() === String(name).trim().toLowerCase());
      return idx === -1 ? 999 : idx;
    };
    return [...departments].sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
  }, [departments]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (employeeId) params.set("employeeId", employeeId);
      if (search.trim()) params.set("search", search.trim());
      if (appliedDepartmentIds.length > 0) {
        params.set("departmentIds", appliedDepartmentIds.join(","));
      } else if (selectedDepartmentId) {
        params.set("departmentId", selectedDepartmentId);
      }
      if (activeTab === "today") {
        params.set("date", selectedDate);
      }
      params.set("sort", sortOrder);

      const [reps, depts, salesLogsRes] = await Promise.all([
        apiFetch(`/hr/work-reports?${params.toString()}`),
        apiFetch("/hr/departments"),
        apiFetch(`/hr/sales-daily-work-logs?${params.toString()}`).catch(() => ({ items: [] }))
      ]);

      const deptList = Array.isArray(depts) ? depts : [];
      const salesDept = deptList.find((d) => String(d.code || "").toUpperCase() === "SALES" || String(d.name || "").trim().toLowerCase() === "sales");
      const includeSalesLogs =
        (appliedDepartmentIds.length === 0 && !selectedDepartmentId) ||
        (salesDept && (appliedDepartmentIds.includes(salesDept.id) || selectedDepartmentId === salesDept.id));

      const normalizedSalesLogs = includeSalesLogs
        ? (Array.isArray(salesLogsRes?.items) ? salesLogsRes.items : []).map((log) => ({
            id: log.id,
            reportDate: log.workDate,
            summary: log.description,
            createdAt: log.createdAt,
            updatedAt: log.updatedAt,
            employee: log.employee,
            isSalesWorkLog: true
          }))
        : [];

      const merged = [...(Array.isArray(reps) ? reps : []), ...normalizedSalesLogs].sort((a, b) => {
        const da = String(a.reportDate || "").slice(0, 10);
        const db = String(b.reportDate || "").slice(0, 10);
        const cmp = sortOrder === "oldest" ? da.localeCompare(db) : db.localeCompare(da);
        if (cmp !== 0) return cmp;
        const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
        const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
        return sortOrder === "oldest" ? ta - tb : tb - ta;
      });

      setReports(merged);
      setDepartments(deptList);
    } catch (err) {
      setError(err.message || "Unable to load daily work entries.");
    } finally {
      setLoading(false);
    }
  }, [employeeId, search, selectedDepartmentId, appliedDepartmentIds, activeTab, selectedDate, sortOrder]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onRealtime = (e) => {
      const evt = e?.detail?.event;
      if (
        evt === "sales:daily-work-log:changed" ||
        evt === "hr:task:changed" ||
        evt === "hr:work-report:reviewed"
      ) {
        load();
      }
    };
    window.addEventListener("mfg-realtime", onRealtime);
    return () => window.removeEventListener("mfg-realtime", onRealtime);
  }, [load]);

  const visibleReports = useMemo(() => {
    if (activeTab === "calendar") {
      return reports.filter((r) => String(r.reportDate || "").slice(0, 10) === selectedDate);
    }
    return reports;
  }, [reports, activeTab, selectedDate]);

  async function handleSubmitEntry(e) {
    e.preventDefault();
    if (!submitForm.summary.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      await apiFetch("/hr/work-reports", {
        method: "POST",
        body: JSON.stringify({
          reportDate: submitForm.reportDate,
          summary: submitForm.summary.trim(),
        })
      });
      setShowSubmitModal(false);
      setSubmitForm({ reportDate: selectedDate, summary: "" });
      await load();
    } catch (err) {
      setError(err.message || "Unable to submit daily work entry.");
    } finally {
      setSubmitting(false);
    }
  }

  function openDatePicker(ref) {
    const el = ref.current;
    if (!el) return;
    if (typeof el.showPicker === "function") {
      el.showPicker();
    } else {
      el.focus();
      el.click();
    }
  }

  function handleDateChange(nextDate) {
    if (!nextDate) return;
    setSelectedDate(nextDate);
  }

  const sectionHeading =
    activeTab === "today"
      ? `Today's Tasks (${visibleReports.length})`
      : activeTab === "all"
      ? `All Employee Tasks (${visibleReports.length})`
      : `${formatDisplayDate(selectedDate)} (${visibleReports.length})`;

  return (
    <HRAppShell
      title="Employee Daily Tasks"
      subtitle="View and manage employees' daily work entries."
      actions={
        <div className="dt-header-actions">
          <div className="dt-date-pill-wrap dt-desktop-only">
            <button
              type="button"
              className="dt-date-pill"
              onClick={() => setDatePickerOpen((open) => !open)}
              aria-label="Select task date"
            >
              <CalendarDays size={16} />
              <span>{formatDisplayDate(selectedDate)}</span>
              <ChevronDown size={15} />
            </button>
            <input
              ref={desktopDateInputRef}
              type="date"
              className="dt-hidden-date-input"
              min={yesterdayIso()}
              max={todayIso()}
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              tabIndex={-1}
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            className="dt-add-entry-btn"
            onClick={() => {
              setSubmitForm((prev) => ({ ...prev, reportDate: selectedDate }));
              setShowSubmitModal(true);
            }}
          >
            <Plus size={16} />
            <span>Submit Work</span>
          </button>
        </div>
      }
    >
      <div className="dt-workspace">
        {/* 3 Section Pill Tabs */}
        <div className="dt-tabs" role="tablist" aria-label="Daily tasks sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "today"}
            className={`dt-tab ${activeTab === "today" ? "is-active" : ""}`}
            onClick={() => setActiveTab("today")}
          >
            Today&apos;s Tasks
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "all"}
            className={`dt-tab ${activeTab === "all" ? "is-active" : ""}`}
            onClick={() => setActiveTab("all")}
          >
            <span className="dt-tab-label-desktop">All Employee Tasks</span>
            <span className="dt-tab-label-mobile">All Tasks</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "calendar"}
            className={`dt-tab ${activeTab === "calendar" ? "is-active" : ""}`}
            onClick={() => setActiveTab("calendar")}
          >
            <CalendarDays size={15} />
            <span className="dt-tab-label-desktop">Calendar View</span>
            <span className="dt-tab-label-mobile">Calendar</span>
          </button>
        </div>

        {/* Filter Bar */}
        <div className="dt-filter-wrap" ref={filterWrapRef}>
          <div className="dt-filter-bar">
            {/* Mobile date + filter actions */}
            <div className="dt-mobile-filter-row">
              <div className="dt-date-pill-wrap">
                <button
                  type="button"
                  className="dt-date-pill"
                  onClick={() => setDatePickerOpen((open) => !open)}
                  aria-label="Select task date"
                >
                  <CalendarDays size={20} />
                </button>
                <input
                  ref={mobileDateInputRef}
                  type="date"
                  className="dt-hidden-date-input"
                  min={yesterdayIso()}
                  max={todayIso()}
                  value={selectedDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  tabIndex={-1}
                  aria-hidden="true"
                />

                {datePickerOpen && (
                  <div className="dt-date-picker-popover" role="dialog" aria-label="Choose task date">
                    <div className="dt-date-picker-heading">
                      <div><CalendarDays size={18} /><strong>Choose a date</strong></div>
                      <button type="button" onClick={() => setDatePickerOpen(false)} aria-label="Close date picker"><X size={17} /></button>
                    </div>
                    <div className="dt-date-picker-options">
                      {[{ label: "Today", value: todayIso() }, { label: "Yesterday", value: yesterdayIso() }].map((option) => (
                        <button type="button" key={option.value} className={selectedDate === option.value ? "is-selected" : ""} onClick={() => { handleDateChange(option.value); setDatePickerOpen(false); }}>
                          <span>{option.label}</span><strong>{formatDisplayDate(option.value)}</strong>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <button
                type="button"
                className={`dt-filter-btn dt-filter-btn-icon ${appliedDepartmentIds.length ? "is-active" : ""}`}
                onClick={() => {
                  setDraftDepartmentIds(appliedDepartmentIds);
                  setFilterOpen((v) => !v);
                }}
                aria-label="Filter by department"
                aria-expanded={filterOpen}
              >
                <Filter size={20} />
              </button>
            </div>

            <label className="dt-search">
              <Search size={17} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by employee name or ID..."
              />
            </label>

            <div className="dt-dept-select-wrap dt-desktop-only">
              <Layers size={16} className="dt-dept-select-icon" />
              <select
                value={selectedDepartmentId}
                onChange={(e) => {
                  setAppliedDepartmentIds([]);
                  setSelectedDepartmentId(e.target.value);
                }}
                aria-label="All Departments"
              >
                <option value="">All Departments</option>
                {orderedDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {formatDepartmentLabel(d.name)}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} className="dt-dept-select-chevron" />
            </div>

            <button
              type="button"
              className={`dt-filter-btn dt-desktop-only ${appliedDepartmentIds.length ? "is-active" : ""}`}
              onClick={() => {
                setDraftDepartmentIds(appliedDepartmentIds);
                setFilterOpen((v) => !v);
              }}
              aria-expanded={filterOpen}
            >
              <Filter size={16} />
              <span>Filter{appliedDepartmentIds.length ? ` (${appliedDepartmentIds.length})` : ""}</span>
            </button>
          </div>

          {filterOpen && (
            <div className="leave-popover leave-popover-dept dt-filter-popover" role="dialog" aria-label="Filter by department">
              <div className="leave-popover-head">
                <strong>Filter by department</strong>
                <button type="button" className="leave-popover-close" onClick={() => setFilterOpen(false)} aria-label="Close">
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
                        setDraftDepartmentIds((curr) =>
                          e.target.checked ? [...curr, d.id] : curr.filter((id) => id !== d.id)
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
                    setSelectedDepartmentId("");
                    setFilterOpen(false);
                  }}
                >
                  Clear
                </button>
                <button
                  type="button"
                  className="leave-popover-apply-mint"
                  onClick={() => {
                    setSelectedDepartmentId("");
                    setAppliedDepartmentIds(draftDepartmentIds);
                    setFilterOpen(false);
                  }}
                >
                  Apply Filter ({draftDepartmentIds.length})
                </button>
              </div>
            </div>
          )}
        </div>

        <ErrorBanner message={error} onRetry={load} />

        {/* Calendar View is intentionally limited to Today and Yesterday */}
        {activeTab === "calendar" && (
          <section className="dt-calendar-card" aria-label="Choose today or yesterday">
            <div className="dt-calendar-head">
              <h3>Select a date</h3>
            </div>
            <div className="dt-calendar-date-options">
              {[todayIso(), yesterdayIso()].map((date) => (
                <button
                  type="button"
                  key={date}
                  onClick={() => handleDateChange(date)}
                  className={`dt-cal-date-option ${selectedDate === date ? "is-selected" : ""}`}
                >
                  <CalendarDays size={17} />
                  <span>{date === todayIso() ? "Today" : "Yesterday"}</span>
                  <strong>{formatDisplayDate(date)}</strong>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Section Header + Sort */}
        <div className="dt-section-head">
          <h2>{sectionHeading}</h2>
          <div className="dt-sort-wrap dt-desktop-only">
            <label>
              <span>Sort:</span>
              <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} aria-label="Sort daily entries">
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
              </select>
            </label>
          </div>
        </div>

        {/* Task List */}
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : visibleReports.length === 0 ? (
          <div className="dt-empty-card">
            <ClipboardList size={28} />
            <strong>No daily work entries found</strong>
            <p>
              {activeTab === "today"
                ? `No entries submitted for ${formatDisplayDate(selectedDate)}.`
                : "Try adjusting your search, department filter, or selected date."}
            </p>
          </div>
        ) : (
          <div className="dt-list">
            {visibleReports.map((report) => {
              const empName = report.employee?.fullName || "Employee";
              const empCode = report.employee?.employeeCode || "—";
              const deptName = formatDepartmentLabel(report.employee?.department?.name || "General");
              const dateStr = formatDisplayDate(report.reportDate);
              const timeStr = formatDisplayTime(report.updatedAt || report.createdAt);

              const cardInner = (
                <>
                  <div className="dt-card-employee">
                    <span className="dt-avatar">{initials(empName)}</span>
                    <div className="dt-employee-meta">
                      <strong>{empName}</strong>
                      <span>
                        {empCode} &bull; {deptName}
                      </span>
                    </div>
                    <ChevronRight size={18} className="dt-card-chevron-mobile" />
                  </div>

                  <div className="dt-card-work">
                    <div className="dt-card-work-title">
                      <ClipboardList size={16} />
                      <strong>Daily Work</strong>
                    </div>
                    <p>{report.summary}</p>
                  </div>

                  <div className="dt-card-datetime">
                    <div className="dt-datetime-lines">
                      <span>
                        <CalendarDays size={14} />
                        {dateStr}
                      </span>
                      <span>
                        <Clock size={14} />
                        {timeStr}
                      </span>
                    </div>
                    <ChevronRight size={18} className="dt-card-chevron-desktop" />
                  </div>
                </>
              );

              if (report.isSalesWorkLog) {
                return (
                  <button
                    type="button"
                    onClick={() => setSelectedSalesLog(report)}
                    className="dt-card"
                    key={`sales-${report.id}`}
                    style={{ width: "100%", textAlign: "left", cursor: "pointer" }}
                  >
                    {cardInner}
                  </button>
                );
              }

              return (
                <Link href={`/hr/tasks/${report.id}`} className="dt-card" key={report.id}>
                  {cardInner}
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Read-only Sales Daily Work Log Modal for HR */}
      {selectedSalesLog && (
        <div
          className="dt-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Sales Daily Work Log Details"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedSalesLog(null);
          }}
        >
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>Sales Daily Work Entry</h3>
              <button
                type="button"
                className="leave-popover-close"
                onClick={() => setSelectedSalesLog(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="dt-modal-form" style={{ gap: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, fontSize: 13.5 }}>
                <div>
                  <strong style={{ display: "block", color: "#516862", fontSize: 12 }}>Employee</strong>
                  <span>{selectedSalesLog.employee?.fullName || "—"}</span>
                </div>
                <div>
                  <strong style={{ display: "block", color: "#516862", fontSize: 12 }}>Employee ID</strong>
                  <span>{selectedSalesLog.employee?.employeeCode || "—"}</span>
                </div>
                <div>
                  <strong style={{ display: "block", color: "#516862", fontSize: 12 }}>Department</strong>
                  <span>{formatDepartmentLabel(selectedSalesLog.employee?.department?.name || "Sales")}</span>
                </div>
                <div>
                  <strong style={{ display: "block", color: "#516862", fontSize: 12 }}>Task Date</strong>
                  <span>{formatDisplayDate(selectedSalesLog.reportDate)}</span>
                </div>
              </div>
              <div>
                <strong style={{ display: "block", color: "#516862", fontSize: 12, marginBottom: 4 }}>
                  Task Description
                </strong>
                <p
                  style={{
                    margin: 0,
                    borderRadius: 10,
                    background: "#f4f8f6",
                    padding: 12,
                    fontSize: 14,
                    lineHeight: 1.5,
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {selectedSalesLog.summary}
                </p>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "#516862" }}>
                <span>
                  Submitted: {formatDisplayDate(selectedSalesLog.createdAt)} {formatDisplayTime(selectedSalesLog.createdAt)}
                </span>
                <span>
                  Updated: {formatDisplayDate(selectedSalesLog.updatedAt)} {formatDisplayTime(selectedSalesLog.updatedAt)}
                </span>
              </div>
              <div className="dt-modal-actions">
                <button type="button" className="hr-btn-secondary" onClick={() => setSelectedSalesLog(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Submit Daily Work Modal */}
      {showSubmitModal && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label="Submit Daily Work Entry">
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>Submit Daily Work Entry</h3>
              <button type="button" className="leave-popover-close" onClick={() => setShowSubmitModal(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitEntry} className="dt-modal-form">
              <label className="leave-popover-field dt-work-date-field">
                <span className="leave-popover-label">Work Date</span>
                <span className="dt-work-date-control">
                  <CalendarDays size={18} aria-hidden="true" />
                  <button
                    type="button"
                    className="dt-work-date-trigger"
                    aria-haspopup="listbox"
                    aria-expanded={workDateMenuOpen}
                    onClick={() => setWorkDateMenuOpen((open) => !open)}
                  >
                    {submitForm.reportDate === todayIso() ? "Today" : "Yesterday"}
                  </button>
                  <ChevronDown size={17} aria-hidden="true" />
                  {workDateMenuOpen && (
                    <span className="dt-work-date-menu" role="listbox" aria-label="Choose work date">
                      {[{ label: "Today", value: todayIso() }, { label: "Yesterday", value: yesterdayIso() }].map((option) => (
                        <button
                          type="button"
                          role="option"
                          aria-selected={submitForm.reportDate === option.value}
                          className={`dt-work-date-option ${submitForm.reportDate === option.value ? "is-selected" : ""}`}
                          key={option.value}
                          onClick={() => {
                            setSubmitForm((current) => ({ ...current, reportDate: option.value }));
                            setWorkDateMenuOpen(false);
                          }}
                        >
                          {option.label}
                        </button>
                      ))}
                    </span>
                  )}
                </span>
              </label>
              <label className="leave-popover-field">
                <span className="leave-popover-label">Daily Work Description</span>
                <textarea
                  rows={4}
                  required
                  placeholder="Describe today's completed tasks and work progress..."
                  value={submitForm.summary}
                  onChange={(e) => setSubmitForm({ ...submitForm, summary: e.target.value })}
                />
              </label>
              <div className="leave-popover-footer">
                <button type="button" className="leave-popover-clear" onClick={() => setShowSubmitModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="leave-popover-apply" disabled={submitting}>
                  {submitting ? "Saving..." : "Submit Entry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </HRAppShell>
  );
}





