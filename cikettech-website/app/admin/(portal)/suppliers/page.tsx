import { apiGet } from "../../../lib/server-content";
import SuppliersList, { type Supplier } from "./SuppliersList";

export const metadata = {
  title: "Suppliers | CIKETTECH Admin",
  description: "Manage enterprise suppliers.",
};

export default async function SuppliersPage() {
  const suppliers = await apiGet<Supplier[]>("/api/admin/suppliers");
  return <SuppliersList suppliers={suppliers} />;
}
