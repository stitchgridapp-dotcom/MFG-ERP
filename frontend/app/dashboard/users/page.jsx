"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import AppShell from "@/components/layout/AppShell";

const ADMIN_PERMISSIONS = [
  "users.manage", "departments.manage", "employees.manage",
  "sales.read", "sales.write", "sampling.read", "sampling.write",
  "sourcing.read", "sourcing.write", "inventory.read", "inventory.write",
  "production.read", "production.write", "quality.read", "quality.write",
  "dispatch.read", "dispatch.write", "accounts.read", "karigar.read", "karigar.write",
  "tasks.read", "tasks.write", "tasks.manage", "reports.read", "documents.manage",
  "approvals.read", "approvals.review", "notifications.read",
  "hr.dashboard.view", "hr.employees.view", "hr.employees.create", "hr.employees.update",
  "hr.employees.manage", "hr.employees.salary.view", "hr.leaves.view", "hr.leaves.create",
  "hr.leaves.approve", "hr.leaves.reject", "hr.payroll.view", "hr.payroll.prepare",
  "hr.departments.manage", "hr.designations.manage", "hr.recruitment.view",
  "hr.recruitment.manage", "hr.documents.view", "hr.documents.upload",
  "hr.documents.manage", "hr.performance.view", "hr.performance.manage",
  "hr.exits.view", "hr.exits.manage", "hr.reports.view", "hr.reports.export",
  "hr.tasks.view", "hr.tasks.create", "hr.tasks.manage", "hr.tasks.review",
  "hr.notifications.view", "hr.settings.manage"
];

const EMPLOYEE_PERMISSIONS = ["tasks.read", "tasks.write", "notifications.read"];

const HR_PERMISSIONS = [
  "hr.read", "hr.write", "hr.dashboard.view", "hr.employees.view", "hr.employees.create",
  "hr.employees.update", "hr.employees.manage", "hr.employees.salary.view",
  "hr.leaves.view", "hr.leaves.create", "hr.leaves.approve", "hr.leaves.reject",
  "hr.payroll.view", "hr.payroll.prepare", "hr.departments.manage", "hr.designations.manage",
  "hr.recruitment.view", "hr.recruitment.manage", "hr.documents.view", "hr.documents.upload",
  "hr.documents.manage", "hr.performance.view", "hr.performance.manage", "hr.exits.view",
  "hr.exits.manage", "hr.reports.view", "hr.reports.export", "hr.tasks.view",
  "hr.tasks.create", "hr.tasks.manage", "hr.tasks.review", "hr.notifications.view",
  "hr.settings.manage", "notifications.read", "tasks.read", "tasks.write", "reports.read"
];

export default function UserManagementPage() {
  const { user, loading } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [roles, setRoles] = useState([]);
  const [users, setUsers] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [adminState, setAdminState] = useState({ loading: false, error: "", success: "" });
  const [hrState, setHrState] = useState({ loading: false, error: "", success: "" });
  const [employeeState, setEmployeeState] = useState({ loading: false, error: "", success: "" });
  const [form, setForm] = useState({
    fullName: "MFG ERP Admin",
    email: "admin@gmail.com",
    initialPassword: ""
  });
  const [hrForm, setHrForm] = useState({ fullName: "MFG ERP HR", email: "hr@gmail.com", initialPassword: "" });
  const [employeeForm, setEmployeeForm] = useState({ fullName: "", email: "", initialPassword: "" });

  const isOwner = useMemo(() => (user?.roles || []).includes("OWNER") || (user?.permissions || []).includes("*"), [user]);
  const canManageUsers = useMemo(() => isOwner || (user?.roles || []).includes("ADMIN") || (user?.permissions || []).includes("users.manage"), [isOwner, user]);

  async function load() {
    const [roleRows, userRows, permissionRows] = await Promise.all([
      apiFetch("/management/roles"),
      apiFetch("/management/users"),
      isOwner ? apiFetch("/management/permissions") : Promise.resolve([])
    ]);
    setRoles(Array.isArray(roleRows) ? roleRows : []);
    setUsers(Array.isArray(userRows) ? userRows : []);
    setPermissions(Array.isArray(permissionRows) ? permissionRows : []);
  }

  useEffect(() => {
    if (!loading && user && canManageUsers) load().catch((e) => setHrState((state) => ({ ...state, error: e.message })));
  }, [loading, user, canManageUsers]);

  async function createAdmin(e) {
    e.preventDefault();
    setAdminState({ loading: true, error: "", success: "" });
    try {
      const available = new Set(permissions.map((p) => p.code));
      const missing = ADMIN_PERMISSIONS.filter((code) => !available.has(code));
      if (missing.length) throw new Error("Required permissions missing: " + missing.join(", "));

      let adminRole = roles.find((r) => r.name === "ADMIN");
      if (!adminRole) {
        adminRole = await apiFetch("/management/roles", {
          method: "POST",
          body: JSON.stringify({
            name: "ADMIN",
            description: "Company-wide operational administrator. Owner retains exclusive platform ownership and privileged role governance.",
            permissionCodes: ADMIN_PERMISSIONS
          })
        });
        setRoles((prev) => [...prev, adminRole]);
      }

      const existing = users.find((u) => u.email?.toLowerCase() === form.email.trim().toLowerCase());
      let result;
      if (existing) {
        if (existing.status !== "INVITED") throw new Error("This email already has an active or disabled account. No duplicate was created.");
        result = await apiFetch("/management/users/" + existing.id, {
          method: "PATCH",
          body: JSON.stringify({ status: "ACTIVE" })
        });
        setAdminState({ loading: true, error: "", success: "Existing Admin account activated. Sign in with its existing password." });
      } else {
        result = await apiFetch("/management/users", {
          method: "POST",
          body: JSON.stringify({
            fullName: form.fullName.trim(),
            email: form.email.trim().toLowerCase(),
            initialPassword: form.initialPassword,
            activateImmediately: true,
            roleIds: [adminRole.id]
          })
        });
        setAdminState({ loading: true, error: "", success: "Admin account created and activated. It can sign in immediately." });
      }
      setUsers((prev) => [result, ...prev.filter((u) => u.id !== result.id)]);
      setForm((prev) => ({ ...prev, initialPassword: "" }));
    } catch (e) {
      setAdminState({ loading: false, error: e.message || "Unable to create Admin account.", success: "" });
    } finally {
      setAdminState((state) => ({ ...state, loading: false }));
    }
  }

  async function createHr(e) {
    e.preventDefault();
    setHrState({ loading: true, error: "", success: "" });
    try {
      let hrRole = roles.find((r) => r.name === "HR");
      if (!hrRole && !isOwner) throw new Error("The HR role has not been initialized yet. Ask the Owner to create the HR role once; after that Admin can create HR accounts.");
      if (!hrRole && isOwner) {
        hrRole = await apiFetch("/management/roles", {
          method: "POST",
          body: JSON.stringify({
            name: "HR",
            description: "Human Resources operational role. Access is limited to HR workflows and related employee operations.",
            permissionCodes: HR_PERMISSIONS
          })
        });
        setRoles((prev) => [...prev, hrRole]);
      }
      if (isOwner && !roles.some((r) => r.name === "EMPLOYEE")) {
        const employeeRole = await apiFetch("/management/roles", {
          method: "POST",
          body: JSON.stringify({ name: "EMPLOYEE", description: "Standard employee access for assigned daily tasks and notifications.", permissionCodes: EMPLOYEE_PERMISSIONS })
        });
        setRoles((prev) => [...prev, employeeRole]);
      }

      const existing = users.find((u) => u.email?.toLowerCase() === hrForm.email.trim().toLowerCase());
      if (existing) throw new Error("An account with this email already exists. No duplicate was created.");
      const created = await apiFetch("/management/users", {
        method: "POST",
        body: JSON.stringify({
          fullName: hrForm.fullName.trim(),
          email: hrForm.email.trim().toLowerCase(),
          initialPassword: hrForm.initialPassword,
          activateImmediately: true,
          roleIds: [hrRole.id]
        })
      });
      setUsers((prev) => [created, ...prev]);
      setHrState({ loading: true, error: "", success: "HR account created and activated. It can sign in immediately." });
      setHrForm((prev) => ({ ...prev, initialPassword: "" }));
    } catch (e) {
      setHrState({ loading: false, error: e.message || "Unable to create HR account.", success: "" });
    } finally {
      setHrState((state) => ({ ...state, loading: false }));
    }
  }

  async function createEmployeeAccount(e) {
    e.preventDefault();
    setEmployeeState({ loading: true, error: "", success: "" });
    try {
      const employeeRole = roles.find((r) => r.name === "EMPLOYEE");
      if (!employeeRole) throw new Error("EMPLOYEE role is not initialized. Ask the Owner to initialize HR and Employee roles once.");
      const existing = users.find((u) => u.email?.toLowerCase() === employeeForm.email.trim().toLowerCase());
      if (existing) throw new Error("An account with this email already exists. No duplicate was created.");
      const created = await apiFetch("/management/users", {
        method: "POST",
        body: JSON.stringify({
          fullName: employeeForm.fullName.trim(),
          email: employeeForm.email.trim().toLowerCase(),
          initialPassword: employeeForm.initialPassword,
          activateImmediately: true,
          roleIds: [employeeRole.id]
        })
      });
      setUsers((prev) => [created, ...prev]);
      setEmployeeState({ loading: true, error: "", success: "Employee login account created and activated." });
      setEmployeeForm({ fullName: "", email: "", initialPassword: "" });
    } catch (e) {
      setEmployeeState({ loading: false, error: e.message || "Unable to create employee account.", success: "" });
    } finally {
      setEmployeeState((state) => ({ ...state, loading: false }));
    }
  }

  if (!loading && user && !canManageUsers) {
    return <AppShell><section className="dash-panel"><h2>Owner access required</h2><p>Only the company Owner can create privileged accounts.</p></section></AppShell>;
  }

  return (
    <AppShell>
      <div className="dash-welcome-card">
        <div><p className="dash-eyebrow">{isOwner ? "OWNER CONTROL CENTER" : "ADMINISTRATION"}</p><h1>User &amp; Role Management</h1><p className="dash-subtitle">Create company accounts and assign controlled access.</p></div>
      </div>
      <div className="dash-panels" style={{ marginTop: 22 }}>
        {isOwner && <section className="dash-panel">
          <header><h2>Create Admin account</h2></header>
          <p className="dash-empty">Admin receives operational permissions. Owner-only role governance and wildcard access remain restricted.</p>
          <form onSubmit={createAdmin} className="owner-user-form">
            <label>Full name<input required minLength={2} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></label>
            <label>Work email<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            <label className="owner-password-field">Temporary initial password<div className="owner-password-input-wrap"><input required type={showPassword ? "text" : "password"} minLength={14} autoComplete="new-password" value={form.initialPassword} onChange={(e) => setForm({ ...form, initialPassword: e.target.value })} placeholder="14+ chars: upper, lower, number, symbol" /><button type="button" className="owner-password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} title={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
            <p className="dash-empty">Development mode: the account is activated immediately with this password. Invitation-based onboarding will be used in production.</p>
            {adminState.error && <p role="alert" className="owner-form-error">{adminState.error}</p>}
            {adminState.success && <p role="status" className="owner-form-success">{adminState.success}</p>}
            <button className="dash-logout-btn" type="submit" disabled={adminState.loading}>{adminState.loading ? "Saving account..." : "Create / Activate Admin"}</button>
          </form>
        </section>}
        <section className="dash-panel">
          <header><h2>Create HR account</h2></header>
          <p className="dash-empty">HR can access employee management, leave, payroll preparation, recruitment, documents, performance and HR reports. Owner-only controls are excluded.</p>
          <form onSubmit={createHr} className="owner-user-form">
            <label>Full name<input required minLength={2} value={hrForm.fullName} onChange={(e) => setHrForm({ ...hrForm, fullName: e.target.value })} /></label>
            <label>Work email<input required type="email" value={hrForm.email} onChange={(e) => setHrForm({ ...hrForm, email: e.target.value })} /></label>
            <label className="owner-password-field">Temporary initial password<div className="owner-password-input-wrap"><input required type={showPassword ? "text" : "password"} minLength={14} autoComplete="new-password" value={hrForm.initialPassword} onChange={(e) => setHrForm({ ...hrForm, initialPassword: e.target.value })} placeholder="14+ chars: upper, lower, number, symbol" /><button type="button" className="owner-password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} title={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
            <p className="dash-empty">Development mode: HR account activates immediately. Invitation-based onboarding will be used in production.</p>
            {hrState.error && <p role="alert" className="owner-form-error">{hrState.error}</p>}
            {hrState.success && <p role="status" className="owner-form-success">{hrState.success}</p>}
            <button className="dash-logout-btn" type="submit" disabled={hrState.loading}>{hrState.loading ? "Creating HR..." : "Create HR Account"}</button>
          </form>
        </section>
        <section className="dash-panel">
          <header><h2>Create employee login</h2></header>
          <p className="dash-empty">Create a standard employee account with daily task and notification access. Department and employee profile details can be linked from Employee Management.</p>
          <form onSubmit={createEmployeeAccount} className="owner-user-form">
            <label>Full name<input required minLength={2} value={employeeForm.fullName} onChange={(e) => setEmployeeForm({ ...employeeForm, fullName: e.target.value })} /></label>
            <label>Work email<input required type="email" value={employeeForm.email} onChange={(e) => setEmployeeForm({ ...employeeForm, email: e.target.value })} /></label>
            <label className="owner-password-field">Initial password<div className="owner-password-input-wrap"><input required type={showPassword ? "text" : "password"} minLength={14} autoComplete="new-password" value={employeeForm.initialPassword} onChange={(e) => setEmployeeForm({ ...employeeForm, initialPassword: e.target.value })} placeholder="14+ chars: upper, lower, number, symbol" /><button type="button" className="owner-password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
            {employeeState.error && <p role="alert" className="owner-form-error">{employeeState.error}</p>}
            {employeeState.success && <p role="status" className="owner-form-success">{employeeState.success}</p>}
            <button className="dash-logout-btn" type="submit" disabled={employeeState.loading}>{employeeState.loading ? "Creating employee..." : "Create Employee Login"}</button>
          </form>
        </section>
        <section className="dash-panel">
          <header><h2>Existing company users ({users.length})</h2></header>
          {users.length ? <ul className="dash-list">{users.map((u) => <li key={u.id}><strong>{u.fullName} · {u.email}</strong><span>{u.userRoles?.map((x) => x.role.name).join(", ") || "No role"} · {u.status}</span></li>)}</ul> : <p className="dash-empty">No user records loaded.</p>}
        </section>
      </div>
    </AppShell>
  );
}
