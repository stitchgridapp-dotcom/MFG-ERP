"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { notify } from "@/lib/toast";

const toIsoDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const getYesterdayIso = () => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return toIsoDate(yesterday);
};

function formatFullDate(value) {
  if (!value) return "—";
  const iso = String(value).slice(0, 10);
  const dt = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function splitDateBadge(value) {
  const iso = String(value || "").slice(0, 10);
  const dt = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return { day: "--", month: "", year: "" };
  const day = String(dt.getDate()).padStart(2, "0");
  const month = dt.toLocaleDateString("en-GB", { month: "short" });
  const year = String(dt.getFullYear());
  return { day, month, year };
}

function extractPoints(item) {
  if (Array.isArray(item?.points) && item.points.length > 0) {
    return item.points.map((p) => String(p || "").trim()).filter(Boolean);
  }
  return String(item?.description || "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+[\.\)]\s*|[-•]\s*)/, "").trim())
    .filter(Boolean);
}

function getReadableError(error, fallback) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error === "object" && typeof error.message === "string" && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

export default function SalesDailyTasksView() {
  const [items, setItems] = useState([]);
  const [mobileItems, setMobileItems] = useState([]);
  const [mobileLoading, setMobileLoading] = useState(true);
  const [selectedMobileDate, setSelectedMobileDate] = useState(() => toIsoDate());
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");
  const [overdueDates, setOverdueDates] = useState([]);

  const [preset, setPreset] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formDate, setFormDate] = useState(() => toIsoDate());
  const [formPoints, setFormPoints] = useState([""]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [deletingItem, setDeletingItem] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const computeDateRange = useCallback(() => {
    const now = new Date();
    if (preset === "today") {
      const t = toIsoDate(now);
      return { from: t, to: t };
    }
    if (preset === "last7") {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      return { from: toIsoDate(start), to: toIsoDate(now) };
    }
    if (preset === "month") {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { from: toIsoDate(start), to: toIsoDate(end) };
    }
    if (preset === "custom") {
      return { from: fromDate, to: toDate };
    }
    return { from: "", to: "" };
  }, [preset, fromDate, toDate]);

  const loadReminders = useCallback(async () => {
    try {
      const result = await apiFetch("/sales/daily-work-logs/reminders");
      setOverdueDates(Array.isArray(result?.dates) ? result.dates : []);
    } catch {
      setOverdueDates([]);
    }
  }, []);

  const loadMobileTasks = useCallback(async () => {
    if (!selectedMobileDate) return;
    setMobileLoading(true);
    try {
      const params = new URLSearchParams({
        page: "1",
        pageSize: "50",
        from: selectedMobileDate,
        to: selectedMobileDate,
      });
      const result = await apiFetch(`/sales/daily-work-logs?${params.toString()}`);
      setMobileItems(Array.isArray(result?.items) ? result.items : []);
    } catch (err) {
      setError(getReadableError(err, "Unable to load tasks for selected date."));
      setMobileItems([]);
    } finally {
      setMobileLoading(false);
    }
  }, [selectedMobileDate]);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("pageSize", "10");
      const { from, to } = computeDateRange();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (search.trim()) params.set("search", search.trim());

      const res = await apiFetch(`/sales/daily-work-logs?${params.toString()}`);
      setItems(Array.isArray(res?.items) ? res.items : []);
      setPagination(
        res?.pagination || { page: 1, pageSize: 10, total: 0, totalPages: 1 }
      );
    } catch (err) {
      setError(getReadableError(err, "Unable to load daily work logs."));
    } finally {
      setLoading(false);
    }
  }, [page, computeDateRange, search]);

  useEffect(() => {
    loadTasks();
    loadReminders();
  }, [loadTasks, loadReminders]);

  useEffect(() => {
    loadMobileTasks();
  }, [loadMobileTasks]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [modalOpen]);

  const openAddModal = (date = toIsoDate()) => {
    setEditingItem(null);
    setFormDate(typeof date === "string" ? date : toIsoDate());
    setFormPoints([""]);
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    const pts = extractPoints(item);
    setEditingItem(item);
    setFormDate(String(item.workDate || "").slice(0, 10) || toIsoDate());
    setFormPoints(pts.length > 0 ? pts : [""]);
    setFormError("");
    setModalOpen(true);
  };

  const addPointField = () => {
    if (formPoints.length >= 30) return;
    setFormPoints((prev) => [...prev, ""]);
  };

  const updatePointField = (idx, value) => {
    setFormPoints((prev) => prev.map((p, i) => (i === idx ? value : p)));
  };

  const removePointField = (idx) => {
    setFormPoints((prev) => {
      if (prev.length <= 1) return [""];
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (!formDate) {
      const msg = "Please select a task date.";
      setFormError(msg);
      notify.warning(msg);
      return;
    }
    const cleanedPoints = formPoints.map((p) => p.trim()).filter(Boolean);
    if (cleanedPoints.length === 0) {
      const msg = "Please add at least one task point.";
      setFormError(msg);
      notify.warning(msg);
      return;
    }
    if (cleanedPoints.some((p) => p.length > 300)) {
      const msg = "Each task point must be at most 300 characters.";
      setFormError(msg);
      notify.warning(msg);
      return;
    }

    setSaving(true);
    setFormError("");
    try {
      if (editingItem?.id) {
        await apiFetch(`/sales/daily-work-logs/${editingItem.id}`, {
          method: "PATCH",
          body: JSON.stringify({ workDate: formDate, points: cleanedPoints }),
        });
        setBanner("Daily work entry updated successfully.");
        notify.success("Daily work entry updated successfully.");
      } else {
        await apiFetch("/sales/daily-work-logs", {
          method: "POST",
          body: JSON.stringify({ workDate: formDate, points: cleanedPoints }),
        });
        setBanner("Daily work entry saved successfully.");
        notify.success("Daily work entry saved successfully.");
      }
      setModalOpen(false);
      setPage(1);
      await Promise.all([loadTasks(), loadReminders(), loadMobileTasks()]);
    } catch (err) {
      const msg = getReadableError(err, "Unable to save daily task.");
      setFormError(msg);
      notify.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!deletingItem?.id || deleting) return;
    setDeleting(true);
    setError("");
    try {
      await apiFetch(`/sales/daily-work-logs/${deletingItem.id}`, {
        method: "DELETE",
      });
      setDeletingItem(null);
      setBanner("Daily work entry deleted.");
      notify.success("Daily work entry deleted.");
      await Promise.all([loadTasks(), loadReminders(), loadMobileTasks()]);
    } catch (err) {
      const msg = err?.message || "Unable to delete daily task.";
      setError(msg);
      notify.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  const todayIso = toIsoDate();
  const startIdx = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.pageSize + 1;
  const endIdx = Math.min(pagination.page * pagination.pageSize, pagination.total);

  return (
    <div className="sales-dt-wrap sales-animate-enter">
      {/* Desktop Header */}
      <div className="sales-dt-desk-head">
        <div>
          <h1 style={{ margin: 0, fontSize: 30, fontWeight: 700, letterSpacing: "-0.03em", color: "#152e2a" }}>
            Tasks – Daily Work Log
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 14.5, color: "#516862" }}>
            Write your daily work and view your past records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openAddModal()}
          className="sales-primary sales-tap"
          style={{ minHeight: 44, padding: "0 18px", fontSize: 14 }}
        >
          <Plus size={18} /> Add Daily Task
        </button>
      </div>

      {/* Mobile Hero */}
      <section className="sales-dt-mob-hero">
        <span className="sales-sub-pill">
          <i className="sales-sub-pill-dot" /> SALES TEAM
        </span>
        <h1 style={{ margin: "8px 0 0", fontSize: 25, fontWeight: 700, letterSpacing: "-0.04em" }}>
          Tasks – Daily Work Log
        </h1>
        <p style={{ margin: "6px 0 0", fontSize: 14, color: "#d9f3ea", lineHeight: 1.4, maxWidth: 230 }}>
          Write your daily work and view past records.
        </p>
      </section>

      <button type="button" onClick={() => openAddModal()} className="sales-dt-mob-add-btn sales-tap">
        <Plus size={18} /> Add Daily Task
      </button>

      {overdueDates.length > 0 && (
        <section className="sales-overdue-banner" role="alert" aria-live="polite">
          <span className="sales-overdue-icon"><Calendar size={18} /></span>
          <div className="sales-overdue-copy">
            <strong>Daily task reminder · {overdueDates.length} day{overdueDates.length === 1 ? "" : "s"} overdue</strong>
            <span>Your daily task report for {formatFullDate(overdueDates[0])} is still pending. Please submit it.</span>
            {overdueDates.length > 1 && <small>+ {overdueDates.length - 1} more pending date{overdueDates.length === 2 ? "" : "s"}</small>}
          </div>
          <button type="button" className="sales-overdue-action sales-tap" onClick={() => openAddModal(overdueDates[0])}>
            Submit for {new Date(overdueDates[0] + "T12:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
          </button>
        </section>
      )}

      {banner && (
        <div role="status" className="sales-acp-success-banner">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span className="sales-acp-success-icon">
              <Check size={16} strokeWidth={2.5} />
            </span>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{banner}</p>
          </div>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setBanner("")}
            style={{ border: "none", background: "transparent", color: "#2d5f51", cursor: "pointer" }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          style={{
            borderRadius: 12,
            border: "1px solid #f0c2be",
            background: "#fdf2f1",
            padding: "10px 14px",
            fontSize: 14,
            color: "#8f2c27",
          }}
        >
          {error}
        </div>
      )}

      {/* Desktop Filter Toolbar */}
      <div className="sales-dt-toolbar-desk">
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13.5, fontWeight: 600, color: "#516862" }}>
            <Calendar size={16} color="#07594f" /> Date Range
          </span>
          <select
            aria-label="Filter by date range"
            value={preset}
            onChange={(e) => {
              setPreset(e.target.value);
              setPage(1);
            }}
            className="sales-field"
            style={{ width: "auto", minWidth: 150, minHeight: 38 }}
          >
            <option value="all">All dates</option>
            <option value="today">Today</option>
            <option value="last7">Last 7 days</option>
            <option value="month">This month</option>
            <option value="custom">Custom range</option>
          </select>

          <input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => {
              setPreset("custom");
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="sales-field"
            style={{ width: "auto", minHeight: 38 }}
          />
          <input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => {
              setPreset("custom");
              setToDate(e.target.value);
              setPage(1);
            }}
            className="sales-field"
            style={{ width: "auto", minHeight: 38 }}
          />
        </div>

        <label className="sales-search-label" style={{ maxWidth: 280 }}>
          <Search size={16} />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search task details..."
            aria-label="Search task details"
            className="sales-search-input"
            style={{ minHeight: 38 }}
          />
        </label>
      </div>

      {/* Mobile selected-date heading and calendar picker */}
      <div className="sales-dt-mobile-history-head">
        <h2>{selectedMobileDate === todayIso ? "Today's Tasks" : `${formatFullDate(selectedMobileDate)} Tasks`}</h2>
        <label className="sales-dt-view-date-btn">
          <Calendar size={16} />
          <span>View by Date</span>
          <input
            type="date"
            aria-label="View tasks by date"
            max={todayIso}
            value={selectedMobileDate}
            onChange={(event) => setSelectedMobileDate(event.target.value || todayIso)}
          />
        </label>
      </div>
      <p className="sales-dt-mobile-date-caption">
        {selectedMobileDate === todayIso
          ? "Default view – today’s work tasks"
          : `Showing tasks for ${formatFullDate(selectedMobileDate)}`}
      </p>

      {/* Desktop history heading */}
      <div className="sales-dt-history-head">
        <h2>Daily Task History</h2>
        <span className="sales-dt-count-pill">
          {pagination.total} {pagination.total === 1 ? "Task" : "Tasks"}
        </span>
      </div>

      {/* Desktop Report Cards */}
      <div className="sales-dt-desk-cards">
        {loading ? (
          <div className="sales-dt-desk-card" style={{ color: "#516862" }}>
            Loading daily work logs...
          </div>
        ) : items.length === 0 ? (
          <div className="sales-dt-desk-card" style={{ color: "#516862" }}>
            No daily work entries found. Click &ldquo;+ Add Daily Task&rdquo; to log your work.
          </div>
        ) : (
          items.map((item) => {
            const { day, month, year } = splitDateBadge(item.workDate);
            const points = extractPoints(item);
            const isToday = String(item.workDate || "").slice(0, 10) === todayIso;
            return (
              <article key={item.id} className="sales-dt-desk-card">
                <div className="sales-dt-desk-date-box">
                  <span className="sales-dt-date-day">{day}</span>
                  <span className="sales-dt-date-my">{month}</span>
                  <span className="sales-dt-date-my">{year}</span>
                </div>

                <div className="sales-dt-desk-body">
                  <h3 className="sales-dt-card-title">
                    {isToday ? "Today's Tasks" : `Tasks · ${formatFullDate(item.workDate)}`}
                  </h3>
                  <ol className="sales-dt-points-list">
                    {points.map((pt, idx) => (
                      <li key={idx} className="sales-dt-point-item">
                        <span className="sales-dt-point-num">{idx + 1}</span>
                        <span className="sales-dt-point-text">{pt}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="sales-dt-card-actions">
                  <button
                    type="button"
                    aria-label="Edit task"
                    onClick={() => openEditModal(item)}
                    className="sales-dt-icon-btn sales-dt-icon-edit sales-tap"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete task"
                    onClick={() => setDeletingItem(item)}
                    className="sales-dt-icon-btn sales-dt-icon-del sales-tap"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </article>
            );
          })
        )}

        {/* Desktop Pagination */}
        <div className="sales-dt-pagination">
          <span>
            Showing {startIdx}–{endIdx} of {pagination.total} tasks
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="sales-dt-page-btn"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="sales-dt-page-active">{pagination.page}</span>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              aria-label="Next page"
              className="sales-dt-page-btn"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile selected-date report card */}
      <div className="sales-dt-mob-list">
        {mobileLoading ? (
          <p style={{ margin: 0, padding: 16, fontSize: 14, color: "#516862" }}>Loading tasks for selected date...</p>
        ) : mobileItems.length === 0 ? (
          <div
            style={{
              borderRadius: 16,
              border: "1px solid #dce8e3",
              background: "#ffffff",
              padding: 20,
              textAlign: "center",
              fontSize: 14,
              color: "#516862",
            }}
          >
            No tasks were added for this date.
          </div>
        ) : (
          mobileItems.map((item) => {
            const points = extractPoints(item);
            return (
              <article key={`mob-${item.id}`} className="sales-dt-mob-report-card">
                <div className="sales-dt-mob-report-head">
                  <span className="sales-dt-mob-report-date">
                    <Calendar size={15} />
                    <span>{formatFullDate(item.workDate)}</span>
                  </span>
                  <div className="sales-dt-card-actions">
                    <button
                      type="button"
                      aria-label="Edit task"
                      onClick={() => openEditModal(item)}
                      className="sales-dt-icon-btn sales-dt-icon-edit sales-tap"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete task"
                      onClick={() => setDeletingItem(item)}
                      className="sales-dt-icon-btn sales-dt-icon-del sales-tap"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <ol className="sales-dt-points-list sales-dt-mob-points-body">
                  {points.map((pt, idx) => (
                    <li key={idx} className="sales-dt-point-item">
                      <span className="sales-dt-point-num">{idx + 1}</span>
                      <span className="sales-dt-point-text">{pt}</span>
                    </li>
                  ))}
                </ol>
              </article>
            );
          })
        )}
      </div>

      {/* Add / Edit Daily Task Modal (Centered Desktop / Bottom Sheet Mobile) */}
      {modalOpen && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="daily-task-modal-title"
          className="sales-dt-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
        >
          <form onSubmit={handleSaveTask} className="sales-dt-modal-panel">
            <div className="sales-dt-drag-pill" />

            <div style={{ position: "relative", textAlign: "center", marginBottom: 16 }}>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => !saving && setModalOpen(false)}
                className="sales-round sales-tap"
                style={{ position: "absolute", top: -6, right: -8 }}
              >
                <X size={20} />
              </button>
              <span
                style={{
                  display: "inline-grid",
                  width: 46,
                  height: 46,
                  placeItems: "center",
                  borderRadius: 14,
                  background: "#e1f4ec",
                  color: "#07594f",
                  marginBottom: 8,
                }}
              >
                <Pencil size={20} />
              </span>
              <h2 id="daily-task-modal-title" style={{ margin: 0, fontSize: 21, fontWeight: 700, color: "#152e2a" }}>
                {editingItem ? "Edit Daily Task" : "Add Daily Task"}
              </h2>
            </div>

            {formError && (
              <p
                role="alert"
                style={{
                  margin: "0 0 12px",
                  borderRadius: 10,
                  background: "#fdf2f1",
                  border: "1px solid #f0c2be",
                  padding: "8px 12px",
                  fontSize: 13.5,
                  color: "#8f2c27",
                }}
              >
                {formError}
              </p>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <label style={{ display: "block", fontSize: 13.5, fontWeight: 700 }}>
                Task Date <span style={{ color: "#c53b34" }}>*</span>
                <div
                  style={{
                    position: "relative",
                    marginTop: 6,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    borderRadius: 12,
                    border: "1px solid #dce8e3",
                    padding: "0 12px",
                    minHeight: 46,
                    background: "#ffffff",
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14.5, fontWeight: 600, color: "#152e2a" }}>
                    <Calendar size={17} color="#516862" />
                    {formDate === toIsoDate() ? "Today" : "Yesterday"}
                  </span>
                  <ChevronDown size={17} color="#516862" />
                  <select
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    aria-label="Task Date"
                    style={{
                      position: "absolute",
                      inset: 0,
                      width: "100%",
                      height: "100%",
                      opacity: 0,
                      cursor: "pointer",
                    }}
                  >
                    <option value={toIsoDate()}>Today</option>
                    <option value={getYesterdayIso()}>Yesterday</option>
                  </select>
                </div>
              </label>

              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 700 }}>
                    Task Points <span style={{ color: "#c53b34" }}>*</span>
                  </span>
                  <button
                    type="button"
                    onClick={addPointField}
                    disabled={formPoints.length >= 30}
                    className="sales-dt-add-point-btn sales-tap"
                  >
                    <Plus size={14} /> Add Point
                  </button>
                </div>

                <div className="sales-dt-modal-points">
                  {formPoints.map((pt, idx) => (
                    <div key={idx} className="sales-dt-modal-point-row">
                      <span className="sales-dt-point-num">{idx + 1}</span>
                      <div className="sales-dt-point-editor">
                        <textarea
                          rows={2}
                          maxLength={300}
                          value={pt}
                          ref={(element) => {
                            if (element) {
                              element.style.height = "auto";
                              element.style.height = `${Math.max(element.scrollHeight, 86)}px`;
                            }
                          }}
                          onChange={(e) => {
                            updatePointField(idx, e.target.value);
                            e.currentTarget.style.height = "auto";
                            e.currentTarget.style.height = `${Math.max(e.currentTarget.scrollHeight, 86)}px`;
                          }}
                          placeholder={`Point ${idx + 1} — e.g. Followed up with client...`}
                          className="sales-dt-point-input"
                          style={{ minHeight: 86, overflow: "hidden", resize: "none" }}
                        />
                      </div>
                      {formPoints.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove point ${idx + 1}`}
                          onClick={() => removePointField(idx)}
                          className="sales-dt-point-remove sales-tap"
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="sales-confirm-actions" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="sales-confirm-cancel sales-tap"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="sales-primary sales-tap" style={{ minHeight: 46 }}>
                  {saving ? "Saving..." : "Save Task"}
                </button>
              </div>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* Delete Confirmation Modal */}
      {deletingItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-task-title"
          className="sales-dt-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setDeletingItem(null);
          }}
        >
          <div className="sales-dt-modal-panel" style={{ maxWidth: 400 }}>
            <div className="sales-confirm-body">
              <span className="sales-confirm-badge" style={{ background: "#fdeaea", color: "#c02822" }}>
                <Trash2 size={24} />
              </span>
              <h3 id="delete-task-title" style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>
                Delete Daily Task?
              </h3>
              <p style={{ margin: 0, fontSize: 14, color: "#516862", lineHeight: 1.45 }}>
                This will permanently remove the work log for {formatFullDate(deletingItem.workDate)}.
              </p>
              <div className="sales-confirm-actions">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeletingItem(null)}
                  className="sales-confirm-cancel sales-tap"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeleteTask}
                  className="sales-confirm-red sales-tap"
                >
                  {deleting ? "Deleting..." : "Delete"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
