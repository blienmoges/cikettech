"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ExportButton, Field, PageHead, PrintButton, StatCard, formatDate, formatMonth, money } from "../_enterprise/ui";
import type { ProfitAndLoss } from "../_enterprise/types";

function presetRange(preset: string) {
  const now = new Date();
  const iso = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const year = now.getFullYear();
  const month = now.getMonth();
  switch (preset) {
    case "this-month": return { from: iso(new Date(year, month, 1)), to: iso(now) };
    case "last-month": return { from: iso(new Date(year, month - 1, 1)), to: iso(new Date(year, month, 0)) };
    case "quarter": {
      const start = Math.floor(month / 3) * 3;
      return { from: iso(new Date(year, start, 1)), to: iso(now) };
    }
    case "last-year": return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };
    default: return { from: `${year}-01-01`, to: iso(now) };
  }
}

function Row({ label, value, strong, indent, negative }: { label: string; value: number; strong?: boolean; indent?: boolean; negative?: boolean }) {
  return (
    <tr>
      <td style={indent ? { paddingLeft: 32 } : undefined} className={strong ? "ent-strong" : undefined}>{label}</td>
      <td className={`ent-num${strong ? " ent-strong" : ""}${negative && value > 0 ? " ent-negative" : ""}`}>
        {negative && value > 0 ? `(${money(value)})` : money(value)}
      </td>
    </tr>
  );
}

export default function ProfitLoss({
  report,
  from,
  to,
  company,
  currency,
}: {
  report: ProfitAndLoss;
  from: string;
  to: string;
  company: string;
  currency: string;
}) {
  const router = useRouter();
  const [range, setRange] = useState({ from, to });
  const maxValue = Math.max(1, ...report.by_month.flatMap((row) => [row.revenue, row.costs]));

  function apply(next: { from: string; to: string }) {
    setRange(next);
    router.push(`/admin/finance?from=${next.from}&to=${next.to}`);
  }

  return (
    <>
      <PageHead
        title="Profit & Loss"
        description="A management view of income and costs. Confirm figures with your accountant before filing taxes."
        actions={(
          <>
            <ExportButton dataset="profit-loss" query={`from=${from}&to=${to}`} />
            <PrintButton />
          </>
        )}
      />

      <section className="admin-card ent-panel no-print">
        <div className="ent-toolbar" style={{ marginBottom: 0 }}>
          <Field label="From"><input type="date" value={range.from} onChange={(event) => setRange({ ...range, from: event.target.value })} /></Field>
          <Field label="To"><input type="date" value={range.to} min={range.from} onChange={(event) => setRange({ ...range, to: event.target.value })} /></Field>
          <button type="button" className="primary-button admin-new-btn" onClick={() => apply(range)}>Apply</button>
          {[["this-month", "This month"], ["last-month", "Last month"], ["quarter", "This quarter"], ["year", "This year"], ["last-year", "Last year"]].map(([key, label]) => (
            <button type="button" key={key} className="admin-outline-btn compact" onClick={() => apply(presetRange(key))}>{label}</button>
          ))}
        </div>
      </section>

      <div className="ent-stats">
        <StatCard label="Revenue" value={money(report.revenue.total)} tone="info" />
        <StatCard label="Total costs" value={money(report.costs.total)} />
        <StatCard
          label="Net profit"
          value={money(report.net_profit)}
          hint={report.margin_percent === null ? "No revenue in this period" : `${report.margin_percent}% margin`}
          tone={report.net_profit >= 0 ? "good" : "bad"}
        />
        <StatCard label="Cash received" value={money(report.cash_received)} hint="payments recorded in this period" />
        <StatCard
          label="Receivables today"
          value={money(report.receivables.outstanding)}
          hint={`${report.receivables.open_invoices} open · ${report.receivables.overdue_invoices} overdue (${money(report.receivables.overdue)})`}
          tone={report.receivables.overdue_invoices ? "warn" : undefined}
          href="/admin/invoices"
        />
      </div>

      <div className="ent-grid-2">
        <article className="admin-card ent-document" style={{ margin: 0, maxWidth: "none" }}>
          <header className="ent-doc-head" style={{ marginBottom: 16 }}>
            <div>
              <h2>{company}</h2>
              <p className="ent-muted" style={{ margin: 0 }}>Profit &amp; Loss statement{currency ? ` (${currency})` : ""}</p>
            </div>
            <p className="ent-strong" style={{ margin: 0 }}>{formatDate(from)} – {formatDate(to)}</p>
          </header>
          <table className="admin-table">
            <tbody>
              <Row label="Revenue" value={report.revenue.total} strong />
              <Row label="Invoiced (excluding tax)" value={report.revenue.invoiced} indent />
              <Row label="Confirmed sales not yet invoiced" value={report.revenue.uninvoiced_sales} indent />
              <Row label="Inventory purchases received" value={report.costs.purchases} negative />
              <Row label="Gross profit" value={report.gross_profit} strong />
              <Row label="Operating expenses" value={report.costs.expenses} negative />
              {report.costs.expenses_by_category.map((entry) => (
                <Row key={entry.category} label={entry.category} value={entry.total} indent />
              ))}
              <Row label="Payroll (gross pay)" value={report.costs.payroll_gross} negative />
              <Row label="Employer pension contributions" value={report.costs.employer_pension} negative />
              <Row label="Net profit" value={report.net_profit} strong />
            </tbody>
          </table>
          <p className="ent-muted" style={{ marginTop: 16 }}>
            Tax collected on invoices: {money(report.tax_collected)} (not counted as revenue). Purchases are counted when received; payroll when paid.
          </p>
        </article>

        <section className="admin-card ent-panel no-print">
          <h2>Month by month</h2>
          {report.by_month.length === 0 ? <p className="ent-muted">No activity in this period.</p> : (
            <>
              <div className="ent-bars" role="img" aria-label="Revenue and costs by month">
                {report.by_month.map((row) => (
                  <div className="ent-bar-col" key={row.month} title={`${formatMonth(row.month)}: revenue ${money(row.revenue)}, costs ${money(row.costs)}, net ${money(row.net)}`}>
                    <div className="ent-bar-pair">
                      <div className="ent-bar" style={{ height: `${(row.revenue / maxValue) * 100}%` }} />
                      <div className="ent-bar secondary" style={{ height: `${(row.costs / maxValue) * 100}%` }} />
                    </div>
                    <span className="ent-bar-label">{formatMonth(row.month).split(" ")[0]}</span>
                  </div>
                ))}
              </div>
              <div className="ent-legend"><span>Revenue</span><span className="secondary">Costs</span></div>
              <div className="admin-table-wrapper flush" style={{ marginTop: 16 }}>
                <table className="admin-table">
                  <thead><tr><th>Month</th><th className="ent-num">Revenue</th><th className="ent-num">Costs</th><th className="ent-num">Net</th></tr></thead>
                  <tbody>
                    {report.by_month.map((row) => (
                      <tr key={row.month}>
                        <td>{formatMonth(row.month)}</td>
                        <td className="ent-num">{money(row.revenue)}</td>
                        <td className="ent-num">{money(row.costs)}</td>
                        <td className={`ent-num ent-strong ${row.net < 0 ? "ent-negative" : "ent-positive"}`}>{money(row.net)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <p className="ent-muted" style={{ marginTop: 12 }}>
            Drill down: <Link href="/admin/invoices">invoices</Link> · <Link href="/admin/expenses">expenses</Link> · <Link href="/admin/payroll">payroll</Link>
          </p>
        </section>
      </div>
    </>
  );
}
