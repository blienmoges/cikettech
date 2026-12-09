import { adminGet } from "../../../lib/admin-server";
import Overview, { type DashboardData } from "./Overview";

export const metadata = {
  title: "Overview | CIKETTECH Admin",
  description: "Live summary of sales, finance, stock, purchasing, and people.",
};

export default async function OverviewPage() {
  const data = await adminGet<DashboardData>("/api/admin/enterprise/dashboard");
  return <Overview data={data} />;
}
