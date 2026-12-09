import { adminGet } from "../../../../lib/admin-server";
import type { SupplierOption, Warehouse } from "../../_enterprise/types";
import InventoryForm from "../InventoryForm";

export const metadata = {
  title: "Add Inventory Item | CIKETTECH Admin",
  description: "Add an item to inventory.",
};

export default async function NewInventoryPage() {
  const [suppliers, warehouses] = await Promise.all([
    adminGet<SupplierOption[]>("/api/admin/suppliers").catch(() => []),
    adminGet<Warehouse[]>("/api/admin/warehouses"),
  ]);
  return <InventoryForm suppliers={suppliers} warehouses={warehouses} />;
}
