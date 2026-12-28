"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner, LoadingSkeleton, StatusBadge } from "@/components/hr/HrPrimitives";
import { History, Pencil, ListChecks, IndianRupee, Info, Mail, Ban } from "lucide-react";

export default function EmployeeProfilePage() {
  const { employeeId } = useParams();
  const [emp, setEmp] = useState(null);
  const [inviteInfo, setInviteInfo] = useState(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteMsg, setInviteMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [profile, inv] = await Promise.all([
        apiFetch(`/hr/employees/${employeeId}`),
        apiFetch(`/hr/employees/${employeeId}/invitation`).catch(() => null)
      ]);
      setEmp(profile);
      setInviteInfo(inv);
    } catch (err) {
      setError(err.message || "Unable to load employee profile.");
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  async function handleInviteAction(action) {
    setInviteBusy(true);
    setInviteMsg("");
    setError("");
    try {
      const endpoint =
        action === "revoke"
          ? `/hr/employees/${employeeId}/invitation/revoke`
          : `/hr/employees/${employeeId}/invitation`;
      const res = await apiFetch(endpoint, { method: "POST" });
      setInviteMsg(res?.message || "Invitation updated.");
      await load();
    } catch (err) {
      setError(err.message || "Unable to update invitation.");
    } finally {
      setInviteBusy(false);
    }
  }

  useEffect(() => {
    if (employeeId) load();
  }, [employeeId, load]);

  return (
    <HRAppShell
      title={emp ? emp.fullName : "Employee Profile"}
      subtitle={emp ? `${emp.employeeCode} · ${emp.department?.name || ""}` : ""}
      actions={
        emp && (
          <div className="hr-employee-profile-actions">
            <Link href={`/hr/employees/${employeeId}/work-history`} className="hr-btn-secondary"><History size={16} /> Work History</Link>
            <Link href={`/hr/employees/${employeeId}/edit`} className="hr-btn-primary"><Pencil size={16} /> Edit Employee</Link>
            <Link href={`/hr/employees/${employeeId}/tasks`} className="hr-btn-secondary"><ListChecks size={16} /> Daily Tasks</Link>
          </div>
        )
      }
    >
      <ErrorBanner message={error} onRetry={load} />
      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        emp && (
          <>
            <div className="hr-grid-2">
              <section className="hr-card">
                <div className="hr-card-header">
                  <h2>Personal & Employment Details</h2>
                  <StatusBadge status={emp.status} />
                </div>
                <dl style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: "8px 12px", margin: 0, fontSize: "13px" }}>
                  <dt style={{ color: "var(--hr-text-secondary)" }}>Employee ID</dt>
                  <dd className="hr-mono" style={{ margin: 0 }}>{emp.employeeCode}</dd>
                  <dt style={{ color: "var(--hr-text-secondary)" }}>Email</dt>
                  <dd style={{ margin: 0 }}>{emp.email || "—"}</dd>
                  <dt style={{ color: "var(--hr-text-secondary)" }}>Phone</dt>
                  <dd style={{ margin: 0 }}>{emp.phone || "—"}</dd>
                  <dt style={{ color: "var(--hr-text-secondary)" }}>Department</dt>
                  <dd style={{ margin: 0 }}>{emp.department?.name || "—"}</dd>
                  <dt style={{ color: "var(--hr-text-secondary)" }}>Designation</dt>
                  <dd style={{ margin: 0 }}>{emp.designationRef?.title || emp.designation || "—"}</dd>
                  <dt style={{ color: "var(--hr-text-secondary)" }}>Reporting To</dt>
                  <dd style={{ margin: 0 }}>{emp.reportsTo?.fullName || "—"}</dd>
                  <dt style={{ color: "var(--hr-text-secondary)" }}>Joining Date</dt>
                  <dd style={{ margin: 0 }}>{emp.joinDate ? new Date(emp.joinDate).toLocaleDateString("en-IN") : "—"}</dd>
                </dl>
              </section>

              <section className="hr-card">
                <div className="hr-card-header">
                  <h2>Account &amp; Salary Access</h2>
                  {emp.user && <StatusBadge status={emp.user.status} />}
                </div>
                <p style={{ margin: 0, fontSize: "13px" }}>
                  Login Email: <strong>{emp.user?.email || "No login account linked"}</strong>
                </p>

                {inviteInfo?.hasAccount && (
                  <div style={{ padding: "12px", borderRadius: "10px", background: "var(--hr-surface)", fontSize: "13px", display: "flex", flexDirection: "column", gap: "8px" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                      <strong>Invitation Status</strong>
                      <StatusBadge status={inviteInfo.status} />
                    </div>
                    {inviteInfo.lastSentAt && (
                      <span style={{ fontSize: "12px", color: "var(--hr-text-secondary)" }}>
                        Last sent: {new Date(inviteInfo.lastSentAt).toLocaleString("en-IN")}
                        {inviteInfo.expiresAt ? ` · Expires: ${new Date(inviteInfo.expiresAt).toLocaleString("en-IN")}` : ""}
                      </span>
                    )}
                    {inviteMsg && <span style={{ fontSize: "12px", color: "#075948", fontWeight: 600 }}>{inviteMsg}</span>}
                    {inviteInfo.userStatus === "INVITED" && (
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <button type="button" className="hr-btn-primary" disabled={inviteBusy} onClick={() => handleInviteAction("resend")}>
                          <Mail size={14} /> {inviteInfo.status === "NONE" ? "Send Invitation" : "Resend Invitation"}
                        </button>
                        {inviteInfo.status === "PENDING" && (
                          <button type="button" className="hr-btn-secondary" disabled={inviteBusy} onClick={() => handleInviteAction("revoke")}>
                            <Ban size={14} /> Revoke Invitation
                          </button>
                        )}
                      </div>
                    )}
                    {(inviteInfo.history || []).length > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginTop: "4px" }}>
                        <span style={{ fontSize: "11.5px", fontWeight: 700, color: "var(--hr-text-secondary)" }}>Invitation History</span>
                        {inviteInfo.history.slice(0, 4).map((h) => (
                          <div key={h.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "11.5px", color: "var(--hr-text-secondary)" }}>
                            <span>Sent {new Date(h.sentAt).toLocaleDateString("en-IN")}</span>
                            <span>{h.status}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {emp.currentSalary ? (
                  <div style={{ padding: "12px", borderRadius: "10px", background: "var(--hr-surface)", fontSize: "13px" }}>
                    <strong><IndianRupee size={15} style={{ display: "inline", verticalAlign: "-2px" }} /> Current Salary Package</strong>
                    <p style={{ margin: "6px 0 0" }}>Gross salary: ₹{Number(emp.currentSalary.grossSalary).toLocaleString("en-IN")}</p>
                    <p style={{ margin: "4px 0 0" }}>Estimated net salary: ₹{Number(emp.currentSalary.netSalary).toLocaleString("en-IN")}</p>
                    <p style={{ margin: "8px 0 0", color: "var(--hr-text-secondary)", fontSize: "12px" }}><Info size={13} style={{ display: "inline", verticalAlign: "-2px" }} /> Gross is earnings before deductions; net is the amount after deductions. Final take-home may vary with payroll adjustments.</p>
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: "12px", color: "var(--hr-text-secondary)" }}>
                    Salary details are restricted or not yet assigned.
                  </p>
                )}
              </section>
            </div>

            <div className="hr-grid-2">
              <section className="hr-card">
                <div className="hr-card-header">
                  <h2>Recent Leave History</h2>
                </div>
                {(emp.leaveRequests || []).length === 0 ? (
                  <p style={{ margin: 0, fontSize: "13px", color: "var(--hr-text-secondary)" }}>No leave requests recorded.</p>
                ) : (
                  emp.leaveRequests.map((l) => (
                    <div key={l.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", padding: "8px 0", borderBottom: "1px solid var(--hr-border)" }}>
                      <span>{l.leaveType?.name} ({l.totalDays}d)</span>
                      <StatusBadge status={l.status} />
                    </div>
                  ))
                )}
              </section>

              <section className="hr-card">
                <div className="hr-card-header">
                  <h2>Documents ({(emp.documents || []).length})</h2>
                </div>
                {(emp.documents || []).length === 0 ? (
                  <p style={{ margin: 0, fontSize: "13px", color: "var(--hr-text-secondary)" }}>No documents uploaded.</p>
                ) : (
                  emp.documents.map((d) => (
                    <div key={d.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", padding: "8px 0", borderBottom: "1px solid var(--hr-border)" }}>
                      <span>{d.title} ({d.category?.name})</span>
                      <StatusBadge status={d.status} />
                    </div>
                  ))
                )}
              </section>
            </div>
          </>
        )
      )}
    </HRAppShell>
  );
}
