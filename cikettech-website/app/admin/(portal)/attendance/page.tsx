import { adminGet } from "../../../lib/admin-server";
import type { AttendanceRow, AttendanceSummary } from "../_enterprise/types";
import Attendance from "./Attendance";

export const metadata = {
  title: "Attendance | CIKETTECH Admin",
  description: "Daily attendance register and monthly summary.",
};

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ date?: string; month?: string }> }) {
  const params = await searchParams;
  const dateQuery = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? `?date=${params.date}` : "";
  const register = await adminGet<{ date: string; statuses: string[]; register: AttendanceRow[] }>(`/api/admin/attendance${dateQuery}`);
  const month = params.month && /^\d{4}-\d{2}$/.test(params.month) ? params.month : register.date.slice(0, 7);
  const summary = await adminGet<AttendanceSummary>(`/api/admin/attendance/summary?month=${month}`);
  return <Attendance key={register.date} date={register.date} statuses={register.statuses} register={register.register} summary={summary} />;
}
