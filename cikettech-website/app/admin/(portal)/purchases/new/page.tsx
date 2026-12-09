import { adminGet } from "../../../../lib/admin-server";
import PurchaseForm from "../PurchaseForm";
import type { InventoryOption, SupplierOption, Warehouse } from "../../_enterprise/types";

export const metadata = {
  title: "Add Purchase | CIKETTECH Admin",
  description: "Create a supplier purchase.",
};

export default async function NewPurchasePage() {
  const [suppliers, inventoryItems, warehouses] = await Promise.all([
    adminGet<SupplierOption[]>("/api/admin/suppliers"),
    adminGet<InventoryOption[]>("/api/admin/inventory"),
    adminGet<Warehouse[]>("/api/admin/warehouses"),
  ]);
  return <PurchaseForm suppliers={suppliers} inventoryItems={inventoryItems} warehouses={warehouses} />;
}
