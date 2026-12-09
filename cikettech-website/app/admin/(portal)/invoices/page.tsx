import { adminGet } from "../../../lib/admin-server";
import type { InvoiceSummary } from "../_enterprise/types";
import InvoicesList from "./InvoicesList";

export const metadata = {
  title: "Invoices | CIKETTECH Admin",
  description: "Customer invoices and receivables.",
};

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ overdue?: string; status?: string }> }) {
  const { overdue, status } = await searchParams;
  const invoices = await adminGet<InvoiceSummary[]>("/api/admin/invoices");
  return <InvoicesList invoices={invoices} initialFilter={overdue === "1" ? "Overdue" : status ?? "All"} />;
}
