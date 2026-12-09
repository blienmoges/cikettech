import { apiGet } from "../../../lib/server-content";
import PurchasesList, { type Purchase } from "./PurchasesList";

export const metadata = {
  title: "Purchases | CIKETTECH Admin",
  description: "Manage supplier purchases and receiving.",
};

export default async function PurchasesPage() {
  const purchases = await apiGet<Purchase[]>("/api/admin/purchases");
  return <PurchasesList purchases={purchases} />;
}
