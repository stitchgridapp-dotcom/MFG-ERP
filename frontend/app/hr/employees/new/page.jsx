"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UploadCloud, FileText, CheckCircle2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner } from "@/components/hr/HrPrimitives";

function DateOfBirthPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const initial = value ? new Date(`${value}T12:00:00`) : new Date();
    return new Date(initial.getFullYear(), initial.getMonth(), 1);
  });
  const [draft, setDraft] = useState(value || "");
  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const selected = draft ? new Date(`${draft}T12:00:00`) : null;
  const today = new Date();
  const formatDate = (date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  const displayValue = value ? new Date(`${value}T12:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }) : "dd-mm-yyyy";

  function openPicker() {
    setDraft(value || "");
    const base = value ? new Date(`${value}T12:00:00`) : new Date();
    setVisibleMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    setOpen(true);
  }

  return (
    <div className="hr-date-picker">
      <button type="button" className="hr-input hr-dob-trigger" onClick={openPicker} aria-haspopup="dialog" aria-expanded={open}>
        <span className={value ? "" : "hr-dob-placeholder"}>{displayValue}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>
      </button>
      {open && (
        <div className="hr-date-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <section className="hr-date-sheet" role="dialog" aria-modal="true" aria-label="Select date of birth">
            <div className="hr-date-handle" />
            <h3>Select Date of Birth</h3>
            <div className="hr-date-month-row">
              <button type="button" aria-label="Previous month" onClick={() => setVisibleMonth(new Date(year, month - 1, 1))}>‹</button>
              <select aria-label="Month" value={month} onChange={(event) => setVisibleMonth(new Date(year, Number(event.target.value), 1))}>
                {Array.from({ length: 12 }, (_, index) => <option key={index} value={index}>{new Date(2020, index, 1).toLocaleString("en", { month: "long" })}</option>)}
              </select>
              <select aria-label="Year" value={year} onChange={(event) => setVisibleMonth(new Date(Number(event.target.value), month, 1))}>
                {Array.from({ length: 100 }, (_, index) => today.getFullYear() - index).map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <button type="button" aria-label="Next month" onClick={() => setVisibleMonth(new Date(year, month + 1, 1))}>›</button>
            </div>
            <div className="hr-date-grid">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span className="hr-date-weekday" key={day}>{day}</span>)}
              {cells.map((day, index) => {
                if (!day) return <span key={`blank-${index}`} />;
                const date = new Date(year, month, day);
                const key = formatDate(date);
                const isSelected = draft === key;
                const isFuture = date > today;
                return <button key={key} type="button" disabled={isFuture} className={isSelected ? "is-selected" : ""} onClick={() => setDraft(key)}>{day}</button>;
              })}
            </div>
            <div className="hr-date-actions">
              <button type="button" className="hr-btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
              <button type="button" className="hr-btn-primary" disabled={!draft} onClick={() => { onChange(draft); setOpen(false); }}>Set Date</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default function AddEmployeePage() {
  const router = useRouter();
  const [departments, setDepartments] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [createdEmployee, setCreatedEmployee] = useState(null);
  const [setupAccount, setSetupAccount] = useState(false);
  const [pendingDocs, setPendingDocs] = useState({});
  const [uploadingDocs, setUploadingDocs] = useState(false);

  const [form, setForm] = useState({
    employeeCode: "",
    fullName: "",
    email: "",
    phone: "",
    dateOfBirth: "",
    gender: "",
    address: "",
    permanentAddress: "",
    departmentId: "",
    designationId: "",
    designation: "",
    employmentType: "FULL_TIME",
    workLocation: "Meldima Plant 1",
    joinDate: new Date().toISOString().slice(0, 10),
    basicSalary: ""
  });

  useEffect(() => {
    apiFetch("/hr/departments").then((depts) => {
      setDepartments(depts || []);
    }).catch(() => setDepartments([]));
  }, []);

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submitEmployee(sendInviteOverride = null) {
    setError("");
    if (!form.fullName.trim() || !form.departmentId) {
      setError("Full Name and Department are required.");
      return;
    }
    const wantInvite = sendInviteOverride !== null ? sendInviteOverride : setupAccount;
    if (wantInvite && !form.email.trim()) {
      setError("Work Email is required to create a login account and send an invitation.");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        employeeCode: undefined,
        fullName: form.fullName.trim(),
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        dateOfBirth: form.dateOfBirth || null,
        gender: form.gender || null,
        address: form.address.trim() || null,
        permanentAddress: form.permanentAddress.trim() || null,
        departmentId: form.departmentId,
        designationId: null,
        designation: form.designation.trim() || null,
        employmentType: form.employmentType,
        workLocation: form.workLocation.trim() || null,
        joinDate: form.joinDate || null,
        setupAccount: Boolean(wantInvite),
        sendInvitation: Boolean(wantInvite)
      };

      if (form.basicSalary !== "" && Number(form.basicSalary) >= 0) {
        payload.salary = {
          basicSalary: Number(form.basicSalary)
        };
      }

      const created = await apiFetch("/hr/employees", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      setCreatedEmployee(created);
      if (Object.keys(pendingDocs).length) {
        setUploadingDocs(true);
        try {
          const categories = await apiFetch("/hr/documents/categories");
          const categoryMap = new Map((categories || []).map((item) => [String(item.code).toUpperCase(), item]));
          const codes = ["EMPLOYEE_PHOTO", "AADHAAR_CARD", "PAN_CARD", "EDUCATION_CERTIFICATE", "EXPERIENCE_LETTER", "RESUME_CV", "SKILL_CERTIFICATE"];
          for (const code of codes) {
            const file = pendingDocs[code];
            if (!file) continue;
            const category = categoryMap.get(code);
            if (!category) throw new Error("Document category " + code + " is not configured.");
            const signed = await apiFetch("/hr/documents/upload-url", { method: "POST", body: JSON.stringify({ employeeId: created.id, fileName: file.name, mimeType: file.type, sizeBytes: file.size }) });
            const { error: storageError } = await supabase.storage.from(signed.bucket).uploadToSignedUrl(signed.storagePath, signed.token, file, { contentType: file.type, upsert: false });
            if (storageError) throw storageError;
            await apiFetch("/hr/documents", { method: "POST", body: JSON.stringify({ employeeId: created.id, categoryId: category.id, title: file.name, storagePath: signed.storagePath, mimeType: file.type, sizeBytes: file.size }) });
          }
          setPendingDocs({});
        } catch (uploadError) {
          setError("Employee was created, but a document upload failed: " + uploadError.message + ". Open Edit Employee to retry.");
        } finally { setUploadingDocs(false); }
      }
    } catch (err) {
      setError(err.message || "Unable to create employee.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <HRAppShell
      title="Add New Employee"
      subtitle="Add an employee and assign their department and job details."
      actions={
        <Link href="/hr/employees" className="hr-btn-secondary">
          Back to Directory
        </Link>
      }
    >
      <ErrorBanner message={error} />

      <form
          onSubmit={(e) => {
            e.preventDefault();
            submitEmployee();
          }}
          style={{ display: "flex", flexDirection: "column", gap: "20px" }}
        >
          <section className="hr-card">
            <div className="hr-card-header">
              <h2>1. Personal & Contact Information</h2>
            </div>
            <div className="hr-form-grid">
              <div className="hr-form-control">
                <label htmlFor="emp-code">Employee ID</label>
                <input id="emp-code" className="hr-input" value="Auto-generated on save" readOnly aria-readonly="true" />
              </div>
              <div className="hr-form-control">
                <label htmlFor="emp-name">Full Name *</label>
                <input id="emp-name" className="hr-input" required placeholder="Anita Rao" value={form.fullName} onChange={(e) => update("fullName", e.target.value)} />
              </div>
              <div className="hr-form-control">
                <label htmlFor="emp-email">Work Email</label>
                <input id="emp-email" type="email" className="hr-input" placeholder="anita.rao@meldima.com" value={form.email} onChange={(e) => update("email", e.target.value)} />
              </div>
              <div className="hr-form-control">
                <label htmlFor="emp-phone">Phone Number</label>
                <input id="emp-phone" className="hr-input" placeholder="+91 98765 43210" value={form.phone} onChange={(e) => update("phone", e.target.value)} />
              </div>
              <div className="hr-form-control">
                <label htmlFor="emp-dob">Date of Birth</label>
                <DateOfBirthPicker value={form.dateOfBirth} onChange={(value) => update("dateOfBirth", value)} />
              </div>
              <div className="hr-form-control">
                <label htmlFor="emp-gender">Gender</label>
                <select id="emp-gender" className="hr-select" value={form.gender} onChange={(e) => update("gender", e.target.value)}>
                  <option value="">Select</option>
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </div>
            <div className="hr-form-grid hr-address-grid">
              <div className="hr-form-control">
                <label htmlFor="emp-address">Residential Address</label>
                <textarea id="emp-address" className="hr-input hr-address-input" rows={3} placeholder="Enter current residential address" value={form.address} onChange={(e) => update("address", e.target.value)} />
              </div>
              <div className="hr-form-control">
                <label htmlFor="emp-permanent-address">Permanent Address</label>
                <textarea id="emp-permanent-address" className="hr-input hr-address-input" rows={3} placeholder="Enter permanent address" value={form.permanentAddress} onChange={(e) => update("permanentAddress", e.target.value)} />
              </div>
            </div>
          </section>

          <section className="hr-card">
            <div className="hr-card-header">
              <h2>2. Job & Department</h2>
            </div>
            <div className="hr-form-grid">
              <div className="hr-form-control">
                <label htmlFor="emp-dept">Department *</label>
                <select id="emp-dept" className="hr-select" required value={form.departmentId} onChange={(e) => update("departmentId", e.target.value)}>
                  <option value="">Select Department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div className="hr-form-control">
                <label htmlFor="emp-desig-text">Role / Title Label</label>
                <input id="emp-desig-text" className="hr-input" placeholder="Senior Merchandiser" value={form.designation} onChange={(e) => update("designation", e.target.value)} />
              </div>
              <div className="hr-form-control">
                <label htmlFor="emp-type">Employment Type</label>
                <select id="emp-type" className="hr-select" value={form.employmentType} onChange={(e) => update("employmentType", e.target.value)}>
                  <option value="FULL_TIME">Full Time</option>
                  <option value="PART_TIME">Part Time</option>
                  <option value="CONTRACT">Contract</option>
                  <option value="INTERN">Intern</option>
                </select>
              </div>
              <div className="hr-form-control">
                <label htmlFor="emp-join">Joining Date</label>
                <input id="emp-join" type="date" className="hr-input" value={form.joinDate} onChange={(e) => update("joinDate", e.target.value)} />
              </div>
            </div>
          </section>

          <section className="hr-card">
            <div className="hr-card-header">
              <h2>3. Salary Details</h2>
            </div>
            <div className="hr-form-grid">
              <div className="hr-form-control">
                <label htmlFor="sal-basic">Basic Salary (INR)</label>
                <input id="sal-basic" type="number" min="0" className="hr-input" placeholder="35000" value={form.basicSalary} onChange={(e) => update("basicSalary", e.target.value)} />
              </div>
            </div>

          </section>

          <section className="hr-card emp-documents-step">
            <div className="emp-docs-heading"><span className="emp-docs-heading-icon"><FileText size={22} /></span><div><h2>Documents &amp; Verification</h2><p>Select employee documents now. They will upload securely after the employee record is created.</p></div></div>
            <div className="emp-add-doc-grid">
              {[["EMPLOYEE_PHOTO","Employee Photo","Recommended · JPG, PNG, WEBP · Max 5 MB",true],["AADHAAR_CARD","Aadhaar Card","Optional · JPG, PNG, WEBP, PDF · Max 10 MB"],["PAN_CARD","PAN Card","Optional · JPG, PNG, WEBP, PDF · Max 10 MB"],["EDUCATION_CERTIFICATE","Education Certificate","Optional · JPG, PNG, WEBP, PDF · Max 10 MB"],["EXPERIENCE_LETTER","Experience Letter","Optional · JPG, PNG, WEBP, PDF · Max 10 MB"],["RESUME_CV","Resume / CV","Optional · JPG, PNG, WEBP, PDF · Max 10 MB"],["SKILL_CERTIFICATE","Skill Certificate","Optional · JPG, PNG, WEBP, PDF · Max 10 MB"]].map(([code,label,hint,imageOnly]) => <label className="emp-add-doc-item" key={code}><span className="emp-add-doc-top"><strong>{label}</strong>{imageOnly && <em>Recommended</em>}</span><span className="emp-add-doc-picker"><UploadCloud size={18}/><span>{pendingDocs[code]?.name || "Choose file"}</span><input type="file" accept={imageOnly ? "image/jpeg,image/png,image/webp" : ".jpg,.jpeg,.png,.webp,.pdf"} onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; const max = imageOnly ? 5 : 10; if (file.size > max * 1024 * 1024) { setError(label + " must be below " + max + " MB."); event.target.value = ""; return; } setError(""); setPendingDocs((prev) => ({...prev,[code]:file})); }} /></span><small>{hint}</small>{pendingDocs[code] && <span className="emp-add-doc-selected"><CheckCircle2 size={14}/> Selected</span>}</label>)}
            </div>
            <p className="emp-doc-note">All documents are optional unless company policy requires them. You can upload or replace documents later from Edit Employee.</p>
          </section>

          <section className="hr-card">
            <div className="hr-card-header">
              <h2>4. Login Account &amp; Invitation</h2>
            </div>
            <label style={{ display: "flex", alignItems: "flex-start", gap: "10px", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={setupAccount}
                onChange={(e) => setSetupAccount(e.target.checked)}
                style={{ width: "18px", height: "18px", marginTop: "2px", accentColor: "#075948" }}
              />
              <div>
                <strong style={{ display: "block", fontSize: "14px" }}>Create Login Account &amp; Send Invitation</strong>
                <span style={{ fontSize: "12.5px", color: "var(--hr-text-secondary)" }}>
                  Creates an EMPLOYEE user account (status: INVITED) linked to this employee and emails a 48-hour activation link to their Work Email.
                </span>
              </div>
            </label>
          </section>

          {createdEmployee && (
            <section className="hr-card" style={{ borderColor: "#86efac", background: "#f0fdf4" }}>
              <div className="hr-card-header">
                <h2>Employee Created ({createdEmployee.employeeCode})</h2>
                <Link href={`/hr/employees/${createdEmployee.id}`} className="hr-btn-primary">
                  View Employee Profile
                </Link>
              </div>
              <p style={{ margin: 0, fontSize: "13px" }}>
                {createdEmployee.userId
                  ? createdEmployee.invitationSent
                    ? `Login account created and invitation email sent to ${createdEmployee.email}.`
                    : `Login account created (INVITED), but email delivery reported: ${createdEmployee.invitationError || "Check email configuration"}. You can resend from the Employee Profile.`
                  : "Employee profile created without a login account."}
              </p>
            </section>
          )}

          <section className="hr-card emp-form-footer">
            <button type="button" className="hr-btn-secondary" onClick={() => router.push("/hr/employees")}>Cancel</button>
            <button type="submit" className="hr-btn-primary" disabled={submitting || uploadingDocs || !!createdEmployee}>{createdEmployee ? "Employee Created" : submitting ? "Creating Employee…" : uploadingDocs ? "Uploading Documents…" : "Create Employee"}</button>
          </section>
      </form>
    </HRAppShell>
  );
}
