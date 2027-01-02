"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Filter, MoreVertical, Plus, RotateCcw, Trash2, UserPlus, UserRoundX, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { notify } from "@/lib/toast";
import { useAuth } from "@/context/AuthContext";
import HRAppShell from "@/components/hr/HRAppShell";
import "@/app/hr/employees/employees-menu.css";
import {
  DataTable,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge
} from "@/components/hr/HrPrimitives";

export default function EmployeesDirectoryPage() {
  const router = useRouter();
  const { user, hasPermission } = useAuth();
  const canPermanentDelete =
    hasPermission("*") ||
    hasPermission("hr.employees.delete") ||
    (user?.roles || []).includes("OWNER") ||
    (user?.roles || []).includes("ADMIN");

  const [openMenuId, setOpenMenuId] = useState(null);
  const [rows, setRows] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [status, setStatus] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [statusModalEmp, setStatusModalEmp] = useState(null);
  const [deleteModalEmp, setDeleteModalEmp] = useState(null);
  const [confirmCode, setConfirmCode] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "20",
        sortBy,
        sortOrder
      });
      if (search.trim()) qs.set("search", search.trim());
      if (departmentId) qs.set("departmentId", departmentId);
      if (status) qs.set("status", status);

      const [empRes, deptRes] = await Promise.all([
        apiFetch(`/hr/employees?${qs.toString()}`),
        apiFetch("/hr/departments")
      ]);
      setRows(empRes.items || []);
      setPagination(empRes.pagination || { total: 0, totalPages: 1 });
      setDepartments(deptRes || []);
    } catch (err) {
      setError(err.message || "Failed to load employees.");
    } finally {
      setLoading(false);
    }
  }, [page, search, departmentId, status, sortBy, sortOrder]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    function handleOutsideClick(event) {
      const target = event.target;
      if (target instanceof Element && target.closest(".hr-employee-actions-menu-wrap")) return;
      setOpenMenuId(null);
    }
    function handleKeyDown(e) {
      if (e.key === "Escape") {
        setOpenMenuId(null);
        setStatusModalEmp(null);
        setDeleteModalEmp(null);
      }
    }
    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  async function handleStatusAction() {
    if (!statusModalEmp) return;
    const isInactive = statusModalEmp.status === "INACTIVE";
    setActionBusy(true);
    setError("");
    setNotice("");
    try {
      await apiFetch(`/hr/employees/${statusModalEmp.id}/${isInactive ? "reactivate" : "deactivate"}`, {
        method: "POST"
      });
      const msg = isInactive
        ? `${statusModalEmp.fullName} (${statusModalEmp.employeeCode}) reactivated.`
        : `${statusModalEmp.fullName} (${statusModalEmp.employeeCode}) deactivated and login access revoked.`;
      setNotice(msg);
      notify.success(msg);
      setStatusModalEmp(null);
      await load();
    } catch (err) {
      const msg = err.message || "Unable to update employee status.";
      setError(msg);
      notify.error(msg);
    } finally {
      setActionBusy(false);
    }
  }

  async function handlePermanentDelete(e) {
    e.preventDefault();
    if (!deleteModalEmp) return;
    setActionBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await apiFetch(`/hr/employees/${deleteModalEmp.id}`, {
        method: "DELETE",
        body: JSON.stringify({
          confirmEmployeeCode: confirmCode.trim(),
          confirmFullName: confirmName.trim()
        })
      });
      const msg = res?.message || `${deleteModalEmp.employeeCode} permanently deleted.`;
      setNotice(msg);
      notify.success(msg);
      setDeleteModalEmp(null);
      setConfirmCode("");
      setConfirmName("");
      await load();
    } catch (err) {
      const msg = err.message || "Unable to permanently delete employee.";
      setError(msg);
      notify.error(msg);
    } finally {
      setActionBusy(false);
    }
  }

  function handleSort(colKey) {
    if (sortBy === colKey) {
      setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(colKey);
      setSortOrder("asc");
    }
    setPage(1);
  }

  function renderEmployeeMenu(employee, mobile = false) {
    const employeeHref = `/hr/employees/${employee.id}`;
    const isInactive = employee.status === "INACTIVE";
    return (
      <div
        className={`hr-employee-actions-menu-wrap ${mobile ? "is-mobile" : "is-desktop"}`}
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="hr-employee-menu-trigger"
          aria-label={`Actions for ${employee.fullName || "employee"}`}
          aria-expanded={openMenuId === employee.id}
          onPointerDown={(event) => event.stopPropagation()}
          onTouchStart={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setOpenMenuId((current) => (current === employee.id ? null : employee.id));
          }}
        >
          <MoreVertical size={20} />
        </button>
        {openMenuId === employee.id && (
          <div
            className="hr-employee-actions-popover"
            role="menu"
            onClick={(event) => event.stopPropagation()}
          >
            <Link
              href={mobile ? employeeHref : `${employeeHref}/edit`}
              role="menuitem"
              onClick={() => setOpenMenuId(null)}
            >
              {mobile ? <Eye size={17} /> : <UserPlus size={17} />}
              <span>{mobile ? "View Employee" : "Edit Employee"}</span>
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenuId(null);
                setStatusModalEmp(employee);
              }}
            >
              {isInactive ? <RotateCcw size={17} /> : <UserRoundX size={17} />}
              <span>{isInactive ? "Reactivate Employee" : "Deactivate Employee"}</span>
            </button>
            {canPermanentDelete && (
              <button
                type="button"
                className="is-danger"
                role="menuitem"
                onClick={() => {
                  setOpenMenuId(null);
                  setConfirmCode("");
                  setConfirmName("");
                  setDeleteModalEmp(employee);
                }}
              >
                <Trash2 size={17} />
                <span>Permanently Delete</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const columns = [
    {
      key: "employeeCode",
      label: "Employee ID",
      sortable: true,
      render: (r) => <span className="hr-mono">{r.employeeCode}</span>
    },
    {
      key: "fullName",
      label: "Employee Name",
      sortable: true,
      render: (r) => (
        <Link
          href={`/hr/employees/${r.id}`}
          style={{ fontWeight: 700, color: "#12675a", textDecoration: "none" }}
        >
          {r.fullName}
        </Link>
      )
    },
    {
      key: "department",
      label: "Department",
      render: (r) => r.department?.name || "—"
    },
    {
      key: "designation",
      label: "Designation",
      render: (r) => r.designationRef?.title || r.designation || "—"
    },
    {
      key: "phone",
      label: "Phone",
      render: (r) => r.phone || "—"
    },
    {
      key: "joinDate",
      label: "Joining Date",
      sortable: true,
      render: (r) => (r.joinDate ? new Date(r.joinDate).toLocaleDateString("en-IN") : "—")
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      render: (r) => <StatusBadge status={r.status} />
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      render: (r) => (
        <div className="hr-employee-desktop-actions">
          <Link href={`/hr/employees/${r.id}`} className="hr-btn-secondary hr-btn-sm">View</Link>
          {renderEmployeeMenu(r)}
        </div>
      )
    }
  ];

  return (
    <HRAppShell
      title="Employee directory"
      subtitle="Search, filter and manage Meldima Comfort workforce records."
      actions={
        <Link href="/hr/employees/new" className="hr-btn-primary hr-employee-desktop-add">
          <UserPlus size={16} />
          <span>Add New Employee</span>
        </Link>
      }
      floatingAction={(
        <Link
          href="/hr/employees/new"
          className="hr-employee-fab"
          aria-label="Add new employee"
          title="Add new employee"
        >
          <Plus size={28} strokeWidth={2.4} />
        </Link>
      )}
    >
      <ErrorBanner message={error} onRetry={load} />
      {notice && (
        <div
          style={{
            padding: "10px 14px",
            borderRadius: "12px",
            border: "1px solid #a7e4cb",
            background: "#e7faf2",
            color: "#075948",
            fontSize: "13px",
            fontWeight: 600,
            marginBottom: "12px"
          }}
        >
          {notice}
        </div>
      )}

      <section className="hr-panel">
        <div className="hr-filter-bar hr-employee-filter-bar">
          <div className="hr-employee-search">
            <input
              type="search"
              className="hr-input"
              placeholder="Search by name, Employee ID, email or phone…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="hr-employee-filter-wrap">
            <button
              type="button"
              className={`hr-btn-secondary hr-employee-filter-trigger ${(departmentId || status) ? "is-active" : ""}`}
              aria-label="Open employee filters"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <Filter size={17} />
              <span>Filters</span>
              {(departmentId || status) && <span className="hr-filter-count">2</span>}
            </button>
            {filtersOpen && (
              <div className="hr-employee-filter-popover">
                <div className="hr-employee-filter-popover-head">
                  <strong>Filter employees</strong>
                  <button type="button" aria-label="Close filters" onClick={() => setFiltersOpen(false)}>
                    <X size={17} />
                  </button>
                </div>
                <div className="hr-employee-filter-group">
                  <strong>Department</strong>
                  <label className="hr-filter-check-row">
                    <input type="checkbox" checked={!departmentId} onChange={() => { setDepartmentId(""); setPage(1); }} />
                    <span>All Departments</span>
                  </label>
                  {departments.map((d) => (
                    <label className="hr-filter-check-row" key={d.id}>
                      <input type="checkbox" checked={departmentId === d.id} onChange={() => { setDepartmentId(departmentId === d.id ? "" : d.id); setPage(1); }} />
                      <span>{d.name}</span>
                    </label>
                  ))}
                </div>
                <div className="hr-employee-filter-group">
                  <strong>Status</strong>
                  {[
                    { value: "", label: "All Statuses" },
                    { value: "ACTIVE", label: "Active" },
                    { value: "ON_LEAVE", label: "On Leave" },
                    { value: "INACTIVE", label: "Inactive" }
                  ].map((item) => (
                    <label className="hr-filter-check-row" key={item.value || "all"}>
                      <input type="checkbox" checked={status === item.value} onChange={() => { setStatus(status === item.value ? "" : item.value); setPage(1); }} />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
                <div className="hr-employee-filter-footer">
                  <button type="button" className="hr-btn-secondary hr-btn-sm" onClick={() => { setDepartmentId(""); setStatus(""); setPage(1); }}>
                    Clear filters
                  </button>
                  <button type="button" className="hr-btn-primary hr-btn-sm" onClick={() => setFiltersOpen(false)}>
                    Apply
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : (
          <DataTable
            columns={columns}
            rows={rows}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            emptyTitle="No employees match your filter"
            emptyDescription="Add a new employee or adjust your search filters."
            mobileRender={(employee) => {
              const initials = String(employee.fullName || "Employee")
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0])
                .join("")
                .toUpperCase();
              const department = employee.department?.name || "—";
              const designation = employee.designationRef?.title || employee.designation || "—";
              return (
                <article
                  className={`hr-employee-mobile-card ${openMenuId === employee.id ? "is-menu-open" : ""}`}
                  role="link"
                  tabIndex={0}
                  aria-label={`View employee ${employee.fullName || "profile"}`}
                  onClick={(event) => {
                    if (event.target instanceof Element && event.target.closest(".hr-employee-actions-menu-wrap")) return;
                    router.push(`/hr/employees/${employee.id}`);
                  }}
                  onKeyDown={(event) => {
                    if (event.target instanceof Element && event.target.closest(".hr-employee-actions-menu-wrap")) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      router.push(`/hr/employees/${employee.id}`);
                    }
                  }}
                >
                  <div className="hr-employee-mobile-avatar">{initials}</div>
                  <div className="hr-employee-mobile-main">
                    <span className="hr-employee-mobile-id">{employee.employeeCode || "—"}</span>
                    <strong className="hr-employee-mobile-name">{employee.fullName || "Unnamed employee"}</strong>
                    <div className="hr-employee-mobile-role">
                      <span>{department}</span>
                      <i aria-hidden="true" />
                      <span>{designation}</span>
                    </div>
                  </div>
                  {renderEmployeeMenu(employee, true)}
                </article>
              );
            }}
          />
        )}

      </section>

      {/* Deactivate / Reactivate Confirmation Modal */}
      {statusModalEmp && (
        <div className="hr-modal-backdrop" onClick={() => !actionBusy && setStatusModalEmp(null)}>
          <div className="hr-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="hr-modal-header">
              <h2>{statusModalEmp.status === "INACTIVE" ? "Reactivate Employee" : "Deactivate Employee"}</h2>
              <button type="button" className="hr-tool-btn" onClick={() => setStatusModalEmp(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <p style={{ margin: "0 0 14px", fontSize: "13.5px", color: "var(--hr-text-secondary)", lineHeight: 1.5 }}>
              {statusModalEmp.status === "INACTIVE"
                ? `Restore ${statusModalEmp.fullName} (${statusModalEmp.employeeCode}) to ACTIVE status and re-enable their login access?`
                : `Deactivate ${statusModalEmp.fullName} (${statusModalEmp.employeeCode})? Their login access and active sessions will be revoked immediately, while salary history, documents, and audit records remain preserved.`}
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button type="button" className="hr-btn-secondary" disabled={actionBusy} onClick={() => setStatusModalEmp(null)}>
                Cancel
              </button>
              <button type="button" className="hr-btn-primary" disabled={actionBusy} onClick={handleStatusAction}>
                {actionBusy
                  ? "Updating..."
                  : statusModalEmp.status === "INACTIVE"
                  ? "Confirm Reactivate"
                  : "Confirm Deactivate"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal (Owner / Authorized Admin Only) */}
      {deleteModalEmp && (
        <div className="hr-modal-backdrop" onClick={() => !actionBusy && setDeleteModalEmp(null)}>
          <div className="hr-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="hr-modal-header">
              <h2 style={{ color: "#b42318" }}>Permanently Delete Employee</h2>
              <button type="button" className="hr-tool-btn" onClick={() => setDeleteModalEmp(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handlePermanentDelete} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <p style={{ margin: 0, fontSize: "13px", color: "var(--hr-text-secondary)", lineHeight: 1.5 }}>
                This action is irreversible and is blocked automatically if payroll, documents, leaves, or transaction records depend on{" "}
                <strong>{deleteModalEmp.fullName}</strong> ({deleteModalEmp.employeeCode}). Type the exact Employee ID and Full Name to confirm.
              </p>
              <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "12.5px", fontWeight: 600 }}>
                <span>Employee ID ({deleteModalEmp.employeeCode}) *</span>
                <input
                  type="text"
                  className="hr-input"
                  required
                  placeholder={deleteModalEmp.employeeCode}
                  value={confirmCode}
                  onChange={(e) => setConfirmCode(e.target.value)}
                />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "12.5px", fontWeight: 600 }}>
                <span>Full Name ({deleteModalEmp.fullName}) *</span>
                <input
                  type="text"
                  className="hr-input"
                  required
                  placeholder={deleteModalEmp.fullName}
                  value={confirmName}
                  onChange={(e) => setConfirmName(e.target.value)}
                />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "4px" }}>
                <button type="button" className="hr-btn-secondary" disabled={actionBusy} onClick={() => setDeleteModalEmp(null)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="hr-btn-primary"
                  style={{ background: "#b42318" }}
                  disabled={
                    actionBusy ||
                    confirmCode.trim().toUpperCase() !== String(deleteModalEmp.employeeCode || "").trim().toUpperCase() ||
                    confirmName.trim().toLowerCase() !== String(deleteModalEmp.fullName || "").trim().toLowerCase()
                  }
                >
                  {actionBusy ? "Deleting..." : "Permanently Delete"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </HRAppShell>
  );
}
