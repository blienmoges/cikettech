import { adminGet } from "../../../../lib/admin-server";
import type { PayrollRun } from "../../_enterprise/types";
import PayrollRunView from "./PayrollRunView";

export const metadata = {
  title: "Payroll Run | CIKETTECH Admin",
  description: "Payroll lines, approval, and payment.",
};

export default async function PayrollRunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const run = await adminGet<PayrollRun>(`/api/admin/payroll/${encodeURIComponent(id)}`);
  return <PayrollRunView key={run.updated_at} payroll={run} />;
}
