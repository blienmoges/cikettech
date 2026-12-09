import { adminGet } from "../../../lib/admin-server";
import type { PayrollRunSummary } from "../_enterprise/types";
import PayrollRuns from "./PayrollRuns";

export const metadata = {
  title: "Payroll | CIKETTECH Admin",
  description: "Monthly payroll runs.",
};

export default async function PayrollPage() {
  const runs = await adminGet<PayrollRunSummary[]>("/api/admin/payroll");
  return <PayrollRuns runs={runs} />;
}
