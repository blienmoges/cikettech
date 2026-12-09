"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DownloadIcon } from "../../../components/admin-icons";

type MonthlyReport = { month: string; count: number; total_amount: number };
export type ReportData = {
  period: { from: string | null; to: string | null };
  sales: { count: number; total_amount: number; by_month: MonthlyReport[] };
  purchases: { count: number; total_amount: number; by_month: MonthlyReport[] };
  inventory: { item_count: number; total_units: number; out_of_stock_count: number; low_stock_count: number };
  business_projects: { total: number; started_in_period?: number; by_status: Record<string, number> };
  employees: { total: number; hired_in_period?: number; by_status: Record<string, number> };
  customers: { total: number; new_in_period?: number };
};

function isoDay(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** Quick ranges, computed in the viewer's local time. */
function presetRange(preset: string): { from: string; to: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  switch (preset) {
    case "this-month": return { from: isoDay(new Date(year, month, 1)), to: isoDay(now) };
    case "last-month": return { from: isoDay(new Date(year, month - 1, 1)), to: isoDay(new Date(year, month, 0)) };
    case "last-90": return { from: isoDay(new Date(year, month, now.getDate() - 89)), to: isoDay(now) };
    case "last-year": return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };
    default: return { from: `${year}-01-01`, to: isoDay(now) };
  }
}

const PRESETS: [string, string][] = [
  ["this-month", "This month"],
  ["last-month", "Last month"],
  ["last-90", "Last 90 days"],
  ["this-year", "This year"],
  ["last-year", "Last year"],
];

function formatDay(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function periodLabel(from: string | null, to: string | null) {
  if (!from && !to) return "All time";
  if (from && to) return `${formatDay(from)} – ${formatDay(to)}`;
  return from ? `From ${formatDay(from)}` : `Up to ${formatDay(to!)}`;
}

function formatAmount(value: number) {
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function csvCell(value: string | number) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function reportCsv(report: ReportData) {
  const rows: Array<Array<string | number>> = [
    ["Section", "Metric", "Value"],
    ["Period", "From", report.period.from || "All time"],
    ["Period", "To", report.period.to || "All time"],
    ["Sales", "Confirmed sales", report.sales.count],
    ["Sales", "Confirmed amount", report.sales.total_amount.toFixed(2)],
    ["Purchases", "Received purchases", report.purchases.count],
    ["Purchases", "Received amount", report.purchases.total_amount.toFixed(2)],
    ["Inventory", "Items", report.inventory.item_count],
    ["Inventory", "Units in stock", report.inventory.total_units],
    ["Inventory", "Low-stock items", report.inventory.low_stock_count],
    ["Inventory", "Out-of-stock items", report.inventory.out_of_stock_count],
    ["Customers", "Total", report.customers.total],
    ["Customers", "New in period", report.customers.new_in_period ?? 0],
    ["Business projects", "Started in period", report.business_projects.started_in_period ?? 0],
    ["Employees", "Hired in period", report.employees.hired_in_period ?? 0],
    ["Business projects", "Total", report.business_projects.total],
    ...Object.entries(report.business_projects.by_status).map(([status, count]) => ["Business projects", status, count]),
    ["Employees", "Total", report.employees.total],
    ...Object.entries(report.employees.by_status).map(([status, count]) => ["Employees", status, count]),
    ...report.sales.by_month.flatMap((month) => [
      ["Sales by month", `${month.month} count`, month.count],
      ["Sales by month", `${month.month} amount`, month.total_amount.toFixed(2)],
    ]),
    ...report.purchases.by_month.flatMap((month) => [
      ["Purchases by month", `${month.month} count`, month.count],
      ["Purchases by month", `${month.month} amount`, month.total_amount.toFixed(2)],
    ]),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

function ReportCard({ label, value, detail, href }: { label: string; value: string; detail: string; href: string }) {
  return (
    <Link className="admin-report-card" href={href}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </Link>
  );
}

export default function ReportsDashboard({
  report,
  initialFrom,
  initialTo,
  rangeError,
}: {
  report: ReportData;
  initialFrom: string;
  initialTo: string;
  rangeError: string;
}) {
  const router = useRouter();
  const [fromDate, setFromDate] = useState(initialFrom);
  const [toDate, setToDate] = useState(initialTo);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(rangeError);

  // Navigating re-renders the server page with the new range (and remounts this view).
  function go(from: string, to: string) {
    if (from && to && from > to) {
      setError("The From date must be on or before the To date.");
      return;
    }
    setError("");
    setLoading(true);
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    router.push(`/admin/reports${params.size ? `?${params}` : ""}`);
  }

  function applyFilter(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    go(fromDate, toDate);
  }

  function applyPreset(preset: string) {
    const range = presetRange(preset);
    setFromDate(range.from);
    setToDate(range.to);
    go(range.from, range.to);
  }

  function clearDates() {
    setFromDate("");
    setToDate("");
    go("", "");
  }

  function exportReport() {
    const blob = new Blob([reportCsv(report)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `cikettech-report-${report.period.from || "all"}-to-${report.period.to || "time"}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h1>Reports</h1>
          <p>Review sales, purchases, inventory, business projects, and employee totals.</p>
        </div>
        <button type="button" className="admin-outline-btn compact admin-report-export" onClick={exportReport}>
          <DownloadIcon /> Export CSV
        </button>
      </div>
      <section className="admin-card admin-report-filter">
        <form onSubmit={applyFilter}>
          <label>
            From
            <input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => setFromDate(event.target.value)} />
          </label>
          <label>
            To
            <input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setToDate(event.target.value)} />
          </label>
          <div className="admin-form-actions">
            <button type="button" className="admin-outline-btn compact" onClick={clearDates} disabled={loading || (!initialFrom && !initialTo)}>
              Clear dates
            </button>
            <button type="submit" className="primary-button admin-new-btn" disabled={loading}>
              {loading ? "Loading..." : "Apply"}
            </button>
          </div>
        </form>
        <div className="admin-form-actions" style={{ flexWrap: "wrap", marginTop: 12 }}>
          {PRESETS.map(([key, label]) => (
            <button type="button" key={key} className="admin-outline-btn compact" disabled={loading} onClick={() => applyPreset(key)}>
              {label}
            </button>
          ))}
        </div>
        <p>
          <strong>Showing: {periodLabel(report.period.from, report.period.to)}.</strong>{" "}
          Sales, purchases, new customers, projects started, and employees hired follow these dates. Stock levels and status breakdowns are current totals.
        </p>
      </section>
      {error && <p className="admin-login-error" role="alert">{error}</p>}
      <section className="admin-report-section" aria-label="Financial summary">
        <h2>Financial Summary</h2>
        <div className="admin-report-grid">
          <ReportCard label="Confirmed sales" value={formatAmount(report.sales.total_amount)} detail={`${report.sales.count} confirmed sales`} href="/admin/sales" />
          <ReportCard label="Received purchases" value={formatAmount(report.purchases.total_amount)} detail={`${report.purchases.count} received purchases`} href="/admin/purchases" />
          <ReportCard
            label="New customers"
            value={String(report.customers.new_in_period ?? 0)}
            detail={`${report.customers.total} customers in total`}
            href="/admin/customers"
          />
        </div>
      </section>
      <section className="admin-report-section" aria-label="Operations summary">
        <h2>Operations Summary</h2>
        <div className="admin-report-grid">
          <ReportCard label="Inventory items" value={String(report.inventory.item_count)} detail={`${report.inventory.total_units} total units`} href="/admin/inventory" />
          <ReportCard label="Low stock" value={String(report.inventory.low_stock_count)} detail={`${report.inventory.out_of_stock_count} out of stock`} href="/admin/inventory" />
          <ReportCard
            label="Projects started"
            value={String(report.business_projects.started_in_period ?? 0)}
            detail={`${report.business_projects.by_status["In Progress"] ?? 0} in progress now · ${report.business_projects.total} total`}
            href="/admin/business-projects"
          />
          <ReportCard
            label="Employees hired"
            value={String(report.employees.hired_in_period ?? 0)}
            detail={`${report.employees.by_status.Active ?? 0} active now · ${report.employees.total} total`}
            href="/admin/employees"
          />
        </div>
      </section>
      <div className="admin-report-tables">
        <section className="admin-card admin-report-table-card">
          <h2>Sales by Month</h2>
          <div className="admin-table-wrapper flush">
            <table className="admin-table">
              <thead><tr><th>Month</th><th>Sales</th><th>Amount</th></tr></thead>
              <tbody>
                {report.sales.by_month.map((month) => <tr key={month.month}><td>{month.month}</td><td>{month.count}</td><td>{formatAmount(month.total_amount)}</td></tr>)}
                {report.sales.by_month.length === 0 && <tr><td colSpan={3} className="admin-empty-row">No confirmed sales in this period.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
        <section className="admin-card admin-report-table-card">
          <h2>Purchases by Month</h2>
          <div className="admin-table-wrapper flush">
            <table className="admin-table">
              <thead><tr><th>Month</th><th>Purchases</th><th>Amount</th></tr></thead>
              <tbody>
                {report.purchases.by_month.map((month) => <tr key={month.month}><td>{month.month}</td><td>{month.count}</td><td>{formatAmount(month.total_amount)}</td></tr>)}
                {report.purchases.by_month.length === 0 && <tr><td colSpan={3} className="admin-empty-row">No received purchases in this period.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <div className="admin-report-tables">
        <section className="admin-card admin-report-table-card">
          <h2>Business Projects by Status</h2>
          <div className="admin-table-wrapper flush">
            <table className="admin-table">
              <thead><tr><th>Status</th><th>Projects</th></tr></thead>
              <tbody>
                {Object.entries(report.business_projects.by_status).map(([status, count]) => <tr key={status}><td>{status}</td><td>{count}</td></tr>)}
              </tbody>
            </table>
          </div>
        </section>
        <section className="admin-card admin-report-table-card">
          <h2>Employees by Status</h2>
          <div className="admin-table-wrapper flush">
            <table className="admin-table">
              <thead><tr><th>Status</th><th>Employees</th></tr></thead>
              <tbody>
                {Object.entries(report.employees.by_status).map(([status, count]) => <tr key={status}><td>{status}</td><td>{count}</td></tr>)}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
