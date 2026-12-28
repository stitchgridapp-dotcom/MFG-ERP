"use client";

import { useParams } from "next/navigation";
import EmployeeDailyTasksCalendar from "@/components/hr/EmployeeDailyTasksCalendar";

export default function EmployeeTasksPage() {
  const { employeeId } = useParams();
  return <EmployeeDailyTasksCalendar employeeId={employeeId} />;
}
