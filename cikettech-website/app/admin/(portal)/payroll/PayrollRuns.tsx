"use client";

import Link from "next/link";
import { useState } from "react";
import { ErrorNote, Field, PageHead, Pill, apiSend, formatDate, formatMonth, money, todayIso, useAction } from "../_enterprise/ui";
import { useSession } from "../_enterprise/session";
import type { PayrollRun, PayrollRunSummary } from "../_enterprise/types";

export default function PayrollRuns({ runs }: { runs: PayrollRunSummary[] }) {
  const session = useSession();
  const { busy, error, run, router } = useAction();
  const [period, setPeriod] = useState(todayIso().slice(0, 7));
  const [notes, setNotes] = useState("");

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const created = await run(() => apiSend<PayrollRun>("/api/admin/payroll", "POST", { period, notes }), { refresh: false });
    if (created) router.push(`/admin/payroll/${created.id}`);
  }

  return (
    <>
      <PageHead
        title="Payroll"
        description="HR prepares a monthly run from employee salaries; an Accountant or Administrator approves it and marks it paid."
      />
      {session.canWrite("payroll") && (
        <form className="admin-card ent-panel" onSubmit={create}>
          <h2>Start a payroll run</h2>
          <div className="ent-toolbar" style={{ marginBottom: 0 }}>
            <Field label="Pay period *"><input required type="month" value={period} onChange={(event) => setPeriod(event.target.value)} /></Field>
            <Field label="Notes"><input maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
            <button type="submit" className="primary-button admin-new-btn" disabled={busy}>{busy ? "Creating..." : "Create draft run"}</button>
          </div>
          <p className="ent-muted">Includes every Active or On Leave employee hired by the end of the period, using their base salary. Income tax and pension are calculated from Enterprise Settings.</p>
          <ErrorNote message={error} />
        </form>
      )}
      <section className="admin-card admin-products-card">
        <div className="admin-table-wrapper flush">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Period</th><th>Status</th><th className="ent-num">Employees</th><th className="ent-num">Gross</th>
                <th className="ent-num">Income tax</th><th className="ent-num">Net pay</th><th className="ent-num">Employer cost</th><th>Paid on</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((entry) => (
                <tr key={entry.id}>
                  <td className="admin-table-name"><Link href={`/admin/payroll/${entry.id}`}>{formatMonth(entry.period)}</Link></td>
                  <td><Pill>{entry.status}</Pill></td>
                  <td className="ent-num">{entry.employee_count}</td>
                  <td className="ent-num">{money(entry.totals.gross)}</td>
                  <td className="ent-num">{money(entry.totals.income_tax)}</td>
                  <td className="ent-num ent-strong">{money(entry.totals.net)}</td>
                  <td className="ent-num">{money(entry.totals.employer_cost)}</td>
                  <td>{entry.pay_date ? formatDate(entry.pay_date) : "—"}</td>
                </tr>
              ))}
              {runs.length === 0 && <tr><td colSpan={8} className="admin-empty-row">No payroll runs yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
