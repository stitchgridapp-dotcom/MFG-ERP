"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner, LoadingSkeleton, StatusBadge } from "@/components/hr/HrPrimitives";
import { notify } from "@/lib/toast";
import {
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileImage,
  FileText,
  History,
  IndianRupee,
  Info,
  ListChecks,
  Mail,
  Pencil,
  UserRound,
  X,
  XCircle,
} from "lucide-react";

function formatFileFormat(mimeType, storagePath) {
  const mime = String(mimeType || "").toLowerCase();
  if (mime.includes("png")) return "PNG";
  if (mime.includes("jpeg") || mime.includes("jpg")) return "JPG";
  if (mime.includes("webp")) return "WEBP";
  if (mime.includes("pdf")) return "PDF";
  if (mime.includes("wordprocessingml") || mime.includes("msword")) return "DOC";
  const ext = String(storagePath || "").split(".").pop();
  return ext && ext.length <= 5 ? ext.toUpperCase() : "FILE";
}

function formatFileSize(bytes) {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return "0 KB";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDocDateTime(value) {
  if (!value) return "—";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function resolveDownloadFilename(doc) {
  const fromPath = String(doc?.storagePath || "").split("/").pop() || "";
  const cleanedFromPath = fromPath.replace(/^\d+-[a-f0-9]+-/, "");
  if (cleanedFromPath && cleanedFromPath.includes(".")) return cleanedFromPath;
  const fmt = formatFileFormat(doc?.mimeType, doc?.storagePath).toLowerCase();
  const base = String(doc?.title || "document").replace(/[^a-zA-Z0-9._-]+/g, "_");
  return base.includes(".") ? base : `${base}.${fmt === "file" ? "bin" : fmt}`;
}

function DocStatusBadge({ status }) {
  const s = String(status || "VERIFIED").toUpperCase();
  if (s === "PENDING") {
    return (
      <span className="hr-doc-pill is-pend">
        <Clock size={13} /> Pending
      </span>
    );
  }
  if (s === "REJECTED") {
    return (
      <span className="hr-doc-pill is-rej">
        <XCircle size={13} /> Rejected
      </span>
    );
  }
  return (
    <span className="hr-doc-pill is-ver">
      <CheckCircle2 size={13} /> Verified
    </span>
  );
}

export default function EmployeeProfilePage() {
  const { employeeId } = useParams();
  const [emp, setEmp] = useState(null);
  const [inviteInfo, setInviteInfo] = useState(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteMsg, setInviteMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [downloadingId, setDownloadingId] = useState(null);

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

  const openDocumentPreview = async (doc) => {
    setPreviewDoc(doc);
    setPreviewUrl(doc.thumbnailUrl || "");
    setPreviewError("");
    setPreviewLoading(true);
    try {
      const res = await apiFetch(`/hr/documents/${doc.id}/download-url`);
      if (!res?.signedUrl) throw new Error("Unable to load document preview.");
      setPreviewUrl(res.signedUrl);
    } catch (err) {
      const msg = err?.message || "Unable to load document preview.";
      setPreviewError(msg);
      notify.error(msg);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownloadDocument = async (doc) => {
    if (!doc?.id || downloadingId) return;
    setDownloadingId(doc.id);
    try {
      const res = await apiFetch(`/hr/documents/${doc.id}/download-url`);
      if (!res?.signedUrl) throw new Error("Unable to generate download link.");
      const fileName = resolveDownloadFilename(doc);

      try {
        const blobRes = await fetch(res.signedUrl);
        if (!blobRes.ok) throw new Error("Download failed");
        const blob = await blobRes.blob();
        const objectUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = objectUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      } catch {
        const a = document.createElement("a");
        a.href = res.signedUrl;
        a.download = fileName;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      notify.success(`Downloading ${doc.title}`);
    } catch (err) {
      notify.error(err?.message || "Unable to download document.");
    } finally {
      setDownloadingId(null);
    }
  };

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
                  <div className="hr-doc-list">
                    {emp.documents.map((d) => {
                      const isImg = /^image\/(png|jpeg|jpg|webp)$/i.test(String(d.mimeType || ""));
                      const fmt = formatFileFormat(d.mimeType, d.storagePath);
                      const size = formatFileSize(d.sizeBytes);
                      const isDownloading = downloadingId === d.id;
                      return (
                        <div key={d.id} className="hr-doc-item">
                          <div className="hr-doc-top">
                            {isImg && d.thumbnailUrl ? (
                              <img src={d.thumbnailUrl} alt={d.title} className="hr-doc-thumb" />
                            ) : (
                              <span className="hr-doc-icon-box">
                                {isImg ? <FileImage size={20} /> : <FileText size={20} />}
                              </span>
                            )}
                            <div className="hr-doc-meta">
                              <strong>{d.title}</strong>
                              <span>
                                {fmt} · {size}
                              </span>
                            </div>
                            <DocStatusBadge status={d.status} />
                          </div>

                          <div className="hr-doc-actions">
                            <button
                              type="button"
                              onClick={() => openDocumentPreview(d)}
                              className="hr-doc-btn-view"
                            >
                              <Eye size={16} />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              disabled={isDownloading}
                              onClick={() => handleDownloadDocument(d)}
                              className="hr-doc-btn-dl"
                            >
                              <Download size={16} />
                              <span>{isDownloading ? "Downloading..." : "Download"}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {previewDoc && (
              <div
                className="hr-doc-modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="doc-preview-title"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setPreviewDoc(null);
                }}
              >
                <div className="hr-doc-modal">
                  <div className="hr-doc-modal-head">
                    <h3 id="doc-preview-title">Document Preview</h3>
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(null)}
                      aria-label="Close document preview"
                      className="hr-doc-modal-close"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  <div className="hr-doc-preview-stage">
                    {previewLoading && !previewUrl ? (
                      <LoadingSkeleton rows={4} />
                    ) : previewError && !previewUrl ? (
                      <div className="hr-doc-preview-fallback">
                        <FileText size={32} color="#6a7874" />
                        <p>{previewError}</p>
                      </div>
                    ) : /^image\/(png|jpeg|jpg|webp)$/i.test(String(previewDoc.mimeType || "")) && previewUrl ? (
                      <img src={previewUrl} alt={previewDoc.title} className="hr-doc-preview-img" />
                    ) : /pdf/i.test(String(previewDoc.mimeType || "")) && previewUrl ? (
                      <iframe
                        src={previewUrl}
                        title={previewDoc.title}
                        className="hr-doc-preview-pdf"
                      />
                    ) : (
                      <div className="hr-doc-preview-fallback">
                        <FileText size={36} color="#075e59" />
                        <strong>{previewDoc.title}</strong>
                        <p>
                          Preview is not available for {formatFileFormat(previewDoc.mimeType, previewDoc.storagePath)} files. Use Download Document below to open it.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="hr-doc-modal-info">
                    <div className="hr-doc-modal-title-row">
                      <span className="hr-doc-modal-file-icon">
                        {/^image\//i.test(String(previewDoc.mimeType || "")) ? (
                          <FileImage size={18} />
                        ) : (
                          <FileText size={18} />
                        )}
                      </span>
                      <div className="hr-doc-meta">
                        <strong>{previewDoc.title}</strong>
                        <span>
                          {formatFileFormat(previewDoc.mimeType, previewDoc.storagePath)} ·{" "}
                          {formatFileSize(previewDoc.sizeBytes)}
                        </span>
                      </div>
                      <DocStatusBadge status={previewDoc.status} />
                    </div>

                    <div className="hr-doc-modal-kv">
                      <div>
                        <span>
                          <Calendar size={14} /> Uploaded on
                        </span>
                        <strong>{formatDocDateTime(previewDoc.createdAt)}</strong>
                      </div>
                      <div>
                        <span>
                          <UserRound size={14} /> Uploaded by
                        </span>
                        <strong>
                          {previewDoc.uploadedByName || emp.fullName} (
                          {previewDoc.uploadedByRole || "Employee"})
                        </strong>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={downloadingId === previewDoc.id}
                    onClick={() => handleDownloadDocument(previewDoc)}
                    className="hr-doc-modal-dl-btn"
                  >
                    <Download size={17} />
                    <span>
                      {downloadingId === previewDoc.id ? "Downloading..." : "Download Document"}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </>
        )
      )}
    </HRAppShell>
  );
}
