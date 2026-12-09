"use client";

import { PageHead, Pill, PrintButton, formatDate, formatMonth, money } from "../../../../_enterprise/ui";
import type { EnterpriseSettings, PayrollLine, PayrollRun } from "../../../../_enterprise/types";

export default function Payslip({ run, line, settings }: { run: PayrollRun; line: PayrollLine; settings: EnterpriseSettings | null }) {
  const currency = settings?.currency ? ` (${settings.currency})` : "";
  const deductions = line.income_tax + line.employee_pension + line.other_deductions;
  return (
    <>
      <PageHead
        title={`Payslip — ${line.full_name}`}
        description={<>{formatMonth(run.period)} · <Pill>{run.status}</Pill></>}
        back={{ href: `/admin/payroll/${run.id}`, label: "Back to payroll run" }}
        actions={<PrintButton />}
      />
      <article className="admin-card ent-document">
        <header className="ent-doc-head">
          <div>
            <h2>{settings?.company_name || "CIKETTECH"}</h2>
            {settings?.company_address && <p className="ent-muted" style={{ whiteSpace: "pre-line", margin: 0 }}>{settings.company_address}</p>}
            {settings?.company_tax_id && <p className="ent-muted" style={{ margin: 0 }}>TIN: {settings.company_tax_id}</p>}
          </div>
          <div>
            <h2>PAYSLIP</h2>
            <dl className="ent-doc-meta">
              <dt>Period</dt><dd>{formatMonth(run.period)}</dd>
              <dt>Pay date</dt><dd>{run.pay_date ? formatDate(run.pay_date) : "Not yet paid"}</dd>
            </dl>
          </div>
        </header>
        <section className="ent-doc-parties">
          <div>
            <h3>Employee</h3>
            <p><strong>{line.full_name}</strong>{`\nEmployee no. ${line.employee_number}`}{line.job_title ? `\n${line.job_title}` : ""}{line.department ? `\n${line.department}` : ""}</p>
          </div>
        </section>
        <div className="ent-doc-parties">
          <table className="admin-table">
            <thead><tr><th>Earnings</th><th className="ent-num">Amount{currency}</th></tr></thead>
            <tbody>
              <tr><td>Basic salary</td><td className="ent-num">{money(line.base_salary)}</td></tr>
              <tr><td>Allowances</td><td className="ent-num">{money(line.allowances)}</td></tr>
              <tr><td>Overtime</td><td className="ent-num">{money(line.overtime)}</td></tr>
            </tbody>
            <tfoot><tr><td>Gross pay</td><td className="ent-num">{money(line.gross)}</td></tr></tfoot>
          </table>
          <table className="admin-table">
            <thead><tr><th>Deductions</th><th className="ent-num">Amount{currency}</th></tr></thead>
            <tbody>
              <tr><td>Income tax</td><td className="ent-num">{money(line.income_tax)}</td></tr>
              <tr><td>Pension (employee {settings?.employee_pension_rate ?? 7}%)</td><td className="ent-num">{money(line.employee_pension)}</td></tr>
              <tr><td>Other deductions</td><td className="ent-num">{money(line.other_deductions)}</td></tr>
            </tbody>
            <tfoot><tr><td>Total deductions</td><td className="ent-num">{money(deductions)}</td></tr></tfoot>
          </table>
        </div>
        <div className="ent-form-footer">
          <p className="ent-muted" style={{ margin: 0 }}>Employer pension contribution: {money(line.employer_pension)}</p>
          <div className="ent-totals">
            <div className="grand"><span>Net pay{currency}</span><span className="ent-num">{money(line.net)}</span></div>
          </div>
        </div>
        <div className="ent-doc-parties" style={{ marginTop: 48 }}>
          <p>Prepared by: ______________________</p>
          <p>Received by: ______________________</p>
        </div>
      </article>
    </>
  );
}
