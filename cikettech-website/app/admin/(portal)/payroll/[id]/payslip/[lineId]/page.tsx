import { notFound } from "next/navigation";
import { adminGet } from "../../../../../../lib/admin-server";
import type { EnterpriseSettings, PayrollRun } from "../../../../_enterprise/types";
import Payslip from "./Payslip";

export const metadata = {
  title: "Payslip | CIKETTECH Admin",
  description: "Printable employee payslip.",
};

export default async function PayslipPage({ params }: { params: Promise<{ id: string; lineId: string }> }) {
  const { id, lineId } = await params;
  const [run, settings] = await Promise.all([
    adminGet<PayrollRun>(`/api/admin/payroll/${encodeURIComponent(id)}`),
    adminGet<EnterpriseSettings>("/api/admin/enterprise/settings").catch(() => null),
  ]);
  const line = run.lines.find((entry) => entry.id === lineId);
  if (!line) notFound();
  return <Payslip run={run} line={line} settings={settings} />;
}
