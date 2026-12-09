import { adminGet } from "../../../../lib/admin-server";
import InventoryDetail, { type InventoryItemDetails } from "./InventoryDetail";

export const metadata = {
  title: "Inventory Item | CIKETTECH Admin",
  description: "View inventory item details and stock by warehouse.",
};

export default async function InventoryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = await adminGet<InventoryItemDetails>(`/api/admin/inventory/${encodeURIComponent(id)}`);
  return <InventoryDetail item={item} />;
}
