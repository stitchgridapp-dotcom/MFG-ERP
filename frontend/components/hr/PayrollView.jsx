"use client";

import { useCallback, useEffect, useState } from "react";
import { Wallet, Layers, FileCheck2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import {
  DataTable,
  ErrorBanner,
  LoadingSkeleton,
  StatCard,
  StatusBadge,
  SubNavTabs
} from "@/components/hr/HrPrimitives";

const PAYROLL_TABS = [
  { href: "/hr/payroll", label: "Overview" },
  { href: "/hr/payroll/salary-structures", label: "Salary Structures" },
  { href: "/hr/payroll/components", label: "Components" },
  { href: "/hr/payroll/monthly", label: "Monthly Payroll" },
  { href: "/hr/payroll/processing", label: "Processing" },
  { href: "/hr/payroll/payslips", label: "Payslips" },
  { href: "/hr/payroll/history", label: "History" }
];

export default function PayrollView({ view = "overview" }) {
  const [summary, setSummary] = useState(null);
  const [structures, setStructures] = useState([]);
  const [components, setComponents] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [payslips, setPayslips] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [periodForm, setPeriodForm] = useState({ code: "", label: "", periodStart: "", periodEnd: "" });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [sum, str, comp, per, slips, hist] = await Promise.all([
        apiFetch("/hr/payroll/summary"),
        apiFetch("/hr/payroll/salary-structures"),
        apiFetch("/hr/payroll/components"),
        apiFetch("/hr/payroll/periods"),
        apiFetch("/hr/payroll/payslips"),
        apiFetch("/hr/payroll/history")
      ]);
      setSummary(sum);
      setStructures(str || []);
      setComponents(comp || []);
      setPeriods(per || []);
      setPayslips(slips || []);
      setHistory(hist || []);
    } catch (err) {
      setError(err.message || "Unable to load payroll data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createPeriod(e) {
    e.preventDefault();
    try {
      await apiFetch("/hr/payroll/periods", { method: "POST", body: JSON.stringify(periodForm) });
      setPeriodForm({ code: "", label: "", periodStart: "", periodEnd: "" });
      await load();
    } catch (err) {
      setError(err.message || "Failed to create payroll period.");
    }
  }

  async function prepareRun(payrollPeriodId) {
    try {
      await apiFetch("/hr/payroll/runs", { method: "POST", body: JSON.stringify({ payrollPeriodId }) });
      await load();
    } catch (err) {
      setError(err.message || "Failed to prepare payroll run.");
    }
  }

  async function finalizeRun(runId) {
    try {
      await apiFetch(`/hr/payroll/runs/${runId}/finalize`, { method: "POST" });
      await load();
    } catch (err) {
      setError(err.message || "Failed to finalize payroll run.");
    }
  }

  const activeHref = view === "overview" ? "/hr/payroll" : `/hr/payroll/${view}`;

  return (
    <HRAppShell
      title="Payroll & Salary"
      subtitle="HR prepares salary structures and payroll runs; Accounts owns final financial disbursement."
    >
      <SubNavTabs items={PAYROLL_TABS} activeHref={activeHref} />
      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <>
          {view === "overview" && (
            <div className="hr-kpi-grid">
              <StatCard label="Active Structures" value={summary?.activeStructures ?? 0} icon={Layers} href="/hr/payroll/salary-structures" />
              <StatCard label="Payroll Periods" value={summary?.periodsCount ?? 0} icon={Wallet} href="/hr/payroll/monthly" />
              <StatCard label="Issued Payslips" value={summary?.payslipsCount ?? 0} icon={FileCheck2} href="/hr/payroll/payslips" />
            </div>
          )}

          {(view === "monthly" || view === "processing") && (
            <form className="hr-card" onSubmit={createPeriod}>
              <div className="hr-card-header"><h2>Create Payroll Period</h2></div>
              <div className="hr-form-grid">
                <div className="hr-form-control">
                  <label htmlFor="pp-code">Code *</label>
                  <input id="pp-code" className="hr-input" required placeholder="2026-12" value={periodForm.code} onChange={(e) => setPeriodForm({ ...periodForm, code: e.target.value })} />
                </div>
                <div className="hr-form-control">
                  <label htmlFor="pp-label">Label *</label>
                  <input id="pp-label" className="hr-input" required placeholder="December 2026" value={periodForm.label} onChange={(e) => setPeriodForm({ ...periodForm, label: e.target.value })} />
                </div>
                <div className="hr-form-control">
                  <label htmlFor="pp-start">Start *</label>
                  <input id="pp-start" type="date" className="hr-input" required value={periodForm.periodStart} onChange={(e) => setPeriodForm({ ...periodForm, periodStart: e.target.value })} />
                </div>
                <div className="hr-form-control">
                  <label htmlFor="pp-end">End *</label>
                  <input id="pp-end" type="date" className="hr-input" required value={periodForm.periodEnd} onChange={(e) => setPeriodForm({ ...periodForm, periodEnd: e.target.value })} />
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button type="submit" className="hr-btn-primary">Add Period</button>
              </div>
            </form>
          )}

          <section className="hr-card">
            {view === "salary-structures" && (
              <DataTable
                columns={[
                  { key: "code", label: "Code", render: (r) => <span className="hr-mono">{r.code}</span> },
                  { key: "name", label: "Structure Name" },
                  { key: "isActive", label: "Status", render: (r) => <StatusBadge status={r.isActive ? "ACTIVE" : "INACTIVE"} /> }
                ]}
                rows={structures}
                emptyTitle="No salary structures defined"
              />
            )}

            {view === "components" && (
              <DataTable
                columns={[
                  { key: "code", label: "Code", render: (r) => <span className="hr-mono">{r.code}</span> },
                  { key: "name", label: "Component" },
                  { key: "componentType", label: "Type" },
                  { key: "calculationType", label: "Calc" },
                  { key: "defaultValue", label: "Default", align: "right" }
                ]}
                rows={components}
                emptyTitle="No salary components configured"
              />
            )}

            {(view === "monthly" || view === "processing") && (
              <DataTable
                columns={[
                  { key: "code", label: "Period", render: (r) => <span className="hr-mono">{r.code}</span> },
                  { key: "label", label: "Label" },
                  { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
                  {
                    key: "actions",
                    label: "Action",
                    align: "right",
                    render: (r) =>
                      r.status === "OPEN" ? (
                        <button type="button" className="hr-btn-primary hr-btn-sm" onClick={() => prepareRun(r.id)}>
                          Prepare Payroll Run
                        </button>
                      ) : "Locked"
                  }
                ]}
                rows={periods}
                emptyTitle="No payroll periods created"
              />
            )}

            {view === "payslips" && (
              <DataTable
                columns={[
                  { key: "slipNumber", label: "Slip #", render: (r) => <span className="hr-mono">{r.slipNumber}</span> },
                  { key: "employee", label: "Employee", render: (r) => r.employee?.fullName },
                  { key: "period", label: "Period", render: (r) => r.payrollRecord?.payrollPeriod?.label || "—" },
                  { key: "net", label: "Net Pay (INR)", align: "right", render: (r) => `₹${Number(r.payrollRecord?.netSalary || 0).toLocaleString("en-IN")}` }
                ]}
                rows={payslips}
                emptyTitle="No payslips issued yet"
              />
            )}

            {(view === "overview" || view === "history") && (
              <DataTable
                columns={[
                  { key: "period", label: "Period", render: (r) => r.payrollPeriod?.label || "—" },
                  { key: "totalGross", label: "Total Gross", align: "right", render: (r) => `₹${Number(r.totalGross || 0).toLocaleString("en-IN")}` },
                  { key: "totalNet", label: "Total Net", align: "right", render: (r) => `₹${Number(r.totalNet || 0).toLocaleString("en-IN")}` },
                  { key: "status", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
                  {
                    key: "action",
                    label: "Action",
                    align: "right",
                    render: (r) =>
                      r.status === "PREPARED" ? (
                        <button type="button" className="hr-btn-primary hr-btn-sm" onClick={() => finalizeRun(r.id)}>
                          Finalize
                        </button>
                      ) : "—"
                  }
                ]}
                rows={history}
                emptyTitle="No payroll runs recorded"
              />
            )}
          </section>
        </>
      )}
    </HRAppShell>
  );
}
