"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays, ChevronLeft, ChevronRight, Clock3, FileText,
  History, Pencil, ListChecks, UserRound
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import HRAppShell from "@/components/hr/HRAppShell";
import { ErrorBanner, LoadingSkeleton } from "@/components/hr/HrPrimitives";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const toKey = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};
const initials = (name = "") => name.split(/\\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "EM";

export default function EmployeeDailyTasksCalendar({ employeeId }) {
  const [employee, setEmployee] = useState(null);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(() => toKey(new Date()));

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [profile, dailyReports] = await Promise.all([
        apiFetch(`/hr/employees/${employeeId}`),
        apiFetch(`/hr/work-reports?employeeId=${encodeURIComponent(employeeId)}`)
      ]);
      setEmployee(profile);
      setReports(Array.isArray(dailyReports) ? dailyReports : []);
    } catch (err) {
      setError(err.message || "Unable to load this employee's daily task entries.");
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    if (employeeId) load();
  }, [employeeId, load]);

  const reportByDate = useMemo(() => {
    const map = new Map();
    reports.forEach((report) => {
      const key = typeof report.reportDate === "string" ? report.reportDate.slice(0, 10) : toKey(new Date(report.reportDate));
      map.set(key, report);
    });
    return map;
  }, [reports]);

  const calendarDays = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return { date, key: toKey(date), inMonth: date.getMonth() === month.getMonth() };
    });
  }, [month]);

  const selectedReport = reportByDate.get(selectedDate);
  const selected = new Date(`${selectedDate}T12:00:00`);
  const changeMonth = (amount) => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1));
  const changeSelectedDay = (amount) => {
    const next = new Date(`${selectedDate}T12:00:00`);
    next.setDate(next.getDate() + amount);
    setSelectedDate(toKey(next));
    setMonth(new Date(next.getFullYear(), next.getMonth(), 1));
  };
  const selectedLabel = selected.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  const entries = selectedReport
    ? (selectedReport.items?.length
        ? selectedReport.items.map((item) => item.title).filter(Boolean)
        : String(selectedReport.summary || "").split(/\\r?\\n/).map((line) => line.replace(/^\\s*[-•]\\s*/, "").trim()).filter(Boolean))
    : [];

  return (
    <HRAppShell title="Employee Daily Tasks" subtitle="View the daily task entries written by the employee.">
      <ErrorBanner message={error} onRetry={load} />
      {loading ? <LoadingSkeleton rows={6} /> : employee ? (
        <div className="hr-employee-daily-page">
          <section className="hr-employee-task-person">
            <div className="hr-employee-task-person-main">
              <span className="hr-employee-task-avatar">{initials(employee.fullName)}</span>
              <div className="hr-employee-task-person-copy">
                <h2>{employee.fullName}</h2>
                <p>{employee.employeeCode} · {employee.department?.code || employee.department?.name || "—"}{(employee.designationRef?.title || employee.designation) ? ` (${employee.designationRef?.title || employee.designation})` : ""}</p>
              </div>
            </div>
            <div className="hr-employee-task-actions">
              <Link href={`/hr/employees/${employeeId}/work-history`} className="hr-btn-secondary"><History size={16} /> Work History</Link>
              <Link href={`/hr/employees/${employeeId}/edit`} className="hr-btn-secondary"><Pencil size={16} /> Edit Employee</Link>
              <span className="hr-btn-primary hr-employee-task-current"><ListChecks size={16} /> Daily Tasks</span>
            </div>
          </section>

          <div className="hr-employee-task-layout">
            <section className="hr-card hr-employee-calendar-card">
              <div className="hr-employee-calendar-heading">
                <div className="hr-employee-month-switch">
                  <button type="button" className="hr-employee-icon-btn" onClick={() => changeMonth(-1)} aria-label="Previous month"><ChevronLeft size={19} /></button>
                  <h2>{MONTHS[month.getMonth()]} {month.getFullYear()}</h2>
                  <button type="button" className="hr-employee-icon-btn" onClick={() => changeMonth(1)} aria-label="Next month"><ChevronRight size={19} /></button>
                </div>
                <button type="button" className="hr-btn-secondary hr-employee-today" onClick={() => { const today = new Date(); setMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setSelectedDate(toKey(today)); }}>
                  <CalendarDays size={16} /> Today
                </button>
              </div>
              <div className="hr-employee-calendar-grid" role="grid" aria-label="Employee daily task calendar">
                {WEEKDAYS.map((day) => <span className="hr-employee-weekday" key={day}>{day}</span>)}
                {calendarDays.map(({ date, key, inMonth }) => {
                  const hasReport = reportByDate.has(key);
                  const isSelected = key === selectedDate;
                  return (
                    <button
                      type="button"
                      role="gridcell"
                      aria-selected={isSelected}
                      key={key}
                      onClick={() => setSelectedDate(key)}
                      className={`hr-employee-calendar-day ${inMonth ? "" : "is-outside"} ${isSelected ? "is-selected" : ""} ${hasReport ? "has-entry" : ""}`}
                    >
                      <span>{date.getDate()}</span>
                      {hasReport && <i aria-label="Task entry available" />}
                    </button>
                  );
                })}
              </div>
              <div className="hr-employee-calendar-legend"><span /> Task entry available</div>
            </section>

            <section className="hr-card hr-employee-daily-entry-card">
              <div className="hr-employee-entry-heading">
                <div>
                  <span className="hr-employee-entry-eyebrow">Daily Task Entry</span>
                  <h2>{selectedLabel}</h2>
                </div>
                <div className="hr-employee-day-switch">
                  <button type="button" className="hr-employee-icon-btn" onClick={() => changeSelectedDay(-1)} aria-label="Previous day"><ChevronLeft size={18} /></button>
                  <button type="button" className="hr-employee-icon-btn" onClick={() => changeSelectedDay(1)} aria-label="Next day"><ChevronRight size={18} /></button>
                </div>
              </div>
              {selectedReport ? (
                <div className="hr-employee-entry-panel">
                  <div className="hr-employee-entry-panel-title"><FileText size={19} /><strong>Employee Task (Written by Employee)</strong></div>
                  {entries.length ? (
                    <ul className="hr-employee-entry-list">{entries.map((entry, index) => <li key={`${index}-${entry}`}>{entry}</li>)}</ul>
                  ) : <p className="hr-employee-entry-summary">{selectedReport.summary}</p>}
                  <div className="hr-employee-entry-date"><Clock3 size={16} /> Added on: {new Date(selectedReport.createdAt || selectedReport.updatedAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</div>
                </div>
              ) : (
                <div className="hr-employee-entry-empty">
                  <CalendarDays size={25} />
                  <strong>No daily task entry</strong>
                  <p>This employee has not written a task for this date.</p>
                </div>
              )}
            </section>
          </div>
        </div>
      ) : null}
    </HRAppShell>
  );
}
