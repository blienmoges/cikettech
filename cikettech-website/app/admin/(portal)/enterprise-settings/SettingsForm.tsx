"use client";

import { useState } from "react";
import { PlusIcon, TrashIcon } from "../../../components/admin-icons";
import { ErrorNote, Field, PageHead, SuccessNote, apiSend, useAction } from "../_enterprise/ui";
import { useSession } from "../_enterprise/session";
import type { EnterpriseSettings } from "../_enterprise/types";

type BracketRow = { up_to: string; rate: string; deduction: string };

export default function SettingsForm({ settings }: { settings: EnterpriseSettings }) {
  const session = useSession();
  const readOnly = !session.isAdmin;
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState({
    company_name: settings.company_name,
    company_address: settings.company_address,
    company_tax_id: settings.company_tax_id,
    currency: settings.currency,
    purchase_approval_threshold: String(settings.purchase_approval_threshold),
    default_invoice_tax_rate: String(settings.default_invoice_tax_rate),
    invoice_payment_terms_days: String(settings.invoice_payment_terms_days),
    employee_pension_rate: String(settings.employee_pension_rate),
    employer_pension_rate: String(settings.employer_pension_rate),
  });
  const [brackets, setBrackets] = useState<BracketRow[]>(settings.income_tax_brackets.map((bracket) => ({
    up_to: bracket.up_to === null ? "" : String(bracket.up_to),
    rate: String(bracket.rate),
    deduction: String(bracket.deduction),
  })));

  function set(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setSaved(false);
  }

  function setBracket(index: number, patch: Partial<BracketRow>) {
    setBrackets((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    setSaved(false);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await run(() => apiSend("/api/admin/enterprise/settings", "PUT", {
      company_name: form.company_name,
      company_address: form.company_address,
      company_tax_id: form.company_tax_id,
      currency: form.currency,
      purchase_approval_threshold: Number(form.purchase_approval_threshold),
      default_invoice_tax_rate: Number(form.default_invoice_tax_rate),
      invoice_payment_terms_days: Number(form.invoice_payment_terms_days),
      employee_pension_rate: Number(form.employee_pension_rate),
      employer_pension_rate: Number(form.employer_pension_rate),
      income_tax_brackets: brackets.map((row, index) => ({
        up_to: index === brackets.length - 1 ? null : Number(row.up_to),
        rate: Number(row.rate),
        deduction: Number(row.deduction),
      })),
    }));
    if (result) setSaved(true);
  }

  return (
    <>
      <PageHead
        title="Enterprise Settings"
        description={readOnly ? "Only Administrators can change these settings." : "Company details and the rules used by purchasing, invoicing, and payroll."}
      />
      <form onSubmit={save}>
        <fieldset disabled={readOnly} style={{ border: 0, padding: 0, margin: 0 }}>
          <section className="admin-card ent-panel">
            <h2>Company (printed on invoices and payslips)</h2>
            <div className="ent-form-grid">
              <Field label="Company name *"><input required maxLength={200} value={form.company_name} onChange={(event) => set("company_name", event.target.value)} /></Field>
              <Field label="TIN / tax ID"><input maxLength={100} value={form.company_tax_id} onChange={(event) => set("company_tax_id", event.target.value)} /></Field>
              <Field label="Address" wide><textarea rows={3} maxLength={1000} value={form.company_address} onChange={(event) => set("company_address", event.target.value)} /></Field>
              <Field label="Currency *" hint="Shown on documents, e.g. ETB"><input required maxLength={10} value={form.currency} onChange={(event) => set("currency", event.target.value)} /></Field>
            </div>
          </section>

          <section className="admin-card ent-panel">
            <h2>Purchasing &amp; invoicing</h2>
            <div className="ent-form-grid three">
              <Field label="Purchase approval threshold" hint="Purchases at or above this total need approval. 0 = every purchase.">
                <input type="number" min={0} step="0.01" value={form.purchase_approval_threshold} onChange={(event) => set("purchase_approval_threshold", event.target.value)} />
              </Field>
              <Field label="Default invoice tax rate (%)" hint="e.g. 15 for VAT, 2 for TOT, 0 if not registered">
                <input type="number" min={0} max={100} step="0.01" value={form.default_invoice_tax_rate} onChange={(event) => set("default_invoice_tax_rate", event.target.value)} />
              </Field>
              <Field label="Payment terms (days)">
                <input type="number" min={0} max={365} step={1} value={form.invoice_payment_terms_days} onChange={(event) => set("invoice_payment_terms_days", event.target.value)} />
              </Field>
            </div>
          </section>

          <section className="admin-card ent-panel">
            <h2>Payroll</h2>
            <div className="ent-callout">
              <p>These defaults follow common Ethiopian practice (2025 income tax brackets, 7% / 11% pension). Tax law changes — confirm the figures with your accountant. Draft payroll runs can be recalculated after you change them.</p>
            </div>
            <div className="ent-form-grid">
              <Field label="Employee pension (% of basic salary)">
                <input type="number" min={0} max={100} step="0.01" value={form.employee_pension_rate} onChange={(event) => set("employee_pension_rate", event.target.value)} />
              </Field>
              <Field label="Employer pension (% of basic salary)">
                <input type="number" min={0} max={100} step="0.01" value={form.employer_pension_rate} onChange={(event) => set("employer_pension_rate", event.target.value)} />
              </Field>
            </div>
            <h2 style={{ marginTop: 20 }}>Monthly income tax brackets</h2>
            <p className="ent-muted">Tax = gross × rate − deduction, using the first bracket the gross pay falls into.</p>
            <div className="admin-table-wrapper flush">
              <table className="admin-table">
                <thead><tr><th>Gross pay up to</th><th>Rate (%)</th><th>Deduction</th>{!readOnly && <th />}</tr></thead>
                <tbody>
                  {brackets.map((row, index) => {
                    const last = index === brackets.length - 1;
                    return (
                      <tr key={index}>
                        <td>
                          {last ? <span className="ent-muted">and above</span> : (
                            <input className="ent-input compact" required type="number" min={0} step="0.01" aria-label="Upper limit" value={row.up_to} onChange={(event) => setBracket(index, { up_to: event.target.value })} />
                          )}
                        </td>
                        <td><input className="ent-input compact" required type="number" min={0} max={100} step="0.01" aria-label="Rate" value={row.rate} onChange={(event) => setBracket(index, { rate: event.target.value })} /></td>
                        <td><input className="ent-input compact" required type="number" min={0} step="0.01" aria-label="Deduction" value={row.deduction} onChange={(event) => setBracket(index, { deduction: event.target.value })} /></td>
                        {!readOnly && (
                          <td>
                            <button type="button" className="admin-outline-btn compact" aria-label="Remove bracket" disabled={brackets.length === 1} onClick={() => setBrackets((current) => current.filter((_, i) => i !== index))}>
                              <TrashIcon />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!readOnly && (
              <button
                type="button"
                className="admin-outline-btn compact"
                style={{ marginTop: 12 }}
                onClick={() => setBrackets((current) => [...current.slice(0, -1), { up_to: "", rate: "0", deduction: "0" }, ...current.slice(-1)])}
              >
                <PlusIcon /> Add bracket
              </button>
            )}
          </section>
        </fieldset>
        {!readOnly && (
          <div className="ent-form-footer">
            <div>
              <ErrorNote message={error} />
              <SuccessNote message={saved ? "Settings saved." : ""} />
            </div>
            <button type="submit" className="primary-button admin-new-btn" disabled={busy}>{busy ? "Saving..." : "Save settings"}</button>
          </div>
        )}
      </form>
    </>
  );
}
