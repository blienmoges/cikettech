import { apiGet } from "../../../lib/server-content";
import SalesList, { type Sale } from "./SalesList";

export const metadata = {
  title: "Sales | CIKETTECH Admin",
  description: "Manage customer sales and inventory.",
};

export default async function SalesPage() {
  const sales = await apiGet<Sale[]>("/api/admin/sales");
  return <SalesList sales={sales} />;
}
