import { adminGet } from "../../../lib/admin-server";
import ReportsDashboard, { type ReportData } from "./ReportsDashboard";

export const metadata = {
  title: "Reports | CIKETTECH Admin",
  description: "Review enterprise management summaries.",
};

function isDate(value?: string) {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

/** The date range lives in the URL (?from=YYYY-MM-DD&to=YYYY-MM-DD) so it survives refreshes. */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const params = await searchParams;
  const from = isDate(params.from) ? params.from! : "";
  const to = isDate(params.to) ? params.to! : "";
  const invalidRange = Boolean(from && to && from > to);

  const query = new URLSearchParams();
  if (from && !invalidRange) query.set("from", from);
  if (to && !invalidRange) query.set("to", to);
  const report = await adminGet<ReportData>(`/api/admin/reports${query.size ? `?${query}` : ""}`);

  return (
    <ReportsDashboard
      key={`${from}|${to}`}
      report={report}
      initialFrom={from}
      initialTo={to}
      rangeError={invalidRange ? "The From date is after the To date, so the report shows all time. Swap the dates and apply again." : ""}
    />
  );
}
