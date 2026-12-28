"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Eye,
  FileText,
  FolderOpen,
  MoreVertical,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  Send,
  Target,
  UserPlus,
  Users,
  X,
  XCircle
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner, LoadingSkeleton } from "@/components/hr/HrPrimitives";
import {
  formatDepartmentLabel,
  formatJobDate,
  initials,
  parseJobDescription,
  serializeJobDescription,
  statusLabel,
  statusToneClass
} from "@/components/hr/recruitmentUtils";
import "@/components/hr/recruitment.css";

export default function JobDetailView({ jobId }) {
  const [job, setJob] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Default desktop tab: candidates; mobile shows Overview tab too
  const [activeTab, setActiveTab] = useState("candidates");
  const [candSearch, setCandSearch] = useState("");
  const [candStageFilter, setCandStageFilter] = useState("");
  const [openMenuId, setOpenMenuId] = useState(null);

  // Modals
  const [confirmAction, setConfirmAction] = useState(null); // { status, title, message }
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    jobCode: "",
    title: "",
    departmentId: "",
    openingsCount: 1,
    description: "",
    requirements: "",
    closingDate: "",
    location: ""
  });
  const [saving, setSaving] = useState(false);

  const [showAddCandModal, setShowAddCandModal] = useState(false);
  const [candForm, setCandForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    skills: "",
    experienceYrs: ""
  });

  const [selectedCandidateApp, setSelectedCandidateApp] = useState(null);
  const [interviewTarget, setInterviewTarget] = useState(null);
  const [interviewForm, setInterviewForm] = useState({
    scheduledAt: "",
    mode: "IN_PERSON",
    location: "Plant 1 Conference Room"
  });

  const [feedbackTarget, setFeedbackTarget] = useState(null);
  const [feedbackForm, setFeedbackForm] = useState({
    rating: 4,
    recommendation: "YES",
    comments: ""
  });

  const [offerTarget, setOfferTarget] = useState(null);
  const [offerForm, setOfferForm] = useState({
    offeredSalary: "",
    joiningDate: ""
  });

  const menuRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpenMenuId(null);
      }
    }
    function handleEsc(e) {
      if (e.key === "Escape") {
        setOpenMenuId(null);
        setConfirmAction(null);
        setShowEditModal(false);
        setShowAddCandModal(false);
        setSelectedCandidateApp(null);
        setInterviewTarget(null);
        setFeedbackTarget(null);
        setOfferTarget(null);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const load = useCallback(async () => {
    if (!jobId) return;
    setLoading(true);
    setError("");
    try {
      const [detail, depts] = await Promise.all([
        apiFetch(`/hr/recruitment/jobs/${jobId}`),
        apiFetch("/hr/departments")
      ]);
      setJob(detail);
      setDepartments(Array.isArray(depts) ? depts : []);
    } catch (err) {
      setError(err.message || "Unable to load job details.");
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    load();
  }, [load]);

  const parsedMeta = useMemo(() => parseJobDescription(job?.description), [job?.description]);

  const applications = useMemo(() => job?.applications || [], [job]);

  const filteredApplications = useMemo(() => {
    const q = candSearch.trim().toLowerCase();
    return applications.filter((app) => {
      if (candStageFilter && app.stage !== candStageFilter) return false;
      if (!q) return true;
      return (
        String(app.candidate?.fullName || "").toLowerCase().includes(q) ||
        String(app.candidate?.email || "").toLowerCase().includes(q) ||
        String(app.candidate?.phone || "").toLowerCase().includes(q)
      );
    });
  }, [applications, candSearch, candStageFilter]);

  const allInterviews = useMemo(() => {
    return applications
      .flatMap((app) =>
        (app.interviews || []).map((iv) => ({ ...iv, application: app }))
      )
      .sort((a, b) => new Date(b.scheduledAt) - new Date(a.scheduledAt));
  }, [applications]);

  const allOffers = useMemo(() => {
    return applications
      .flatMap((app) =>
        (app.offers || []).map((off) => ({ ...off, application: app }))
      )
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [applications]);

  function openEditJob() {
    if (!job) return;
    setEditForm({
      jobCode: job.jobCode || "",
      title: job.title || "",
      departmentId: job.departmentId || "",
      openingsCount: job.openingsCount || 1,
      description: parsedMeta.description || "",
      requirements: parsedMeta.requirements.join("\n"),
      closingDate: parsedMeta.closingDate || "",
      location: job.location || ""
    });
    setShowEditModal(true);
  }

  async function saveJobEdit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const serialized = serializeJobDescription({
        description: editForm.description,
        requirements: editForm.requirements,
        closingDate: editForm.closingDate
      });
      await apiFetch(`/hr/recruitment/jobs/${jobId}`, {
        method: "PATCH",
        body: JSON.stringify({
          jobCode: editForm.jobCode.trim().toUpperCase(),
          title: editForm.title.trim(),
          departmentId: editForm.departmentId,
          openingsCount: Number(editForm.openingsCount) || 1,
          location: editForm.location.trim() || undefined,
          description: serialized || undefined
        })
      });
      setShowEditModal(false);
      await load();
    } catch (err) {
      setError(err.message || "Unable to update job opening.");
    } finally {
      setSaving(false);
    }
  }

  async function executeStatusChange() {
    if (!confirmAction) return;
    setSaving(true);
    setError("");
    try {
      await apiFetch(`/hr/recruitment/jobs/${jobId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: confirmAction.status })
      });
      setConfirmAction(null);
      await load();
    } catch (err) {
      setError(err.message || "Unable to update job status.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddCandidate(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await apiFetch("/hr/recruitment/candidates", {
        method: "POST",
        body: JSON.stringify({
          jobOpeningId: jobId,
          fullName: candForm.fullName.trim(),
          email: candForm.email.trim(),
          phone: candForm.phone.trim() || undefined,
          skills: candForm.skills.trim() || undefined,
          experienceYrs: candForm.experienceYrs ? Number(candForm.experienceYrs) : null
        })
      });
      setCandForm({ fullName: "", email: "", phone: "", skills: "", experienceYrs: "" });
      setShowAddCandModal(false);
      await load();
    } catch (err) {
      setError(err.message || "Unable to add candidate.");
    } finally {
      setSaving(false);
    }
  }

  async function updateStage(applicationId, stage) {
    setOpenMenuId(null);
    setError("");
    try {
      await apiFetch(`/hr/recruitment/applications/${applicationId}/stage`, {
        method: "PATCH",
        body: JSON.stringify({ stage })
      });
      setSelectedCandidateApp(null);
      await load();
    } catch (err) {
      setError(err.message || "Unable to update candidate stage.");
    }
  }

  async function handleScheduleInterview(e) {
    e.preventDefault();
    if (!interviewTarget) return;
    setSaving(true);
    setError("");
    try {
      await apiFetch("/hr/recruitment/interviews", {
        method: "POST",
        body: JSON.stringify({
          applicationId: interviewTarget.id,
          scheduledAt: interviewForm.scheduledAt,
          mode: interviewForm.mode,
          location: interviewForm.location.trim() || undefined
        })
      });
      setInterviewTarget(null);
      setInterviewForm({ scheduledAt: "", mode: "IN_PERSON", location: "Plant 1 Conference Room" });
      await load();
    } catch (err) {
      setError(err.message || "Unable to schedule interview.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveFeedback(e) {
    e.preventDefault();
    if (!feedbackTarget) return;
    setSaving(true);
    setError("");
    try {
      await apiFetch(`/hr/recruitment/interviews/${feedbackTarget.id}/feedback`, {
        method: "POST",
        body: JSON.stringify({
          rating: Number(feedbackForm.rating),
          recommendation: feedbackForm.recommendation,
          comments: feedbackForm.comments.trim() || undefined
        })
      });
      setFeedbackTarget(null);
      setFeedbackForm({ rating: 4, recommendation: "YES", comments: "" });
      await load();
    } catch (err) {
      setError(err.message || "Unable to submit interview feedback.");
    } finally {
      setSaving(false);
    }
  }

  async function handleIssueOffer(e) {
    e.preventDefault();
    if (!offerTarget) return;
    setSaving(true);
    setError("");
    try {
      await apiFetch(`/hr/recruitment/applications/${offerTarget.id}/offers`, {
        method: "POST",
        body: JSON.stringify({
          offeredSalary: Number(offerForm.offeredSalary),
          joiningDate: offerForm.joiningDate
        })
      });
      setOfferTarget(null);
      setOfferForm({ offeredSalary: "", joiningDate: "" });
      await load();
    } catch (err) {
      setError(err.message || "Unable to issue offer.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConvertEmployee(applicationId) {
    setError("");
    try {
      await apiFetch(`/hr/recruitment/applications/${applicationId}/convert-to-employee`, {
        method: "POST",
        body: JSON.stringify({})
      });
      await load();
    } catch (err) {
      setError(err.message || "Unable to convert candidate to employee.");
    }
  }

  return (
    <HRAppShell
      title={job ? job.title : "Job Details"}
      subtitle={
        job
          ? `Job Code: ${job.jobCode} | Department: ${formatDepartmentLabel(job.department?.name)}`
          : "Loading job details..."
      }
    >
      <div className="rec-detail-wrap" ref={menuRef}>
        <ErrorBanner message={error} onRetry={load} />

        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : (
          job && (
            <>
              {/* Header Bar */}
              <div className="rec-detail-top">
                <div className="rec-detail-title-group">
                  <Link href="/hr/recruitment" className="rec-back-circle" aria-label="Back to Recruitment">
                    <ArrowLeft size={17} />
                  </Link>
                  <div>
                    <div className="rec-detail-title-row">
                      <h1>{job.title}</h1>
                      <span className={`rec-status-pill ${statusToneClass(job.status)}`}>
                        {statusLabel(job.status)}
                      </span>
                    </div>
                    <p className="rec-detail-sub">
                      Job Code: {job.jobCode} &nbsp;|&nbsp; Department: {formatDepartmentLabel(job.department?.name)}
                    </p>
                  </div>
                </div>

                <div className="rec-detail-actions">
                  <button type="button" className="rec-outline-btn" onClick={openEditJob}>
                    <Pencil size={15} />
                    <span>Edit Job</span>
                  </button>

                  {job.status === "OPEN" ? (
                    <button
                      type="button"
                      className="rec-outline-btn"
                      onClick={() =>
                        setConfirmAction({
                          status: "PAUSED",
                          title: "Put Job On Hold",
                          message: `Put "${job.title}" (${job.jobCode}) on hold? New applications will be paused.`
                        })
                      }
                    >
                      <PauseCircle size={15} />
                      <span>Put On Hold</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="rec-outline-btn"
                      onClick={() =>
                        setConfirmAction({
                          status: "OPEN",
                          title: "Reopen Job Opening",
                          message: `Reopen "${job.title}" (${job.jobCode}) so candidates can apply again?`
                        })
                      }
                    >
                      <PlayCircle size={15} />
                      <span>Reopen</span>
                    </button>
                  )}

                  {job.status !== "CLOSED" && (
                    <button
                      type="button"
                      className="rec-danger-btn"
                      onClick={() =>
                        setConfirmAction({
                          status: "CLOSED",
                          title: "Close Job Opening",
                          message: `Close "${job.title}" (${job.jobCode})? You can reopen it later if needed.`
                        })
                      }
                    >
                      <XCircle size={15} />
                      <span>Close Job</span>
                    </button>
                  )}
                </div>
              </div>

              {/* KPI Strip (Desktop 5 cards, Mobile 3 cards) */}
              <div className="rec-kpi-grid rec-desktop-only">
                <div className="rec-kpi-card">
                  <span className="rec-kpi-icon"><Briefcase size={18} /></span>
                  <div className="rec-kpi-copy">
                    <span>Openings</span>
                    <strong>{job.openingsCount}</strong>
                  </div>
                </div>
                <div className="rec-kpi-card">
                  <span className="rec-kpi-icon"><Users size={18} /></span>
                  <div className="rec-kpi-copy">
                    <span>Total Applicants</span>
                    <strong>{job.counts?.totalApplicants ?? 0}</strong>
                  </div>
                </div>
                <div className="rec-kpi-card">
                  <span className="rec-kpi-icon"><FileText size={18} /></span>
                  <div className="rec-kpi-copy">
                    <span>Shortlisted</span>
                    <strong>{job.counts?.shortlisted ?? 0}</strong>
                  </div>
                </div>
                <div className="rec-kpi-card">
                  <span className="rec-kpi-icon"><ClipboardCheck size={18} /></span>
                  <div className="rec-kpi-copy">
                    <span>Interviewed</span>
                    <strong>{job.counts?.interviewed ?? 0}</strong>
                  </div>
                </div>
                <div className="rec-kpi-card">
                  <span className="rec-kpi-icon"><Send size={18} /></span>
                  <div className="rec-kpi-copy">
                    <span>Offer Sent</span>
                    <strong>{job.counts?.offersSent ?? 0}</strong>
                  </div>
                </div>
              </div>

              <div className="rec-kpi-grid rec-mobile-only" style={{ display: "grid" }}>
                <div className="rec-kpi-card">
                  <div className="rec-kpi-copy">
                    <strong>{job.openingsCount}</strong>
                    <span>Opening</span>
                  </div>
                </div>
                <div className="rec-kpi-card">
                  <div className="rec-kpi-copy">
                    <strong>{job.counts?.totalApplicants ?? 0}</strong>
                    <span>Applicants</span>
                  </div>
                </div>
                <div className="rec-kpi-card">
                  <div className="rec-kpi-copy">
                    <strong>{formatJobDate(job.createdAt)}</strong>
                    <span>Posted On</span>
                  </div>
                </div>
              </div>

              {/* Tabs */}
              <div className="rec-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "candidates"}
                  className={`rec-tab ${activeTab === "candidates" ? "is-active" : ""}`}
                  onClick={() => setActiveTab("candidates")}
                >
                  <Users size={15} />
                  <span>Candidates ({applications.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "details"}
                  className={`rec-tab ${activeTab === "details" ? "is-active" : ""}`}
                  onClick={() => setActiveTab("details")}
                >
                  <FileText size={15} />
                  <span>Job Details</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "interviews"}
                  className={`rec-tab ${activeTab === "interviews" ? "is-active" : ""}`}
                  onClick={() => setActiveTab("interviews")}
                >
                  <CalendarDays size={15} />
                  <span>Interviews ({allInterviews.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "offers"}
                  className={`rec-tab ${activeTab === "offers" ? "is-active" : ""}`}
                  onClick={() => setActiveTab("offers")}
                >
                  <FolderOpen size={15} />
                  <span>Offers ({allOffers.length})</span>
                </button>
              </div>

              {/* TAB 1: CANDIDATES */}
              {activeTab === "candidates" && (
                <section className="rec-card">
                  <div className="rec-toolbar">
                    <label className="rec-search">
                      <Search size={17} />
                      <input
                        value={candSearch}
                        onChange={(e) => setCandSearch(e.target.value)}
                        placeholder="Search candidate by name, email or phone..."
                      />
                    </label>

                    <div className="rec-filters-right">
                      <div className="rec-select-wrap">
                        <select
                          value={candStageFilter}
                          onChange={(e) => setCandStageFilter(e.target.value)}
                          aria-label="Filter candidate status"
                        >
                          <option value="">Status: All</option>
                          <option value="APPLIED">Applied</option>
                          <option value="SHORTLISTED">Shortlisted</option>
                          <option value="INTERVIEW">In Review</option>
                          <option value="OFFERED">Offered</option>
                          <option value="HIRED">Hired</option>
                          <option value="REJECTED">Rejected</option>
                        </select>
                        <ChevronDown size={15} className="rec-select-chevron" />
                      </div>

                      {job.status === "OPEN" && (
                        <button
                          type="button"
                          className="rec-primary-btn"
                          onClick={() => setShowAddCandModal(true)}
                        >
                          <Plus size={15} />
                          <span>Add Candidate</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {filteredApplications.length === 0 ? (
                    <div className="dept-empty">No applicants for this job opening yet.</div>
                  ) : (
                    <>
                      <div className="rec-table-wrap rec-desktop-only">
                        <table className="rec-table">
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Candidate</th>
                              <th>Applied On</th>
                              <th>Phone</th>
                              <th>Email</th>
                              <th>Status</th>
                              <th className="is-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredApplications.map((app, idx) => (
                              <tr key={app.id}>
                                <td>{idx + 1}</td>
                                <td>
                                  <button
                                    type="button"
                                    className="rec-cand-cell"
                                    style={{ border: 0, background: "transparent", cursor: "pointer", padding: 0 }}
                                    onClick={() => setSelectedCandidateApp(app)}
                                  >
                                    <span className="dt-avatar dt-avatar-sm">{initials(app.candidate?.fullName)}</span>
                                    <span>{app.candidate?.fullName}</span>
                                  </button>
                                </td>
                                <td>{formatJobDate(app.appliedAt)}</td>
                                <td>{app.candidate?.phone || "—"}</td>
                                <td>{app.candidate?.email || "—"}</td>
                                <td>
                                  <span className={`rec-status-pill ${statusToneClass(app.stage)}`}>
                                    {statusLabel(app.stage)}
                                  </span>
                                </td>
                                <td className="is-right">
                                  <div className="rec-cand-actions">
                                    <button
                                      type="button"
                                      className="rec-outline-btn"
                                      style={{ minHeight: "32px", padding: "0 10px" }}
                                      onClick={() => setSelectedCandidateApp(app)}
                                    >
                                      <Eye size={14} /> View
                                    </button>
                                    <button
                                      type="button"
                                      className="dept-dots-btn"
                                      aria-label={`Actions for ${app.candidate?.fullName}`}
                                      onClick={() => setOpenMenuId((cur) => (cur === app.id ? null : app.id))}
                                    >
                                      <MoreVertical size={17} />
                                    </button>
                                    {openMenuId === app.id && (
                                      <div className="dept-row-menu" role="menu">
                                        {["APPLIED", "REJECTED"].includes(app.stage) && (
                                          <button type="button" onClick={() => updateStage(app.id, "SHORTLISTED")}>
                                            Shortlist
                                          </button>
                                        )}
                                        {["APPLIED", "SHORTLISTED"].includes(app.stage) && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenMenuId(null);
                                              setInterviewTarget(app);
                                            }}
                                          >
                                            Schedule Interview
                                          </button>
                                        )}
                                        {["SHORTLISTED", "INTERVIEW", "SELECTED"].includes(app.stage) && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenMenuId(null);
                                              setOfferTarget(app);
                                            }}
                                          >
                                            Create Offer
                                          </button>
                                        )}
                                        {app.stage === "OFFERED" && !app.convertedEmployeeId && (
                                          <button type="button" onClick={() => handleConvertEmployee(app.id)}>
                                            Convert to Employee
                                          </button>
                                        )}
                                        {!["HIRED", "REJECTED"].includes(app.stage) && (
                                          <button type="button" onClick={() => updateStage(app.id, "REJECTED")}>
                                            Reject
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="rec-mobile-jobs rec-mobile-only">
                        {filteredApplications.map((app) => (
                          <div className="rec-mobile-job-card" key={app.id}>
                            <span className="dt-avatar">{initials(app.candidate?.fullName)}</span>
                            <div className="rec-mobile-job-copy">
                              <div className="rec-mobile-job-head">
                                <strong>{app.candidate?.fullName}</strong>
                                <span className={`rec-status-pill ${statusToneClass(app.stage)}`}>
                                  {statusLabel(app.stage)}
                                </span>
                              </div>
                              <span className="rec-mobile-job-sub">{app.candidate?.email}</span>
                              <span className="rec-mobile-job-sub">{app.candidate?.phone || "No phone"}</span>
                            </div>
                            <button
                              type="button"
                              className="rec-view-btn"
                              onClick={() => setSelectedCandidateApp(app)}
                            >
                              View
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </section>
              )}

              {/* TAB 2: JOB DETAILS / OVERVIEW */}
              {activeTab === "details" && (
                <section className="rec-overview-card">
                  <div className="rec-overview-block">
                    <h3>Job Description</h3>
                    <p>{parsedMeta.description || "No job description provided."}</p>
                  </div>

                  <div className="rec-overview-block">
                    <h3>Requirements</h3>
                    {parsedMeta.requirements.length > 0 ? (
                      <ul className="rec-req-list">
                        {parsedMeta.requirements.map((req, i) => (
                          <li key={i}>{req}</li>
                        ))}
                      </ul>
                    ) : (
                      <p>No specific requirements listed.</p>
                    )}
                  </div>

                  <div className="rec-overview-footer">
                    <div className="rec-overview-meta">
                      <span className="rec-kpi-icon"><CalendarDays size={17} /></span>
                      <div>
                        <span>Closing Date</span>
                        <strong>{parsedMeta.closingDate ? formatJobDate(parsedMeta.closingDate) : "Not set"}</strong>
                      </div>
                    </div>
                    <div className="rec-overview-meta">
                      <span className="rec-kpi-icon"><Target size={17} /></span>
                      <div>
                        <span>Status</span>
                        <span className={`rec-status-pill ${statusToneClass(job.status)}`}>
                          {statusLabel(job.status)}
                        </span>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* TAB 3: INTERVIEWS */}
              {activeTab === "interviews" && (
                <section className="rec-card">
                  <div className="rec-toolbar">
                    <h2 style={{ margin: 0, fontSize: "16px" }}>Scheduled Interviews ({allInterviews.length})</h2>
                  </div>
                  {allInterviews.length === 0 ? (
                    <div className="dept-empty">No interviews scheduled yet. Schedule one from the Candidates tab.</div>
                  ) : (
                    <div className="rec-sub-list">
                      {allInterviews.map((iv) => (
                        <div className="rec-sub-item" key={iv.id}>
                          <div className="rec-sub-item-copy">
                            <strong>{iv.application?.candidate?.fullName || "Candidate"}</strong>
                            <span>
                              {formatJobDate(iv.scheduledAt)} &bull; {iv.mode} &bull; {iv.location || "Plant 1"}
                            </span>
                            {iv.feedbacks?.length > 0 && (
                              <span>
                                Feedback: Rating {iv.feedbacks[0].rating}/5 ({iv.feedbacks[0].recommendation}) — {iv.feedbacks[0].comments || "No remarks"}
                              </span>
                            )}
                          </div>
                          <div className="rec-cand-actions">
                            <span className={`rec-status-pill ${statusToneClass(iv.status === "COMPLETED" ? "SHORTLISTED" : "INTERVIEW")}`}>
                              {iv.status}
                            </span>
                            <button
                              type="button"
                              className="rec-view-btn"
                              onClick={() => setFeedbackTarget(iv)}
                            >
                              Add Feedback
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* TAB 4: OFFERS */}
              {activeTab === "offers" && (
                <section className="rec-card">
                  <div className="rec-toolbar">
                    <h2 style={{ margin: 0, fontSize: "16px" }}>Job Offers ({allOffers.length})</h2>
                  </div>
                  {allOffers.length === 0 ? (
                    <div className="dept-empty">No offers issued yet. Issue an offer from a shortlisted or interviewed candidate.</div>
                  ) : (
                    <div className="rec-sub-list">
                      {allOffers.map((off) => (
                        <div className="rec-sub-item" key={off.id}>
                          <div className="rec-sub-item-copy">
                            <strong>{off.application?.candidate?.fullName || "Candidate"}</strong>
                            <span>
                              Offered Salary: ₹{Number(off.offeredSalary || 0).toLocaleString("en-IN")} &bull; Joining: {formatJobDate(off.joiningDate)}
                            </span>
                          </div>
                          <div className="rec-cand-actions">
                            <span className={`rec-status-pill ${statusToneClass("OFFERED")}`}>{off.status}</span>
                            {!off.application?.convertedEmployeeId && (
                              <button
                                type="button"
                                className="rec-primary-btn"
                                style={{ minHeight: "34px", padding: "0 12px", fontSize: "12.5px" }}
                                onClick={() => handleConvertEmployee(off.applicationId)}
                              >
                                <UserPlus size={14} /> Convert to Employee
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )
        )}
      </div>

      {/* Confirmation Modal */}
      {confirmAction && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label={confirmAction.title}>
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>{confirmAction.title}</h3>
              <button type="button" className="leave-popover-close" onClick={() => setConfirmAction(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: "14px", color: "#3f554f" }}>{confirmAction.message}</p>
            <div className="leave-popover-footer">
              <button type="button" className="leave-popover-clear" onClick={() => setConfirmAction(null)}>
                Cancel
              </button>
              <button type="button" className="leave-popover-apply" disabled={saving} onClick={executeStatusChange}>
                {saving ? "Updating..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Job Modal */}
      {showEditModal && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit Job Opening">
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>Edit Job Opening</h3>
              <button type="button" className="leave-popover-close" onClick={() => setShowEditModal(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveJobEdit} className="dt-modal-form">
              <div className="dt-modal-grid">
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Job Code *</span>
                  <input type="text" required value={editForm.jobCode} onChange={(e) => setEditForm({ ...editForm, jobCode: e.target.value })} />
                </label>
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Job Title *</span>
                  <input type="text" required value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} />
                </label>
              </div>
              <div className="dt-modal-grid">
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Department *</span>
                  <select className="hr-select" required value={editForm.departmentId} onChange={(e) => setEditForm({ ...editForm, departmentId: e.target.value })}>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{formatDepartmentLabel(d.name)}</option>
                    ))}
                  </select>
                </label>
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Openings *</span>
                  <input type="number" min="1" required value={editForm.openingsCount} onChange={(e) => setEditForm({ ...editForm, openingsCount: e.target.value })} />
                </label>
              </div>
              <label className="leave-popover-field">
                <span className="leave-popover-label">Closing Date</span>
                <input type="date" value={editForm.closingDate} onChange={(e) => setEditForm({ ...editForm, closingDate: e.target.value })} />
              </label>
              <label className="leave-popover-field">
                <span className="leave-popover-label">Description</span>
                <textarea rows={3} value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
              </label>
              <label className="leave-popover-field">
                <span className="leave-popover-label">Requirements (one per line)</span>
                <textarea rows={3} value={editForm.requirements} onChange={(e) => setEditForm({ ...editForm, requirements: e.target.value })} />
              </label>
              <div className="leave-popover-footer">
                <button type="button" className="leave-popover-clear" onClick={() => setShowEditModal(false)}>Cancel</button>
                <button type="submit" className="leave-popover-apply" disabled={saving}>{saving ? "Saving..." : "Save Changes"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Candidate Modal */}
      {showAddCandModal && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label="Add Candidate">
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>Add Candidate</h3>
              <button type="button" className="leave-popover-close" onClick={() => setShowAddCandModal(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddCandidate} className="dt-modal-form">
              <label className="leave-popover-field">
                <span className="leave-popover-label">Full Name *</span>
                <input type="text" required value={candForm.fullName} onChange={(e) => setCandForm({ ...candForm, fullName: e.target.value })} />
              </label>
              <div className="dt-modal-grid">
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Email *</span>
                  <input type="email" required value={candForm.email} onChange={(e) => setCandForm({ ...candForm, email: e.target.value })} />
                </label>
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Phone</span>
                  <input type="text" value={candForm.phone} onChange={(e) => setCandForm({ ...candForm, phone: e.target.value })} />
                </label>
              </div>
              <div className="dt-modal-grid">
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Experience (Years)</span>
                  <input type="number" min="0" step="0.5" value={candForm.experienceYrs} onChange={(e) => setCandForm({ ...candForm, experienceYrs: e.target.value })} />
                </label>
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Skills</span>
                  <input type="text" placeholder="Sampling, Fabric QA" value={candForm.skills} onChange={(e) => setCandForm({ ...candForm, skills: e.target.value })} />
                </label>
              </div>
              <div className="leave-popover-footer">
                <button type="button" className="leave-popover-clear" onClick={() => setShowAddCandModal(false)}>Cancel</button>
                <button type="submit" className="leave-popover-apply" disabled={saving}>{saving ? "Adding..." : "Add Candidate"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Candidate Profile Drawer/Modal */}
      {selectedCandidateApp && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label="Candidate Profile">
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>{selectedCandidateApp.candidate?.fullName}</h3>
              <button type="button" className="leave-popover-close" onClick={() => setSelectedCandidateApp(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="dt-detail-meta">
              <div><span>Email</span><strong>{selectedCandidateApp.candidate?.email}</strong></div>
              <div><span>Phone</span><strong>{selectedCandidateApp.candidate?.phone || "—"}</strong></div>
              <div><span>Applied On</span><strong>{formatJobDate(selectedCandidateApp.appliedAt)}</strong></div>
              <div><span>Stage</span><span className={`rec-status-pill ${statusToneClass(selectedCandidateApp.stage)}`}>{statusLabel(selectedCandidateApp.stage)}</span></div>
              <div><span>Skills</span><strong>{selectedCandidateApp.candidate?.skills || "—"}</strong></div>
              <div><span>Experience</span><strong>{selectedCandidateApp.candidate?.experienceYrs != null ? `${selectedCandidateApp.candidate.experienceYrs} yrs` : "—"}</strong></div>
            </div>
            <div className="rec-detail-actions">
              {["APPLIED", "REJECTED"].includes(selectedCandidateApp.stage) && (
                <button type="button" className="rec-primary-btn" onClick={() => updateStage(selectedCandidateApp.id, "SHORTLISTED")}>
                  <CheckCircle2 size={15} /> Shortlist
                </button>
              )}
              {["APPLIED", "SHORTLISTED"].includes(selectedCandidateApp.stage) && (
                <button
                  type="button"
                  className="rec-outline-btn"
                  onClick={() => {
                    const target = selectedCandidateApp;
                    setSelectedCandidateApp(null);
                    setInterviewTarget(target);
                  }}
                >
                  <CalendarDays size={15} /> Schedule Interview
                </button>
              )}
              {["SHORTLISTED", "INTERVIEW", "SELECTED"].includes(selectedCandidateApp.stage) && (
                <button
                  type="button"
                  className="rec-outline-btn"
                  onClick={() => {
                    const target = selectedCandidateApp;
                    setSelectedCandidateApp(null);
                    setOfferTarget(target);
                  }}
                >
                  <Send size={15} /> Create Offer
                </button>
              )}
              {!["HIRED", "REJECTED"].includes(selectedCandidateApp.stage) && (
                <button type="button" className="rec-danger-btn" onClick={() => updateStage(selectedCandidateApp.id, "REJECTED")}>
                  <XCircle size={15} /> Reject
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Schedule Interview Modal */}
      {interviewTarget && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label="Schedule Interview">
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>Schedule Interview — {interviewTarget.candidate?.fullName}</h3>
              <button type="button" className="leave-popover-close" onClick={() => setInterviewTarget(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleScheduleInterview} className="dt-modal-form">
              <div className="dt-modal-grid">
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Date &amp; Time *</span>
                  <input type="datetime-local" required value={interviewForm.scheduledAt} onChange={(e) => setInterviewForm({ ...interviewForm, scheduledAt: e.target.value })} />
                </label>
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Mode *</span>
                  <select className="hr-select" value={interviewForm.mode} onChange={(e) => setInterviewForm({ ...interviewForm, mode: e.target.value })}>
                    <option value="IN_PERSON">In Person</option>
                    <option value="VIDEO">Video</option>
                    <option value="PHONE">Phone</option>
                  </select>
                </label>
              </div>
              <label className="leave-popover-field">
                <span className="leave-popover-label">Location / Link</span>
                <input type="text" value={interviewForm.location} onChange={(e) => setInterviewForm({ ...interviewForm, location: e.target.value })} />
              </label>
              <div className="leave-popover-footer">
                <button type="button" className="leave-popover-clear" onClick={() => setInterviewTarget(null)}>Cancel</button>
                <button type="submit" className="leave-popover-apply" disabled={saving}>{saving ? "Scheduling..." : "Schedule"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Interview Feedback Modal */}
      {feedbackTarget && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label="Interview Feedback">
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>Interview Feedback</h3>
              <button type="button" className="leave-popover-close" onClick={() => setFeedbackTarget(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveFeedback} className="dt-modal-form">
              <div className="dt-modal-grid">
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Rating (1–5) *</span>
                  <input type="number" min="1" max="5" required value={feedbackForm.rating} onChange={(e) => setFeedbackForm({ ...feedbackForm, rating: e.target.value })} />
                </label>
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Recommendation *</span>
                  <select className="hr-select" value={feedbackForm.recommendation} onChange={(e) => setFeedbackForm({ ...feedbackForm, recommendation: e.target.value })}>
                    <option value="STRONG_YES">Strong Yes</option>
                    <option value="YES">Yes</option>
                    <option value="HOLD">Hold</option>
                    <option value="NO">No</option>
                  </select>
                </label>
              </div>
              <label className="leave-popover-field">
                <span className="leave-popover-label">Comments</span>
                <textarea rows={3} value={feedbackForm.comments} onChange={(e) => setFeedbackForm({ ...feedbackForm, comments: e.target.value })} />
              </label>
              <div className="leave-popover-footer">
                <button type="button" className="leave-popover-clear" onClick={() => setFeedbackTarget(null)}>Cancel</button>
                <button type="submit" className="leave-popover-apply" disabled={saving}>{saving ? "Saving..." : "Submit Feedback"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Offer Modal */}
      {offerTarget && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label="Create Offer">
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>Create Offer — {offerTarget.candidate?.fullName}</h3>
              <button type="button" className="leave-popover-close" onClick={() => setOfferTarget(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleIssueOffer} className="dt-modal-form">
              <div className="dt-modal-grid">
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Offered Salary (Monthly ₹) *</span>
                  <input type="number" min="1" required value={offerForm.offeredSalary} onChange={(e) => setOfferForm({ ...offerForm, offeredSalary: e.target.value })} />
                </label>
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Joining Date *</span>
                  <input type="date" required value={offerForm.joiningDate} onChange={(e) => setOfferForm({ ...offerForm, joiningDate: e.target.value })} />
                </label>
              </div>
              <div className="leave-popover-footer">
                <button type="button" className="leave-popover-clear" onClick={() => setOfferTarget(null)}>Cancel</button>
                <button type="submit" className="leave-popover-apply" disabled={saving}>{saving ? "Sending..." : "Send Offer"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </HRAppShell>
  );
}
