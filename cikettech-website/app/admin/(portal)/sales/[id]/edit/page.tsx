import { notFound } from "next/navigation";
import { adminGet } from "../../../../../lib/admin-server";
import SaleForm from "../../SaleForm";
import type { SaleDetails } from "../SaleDetail";
import type { CustomerOption, InventoryOption, Warehouse } from "../../../_enterprise/types";

export const metadata = {
  title: "Edit Sale | CIKETTECH Admin",
  description: "Update a draft sale.",
};

export default async function EditSalePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [sale, customers, inventoryItems, warehouses] = await Promise.all([
    adminGet<SaleDetails>(`/api/admin/sales/${encodeURIComponent(id)}`),
    adminGet<CustomerOption[]>("/api/admin/customers"),
    adminGet<InventoryOption[]>("/api/admin/inventory"),
    adminGet<Warehouse[]>("/api/admin/warehouses"),
  ]);
  if (sale.status !== "Draft") notFound();
  return <SaleForm sale={sale} customers={customers} inventoryItems={inventoryItems} warehouses={warehouses} />;
}
