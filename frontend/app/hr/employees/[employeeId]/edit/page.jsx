"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, UserRound, BriefcaseBusiness, WalletCards, FileCheck2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner, LoadingSkeleton } from "@/components/hr/HrPrimitives";
import EmployeeDocumentsManager from "@/components/hr/EmployeeDocumentsManager";

const TABS = [
  { id: "personal", label: "Personal & Contact", Icon: UserRound },
  { id: "job", label: "Job & Department", Icon: BriefcaseBusiness },
  { id: "salary", label: "Salary Details", Icon: WalletCards },
  { id: "documents", label: "Documents & Verification", Icon: FileCheck2 }
];

export default function EditEmployeePage() {
  const { employeeId } = useParams();
  const router = useRouter();
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("personal");
  const [form, setForm] = useState({
    fullName: "", phone: "", designation: "", departmentId: "",
    status: "ACTIVE", workLocation: "", email: "", address: "",
    permanentAddress: "", joinDate: "", employmentType: "FULL_TIME",
    basicSalary: ""
  });

  useEffect(() => {
    Promise.all([apiFetch(`/hr/employees/${employeeId}`), apiFetch("/hr/departments")])
      .then(([emp, depts]) => {
        setDepartments(depts || []);
        setForm({
          fullName: emp.fullName || "",
          phone: emp.phone || "",
          designation: emp.designation || "",
          departmentId: emp.departmentId || "",
          status: emp.status || "ACTIVE",
          workLocation: emp.workLocation || "",
          email: emp.email || "",
          address: emp.address || "",
          permanentAddress: emp.permanentAddress || "",
          joinDate: emp.joinDate ? new Date(emp.joinDate).toISOString().slice(0, 10) : "",
          employmentType: emp.employmentType || "FULL_TIME",
          basicSalary: emp.currentSalary?.basicSalary ?? ""
        });
      })
      .catch((err) => setError(err.message || "Unable to load employee."))
      .finally(() => setLoading(false));
  }, [employeeId]);

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await apiFetch(`/hr/employees/${employeeId}`, {
        method: "PATCH",
        body: JSON.stringify({
          fullName: form.fullName,
          phone: form.phone,
          designation: form.designation,
          departmentId: form.departmentId,
          status: form.status,
          workLocation: form.workLocation,
          email: form.email,
          address: form.address,
          permanentAddress: form.permanentAddress,
          joinDate: form.joinDate || null,
          employmentType: form.employmentType
        })
      });
      router.push(`/hr/employees/${employeeId}`);
    } catch (err) {
      setError(err.message || "Failed to update employee.");
      setSaving(false);
    }
  }

  const field = (label, key, type = "text", placeholder = "") => (
    <div className="hr-form-control" key={key}>
      <label htmlFor={`edit-${key}`}>{label}</label>
      <input id={`edit-${key}`} type={type} className="hr-input" placeholder={placeholder}
        value={form[key]} onChange={(e) => update(key, e.target.value)} />
    </div>
  );

  return (
    <HRAppShell
      title="Edit Employee"
      subtitle="Update employee details, job information and documents."
      actions={<Link href={`/hr/employees/${employeeId}`} className="hr-btn-secondary"><ArrowLeft size={16} /> Back to Profile</Link>}
    >
      <ErrorBanner message={error} />
      {loading ? <LoadingSkeleton rows={5} /> : (
        <form className="emp-edit-form" onSubmit={handleSave}>
          <nav className="emp-form-tabs" aria-label="Employee sections">
            {TABS.map(({ id, label, Icon }) => (
              <button key={id} type="button" className={activeTab === id ? "is-active" : ""}
                onClick={() => setActiveTab(id)} aria-current={activeTab === id ? "step" : undefined}>
                <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              </button>
            ))}
          </nav>

          {activeTab === "personal" && <section className="hr-card emp-edit-section">
            <div className="hr-card-header"><h2>Personal & Contact</h2></div>
            <div className="hr-form-grid">
              {field("Full Name *", "fullName", "text", "Employee full name")}
              {field("Work Email", "email", "email", "name@meldima.com")}
              {field("Phone Number", "phone", "tel", "+91")}
              {field("Residential Address", "address", "text", "Current residential address")}
              {field("Permanent Address", "permanentAddress", "text", "Permanent address")}
            </div>
          </section>}

          {activeTab === "job" && <section className="hr-card emp-edit-section">
            <div className="hr-card-header"><h2>Job & Department</h2></div>
            <div className="hr-form-grid">
              <div className="hr-form-control"><label htmlFor="edit-departmentId">Department *</label>
                <select id="edit-departmentId" className="hr-select" value={form.departmentId} onChange={(e) => update("departmentId", e.target.value)}>
                  <option value="">Select Department</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              {field("Role / Title", "designation", "text", "Job title")}
              <div className="hr-form-control"><label htmlFor="edit-employmentType">Employment Type</label>
                <select id="edit-employmentType" className="hr-select" value={form.employmentType} onChange={(e) => update("employmentType", e.target.value)}>
                  <option value="FULL_TIME">Full Time</option><option value="PART_TIME">Part Time</option>
                  <option value="CONTRACT">Contract</option><option value="INTERN">Intern</option>
                </select>
              </div>
              {field("Joining Date", "joinDate", "date")}
              {field("Work Location", "workLocation", "text", "Work location")}
              <div className="hr-form-control"><label htmlFor="edit-status">Employment Status</label>
                <select id="edit-status" className="hr-select" value={form.status} onChange={(e) => update("status", e.target.value)}>
                  <option value="ACTIVE">Active</option><option value="ON_LEAVE">On Leave</option><option value="INACTIVE">Inactive</option>
                </select>
              </div>
            </div>
          </section>}

          {activeTab === "salary" && <section className="hr-card emp-edit-section">
            <div className="hr-card-header"><h2>Salary Details</h2></div>
            <div className="hr-form-grid">
              <div className="hr-form-control"><label htmlFor="edit-basicSalary">Basic Salary (INR)</label><input id="edit-basicSalary" type="number" className="hr-input" value={form.basicSalary} readOnly aria-readonly="true" /></div>
            </div>
            <p className="emp-edit-hint">Salary updates are handled through the Payroll module. This section is read-only here to preserve payroll history.</p>
          </section>}

          {activeTab === "documents" && <EmployeeDocumentsManager employeeId={employeeId} />}

          <div className="emp-form-footer">
            <button type="button" className="hr-btn-secondary" onClick={() => setActiveTab(TABS[Math.max(0, TABS.findIndex((tab) => tab.id === activeTab) - 1)].id)} disabled={activeTab === "personal"}>Previous</button>
            {activeTab !== "documents" ? (
              <button type="button" className="hr-btn-primary" onClick={() => setActiveTab(TABS[TABS.findIndex((tab) => tab.id === activeTab) + 1].id)}>Continue</button>
            ) : (
              <button type="submit" className="hr-btn-primary" disabled={saving}>{saving ? "Saving…" : "Update Employee"}</button>
            )}
          </div>
        </form>
      )}
    </HRAppShell>
  );
}
