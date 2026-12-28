"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Calculator,
  ChevronDown,
  ChevronRight,
  Cpu,
  Factory,
  HardHat,
  Layers,
  MoreHorizontal,
  Package,
  Plus,
  Scissors,
  Search,
  ShoppingBag,
  TrendingUp,
  Truck,
  Users,
  X
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner, LoadingSkeleton, StatusBadge } from "@/components/hr/HrPrimitives";
import "@/components/hr/departments.css";

const ORG_TABS = [
  { key: "departments", href: "/hr/departments", label: "Departments" },
  { key: "designations", href: "/hr/designations", label: "Designations" },
  { key: "reporting-structure", href: "/hr/reporting-structure", label: "Reporting Structure" }
];

export function formatDepartmentName(name = "") {
  const trimmed = String(name).trim();
  if (!trimmed) return "";
  if (trimmed.toUpperCase() === "HR") return "HR";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

export function DepartmentIcon({ name = "", size = 20 }) {
  const key = String(name).trim().toLowerCase();
  if (key.includes("account")) return <Calculator size={size} />;
  if (key.includes("dispatch")) return <Truck size={size} />;
  if (key === "hr" || key.includes("human")) return <Users size={size} />;
  if (key.includes("inventor")) return <Package size={size} />;
  if (key.includes("karigar")) return <HardHat size={size} />;
  if (key.includes("product")) return <Factory size={size} />;
  if (key.includes("sale")) return <TrendingUp size={size} />;
  if (key.includes("sampl")) return <Scissors size={size} />;
  if (key.includes("sourc")) return <ShoppingBag size={size} />;
  if (key.includes("tech")) return <Cpu size={size} />;
  return <Building2 size={size} />;
}

export default function DepartmentsView({ view = "departments" }) {
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [hierarchy, setHierarchy] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [openMenuId, setOpenMenuId] = useState(null);

  const [showDeptModal, setShowDeptModal] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [deptForm, setDeptForm] = useState({ code: "", name: "", description: "", isActive: true });
  const [savingDept, setSavingDept] = useState(false);

  const [showDesigModal, setShowDesigModal] = useState(false);
  const [editingDesig, setEditingDesig] = useState(null);
  const [desigForm, setDesigForm] = useState({ code: "", title: "", departmentId: "", level: 1, isActive: true });
  const [savingDesig, setSavingDesig] = useState(false);

  const menuWrapRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target)) {
        setOpenMenuId(null);
      }
    }
    function handleEsc(e) {
      if (e.key === "Escape") {
        setOpenMenuId(null);
        setShowDeptModal(false);
        setShowDesigModal(false);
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
    setLoading(true);
    setError("");
    try {
      const [depts, desigs, tree] = await Promise.all([
        apiFetch("/hr/departments"),
        apiFetch("/hr/designations"),
        view === "reporting-structure" ? apiFetch("/hr/reporting-structure") : Promise.resolve([])
      ]);
      setDepartments(Array.isArray(depts) ? depts : []);
      setDesignations(Array.isArray(desigs) ? desigs : []);
      setHierarchy(Array.isArray(tree) ? tree : []);
    } catch (err) {
      setError(err.message || "Unable to load organization data.");
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredDepartments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return departments.filter((d) => {
      if (statusFilter === "ACTIVE" && !d.isActive) return false;
      if (statusFilter === "INACTIVE" && d.isActive) return false;
      if (!q) return true;
      return (
        String(d.name || "").toLowerCase().includes(q) ||
        String(d.code || "").toLowerCase().includes(q)
      );
    });
  }, [departments, search, statusFilter]);

  const filteredDesignations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return designations.filter((d) => {
      if (statusFilter === "ACTIVE" && !d.isActive) return false;
      if (statusFilter === "INACTIVE" && d.isActive) return false;
      if (!q) return true;
      return (
        String(d.title || "").toLowerCase().includes(q) ||
        String(d.code || "").toLowerCase().includes(q) ||
        String(d.department?.name || "").toLowerCase().includes(q)
      );
    });
  }, [designations, search, statusFilter]);

  const filteredHierarchy = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hierarchy.filter((emp) => {
      if (!q) return true;
      return (
        String(emp.fullName || "").toLowerCase().includes(q) ||
        String(emp.employeeCode || "").toLowerCase().includes(q) ||
        String(emp.department?.name || "").toLowerCase().includes(q) ||
        String(emp.designation || "").toLowerCase().includes(q)
      );
    });
  }, [hierarchy, search]);

  function openAddDepartment() {
    setEditingDept(null);
    setDeptForm({ code: "", name: "", description: "", isActive: true });
    setShowDeptModal(true);
  }

  function openEditDepartment(dept) {
    setEditingDept(dept);
    setDeptForm({
      code: dept.code || "",
      name: dept.name || "",
      description: dept.description || "",
      isActive: Boolean(dept.isActive)
    });
    setOpenMenuId(null);
    setShowDeptModal(true);
  }

  async function saveDepartment(e) {
    e.preventDefault();
    setSavingDept(true);
    setError("");
    try {
      const payload = {
        code: editingDept?.code || deptForm.name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, ""),
        name: deptForm.name.trim(),
        isActive: deptForm.isActive
      };
      if (editingDept) {
        await apiFetch(`/hr/departments/${editingDept.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
      } else {
        await apiFetch("/hr/departments", {
          method: "POST",
          body: JSON.stringify(payload)
        });
      }
      setShowDeptModal(false);
      await load();
    } catch (err) {
      setError(err.message || "Unable to save department.");
    } finally {
      setSavingDept(false);
    }
  }

  async function toggleDepartmentStatus(dept) {
    setOpenMenuId(null);
    setError("");
    try {
      await apiFetch(`/hr/departments/${dept.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !dept.isActive })
      });
      await load();
    } catch (err) {
      setError(err.message || "Unable to update department status.");
    }
  }

  function openAddDesignation() {
    setEditingDesig(null);
    setDesigForm({ code: "", title: "", departmentId: "", level: 1, isActive: true });
    setShowDesigModal(true);
  }

  function openEditDesignation(desig) {
    setEditingDesig(desig);
    setDesigForm({
      code: desig.code || "",
      title: desig.title || "",
      departmentId: desig.departmentId || "",
      level: desig.level ?? 1,
      isActive: Boolean(desig.isActive)
    });
    setOpenMenuId(null);
    setShowDesigModal(true);
  }

  async function saveDesignation(e) {
    e.preventDefault();
    setSavingDesig(true);
    setError("");
    try {
      const payload = {
        code: desigForm.code.trim().toUpperCase(),
        title: desigForm.title.trim(),
        departmentId: desigForm.departmentId || null,
        level: Number(desigForm.level) || 1,
        isActive: desigForm.isActive
      };
      if (editingDesig) {
        await apiFetch(`/hr/designations/${editingDesig.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
      } else {
        await apiFetch("/hr/designations", {
          method: "POST",
          body: JSON.stringify(payload)
        });
      }
      setShowDesigModal(false);
      await load();
    } catch (err) {
      setError(err.message || "Unable to save designation.");
    } finally {
      setSavingDesig(false);
    }
  }

  async function deactivateDesignation(desig) {
    setOpenMenuId(null);
    setError("");
    try {
      await apiFetch(`/hr/designations/${desig.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err.message || "Unable to deactivate designation.");
    }
  }

  const primaryAction =
    view === "designations" ? (
      <button type="button" className="dept-primary-btn" onClick={openAddDesignation}>
        <Plus size={16} />
        <span>Add Designation</span>
      </button>
    ) : (
      <button type="button" className="dept-primary-btn" onClick={openAddDepartment}>
        <Plus size={16} />
        <span>Add Department</span>
      </button>
    );

  return (
    <HRAppShell
      title="Departments & Designations"
      subtitle="Manage garment manufacturing departments and their designations."
      mobileHidePageHeader
      actions={<div className="dept-desktop-only">{primaryAction}</div>}
    >
      <div className="dept-workspace" ref={menuWrapRef}>
        {/* 3 Pill Tabs */}
        <nav className="dept-tabs" aria-label="Organization sections">
          {ORG_TABS.map((tab) => (
            <Link
              key={tab.key}
              href={tab.href}
              className={`dept-tab ${view === tab.key ? "is-active" : ""}`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>

        {/* Mobile Primary Action Button */}
        <div className="dept-mobile-only">{primaryAction}</div>

        <ErrorBanner message={error} onRetry={load} />

        {/* DEPARTMENTS VIEW */}
        {view === "departments" && (
          <>
            <div className="dept-desktop-card">
              <div className="dept-toolbar">
                <label className="dept-search">
                  <Search size={17} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search departments..."
                  />
                </label>

                <div className="dept-status-select-wrap dept-desktop-only">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Filter by status"
                  >
                    <option value="ALL">All Status</option>
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                  <ChevronDown size={15} className="dept-select-chevron" />
                </div>
              </div>

              {loading ? (
                <LoadingSkeleton rows={6} />
              ) : filteredDepartments.length === 0 ? (
                <div className="dept-empty">No departments found.</div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="dept-table-wrap dept-desktop-only">
                    <table className="dept-table">
                      <thead>
                        <tr>
                          <th>Code</th>
                          <th>Department Name</th>
                          <th className="is-center">Employees</th>
                          <th className="is-center">Designations</th>
                          <th>Status</th>
                          <th className="is-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredDepartments.map((d) => (
                          <tr key={d.id}>
                            <td className="dept-code-cell">{String(d.code || "").toUpperCase()}</td>
                            <td>
                              <Link href={`/hr/departments/${d.id}`} className="dept-name-link">
                                {formatDepartmentName(d.name)}
                              </Link>
                            </td>
                            <td className="is-center">{d._count?.employees ?? 0}</td>
                            <td className="is-center">{d._count?.designations ?? 0}</td>
                            <td>
                              <StatusBadge status={d.isActive ? "ACTIVE" : "INACTIVE"} />
                            </td>
                            <td className="is-right dept-action-cell">
                              <button
                                type="button"
                                className="dept-dots-btn"
                                aria-label={`Actions for ${d.name}`}
                                onClick={() => setOpenMenuId((cur) => (cur === d.id ? null : d.id))}
                              >
                                <MoreHorizontal size={18} />
                              </button>
                              {openMenuId === d.id && (
                                <div className="dept-row-menu" role="menu">
                                  <Link href={`/hr/departments/${d.id}`} role="menuitem">
                                    View Employees
                                  </Link>
                                  <button type="button" role="menuitem" onClick={() => openEditDepartment(d)}>
                                    Edit Department
                                  </button>
                                  <button type="button" role="menuitem" onClick={() => toggleDepartmentStatus(d)}>
                                    {d.isActive ? "Deactivate" : "Activate"}
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card List (No Active badge, no 3-dot menu) */}
                  <div className="dept-mobile-list dept-mobile-only">
                    {filteredDepartments.map((d) => (
                      <Link href={`/hr/departments/${d.id}`} className="dept-mobile-card" key={d.id}>
                        <span className="dept-icon-box">
                          <DepartmentIcon name={d.name} size={20} />
                        </span>
                        <div className="dept-mobile-card-copy">
                          <strong>{formatDepartmentName(d.name)}</strong>
                          <div className="dept-mobile-card-counts">
                            <span>
                              <Users size={13} />
                              {d._count?.employees ?? 0} Employees
                            </span>
                            <span className="dept-count-sep">|</span>
                            <span className="dept-designations-count">
                              <Layers size={13} />
                              {d._count?.designations ?? 0} Designations
                            </span>
                          </div>
                        </div>
                        <ChevronRight size={18} className="dept-mobile-chevron" />
                      </Link>
                    ))}
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {/* DESIGNATIONS VIEW */}
        {view === "designations" && (
          <div className="dept-desktop-card">
            <div className="dept-toolbar">
              <label className="dept-search">
                <Search size={17} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search designations..."
                />
              </label>

              <div className="dept-status-select-wrap dept-desktop-only">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by status"
                >
                  <option value="ALL">All Status</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
                <ChevronDown size={15} className="dept-select-chevron" />
              </div>
            </div>

            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : filteredDesignations.length === 0 ? (
              <div className="dept-empty">No designations configured.</div>
            ) : (
              <>
                <div className="dept-table-wrap dept-desktop-only">
                  <table className="dept-table">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Designation</th>
                        <th>Department</th>
                        <th className="is-center">Level</th>
                        <th className="is-center">Employees</th>
                        <th>Status</th>
                        <th className="is-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDesignations.map((dg) => (
                        <tr key={dg.id}>
                          <td className="dept-code-cell">{dg.code}</td>
                          <td className="dept-bold-cell">{dg.title}</td>
                          <td>{dg.department ? formatDepartmentName(dg.department.name) : "Global"}</td>
                          <td className="is-center">{dg.level}</td>
                          <td className="is-center">{dg._count?.employees ?? 0}</td>
                          <td>
                            <StatusBadge status={dg.isActive ? "ACTIVE" : "INACTIVE"} />
                          </td>
                          <td className="is-right dept-action-cell">
                            <button
                              type="button"
                              className="dept-dots-btn"
                              aria-label={`Actions for ${dg.title}`}
                              onClick={() => setOpenMenuId((cur) => (cur === dg.id ? null : dg.id))}
                            >
                              <MoreHorizontal size={18} />
                            </button>
                            {openMenuId === dg.id && (
                              <div className="dept-row-menu" role="menu">
                                <button type="button" role="menuitem" onClick={() => openEditDesignation(dg)}>
                                  Edit Designation
                                </button>
                                {dg.isActive && (
                                  <button type="button" role="menuitem" onClick={() => deactivateDesignation(dg)}>
                                    Deactivate
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="dept-mobile-list dept-mobile-only">
                  {filteredDesignations.map((dg) => (
                    <div className="dept-mobile-card" key={dg.id} onClick={() => openEditDesignation(dg)}>
                      <span className="dept-icon-box">
                        <Layers size={19} />
                      </span>
                      <div className="dept-mobile-card-copy">
                        <strong>{dg.title}</strong>
                        <div className="dept-mobile-card-counts">
                          <span>{dg.department ? formatDepartmentName(dg.department.name) : "Global"}</span>
                          <span className="dept-count-sep">&bull;</span>
                          <span>Level {dg.level}</span>
                        </div>
                      </div>
                      <StatusBadge status={dg.isActive ? "ACTIVE" : "INACTIVE"} />
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* REPORTING STRUCTURE VIEW */}
        {view === "reporting-structure" && (
          <div className="dept-desktop-card">
            <div className="dept-toolbar">
              <label className="dept-search">
                <Search size={17} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search employees or departments..."
                />
              </label>
            </div>

            {loading ? (
              <LoadingSkeleton rows={5} />
            ) : filteredHierarchy.length === 0 ? (
              <div className="dept-empty">No active reporting relationships found.</div>
            ) : (
              <>
                <div className="dept-table-wrap dept-desktop-only">
                  <table className="dept-table">
                    <thead>
                      <tr>
                        <th>Employee ID</th>
                        <th>Employee Name</th>
                        <th>Designation</th>
                        <th>Department</th>
                        <th>Reporting Manager</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredHierarchy.map((emp) => (
                        <tr key={emp.id}>
                          <td className="dept-code-cell">{emp.employeeCode}</td>
                          <td>
                            <Link href={`/hr/employees/${emp.id}`} className="dept-name-link">
                              {emp.fullName}
                            </Link>
                          </td>
                          <td>{emp.designationRef?.title || emp.designation || "—"}</td>
                          <td>{emp.department ? formatDepartmentName(emp.department.name) : "—"}</td>
                          <td>
                            {emp.manager ? (
                              <Link href={`/hr/employees/${emp.manager.id}`} className="dept-name-link">
                                {emp.manager.fullName}
                              </Link>
                            ) : (
                              "—"
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="dept-mobile-list dept-mobile-only">
                  {filteredHierarchy.map((emp) => (
                    <Link href={`/hr/employees/${emp.id}`} className="dept-mobile-card" key={emp.id}>
                      <span className="dept-icon-box">
                        <Users size={19} />
                      </span>
                      <div className="dept-mobile-card-copy">
                        <strong>{emp.fullName}</strong>
                        <div className="dept-mobile-card-counts">
                          <span>{emp.employeeCode}</span>
                          <span className="dept-count-sep">&bull;</span>
                          <span>{emp.designationRef?.title || emp.designation || "—"}</span>
                        </div>
                      </div>
                      <ChevronRight size={18} className="dept-mobile-chevron" />
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Department Modal */}
      {showDeptModal && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label={editingDept ? "Edit Department" : "Add Department"}>
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>{editingDept ? "Edit Department" : "Add Department"}</h3>
              <button type="button" className="leave-popover-close" onClick={() => setShowDeptModal(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveDepartment} className="dt-modal-form">
              <label className="leave-popover-field">
                <span className="leave-popover-label">Department Name *</span>
                <input
                  type="text"
                  required
                  placeholder="Production"
                  value={deptForm.name}
                  onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                />
              </label>
              <label className="dept-checkbox-inline">
                <input
                  type="checkbox"
                  checked={deptForm.isActive}
                  onChange={(e) => setDeptForm({ ...deptForm, isActive: e.target.checked })}
                />
                <span>Active department</span>
              </label>
              <div className="leave-popover-footer">
                <button type="button" className="leave-popover-clear" onClick={() => setShowDeptModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="leave-popover-apply" disabled={savingDept}>
                  {savingDept ? "Saving..." : editingDept ? "Save Changes" : "Create Department"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Designation Modal */}
      {showDesigModal && (
        <div className="dt-modal-backdrop" role="dialog" aria-modal="true" aria-label={editingDesig ? "Edit Designation" : "Add Designation"}>
          <div className="dt-modal">
            <div className="dt-modal-head">
              <h3>{editingDesig ? "Edit Designation" : "Add Designation"}</h3>
              <button type="button" className="leave-popover-close" onClick={() => setShowDesigModal(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={saveDesignation} className="dt-modal-form">
              <div className="dt-modal-grid">
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Code *</span>
                  <input
                    type="text"
                    required
                    placeholder="PROD-SUP"
                    value={desigForm.code}
                    onChange={(e) => setDesigForm({ ...desigForm, code: e.target.value })}
                  />
                </label>
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Title *</span>
                  <input
                    type="text"
                    required
                    placeholder="Production Supervisor"
                    value={desigForm.title}
                    onChange={(e) => setDesigForm({ ...desigForm, title: e.target.value })}
                  />
                </label>
              </div>
              <div className="dt-modal-grid">
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Department</span>
                  <select
                    className="hr-select"
                    value={desigForm.departmentId}
                    onChange={(e) => setDesigForm({ ...desigForm, departmentId: e.target.value })}
                  >
                    <option value="">Global</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {formatDepartmentName(d.name)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="leave-popover-field">
                  <span className="leave-popover-label">Level</span>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={desigForm.level}
                    onChange={(e) => setDesigForm({ ...desigForm, level: e.target.value })}
                  />
                </label>
              </div>
              <div className="leave-popover-footer">
                <button type="button" className="leave-popover-clear" onClick={() => setShowDesigModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="leave-popover-apply" disabled={savingDesig}>
                  {savingDesig ? "Saving..." : editingDesig ? "Save Changes" : "Save Designation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </HRAppShell>
  );
}
