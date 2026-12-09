import { adminGet } from "../../../../../lib/admin-server";
import type { SupplierOption, Warehouse } from "../../../_enterprise/types";
import InventoryForm from "../../InventoryForm";
import type { InventoryItem } from "../../InventoryList";

export const metadata = {
  title: "Edit Inventory Item | CIKETTECH Admin",
  description: "Update an inventory item.",
};

export default async function EditInventoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [item, suppliers, warehouses] = await Promise.all([
    adminGet<InventoryItem>(`/api/admin/inventory/${encodeURIComponent(id)}`),
    adminGet<SupplierOption[]>("/api/admin/suppliers").catch(() => []),
    adminGet<Warehouse[]>("/api/admin/warehouses"),
  ]);
  return <InventoryForm item={item} suppliers={suppliers} warehouses={warehouses} />;
}
