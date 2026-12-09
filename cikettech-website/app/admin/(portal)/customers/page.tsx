import { apiGet } from "../../../lib/server-content";
import CustomersList, { type Customer } from "./CustomersList";

export const metadata = {
  title: "Customers | CIKETTECH Admin",
  description: "Manage enterprise customers.",
};

export default async function CustomersPage() {
  const customers = await apiGet<Customer[]>("/api/admin/customers");
  return <CustomersList customers={customers} />;
}
