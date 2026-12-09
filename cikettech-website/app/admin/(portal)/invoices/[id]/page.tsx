import { adminGet } from "../../../../lib/admin-server";
import type { EnterpriseSettings, Invoice, InvoiceMeta } from "../../_enterprise/types";
import InvoiceView from "./InvoiceView";

export const metadata = {
  title: "Invoice | CIKETTECH Admin",
  description: "Invoice details, payments, and print view.",
};

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [invoice, meta, settings] = await Promise.all([
    adminGet<Invoice>(`/api/admin/invoices/${encodeURIComponent(id)}`),
    adminGet<InvoiceMeta>("/api/admin/invoices/meta"),
    // Company details for the letterhead; not every role may read settings.
    adminGet<EnterpriseSettings>("/api/admin/enterprise/settings").catch(() => null),
  ]);
  return <InvoiceView invoice={invoice} meta={meta} company={settings} />;
}
