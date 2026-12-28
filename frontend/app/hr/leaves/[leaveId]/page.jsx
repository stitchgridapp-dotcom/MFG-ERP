"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner, LoadingSkeleton, StatusBadge } from "@/components/hr/HrPrimitives";
import { ArrowLeft, CalendarDays, CheckCircle2, Clock3, FileText, MessageSquare, UserRound, XCircle } from "lucide-react";

const dateText = (value) => value ? new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((v) => v[0]).join("").toUpperCase() || "EM";

export default function LeaveDetailPage() {
  const { leaveId } = useParams();
  const router = useRouter();
  const [leave, setLeave] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setLeave(await apiFetch(`/hr/leaves/${leaveId}`)); }
    catch (err) { setError(err.message || "Unable to load leave request."); }
    finally { setLoading(false); }
  }, [leaveId]);

  useEffect(() => { if (leaveId) load(); }, [leaveId, load]);

  async function decide(action) {
    const verb = action === "approve" ? "approve" : "reject";
    if (!window.confirm(`Are you sure you want to ${verb} this leave request?`)) return;
    setActing(true); setError(""); setNotice("");
    try {
      await apiFetch(`/hr/leaves/${leaveId}/${action}`, { method: "POST", body: JSON.stringify({ remarks }) });
      setNotice(action === "approve" ? "Leave request approved successfully." : "Leave request rejected.");
      await load();
    } catch (err) { setError(err.message || "Unable to update this leave request."); }
    finally { setActing(false); }
  }

  const pending = leave && ["PENDING", "INFO_REQUESTED"].includes(leave.status);
  const employee = leave?.employee;

  return <HRAppShell title="Leave Request Details" subtitle="Review the request and record an approval decision." actions={<Link href="/hr/leaves" className="hr-btn-secondary"><ArrowLeft size={16} /> Back to Leaves</Link>}>
    <div className="leave-detail-page">
      <ErrorBanner message={error} onRetry={load} />
      {notice && <div className="leave-success-note"><CheckCircle2 size={18} />{notice}</div>}
      {loading ? <div className="hr-card"><LoadingSkeleton rows={5} /></div> : leave && <>
        <section className="leave-detail-card">
          <div className="leave-detail-employee">
            <span className="leave-avatar leave-avatar-large">{initials(employee?.fullName)}</span>
            <div><h2>{employee?.fullName || "Employee"}</h2><p>{employee?.employeeCode || "—"} · {employee?.department?.name || "Department"}{employee?.designation ? ` · ${employee.designation}` : ""}</p></div>
            <StatusBadge status={leave.status} />
          </div>
          <div className="leave-detail-grid">
            <div className="leave-detail-item"><span><CalendarDays size={17} /> Leave Type</span><strong>{leave.leaveType?.name || "—"}</strong></div>
            <div className="leave-detail-item"><span><Clock3 size={17} /> Applied On</span><strong>{dateText(leave.createdAt)}</strong></div>
            <div className="leave-detail-item"><span><CalendarDays size={17} /> Duration</span><strong>{dateText(leave.startDate)} – {dateText(leave.endDate)} ({leave.totalDays} day(s))</strong></div>
            <div className="leave-detail-item"><span><UserRound size={17} /> Department</span><strong>{employee?.department?.name || "—"}</strong></div>
            <div className="leave-detail-item"><span><MessageSquare size={17} /> Reason</span><strong>{leave.reason || "—"}</strong></div>
            <div className="leave-detail-item"><span><FileText size={17} /> Supporting Document</span><strong>{leave.documentPath ? "Document attached" : "Not attached"}</strong></div>
          </div>
          {leave.hrRemarks && <div className="leave-existing-remarks"><strong>Previous HR remarks</strong><p>{leave.hrRemarks}</p></div>}
        </section>

        {pending && <section className="leave-review-card">
          <div><h2>Review Leave Request</h2><p>Optional remarks will be saved with your decision and visible in the approval history.</p></div>
          <label>Remarks (Optional)<textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Add remarks for the employee..." /></label>
          <div className="leave-review-actions">
            <button type="button" className="leave-reject-action" disabled={acting} onClick={() => decide("reject")}><XCircle size={17} />{acting ? "Please wait..." : "Reject Leave"}</button>
            <button type="button" className="leave-approve-action" disabled={acting} onClick={() => decide("approve")}><CheckCircle2 size={17} />{acting ? "Please wait..." : "Approve Leave"}</button>
          </div>
        </section>}

        <section className="leave-history-card">
          <h2>Approval History</h2>
          {(leave.approvals || []).length ? leave.approvals.map((item) => <div className="leave-history-row" key={item.id}><span className="leave-history-mark"><CheckCircle2 size={16} /></span><div><strong>{String(item.decision).replaceAll("_", " ")}</strong><small>{new Date(item.createdAt).toLocaleString("en-IN")}</small>{item.remarks && <p>{item.remarks}</p>}</div></div>) : <p className="leave-history-empty">No approval decision recorded yet.</p>}
        </section>
      </>}
    </div>
  </HRAppShell>;
}
