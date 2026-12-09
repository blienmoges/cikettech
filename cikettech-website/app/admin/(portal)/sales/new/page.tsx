import { adminGet } from "../../../../lib/admin-server";
import SaleForm from "../SaleForm";
import type { CustomerOption, InventoryOption, Warehouse } from "../../_enterprise/types";

export const metadata = {
  title: "Add Sale | CIKETTECH Admin",
  description: "Create a customer sale.",
};

export default async function NewSalePage() {
  const [customers, inventoryItems, warehouses] = await Promise.all([
    adminGet<CustomerOption[]>("/api/admin/customers"),
    adminGet<InventoryOption[]>("/api/admin/inventory"),
    adminGet<Warehouse[]>("/api/admin/warehouses"),
  ]);
  return <SaleForm customers={customers} inventoryItems={inventoryItems} warehouses={warehouses} />;
}
