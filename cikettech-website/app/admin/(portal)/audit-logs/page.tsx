import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getServerApiBase } from "../../../lib/api";
import AuditLogs, { type AuditLogEntry } from "./AuditLogs";

export const metadata = {
  title: "Audit Logs | CIKETTECH Admin",
  description: "Review enterprise administration activity.",
};

type AuditLogResponse = {
  items: AuditLogEntry[];
  total: number;
  limit: number;
  offset: number;
};

export default async function AuditLogsPage() {
  const token = (await cookies()).get("cikettech_admin_session")?.value;
  if (!token) redirect("/admin/login");
  const response = await fetch(`${getServerApiBase()}/api/admin/audit-logs?limit=50&offset=0`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (response.status === 401) redirect("/admin/login");
  if (response.status === 403) notFound();
  if (!response.ok) throw new Error(`Could not load audit logs (${response.status}).`);
  const initialData: AuditLogResponse = await response.json();
  return <AuditLogs initialData={initialData} />;
}
