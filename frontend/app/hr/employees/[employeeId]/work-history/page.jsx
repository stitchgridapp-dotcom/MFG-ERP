"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { DataTable, ErrorBanner, LoadingSkeleton } from "@/components/hr/HrPrimitives";

export default function EmployeeWorkHistoryPage() {
  const { employeeId } = useParams();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch(`/hr/employees/${employeeId}/work-history`)
      .then(setRows)
      .catch((err) => setError(err.message || "Unable to load work history."))
      .finally(() => setLoading(false));
  }, [employeeId]);

  const columns = [
    { key: "effectiveDate", label: "Effective Date", render: (r) => new Date(r.effectiveDate).toLocaleDateString("en-IN") },
    { key: "eventType", label: "Event" },
    { key: "departmentName", label: "Department" },
    { key: "designation", label: "Designation" },
    { key: "notes", label: "Notes" }
  ];

  return (
    <HRAppShell
      title="Employee Work History"
      subtitle="Historical employment milestones, role changes and department transfers."
      actions={
        <Link href={`/hr/employees/${employeeId}`} className="hr-btn-secondary">
          Back to Profile
        </Link>
      }
    >
      <ErrorBanner message={error} />
      <section className="hr-card">
        {loading ? <LoadingSkeleton rows={4} /> : <DataTable columns={columns} rows={rows} emptyTitle="No work history recorded" />}
      </section>
    </HRAppShell>
  );
}
