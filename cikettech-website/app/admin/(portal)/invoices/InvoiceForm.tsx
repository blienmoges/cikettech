"use client";

import { useState } from "react";
import { PlusIcon, TrashIcon } from "../../../components/admin-icons";
import { ErrorNote, Field, PageHead, apiSend, money, todayIso, useAction } from "../_enterprise/ui";
import type { CustomerOption, Invoice, InvoiceMeta } from "../_enterprise/types";

type Line = { description: string; quantity: string; unit_price: string };

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export default function InvoiceForm({
  invoice,
  customers,
  meta,
}: {
  invoice?: Invoice;
  customers: CustomerOption[];
  meta: InvoiceMeta;
}) {
  const { busy, error, run, router } = useAction();
  const issue = invoice?.issue_date ?? todayIso();
  const [form, setForm] = useState({
    customer_id: invoice?.customer_id ?? "",
    issue_date: issue,
    due_date: invoice?.due_date ?? addDays(issue, meta.payment_terms_days),
    tax_rate: String(invoice?.tax_rate ?? meta.default_tax_rate),
    notes: invoice?.notes ?? "",
  });
  const [lines, setLines] = useState<Line[]>(
    invoice?.items.map((item) => ({ description: item.description, quantity: String(item.quantity), unit_price: String(item.unit_price) }))
      ?? [{ description: "", quantity: "1", unit_price: "0" }]
  );

  const subtotal = lines.reduce((sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unit_price) || 0), 0);
  const tax = Math.round(subtotal * (Number(form.tax_rate) || 0)) / 100;
  const fromSale = Boolean(invoice?.sale_id);

  function updateLine(index: number, patch: Partial<Line>) {
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = {
      ...(fromSale ? {} : { customer_id: form.customer_id }),
      issue_date: form.issue_date,
      due_date: form.due_date,
      tax_rate: Number(form.tax_rate),
      notes: form.notes,
      items: lines.map((line) => ({ description: line.description, quantity: Number(line.quantity), unit_price: Number(line.unit_price) })),
    };
    const saved = await run(
      () => apiSend<Invoice>(invoice ? `/api/admin/invoices/${invoice.id}` : "/api/admin/invoices", invoice ? "PUT" : "POST", body),
      { refresh: false },
    );
    if (saved) {
      router.push(`/admin/invoices/${saved.id}`);
      router.refresh();
    }
  }

  return (
    <>
      <PageHead
        title={invoice ? `Edit ${invoice.invoice_number}` : "New Invoice"}
        description="Draft invoices can be edited until they are issued. Totals are recalculated by the server."
        back={{ href: invoice ? `/admin/invoices/${invoice.id}` : "/admin/invoices", label: invoice ? "Back to invoice" : "Back to Invoices" }}
      />
      <form className="admin-card ent-panel" onSubmit={save}>
        <div className="ent-form-grid">
          <Field label="Customer *" hint={fromSale ? "Linked to the sale's customer." : undefined}>
            <select required disabled={fromSale} value={form.customer_id} onChange={(event) => setForm({ ...form, customer_id: event.target.value })}>
              <option value="">Select a customer</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>{customer.full_name}{customer.organization ? ` · ${customer.organization}` : ""}</option>
              ))}
            </select>
          </Field>
          <Field label={`Tax rate (%)`} hint="VAT or TOT applied to the subtotal">
            <input type="number" min={0} max={100} step="0.01" value={form.tax_rate} onChange={(event) => setForm({ ...form, tax_rate: event.target.value })} />
          </Field>
          <Field label="Issue date *">
            <input required type="date" value={form.issue_date} onChange={(event) => setForm({ ...form, issue_date: event.target.value })} />
          </Field>
          <Field label="Due date *">
            <input required type="date" min={form.issue_date} value={form.due_date} onChange={(event) => setForm({ ...form, due_date: event.target.value })} />
          </Field>
        </div>

        <div className="ent-lines">
          <h2 className="ent-section-title">Lines</h2>
          {lines.map((line, index) => (
            <div className="ent-line" key={index}>
              <Field label="Description *">
                <input required maxLength={500} value={line.description} onChange={(event) => updateLine(index, { description: event.target.value })} />
              </Field>
              <Field label="Qty *">
                <input required type="number" min={1} step={1} value={line.quantity} onChange={(event) => updateLine(index, { quantity: event.target.value })} />
              </Field>
              <Field label="Unit price *">
                <input required type="number" min={0} step="0.01" value={line.unit_price} onChange={(event) => updateLine(index, { unit_price: event.target.value })} />
              </Field>
              <Field label="Line total">
                <input readOnly value={money((Number(line.quantity) || 0) * (Number(line.unit_price) || 0))} />
              </Field>
              <button
                type="button"
                className="admin-outline-btn compact"
                aria-label="Remove line"
                disabled={lines.length === 1}
                onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
              >
                <TrashIcon />
              </button>
            </div>
          ))}
          <button type="button" className="admin-outline-btn compact" style={{ marginTop: 12 }} onClick={() => setLines((current) => [...current, { description: "", quantity: "1", unit_price: "0" }])}>
            <PlusIcon /> Add line
          </button>
        </div>

        <Field label="Notes / payment instructions" wide>
          <textarea rows={3} maxLength={5000} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
        </Field>

        <div className="ent-form-footer">
          <div className="ent-totals">
            <div><span>Subtotal</span><span className="ent-num">{money(subtotal)}</span></div>
            <div><span>Tax ({Number(form.tax_rate) || 0}%)</span><span className="ent-num">{money(tax)}</span></div>
            <div className="grand"><span>Total ({meta.currency})</span><span className="ent-num">{money(subtotal + tax)}</span></div>
          </div>
        </div>
        <ErrorNote message={error} />
        <div className="ent-form-footer">
          <span />
          <button type="submit" className="primary-button admin-new-btn" disabled={busy}>{busy ? "Saving..." : invoice ? "Save changes" : "Create draft invoice"}</button>
        </div>
      </form>
    </>
  );
}
