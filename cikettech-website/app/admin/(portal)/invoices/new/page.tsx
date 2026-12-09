import { adminGet } from "../../../../lib/admin-server";
import type { CustomerOption, InvoiceMeta } from "../../_enterprise/types";
import InvoiceForm from "../InvoiceForm";

export const metadata = {
  title: "New Invoice | CIKETTECH Admin",
  description: "Create a customer invoice.",
};

export default async function NewInvoicePage() {
  const [customers, meta] = await Promise.all([
    adminGet<CustomerOption[]>("/api/admin/customers"),
    adminGet<InvoiceMeta>("/api/admin/invoices/meta"),
  ]);
  return <InvoiceForm customers={customers} meta={meta} />;
}
