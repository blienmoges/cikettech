import Link from "next/link";
import { adminGet } from "../../../lib/admin-server";
import type { Payment } from "../_enterprise/types";
import { ExportButton } from "../_enterprise/ui";

export const metadata = {
  title: "Payments | CIKETTECH Admin",
  description: "Payments received against invoices.",
};

function amount(value: number) {
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default async function PaymentsPage() {
  const payments = await adminGet<Payment[]>("/api/admin/payments");
  const total = payments.reduce((sum, payment) => sum + payment.amount, 0);
  return (
    <>
      <div className="admin-page-head">
        <div>
          <h1>Payments</h1>
          <p>Money received against invoices. Record new payments from the invoice page.</p>
        </div>
        <div className="admin-form-actions"><ExportButton dataset="payments" /></div>
      </div>
      <section className="admin-card admin-products-card">
        <div className="admin-table-wrapper flush">
          <table className="admin-table">
            <thead><tr><th>Date</th><th>Invoice</th><th>Customer</th><th>Method</th><th>Reference</th><th className="ent-num">Amount</th><th>Recorded by</th></tr></thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id}>
                  <td>{new Date(`${payment.payment_date}T00:00:00`).toLocaleDateString()}</td>
                  <td className="admin-table-name"><Link href={`/admin/invoices/${payment.invoice_id}`}>{payment.invoice_number}</Link></td>
                  <td>{payment.customer_name}</td>
                  <td>{payment.method}</td>
                  <td>{payment.reference || "—"}</td>
                  <td className="ent-num">{amount(payment.amount)}</td>
                  <td className="ent-muted">{payment.recorded_by}</td>
                </tr>
              ))}
              {payments.length === 0 && <tr><td colSpan={7} className="admin-empty-row">No payments recorded yet.</td></tr>}
            </tbody>
            {payments.length > 0 && <tfoot><tr><td colSpan={5}>Total received</td><td className="ent-num">{amount(total)}</td><td /></tr></tfoot>}
          </table>
        </div>
      </section>
    </>
  );
}
