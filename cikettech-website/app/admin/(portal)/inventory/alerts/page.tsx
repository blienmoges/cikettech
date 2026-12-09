import { adminGet } from "../../../../lib/admin-server";
import type { SupplierOption, Warehouse } from "../../_enterprise/types";
import StockAlerts, { type StockAlert } from "./StockAlerts";

export const metadata = {
  title: "Stock Alerts | CIKETTECH Admin",
  description: "Items at or below their reorder point.",
};

export default async function StockAlertsPage() {
  const [alerts, suppliers, warehouses] = await Promise.all([
    adminGet<StockAlert[]>("/api/admin/inventory/alerts"),
    adminGet<SupplierOption[]>("/api/admin/suppliers").catch(() => []),
    adminGet<Warehouse[]>("/api/admin/warehouses"),
  ]);
  return <StockAlerts alerts={alerts} suppliers={suppliers} warehouses={warehouses.filter((w) => w.is_active)} />;
}
