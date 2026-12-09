"use client";

import Link from "next/link";
import { useState } from "react";
import { ErrorNote, ExportButton, PageHead, Pill, StatCard, apiSend, formatDate, formatDateTime, formatMonth, money, todayIso, useAction } from "../../_enterprise/ui";
import { useSession } from "../../_enterprise/session";
import type { PayrollLine, PayrollRun } from "../../_enterprise/types";

type EditableField = "base_salary" | "allowances" | "overtime" | "other_deductions";
const EDITABLE: { field: EditableField; label: string }[] = [
  { field: "base_salary", label: "Base" },
  { field: "allowances", label: "Allowances" },
  { field: "overtime", label: "Overtime" },
  { field: "other_deductions", label: "Other deductions" },
];

function LineRow({ line, runId, editable }: { line: PayrollLine; runId: string; editable: boolean }) {
  const { busy, error, run } = useAction();
  const [values, setValues] = useState(() => Object.fromEntries(EDITABLE.map(({ field }) => [field, String(line[field])])) as Record<EditableField, string>);
  const dirty = EDITABLE.some(({ field }) => Number(values[field]) !== line[field]);

  async function save() {
    await run(() => apiSend(`/api/admin/payroll/${runId}/lines/${line.id}`, "PUT",
      Object.fromEntries(EDITABLE.map(({ field }) => [field, Number(values[field]) || 0]))));
  }

  return (
    <tr>
      <td className="admin-table-name">
        <Link href={`/admin/payroll/${runId}/payslip/${line.id}`}>{line.full_name}</Link>
        <div className="ent-muted">{line.employee_number}{line.department ? ` · ${line.department}` : ""}</div>
        {error && <div className="ent-inline-error">{error}</div>}
      </td>
      {EDITABLE.slice(0, 3).map(({ field, label }) => (
        <td key={field} className="ent-num">
          {editable ? (
            <input className="ent-input compact" style={{ width: 110, textAlign: "right" }} type="number" min={0} step="0.01" aria-label={`${label} for ${line.full_name}`} value={values[field]} onChange={(event) => setValues({ ...values, [field]: event.target.value })} />
          ) : money(line[field])}
        </td>
      ))}
      <td className="ent-num">{money(line.gross)}</td>
      <td className="ent-num">{money(line.income_tax)}</td>
      <td className="ent-num">{money(line.employee_pension)}</td>
      <td className="ent-num">
        {editable ? (
          <input className="ent-input compact" style={{ width: 110, textAlign: "right" }} type="number" min={0} step="0.01" aria-label={`Other deductions for ${line.full_name}`} value={values.other_deductions} onChange={(event) => setValues({ ...values, other_deductions: event.target.value })} />
        ) : money(line.other_deductions)}
      </td>
      <td className="ent-num ent-strong">{money(line.net)}</td>
      {editable && (
        <td>{dirty && <button type="button" className="primary-button admin-new-btn" disabled={busy} onClick={save}>{busy ? "..." : "Save"}</button>}</td>
      )}
    </tr>
  );
}

export default function PayrollRunView({ payroll }: { payroll: PayrollRun }) {
  const session = useSession();
  const { busy, error, run, router } = useAction();
  const [payDate, setPayDate] = useState(todayIso());
  const editable = payroll.status === "Draft" && session.canWrite("payroll");
  const canApprove = session.can("payroll_approve");
  const canPay = session.can("payroll_pay");

  async function setStatus(status: "Approved" | "Paid" | "Draft" | "Cancelled") {
    const messages = {
      Approved: "Approve this payroll? Lines can no longer be edited unless it is reopened.",
      Paid: `Mark this payroll as paid on ${formatDate(payDate)}? This is final and it will appear in Profit & Loss.`,
      Draft: "Reopen this payroll for editing? The approval will be cleared.",
      Cancelled: "Cancel this payroll run? You can then start a new run for the same period.",
    };
    if (!confirm(messages[status])) return;
    await run(() => apiSend(`/api/admin/payroll/${payroll.id}/status`, "PATCH", { status, pay_date: status === "Paid" ? payDate : undefined }));
  }

  async function recalculate() {
    await run(() => apiSend(`/api/admin/payroll/${payroll.id}/recalculate`, "POST"));
  }

  async function remove() {
    if (!confirm("Delete this payroll run permanently?")) return;
    const deleted = await run(() => apiSend(`/api/admin/payroll/${payroll.id}`, "DELETE"), { refresh: false });
    if (deleted) {
      router.push("/admin/payroll");
      router.refresh();
    }
  }

  return (
    <>
      <PageHead
        title={<>Payroll {formatMonth(payroll.period)} <Pill>{payroll.status}</Pill></>}
        description={[
          `Created by ${payroll.created_by || "—"}`,
          payroll.approved_by ? `approved by ${payroll.approved_by} (${formatDateTime(payroll.approved_at)})` : null,
          payroll.paid_by ? `paid on ${formatDate(payroll.pay_date)} by ${payroll.paid_by}` : null,
        ].filter(Boolean).join(" · ")}
        back={{ href: "/admin/payroll", label: "Back to Payroll" }}
        actions={(
          <>
            <ExportButton dataset={`payroll/${payroll.id}`} label="Export to Excel" />
            {editable && <button type="button" className="admin-outline-btn compact" disabled={busy} onClick={recalculate}>Recalculate taxes</button>}
            {session.canDelete && (payroll.status === "Draft" || payroll.status === "Cancelled") && (
              <button type="button" className="admin-btn-danger" disabled={busy} onClick={remove}>Delete</button>
            )}
          </>
        )}
      />
      <ErrorNote message={error} />

      {payroll.status === "Draft" && (
        <div className="ent-callout">
          <p>Review each line, then {canApprove ? "approve the run." : "ask an Accountant or Administrator to approve it."}</p>
          <div className="admin-form-actions">
            {canApprove && <button type="button" className="primary-button admin-new-btn" disabled={busy} onClick={() => setStatus("Approved")}>Approve payroll</button>}
            {canApprove && <button type="button" className="admin-outline-btn compact" disabled={busy} onClick={() => setStatus("Cancelled")}>Cancel run</button>}
          </div>
        </div>
      )}
      {payroll.status === "Approved" && (
        <div className="ent-callout">
          <p>Approved and ready to pay. Pay employees, then record the payment date here.</p>
          <div className="admin-form-actions">
            {canPay && (
              <>
                <input className="ent-input compact" type="date" aria-label="Pay date" value={payDate} onChange={(event) => setPayDate(event.target.value)} />
                <button type="button" className="primary-button admin-new-btn" disabled={busy} onClick={() => setStatus("Paid")}>Mark as paid</button>
              </>
            )}
            {canApprove && <button type="button" className="admin-outline-btn compact" disabled={busy} onClick={() => setStatus("Draft")}>Reopen</button>}
            {canApprove && <button type="button" className="admin-outline-btn compact" disabled={busy} onClick={() => setStatus("Cancelled")}>Cancel run</button>}
          </div>
        </div>
      )}

      <div className="ent-stats">
        <StatCard label="Employees" value={payroll.employee_count} />
        <StatCard label="Gross pay" value={money(payroll.totals.gross)} />
        <StatCard label="Income tax" value={money(payroll.totals.income_tax)} hint="to remit to the tax authority" />
        <StatCard label="Pension" value={money(payroll.totals.employee_pension + payroll.totals.employer_pension)} hint={`${money(payroll.totals.employee_pension)} employee + ${money(payroll.totals.employer_pension)} employer`} />
        <StatCard label="Net pay" value={money(payroll.totals.net)} tone="info" hint="to pay employees" />
        <StatCard label="Total employer cost" value={money(payroll.totals.employer_cost)} />
      </div>

      <section className="admin-card admin-products-card">
        <div className="admin-table-wrapper flush">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Employee</th><th className="ent-num">Base</th><th className="ent-num">Allowances</th><th className="ent-num">Overtime</th>
                <th className="ent-num">Gross</th><th className="ent-num">Income tax</th><th className="ent-num">Pension</th>
                <th className="ent-num">Other ded.</th><th className="ent-num">Net</th>{editable && <th />}
              </tr>
            </thead>
            <tbody>
              {payroll.lines.map((line) => <LineRow key={line.id} line={line} runId={payroll.id} editable={editable} />)}
            </tbody>
            <tfoot>
              <tr>
                <td>Totals</td><td /><td /><td />
                <td className="ent-num">{money(payroll.totals.gross)}</td>
                <td className="ent-num">{money(payroll.totals.income_tax)}</td>
                <td className="ent-num">{money(payroll.totals.employee_pension)}</td>
                <td className="ent-num">{money(payroll.totals.other_deductions)}</td>
                <td className="ent-num">{money(payroll.totals.net)}</td>
                {editable && <td />}
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="ent-muted">Click an employee to open and print their payslip. {editable && "Change base salaries permanently on the employee record; edits here apply to this run only."}</p>
      </section>
    </>
  );
}
