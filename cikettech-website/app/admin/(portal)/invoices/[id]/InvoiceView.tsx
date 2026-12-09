"use client";

import Link from "next/link";
import { useState } from "react";
import { PencilIcon } from "../../../../components/admin-icons";
import {
  ErrorNote,
  Field,
  PageHead,
  Pill,
  PrintButton,
  apiSend,
  formatDate,
  money,
  todayIso,
  useAction,
} from "../../_enterprise/ui";
import { useSession } from "../../_enterprise/session";
import type { EnterpriseSettings, Invoice, InvoiceMeta } from "../../_enterprise/types";

export default function InvoiceView({
  invoice,
  meta,
  company,
}: {
  invoice: Invoice;
  meta: InvoiceMeta;
  company: EnterpriseSettings | null;
}) {
  const session = useSession();
  const canEdit = session.canWrite("invoices");
  const { busy, error, run, router } = useAction();
  const payable = invoice.status === "Issued" || invoice.status === "Partially Paid";
  const [showPayment, setShowPayment] = useState(false);
  const [payment, setPayment] = useState({
    amount: String(invoice.balance_due),
    payment_date: todayIso() < invoice.issue_date ? invoice.issue_date : todayIso(),
    method: meta.payment_methods[1] ?? meta.payment_methods[0] ?? "Cash",
    reference: "",
    notes: "",
  });

  async function setStatus(status: "Issued" | "Void") {
    const message = status === "Issued"
      ? "Issue this invoice? It can no longer be edited afterwards."
      : "Void this invoice? It will be kept for records but no longer count as owed.";
    if (!confirm(message)) return;
    await run(() => apiSend(`/api/admin/invoices/${invoice.id}/status`, "PATCH", { status }));
  }

  async function remove() {
    if (!confirm(`Delete draft ${invoice.invoice_number}?`)) return;
    const deleted = await run(() => apiSend(`/api/admin/invoices/${invoice.id}`, "DELETE"), { refresh: false });
    if (deleted) {
      router.push("/admin/invoices");
      router.refresh();
    }
  }

  async function recordPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const saved = await run(() => apiSend(`/api/admin/invoices/${invoice.id}/payments`, "POST", {
      ...payment,
      amount: Number(payment.amount),
    }));
    if (saved) setShowPayment(false);
  }

  async function removePayment(paymentId: string) {
    if (!confirm("Delete this payment? The invoice balance will be reopened.")) return;
    await run(() => apiSend(`/api/admin/payments/${paymentId}`, "DELETE"));
  }

  return (
    <>
      <PageHead
        title={<>{invoice.invoice_number} <Pill>{invoice.status}</Pill>{invoice.is_overdue && <> <Pill tone="bad">Overdue</Pill></>}</>}
        description={invoice.sale_id ? <>Created from <Link href={`/admin/sales/${invoice.sale_id}`}>sale {invoice.sale_id.slice(0, 8)}</Link></> : undefined}
        back={{ href: "/admin/invoices", label: "Back to Invoices" }}
        actions={(
          <>
            <PrintButton />
            {canEdit && invoice.status === "Draft" && (
              <>
                <Link className="admin-outline-btn compact" href={`/admin/invoices/${invoice.id}/edit`}><PencilIcon /> Edit</Link>
                <button type="button" className="primary-button admin-new-btn" disabled={busy} onClick={() => setStatus("Issued")}>Issue invoice</button>
              </>
            )}
            {canEdit && payable && (
              <button type="button" className="primary-button admin-new-btn" onClick={() => setShowPayment((value) => !value)}>Record payment</button>
            )}
            {canEdit && (invoice.status === "Draft" || (invoice.status === "Issued" && invoice.amount_paid === 0)) && (
              <button type="button" className="admin-outline-btn compact" disabled={busy} onClick={() => setStatus("Void")}>Void</button>
            )}
            {session.canDelete && invoice.status === "Draft" && (
              <button type="button" className="admin-btn-danger" disabled={busy} onClick={remove}>Delete</button>
            )}
          </>
        )}
      />
      <ErrorNote message={error} />

      {showPayment && (
        <form className="admin-card ent-panel no-print" onSubmit={recordPayment}>
          <h2>Record payment — balance {money(invoice.balance_due)}</h2>
          <div className="ent-form-grid three">
            <Field label="Amount *">
              <input required type="number" min={0.01} max={invoice.balance_due} step="0.01" value={payment.amount} onChange={(event) => setPayment({ ...payment, amount: event.target.value })} />
            </Field>
            <Field label="Payment date *">
              <input required type="date" min={invoice.issue_date} value={payment.payment_date} onChange={(event) => setPayment({ ...payment, payment_date: event.target.value })} />
            </Field>
            <Field label="Method *">
              <select value={payment.method} onChange={(event) => setPayment({ ...payment, method: event.target.value })}>
                {meta.payment_methods.map((method) => <option key={method}>{method}</option>)}
              </select>
            </Field>
            <Field label="Reference" hint="Bank transaction, receipt, or cheque number">
              <input maxLength={200} value={payment.reference} onChange={(event) => setPayment({ ...payment, reference: event.target.value })} />
            </Field>
            <Field label="Notes">
              <input maxLength={2000} value={payment.notes} onChange={(event) => setPayment({ ...payment, notes: event.target.value })} />
            </Field>
          </div>
          <div className="ent-form-footer">
            <span />
            <div className="admin-form-actions">
              <button type="button" className="admin-outline-btn compact" onClick={() => setShowPayment(false)}>Cancel</button>
              <button type="submit" className="primary-button admin-new-btn" disabled={busy}>{busy ? "Saving..." : "Save payment"}</button>
            </div>
          </div>
        </form>
      )}

      <article className="admin-card ent-document">
        <header className="ent-doc-head">
          <div>
            <h2>{company?.company_name || "CIKETTECH"}</h2>
            {company?.company_address && <p className="ent-muted" style={{ whiteSpace: "pre-line", margin: 0 }}>{company.company_address}</p>}
            {company?.company_tax_id && <p className="ent-muted" style={{ margin: 0 }}>TIN: {company.company_tax_id}</p>}
          </div>
          <div>
            <h2>{invoice.status === "Draft" ? "DRAFT INVOICE" : "INVOICE"}</h2>
            <dl className="ent-doc-meta">
              <dt>Number</dt><dd>{invoice.invoice_number}</dd>
              <dt>Issue date</dt><dd>{formatDate(invoice.issue_date)}</dd>
              <dt>Due date</dt><dd>{formatDate(invoice.due_date)}</dd>
              <dt>Status</dt><dd>{invoice.status}</dd>
            </dl>
          </div>
        </header>
        <section className="ent-doc-parties">
          <div>
            <h3>Bill to</h3>
            <p>
              <strong>{invoice.customer_name}</strong>
              {invoice.customer_organization ? `\n${invoice.customer_organization}` : ""}
              {invoice.customer_address ? `\n${invoice.customer_address}` : ""}
              {invoice.customer_email ? `\n${invoice.customer_email}` : ""}
              {invoice.customer_phone ? `\n${invoice.customer_phone}` : ""}
            </p>
          </div>
        </section>
        <div className="admin-table-wrapper flush">
          <table className="admin-table">
            <thead><tr><th>Description</th><th className="ent-num">Qty</th><th className="ent-num">Unit price</th><th className="ent-num">Amount</th></tr></thead>
            <tbody>
              {invoice.items.map((item) => (
                <tr key={item.id}>
                  <td>{item.description}</td>
                  <td className="ent-num">{item.quantity}</td>
                  <td className="ent-num">{money(item.unit_price)}</td>
                  <td className="ent-num">{money(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="ent-form-footer">
          <div className="ent-totals">
            <div><span>Subtotal</span><span className="ent-num">{money(invoice.subtotal)}</span></div>
            <div><span>Tax ({invoice.tax_rate}%)</span><span className="ent-num">{money(invoice.tax_amount)}</span></div>
            <div className="grand"><span>Total ({meta.currency})</span><span className="ent-num">{money(invoice.total)}</span></div>
            {invoice.amount_paid > 0 && <div><span>Paid</span><span className="ent-num">−{money(invoice.amount_paid)}</span></div>}
            {invoice.status !== "Void" && <div className="grand"><span>Balance due</span><span className="ent-num">{money(invoice.balance_due)}</span></div>}
          </div>
        </div>
        {invoice.notes && <p style={{ whiteSpace: "pre-line", marginTop: 24 }}>{invoice.notes}</p>}
      </article>

      <section className="admin-card ent-panel no-print" style={{ marginTop: 18 }}>
        <h2>Payments</h2>
        {invoice.payments.length === 0 ? <p className="ent-muted">No payments recorded.</p> : (
          <div className="admin-table-wrapper flush">
            <table className="admin-table">
              <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th className="ent-num">Amount</th><th>Recorded by</th>{session.canDelete && <th />}</tr></thead>
              <tbody>
                {invoice.payments.map((entry) => (
                  <tr key={entry.id}>
                    <td>{formatDate(entry.payment_date)}</td>
                    <td>{entry.method}</td>
                    <td>{entry.reference || "—"}{entry.notes ? <span className="ent-muted"> · {entry.notes}</span> : null}</td>
                    <td className="ent-num">{money(entry.amount)}</td>
                    <td className="ent-muted">{entry.recorded_by}</td>
                    {session.canDelete && (
                      <td>{invoice.status !== "Void" && <button type="button" className="admin-btn-danger" disabled={busy} onClick={() => removePayment(entry.id)}>Delete</button>}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
