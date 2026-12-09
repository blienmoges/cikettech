import { apiGet } from "../../../lib/server-content";
import InventoryList, { type InventoryItem } from "./InventoryList";

export const metadata = {
  title: "Inventory | CIKETTECH Admin",
  description: "Manage products and components in inventory.",
};

export default async function InventoryPage() {
  const items = await apiGet<InventoryItem[]>("/api/admin/inventory");
  return <InventoryList items={items} />;
}
