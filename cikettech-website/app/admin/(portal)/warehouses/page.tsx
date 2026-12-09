import { adminGet } from "../../../lib/admin-server";
import type { Warehouse } from "../_enterprise/types";
import WarehousesList from "./WarehousesList";

export const metadata = {
  title: "Warehouses | CIKETTECH Admin",
  description: "Manage stock locations.",
};

export default async function WarehousesPage() {
  const warehouses = await adminGet<Warehouse[]>("/api/admin/warehouses");
  return <WarehousesList warehouses={warehouses} />;
}
