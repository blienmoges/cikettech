import { adminGet } from "../../../lib/admin-server";
import type { EnterpriseSettings, ProfitAndLoss } from "../_enterprise/types";
import ProfitLoss from "./ProfitLoss";

export const metadata = {
  title: "Profit & Loss | CIKETTECH Admin",
  description: "Revenue, costs, and profit for a period.",
};

function isDate(value?: string) {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const params = await searchParams;
  const now = new Date();
  const from = isDate(params.from) ? params.from! : `${now.getFullYear()}-01-01`;
  const to = isDate(params.to) ? params.to! : now.toISOString().slice(0, 10);
  const [report, settings] = await Promise.all([
    adminGet<ProfitAndLoss>(`/api/admin/enterprise/profit-loss?from=${from}&to=${to}`),
    adminGet<EnterpriseSettings>("/api/admin/enterprise/settings").catch(() => null),
  ]);
  return <ProfitLoss report={report} from={from} to={to} company={settings?.company_name || "CIKETTECH"} currency={settings?.currency || ""} />;
}
