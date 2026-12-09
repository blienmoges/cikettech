import { adminGet } from "../../../lib/admin-server";
import type { EmployeeOption, LeaveBalance, LeaveRequest } from "../_enterprise/types";
import Leave from "./Leave";

export const metadata = {
  title: "Leave | CIKETTECH Admin",
  description: "Leave requests and balances.",
};

export default async function LeavePage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const { year } = await searchParams;
  const yearQuery = year && /^\d{4}$/.test(year) ? `?year=${year}` : "";
  const [requests, meta, balances, employees] = await Promise.all([
    adminGet<LeaveRequest[]>("/api/admin/leave"),
    adminGet<{ types: string[]; statuses: string[] }>("/api/admin/leave/meta"),
    adminGet<{ year: string; balances: LeaveBalance[] }>(`/api/admin/leave/balances${yearQuery}`),
    adminGet<EmployeeOption[]>("/api/admin/employees").catch(() => []),
  ]);
  return (
    <Leave
      requests={requests}
      types={meta.types}
      year={balances.year}
      balances={balances.balances}
      employees={employees.filter((employee) => employee.status !== "Inactive")}
    />
  );
}
