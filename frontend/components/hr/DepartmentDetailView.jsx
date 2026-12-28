"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, MoreVertical, Plus, Search } from "lucide-react";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner, LoadingSkeleton, StatusBadge } from "@/components/hr/HrPrimitives";
import { DepartmentIcon, formatDepartmentName } from "@/components/hr/DepartmentsView";
import "@/components/hr/departments.css";

const initials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "EM";

export default function DepartmentDetailView({ departmentId }) {
  const [department, setDepartment] = useState(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openMenuId, setOpenMenuId] = useState(null);
  const menuRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpenMenuId(null);
      }
    }
    function handleEsc(e) {
      if (e.key === "Escape") setOpenMenuId(null);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const load = useCallback(async () => {
    if (!departmentId) return;
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch(`/hr/departments/${departmentId}`);
      setDepartment(data);
    } catch (err) {
      setError(err.message || "Unable to load department details.");
    } finally {
      setLoading(false);
    }
  }, [departmentId]);

  useEffect(() => {
    load();
  }, [load]);

  const employees = useMemo(() => {
    const list = Array.isArray(department?.employees) ? department.employees : [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((emp) => {
      const desig = emp.designationRef?.title || emp.designation || "";
      return (
        String(emp.fullName || "").toLowerCase().includes(q) ||
        String(emp.employeeCode || "").toLowerCase().includes(q) ||
        String(desig).toLowerCase().includes(q)
      );
    });
  }, [department, search]);

  const deptLabel = department ? formatDepartmentName(department.name) : "Department";

  return (
    <HRAppShell
      title={`${deptLabel} Department`}
      subtitle={`Employees under the ${deptLabel} department.`}
    >
      <div className="dept-detail-wrap" ref={menuRef}>
        <ErrorBanner message={error} onRetry={load} />

        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : (
          department && (
            <>
              {/* Breadcrumb & Department Header Card */}
              <div className="dept-detail-breadcrumb">
                <Link href="/hr/departments" className="dept-back-link">
                  <ArrowLeft size={16} />
                  <span>Departments</span>
                </Link>
                <ChevronRight size={14} />
                <strong>{deptLabel}</strong>
              </div>

              <section className="dept-detail-hero">
                <span className="dept-icon-box dept-icon-box-lg">
                  <DepartmentIcon name={department.name} size={24} />
                </span>
                <div className="dept-detail-hero-copy">
                  <div className="dept-detail-hero-title">
                    <h1>{deptLabel} Department</h1>
                    <StatusBadge status={department.isActive ? "ACTIVE" : "INACTIVE"} />
                  </div>
                  <p>Employees under the {deptLabel} department.</p>
                </div>
              </section>

              {/* Employees Card */}
              <section className="dept-desktop-card">
                <div className="dept-detail-list-head">
                  <h2>Employees ({employees.length})</h2>

                  <div className="dept-detail-list-controls">
                    <Link
                      href={`/hr/employees/new?departmentId=${encodeURIComponent(department.id)}`}
                      className="dept-primary-btn dept-mobile-only"
                    >
                      <Plus size={15} />
                      <span>Add Employee</span>
                    </Link>

                    <label className="dept-search dept-desktop-only">
                      <Search size={17} />
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search employees..."
                      />
                    </label>
                  </div>
                </div>

                {/* Mobile Search Input */}
                <label className="dept-search dept-mobile-only">
                  <Search size={17} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search employees..."
                  />
                </label>

                {employees.length === 0 ? (
                  <div className="dept-empty">No employees found in {deptLabel}.</div>
                ) : (
                  <>
                    {/* Desktop Table */}
                    <div className="dept-table-wrap dept-desktop-only">
                      <table className="dept-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Employee ID</th>
                            <th>Employee Name</th>
                            <th>Designation</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {employees.map((emp, idx) => (
                            <tr key={emp.id}>
                              <td>{idx + 1}</td>
                              <td className="dept-code-cell">{emp.employeeCode}</td>
                              <td>
                                <Link href={`/hr/employees/${emp.id}`} className="dept-emp-cell-link">
                                  <span className="dt-avatar dt-avatar-sm">{initials(emp.fullName)}</span>
                                  <span>{emp.fullName}</span>
                                </Link>
                              </td>
                              <td>{emp.designationRef?.title || emp.designation || "—"}</td>
                              <td>
                                <StatusBadge status={emp.status || "ACTIVE"} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Employee Cards */}
                    <div className="dept-mobile-list dept-mobile-only">
                      {employees.map((emp) => {
                        const desig = emp.designationRef?.title || emp.designation || "—";
                        return (
                          <div className="dept-emp-mobile-card" key={emp.id}>
                            <Link href={`/hr/employees/${emp.id}`} className="dept-emp-mobile-main">
                              <span className="dt-avatar">{initials(emp.fullName)}</span>
                              <div className="dept-mobile-card-copy">
                                <strong>{emp.fullName}</strong>
                                <span>
                                  {emp.employeeCode} &bull; {desig}
                                </span>
                              </div>
                            </Link>
                            <div className="dept-emp-mobile-right">
                              <StatusBadge status={emp.status || "ACTIVE"} />
                              <div className="dept-action-cell">
                                <button
                                  type="button"
                                  className="dept-dots-btn"
                                  aria-label={`Actions for ${emp.fullName}`}
                                  onClick={() => setOpenMenuId((cur) => (cur === emp.id ? null : emp.id))}
                                >
                                  <MoreVertical size={17} />
                                </button>
                                {openMenuId === emp.id && (
                                  <div className="dept-row-menu" role="menu">
                                    <Link href={`/hr/employees/${emp.id}`} role="menuitem">
                                      View Profile
                                    </Link>
                                    <Link href={`/hr/employees/${emp.id}/edit`} role="menuitem">
                                      Edit Employee
                                    </Link>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </section>
            </>
          )
        )}
      </div>
    </HRAppShell>
  );
}
