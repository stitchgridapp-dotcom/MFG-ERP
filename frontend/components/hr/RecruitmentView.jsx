"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  ChevronDown,
  Eye,
  Plus,
  Search,
  UserRound,
  Users,
  X
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner, LoadingSkeleton } from "@/components/hr/HrPrimitives";
import {
  formatDepartmentLabel,
  formatJobDate,
  initials,
  serializeJobDescription,
  statusLabel,
  statusToneClass
} from "@/components/hr/recruitmentUtils";
import "@/components/hr/recruitment.css";

const EMPTY_JOB_FORM = {
  jobCode: "",
  title: "",
  departmentId: "",
  openingsCount: 1,
  description: "",
  requirements: "",
  closingDate: "",
  location: "Plant 1",
  employmentType: "FULL_TIME"
};

export default function RecruitmentView({ view = "jobs" }) {
  const [jobs, setJobs] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [showCreateModal, setShowCreateModal] = useState(view === "new-job");
  const [savingJob, setSavingJob] = useState(false);
  const [jobForm, setJobForm] = useState(EMPTY_JOB_FORM);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [j, d, c] = await Promise.all([
        apiFetch("/hr/recruitment/jobs"),
        apiFetch("/hr/departments"),
        view === "candidates" || view === "interviews" || view === "offers" || view === "feedback"
          ? apiFetch("/hr/recruitment/candidates")
          : Promise.resolve([])
      ]);
      setJobs(Array.isArray(j) ? j : []);
      setDepartments(Array.isArray(d) ? d : []);
      setCandidates(Array.isArray(c) ? c : []);
    } catch (err) {
      setError(err.message || "Unable to load recruitment data.");
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (departmentFilter && job.departmentId !== departmentFilter) return false;
      if (statusFilter && job.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(job.jobCode || "").toLowerCase().includes(q) ||
        String(job.title || "").toLowerCase().includes(q) ||
        String(job.department?.name || "").toLowerCase().includes(q)
      );
    });
  }, [jobs, search, departmentFilter, statusFilter]);

  const filteredCandidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return candidates.filter((app) => {
      if (statusFilter && app.stage !== statusFilter) return false;
      if (!q) return true;
      return (
        String(app.candidate?.fullName || "").toLowerCase().includes(q) ||
        String(app.candidate?.email || "").toLowerCase().includes(q) ||
        String(app.candidate?.phone || "").toLowerCase().includes(q) ||
        String(app.jobOpening?.title || "").toLowerCase().includes(q)
      );
    });
  }, [candidates, search, statusFilter]);

  async function handleCreateJob(e) {
    e.preventDefault();
    setSavingJob(true);
    setError("");
    try {
      const description = serializeJobDescription({
        description: jobForm.description,
        requirements: jobForm.requirements,
        closingDate: jobForm.closingDate
      });
      await apiFetch("/hr/recruitment/jobs", {
        method: "POST",
        body: JSON.stringify({
          jobCode: jobForm.jobCode.trim().toUpperCase(),
          title: jobForm.title.trim(),
          departmentId: jobForm.departmentId,
          openingsCount: Number(jobForm.openingsCount) || 1,
          location: jobForm.location.trim() || undefined,
          employmentType: jobForm.employmentType,
          description: description || undefined
        })
      });
      setJobForm(EMPTY_JOB_FORM);
      setShowCreateModal(false);
      await load();
    } catch (err) {
      setError(err.message || "Failed to create job opening.");
    } finally {
      setSavingJob(false);
    }
  }

  const createBtn = (
    <button
      type="button"
      className="rec-primary-btn"
      onClick={() => setShowCreateModal(true)}
    >
      <Plus size={16} />
      <span>Create Job Opening</span>
    </button>
  );

  const isSubView = view === "candidates" || view === "interviews" || view === "offers" || view === "feedback";

  return (
    <HRAppShell
      title="Recruitment & Hiring"
      subtitle="Manage job openings, candidates, interviews and hiring process."
      actions={!isSubView ? <div className="rec-desktop-only">{createBtn}</div> : null}
    >
      <div className="rec-workspace">
        {!isSubView && <div className="rec-mobile-only">{createBtn}</div>}

        <ErrorBanner message={error} onRetry={load} />

        {/* Sub-views for direct /candidates, /interviews, /offers routes */}
        {isSubView ? (
          <section className="rec-card">
            <div className="rec-toolbar">
              <label className="rec-search">
                <Search size={17} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search candidate by name, email or job..."
                />
              </label>
              <Link href="/hr/recruitment" className="rec-outline-btn">
                Back to Job Openings
              </Link>
            </div>

            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : filteredCandidates.length === 0 ? (
              <div className="dept-empty">No candidate records found.</div>
            ) : (
              <div className="rec-table-wrap">
                <table className="rec-table">
                  <thead>
                    <tr>
                      <th>Candidate</th>
                      <th>Job Opening</th>
                      <th>Phone</th>
                      <th>Email</th>
                      <th>Stage</th>
                      <th className="is-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCandidates.map((app) => (
                      <tr key={app.id}>
                        <td>
                          <Link href={`/hr/recruitment/jobs/${app.jobOpeningId}`} className="rec-cand-cell">
                            <span className="dt-avatar dt-avatar-sm">{initials(app.candidate?.fullName)}</span>
                            <span>{app.candidate?.fullName}</span>
                          </Link>
                        </td>
                        <td>{app.jobOpening?.title || "—"}</td>
                        <td>{app.candidate?.phone || "—"}</td>
                        <td>{app.candidate?.email || "—"}</td>
                        <td>
                          <span className={`rec-status-pill ${statusToneClass(app.stage)}`}>
                            {statusLabel(app.stage)}
                          </span>
                        </td>
                        <td className="is-right">
                          <Link href={`/hr/recruitment/jobs/${app.jobOpeningId}`} className="rec-view-btn">
                            <Eye size={14} /> View
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          /* Job Openings Main View (Desktop Table + Mobile Cards) */
          <section className="rec-card">
            <div className="rec-toolbar">
              <label className="rec-search">
                <Search size={17} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search job openings..."
                />
              </label>

              <div className="rec-filters-right">
                <div className="rec-select-wrap">
                  <select
                    value={departmentFilter}
                    onChange={(e) => setDepartmentFilter(e.target.value)}
                    aria-label="Filter by department"
                  >
                    <option value="">Department: All</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {formatDepartmentLabel(d.name)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={15} className="rec-select-chevron" />
                </div>

                <div className="rec-select-wrap">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Filter by status"
                  >
                    <option value="">Status: All</option>
                    <option value="OPEN">Open</option>
                    <option value="PAUSED">On Hold</option>
                    <option value="CLOSED">Closed</option>
                  </select>
                  <ChevronDown size={15} className="rec-select-chevron" />
                </div>
              </div>
            </div>

            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : filteredJobs.length === 0 ? (
              <div className="dept-empty">No job openings found.</div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="rec-table-wrap rec-desktop-only">
                  <table className="rec-table">
                    <thead>
                      <tr>
                        <th>Job Code</th>
                        <th>Job Title</th>
                        <th>Department</th>
                        <th className="is-center">Openings</th>
                        <th className="is-center">Applications</th>
                        <th>Status</th>
                        <th>Posted On</th>
                        <th className="is-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredJobs.map((job) => (
                        <tr key={job.id}>
                          <td className="rec-code">{job.jobCode}</td>
                          <td className="dept-bold-cell">{job.title}</td>
                          <td>{formatDepartmentLabel(job.department?.name)}</td>
                          <td className="is-center">{job.openingsCount}</td>
                          <td className="is-center">{job._count?.applications ?? 0}</td>
                          <td>
                            <span className={`rec-status-pill ${statusToneClass(job.status)}`}>
                              {statusLabel(job.status)}
                            </span>
                          </td>
                          <td>{formatJobDate(job.createdAt)}</td>
                          <td className="is-right">
                            <Link href={`/hr/recruitment/jobs/${job.id}`} className="rec-view-btn">
                              View
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="rec-mobile-jobs rec-mobile-only">
                  {filteredJobs.map((job) => (
                    <div className="rec-mobile-job-card" key={job.id}>
                      <span className="rec-job-icon-box">
                        <Briefcase size={20} />
                      </span>
                      <div className="rec-mobile-job-copy">
                        <div className="rec-mobile-job-head">
                          <strong>{job.title}</strong>
                          <span className={`rec-status-pill ${statusToneClass(job.status)}`}>
                            {statusLabel(job.status)}
                          </span>
                        </div>
                        <span className="rec-mobile-job-sub">
                          {job.jobCode} | {formatDepartmentLabel(job.department?.name)}
                        </span>
                        <div className="rec-mobile-job-counts">
                          <span>
                            <UserRound size={12} />
                            {job.openingsCount} {job.openingsCount === 1 ? "Opening" : "Openings"}
                          </span>
                          <span>|</span>
                          <span>
                            <Users size={12} />
                            {job._count?.applications ?? 0} Applications
                          </span>
                        </div>
                      </div>
                      <Link href={`/hr/recruitment/jobs/${job.id}`} className="rec-view-btn">
                        View
                      </Link>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        )}
      </div>

      {/* Create Job Opening Modal */}
      {showCreateModal && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label="Create Job Opening">
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>Create Job Opening</h3>
              <button
                type="button"
                className="leave-popover-close"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateJob} className="dt-modal-form">
              <div className="dt-modal-grid">
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Job Code *</span>
                  <input
                    type="text"
                    required
                    placeholder="JOB-SAMP-01"
                    value={jobForm.jobCode}
                    onChange={(e) => setJobForm({ ...jobForm, jobCode: e.target.value })}
                  />
                </label>
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Job Title *</span>
                  <input
                    type="text"
                    required
                    placeholder="Sampling Executive"
                    value={jobForm.title}
                    onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                  />
                </label>
              </div>
              <div className="dt-modal-grid">
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Department *</span>
                  <select
                    className="hr-select"
                    required
                    value={jobForm.departmentId}
                    onChange={(e) => setJobForm({ ...jobForm, departmentId: e.target.value })}
                  >
                    <option value="">Select Department</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {formatDepartmentLabel(d.name)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Openings *</span>
                  <input
                    type="number"
                    min="1"
                    max="200"
                    required
                    value={jobForm.openingsCount}
                    onChange={(e) => setJobForm({ ...jobForm, openingsCount: e.target.value })}
                  />
                </label>
              </div>
              <div className="dt-modal-grid">
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Closing Date</span>
                  <input
                    type="date"
                    value={jobForm.closingDate}
                    onChange={(e) => setJobForm({ ...jobForm, closingDate: e.target.value })}
                  />
                </label>
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Location</span>
                  <input
                    type="text"
                    placeholder="Plant 1"
                    value={jobForm.location}
                    onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })}
                  />
                </label>
              </div>
              <label className="leave-popover-field">
                <span className="leave-popover-label">Description</span>
                <textarea
                  rows={3}
                  placeholder="Role responsibilities and overview..."
                  value={jobForm.description}
                  onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                />
              </label>
              <label className="leave-popover-field">
                <span className="leave-popover-label">Requirements (one per line)</span>
                <textarea
                  rows={3}
                  placeholder={"1-3 years of experience in garment sampling.\nGood knowledge of fabrics and production flow."}
                  value={jobForm.requirements}
                  onChange={(e) => setJobForm({ ...jobForm, requirements: e.target.value })}
                />
              </label>
              <div className="leave-popover-footer">
                <button
                  type="button"
                  className="leave-popover-clear"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="leave-popover-apply" disabled={savingJob}>
                  {savingJob ? "Creating..." : "Create Job Opening"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </HRAppShell>
  );
}
