"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  MessageSquareWarning
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner, LoadingSkeleton, StatusBadge } from "@/components/hr/HrPrimitives";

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
  if (!trimmed) return "General";
  if (trimmed.toUpperCase() === "HR") return "HR";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
};

export default function TaskDetailPage() {
  const { taskId } = useParams();
  const [kind, setKind] = useState(null); // "report" | "task"
  const [report, setReport] = useState(null);
  const [task, setTask] = useState(null);
  const [comment, setComment] = useState("");
  const [remarks, setRemarks] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      try {
        const rep = await apiFetch(`/hr/work-reports/${taskId}`);
        setReport(rep);
        setTask(null);
        setKind("report");
        return;
      } catch {
        // Fallback to DailyTask detail if ID belongs to DailyTask
      }
      const t = await apiFetch(`/hr/tasks/${taskId}`);
      setTask(t);
      setReport(null);
      setKind("task");
    } catch (err) {
      setError(err.message || "Unable to load daily task details.");
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    if (taskId) load();
  }, [taskId, load]);

  async function handleReview(action) {
    setReviewing(true);
    setError("");
    try {
      await apiFetch(`/hr/work-reports/${taskId}/${action}`, {
        method: "POST",
        body: JSON.stringify({
          remarks: remarks.trim() || (action === "review" ? "Reviewed" : "Please provide additional details.")
        })
      });
      setRemarks("");
      await load();
    } catch (err) {
      setError(err.message || "Unable to submit review.");
    } finally {
      setReviewing(false);
    }
  }

  async function addComment(e) {
    e.preventDefault();
    if (!comment.trim()) return;
    await apiFetch(`/hr/tasks/${taskId}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: comment.trim() })
    });
    setComment("");
    await load();
  }

  const pageTitle =
    kind === "report" && report
      ? `${report.employee?.fullName || "Employee"} — Daily Work`
      : task
      ? task.title
      : "Task Details";

  const pageSubtitle =
    kind === "report" && report
      ? `${report.employee?.employeeCode || "—"} · ${formatDepartmentLabel(report.employee?.department?.name)}`
      : task
      ? `${task.department?.name || "General"} · Assigned to ${task.assignee?.fullName || ""}`
      : "";

  return (
    <HRAppShell
      title={pageTitle}
      subtitle={pageSubtitle}
      actions={
        <Link href="/hr/tasks" className="hr-btn-secondary">
          <ArrowLeft size={16} /> Back to Daily Tasks
        </Link>
      }
    >
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : kind === "report" && report ? (
        <div className="dt-detail-grid">
          <section className="hr-card dt-detail-card">
            <div className="hr-card-header">
              <div className="dt-card-work-title">
                <ClipboardList size={18} />
                <h2>Daily Work Entry</h2>
              </div>
              <StatusBadge status={report.status} />
            </div>

            <div className="dt-detail-meta">
              <div>
                <span>Employee</span>
                <strong>{report.employee?.fullName || "—"}</strong>
              </div>
              <div>
                <span>Employee ID</span>
                <strong>{report.employee?.employeeCode || "—"}</strong>
              </div>
              <div>
                <span>Department</span>
                <strong>{formatDepartmentLabel(report.employee?.department?.name)}</strong>
              </div>
              <div>
                <span>Date &amp; Time</span>
                <strong>
                  <CalendarDays size={14} /> {formatDisplayDate(report.reportDate)} &bull;{" "}
                  <Clock size={14} /> {formatDisplayTime(report.updatedAt || report.createdAt)}
                </strong>
              </div>
            </div>

            <div className="dt-detail-section">
              <h3>Work Description</h3>
              <p>{report.summary || "No description provided."}</p>
            </div>

            {Array.isArray(report.items) && report.items.length > 0 && (
              <div className="dt-detail-section">
                <h3>Work Items</h3>
                <ul className="dt-detail-items">
                  {report.items.map((item) => (
                    <li key={item.id}>
                      <strong>{item.title}</strong>
                      {item.notes ? <span> — {item.notes}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="hr-card dt-detail-card">
            <div className="hr-card-header">
              <h2>Review &amp; Feedback</h2>
            </div>
            <div className="dt-review-form">
              <textarea
                rows={3}
                className="hr-input"
                placeholder="Add HR / manager review remarks..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
              <div className="dt-review-actions">
                <button
                  type="button"
                  className="hr-btn-primary"
                  disabled={reviewing}
                  onClick={() => handleReview("review")}
                >
                  <CheckCircle2 size={16} /> Mark as Reviewed
                </button>
                <button
                  type="button"
                  className="hr-btn-secondary"
                  disabled={reviewing}
                  onClick={() => handleReview("request-update")}
                >
                  <MessageSquareWarning size={16} /> Request Update
                </button>
              </div>
            </div>

            <div className="dt-review-history">
              {(report.reviews || []).length === 0 ? (
                <p className="dt-muted">No review remarks yet.</p>
              ) : (
                report.reviews.map((rev) => (
                  <div className="dt-review-item" key={rev.id}>
                    <div className="dt-review-item-head">
                      <strong>{rev.reviewer?.fullName || "Reviewer"}</strong>
                      <StatusBadge status={rev.status} />
                    </div>
                    <p>{rev.remarks || "—"}</p>
                    <span>
                      {formatDisplayDate(rev.createdAt)} &bull; {formatDisplayTime(rev.createdAt)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : (
        task && (
          <div className="hr-grid-2">
            <section className="hr-card">
              <div className="hr-card-header">
                <h2>Task Information</h2>
                <StatusBadge status={task.status} />
              </div>
              <p style={{ margin: 0, fontSize: "14px" }}>{task.description || "No description provided."}</p>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", fontSize: "12px", color: "var(--hr-text-secondary)" }}>
                <span>Priority: <StatusBadge status={task.priority} /></span>
                <span>Due: {task.dueAt ? new Date(task.dueAt).toLocaleDateString("en-IN") : "No due date"}</span>
              </div>
            </section>

            <section className="hr-card">
              <div className="hr-card-header">
                <h2>Comments &amp; Activity</h2>
              </div>
              <form onSubmit={addComment} style={{ display: "flex", gap: "8px" }}>
                <input className="hr-input" placeholder="Add a comment…" value={comment} onChange={(e) => setComment(e.target.value)} />
                <button type="submit" className="hr-btn-primary">Post</button>
              </form>
              {(task.comments || []).map((c) => (
                <div key={c.id} style={{ padding: "8px 10px", borderRadius: "8px", background: "var(--hr-surface)", fontSize: "13px" }}>
                  {c.body}
                </div>
              ))}
            </section>
          </div>
        )
      )}
    </HRAppShell>
  );
}
