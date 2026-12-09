import { notFound } from "next/navigation";
import { adminGet } from "../../../../../lib/admin-server";
import type { CustomerOption, Invoice, InvoiceMeta } from "../../../_enterprise/types";
import InvoiceForm from "../../InvoiceForm";

export const metadata = {
  title: "Edit Invoice | CIKETTECH Admin",
  description: "Edit a draft invoice.",
};

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [invoice, customers, meta] = await Promise.all([
    adminGet<Invoice>(`/api/admin/invoices/${encodeURIComponent(id)}`),
    adminGet<CustomerOption[]>("/api/admin/customers"),
    adminGet<InvoiceMeta>("/api/admin/invoices/meta"),
  ]);
  if (invoice.status !== "Draft") notFound();
  return <InvoiceForm invoice={invoice} customers={customers} meta={meta} />;
}
