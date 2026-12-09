import { notFound } from "next/navigation";
import { adminGet } from "../../../../../lib/admin-server";
import PurchaseForm from "../../PurchaseForm";
import type { PurchaseDetails } from "../PurchaseDetail";
import type { InventoryOption, SupplierOption, Warehouse } from "../../../_enterprise/types";

export const metadata = {
  title: "Edit Purchase | CIKETTECH Admin",
  description: "Update a supplier purchase.",
};

export default async function EditPurchasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [purchase, suppliers, inventoryItems, warehouses] = await Promise.all([
    adminGet<PurchaseDetails>(`/api/admin/purchases/${encodeURIComponent(id)}`),
    adminGet<SupplierOption[]>("/api/admin/suppliers"),
    adminGet<InventoryOption[]>("/api/admin/inventory"),
    adminGet<Warehouse[]>("/api/admin/warehouses"),
  ]);
  if (purchase.status === "Received" || purchase.status === "Cancelled") notFound();
  return <PurchaseForm purchase={purchase} suppliers={suppliers} inventoryItems={inventoryItems} warehouses={warehouses} />;
}
