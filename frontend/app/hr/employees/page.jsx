"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Filter, Plus, UserPlus, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import {
  DataTable,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge
} from "@/components/hr/HrPrimitives";

export default function EmployeesDirectoryPage() {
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

  function handleSort(colKey) {
    if (sortBy === colKey) {
      setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(colKey);
      setSortOrder("asc");
    }
    setPage(1);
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
        <Link href={`/hr/employees/${r.id}`} className="hr-btn-secondary hr-btn-sm">
          View
        </Link>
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
                <article className="hr-employee-mobile-card">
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
                  <div className="hr-employee-mobile-actions">
                    <StatusBadge status={employee.status} />
                    <Link href={`/hr/employees/${employee.id}`} className="hr-btn-secondary hr-btn-sm">
                      View
                    </Link>
                  </div>
                </article>
              );
            }}
          />
        )}

      </section>

    </HRAppShell>
  );
}
