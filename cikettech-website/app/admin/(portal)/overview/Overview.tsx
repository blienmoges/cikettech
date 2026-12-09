"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Pill, StatCard, formatDate, formatMonth, money } from "../_enterprise/ui";
import { useSession } from "../_enterprise/session";

export type DashboardData = {
  as_of: string;
  date: string;
  sales?: {
    month_to_date: number;
    month_to_date_count: number;
    previous_month: number;
    draft_count: number;
    by_month: { month: string; total: number; count: number }[];
    top_customers: { id: string; full_name: string; organization: string; total: number }[];
  };
  finance?: {
    receivables: number;
    open_invoices: number;
    overdue_invoices: number;
    overdue_amount: number;
    draft_invoices: number;
    cash_received_month?: number;
    expenses_month?: number;
  };
  inventory?: {
    items: number;
    units: number;
    value: number;
    low_stock: number;
    out_of_stock: number;
    warehouses: number;
    alerts: { id: string; item_name: string; sku: string; quantity: number; minimum_quantity: number; status: string; suggested_order_quantity: number }[];
  };
  purchases?: {
    pending_approval: number;
    approved_not_ordered: number;
    awaiting_receipt: number;
    awaiting_receipt_amount: number;
  };
  people?: {
    total: number;
    active: number;
    on_leave_status: number;
    attendance_today?: Record<string, number>;
    attendance_recorded?: number;
    pending_leave?: number;
    on_leave_today?: { id: string; full_name: string; leave_type: string; end_date: string }[];
    open_payroll?: { id: string; period: string; status: string; net: number }[];
  };
  projects?: { in_progress: number; planned: number; overdue: number };
};

const REFRESH_MS = 60_000;

function change(current: number, previous: number) {
  if (!previous) return current ? "New this month" : "No sales yet";
  const pct = Math.round(((current - previous) / previous) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}% vs last month (${money(previous)})`;
}

export default function Overview({ data }: { data: DashboardData }) {
  const router = useRouter();
  const session = useSession();
  const [lastUpdated, setLastUpdated] = useState(() => new Date(data.as_of));

  // Live: re-fetch server data every minute while the tab is visible.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [router]);

  useEffect(() => {
    // Sync the "updated" stamp whenever fresh server data arrives.
    const stamp = new Date(data.as_of);
    const id = window.setTimeout(() => setLastUpdated(stamp), 0);
    return () => window.clearTimeout(id);
  }, [data.as_of]);

  const { sales, finance, inventory, purchases, people, projects } = data;
  const maxMonth = Math.max(1, ...(sales?.by_month.map((row) => row.total) ?? [0]));
  const attention: { label: string; href: string; tone: "warn" | "bad" }[] = [];
  if (purchases?.pending_approval && session.can("purchase_approve")) {
    attention.push({ label: `${purchases.pending_approval} purchase(s) waiting for your approval`, href: "/admin/purchases", tone: "warn" });
  }
  if (finance?.overdue_invoices) {
    attention.push({ label: `${finance.overdue_invoices} overdue invoice(s) — ${money(finance.overdue_amount)} outstanding`, href: "/admin/invoices?overdue=1", tone: "bad" });
  }
  if (inventory?.out_of_stock) attention.push({ label: `${inventory.out_of_stock} item(s) out of stock`, href: "/admin/inventory/alerts", tone: "bad" });
  if (people?.pending_leave && session.can("leave_decide")) {
    attention.push({ label: `${people.pending_leave} leave request(s) to review`, href: "/admin/leave", tone: "warn" });
  }
  for (const run of people?.open_payroll ?? []) {
    if (run.status === "Approved" && session.can("payroll_pay")) {
      attention.push({ label: `Payroll ${formatMonth(run.period)} approved — ready to pay`, href: `/admin/payroll/${run.id}`, tone: "warn" });
    }
    if (run.status === "Draft" && session.can("payroll_approve")) {
      attention.push({ label: `Payroll ${formatMonth(run.period)} is waiting for approval`, href: `/admin/payroll/${run.id}`, tone: "warn" });
    }
  }
  if (projects?.overdue) attention.push({ label: `${projects.overdue} project(s) past their target date`, href: "/admin/business-projects", tone: "warn" });

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h1>Enterprise Overview</h1>
          <p>Live figures for {formatDate(data.date)} · updated {lastUpdated.toLocaleTimeString()} · refreshes every minute</p>
        </div>
        <button type="button" className="admin-outline-btn compact" onClick={() => router.refresh()}>Refresh now</button>
      </div>

      {attention.length > 0 && (
        <section className="admin-card ent-panel" aria-label="Needs attention">
          <h2>Needs attention</h2>
          <ul className="ent-list">
            {attention.map((item) => (
              <li key={item.label}>
                <span><Pill tone={item.tone}>{item.tone === "bad" ? "Urgent" : "To do"}</Pill> {item.label}</span>
                <Link className="admin-outline-btn compact" href={item.href}>Open</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="ent-stats">
        {sales && (
          <StatCard
            label="Sales this month"
            value={money(sales.month_to_date)}
            hint={`${sales.month_to_date_count} confirmed · ${change(sales.month_to_date, sales.previous_month)}`}
            tone="info"
            href="/admin/sales"
          />
        )}
        {finance && (
          <StatCard
            label="Receivables"
            value={money(finance.receivables)}
            hint={`${finance.open_invoices} open invoice(s)${finance.overdue_invoices ? ` · ${finance.overdue_invoices} overdue` : ""}`}
            tone={finance.overdue_invoices ? "bad" : "good"}
            href="/admin/invoices"
          />
        )}
        {finance?.cash_received_month !== undefined && (
          <StatCard
            label="Cash in / out this month"
            value={money((finance.cash_received_month ?? 0) - (finance.expenses_month ?? 0))}
            hint={`${money(finance.cash_received_month)} received · ${money(finance.expenses_month)} expenses`}
            href="/admin/finance"
          />
        )}
        {inventory && (
          <StatCard
            label="Stock alerts"
            value={inventory.low_stock + inventory.out_of_stock}
            hint={`${inventory.out_of_stock} out · ${inventory.low_stock} low · stock value ${money(inventory.value)}`}
            tone={inventory.out_of_stock ? "bad" : inventory.low_stock ? "warn" : "good"}
            href="/admin/inventory/alerts"
          />
        )}
        {purchases && (
          <StatCard
            label="Purchasing"
            value={purchases.pending_approval}
            hint={`awaiting approval · ${purchases.awaiting_receipt} on order (${money(purchases.awaiting_receipt_amount)})`}
            tone={purchases.pending_approval ? "warn" : undefined}
            href="/admin/purchases"
          />
        )}
        {people && (
          <StatCard
            label="People"
            value={people.active}
            hint={`active employees${people.on_leave_today ? ` · ${people.on_leave_today.length} on leave today` : ""}${people.attendance_recorded !== undefined ? ` · ${people.attendance_recorded} checked in` : ""}`}
            href={session.canRead("attendance") ? "/admin/attendance" : "/admin/employees"}
          />
        )}
        {projects && (
          <StatCard
            label="Projects in progress"
            value={projects.in_progress}
            hint={`${projects.planned} planned${projects.overdue ? ` · ${projects.overdue} overdue` : ""}`}
            tone={projects.overdue ? "warn" : undefined}
            href="/admin/business-projects"
          />
        )}
      </div>

      <div className="ent-grid-2">
        {sales && (
          <section className="admin-card ent-panel" aria-label="Sales trend">
            <div className="ent-panel-head">
              <h2>Confirmed sales — last 6 months</h2>
              {sales.draft_count > 0 && <Link className="ent-muted" href="/admin/sales">{sales.draft_count} draft(s)</Link>}
            </div>
            <div className="ent-bars" role="img" aria-label="Monthly confirmed sales">
              {sales.by_month.map((row) => (
                <div className="ent-bar-col" key={row.month} title={`${formatMonth(row.month)}: ${money(row.total)} (${row.count} sales)`}>
                  <span className="ent-bar-label">{row.total ? money(row.total).replace(/\.00$/, "") : ""}</span>
                  <div className="ent-bar" style={{ height: `${(row.total / maxMonth) * 100}%` }} />
                  <span className="ent-bar-label">{formatMonth(row.month).split(" ")[0]}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {sales && (
          <section className="admin-card ent-panel" aria-label="Top customers">
            <h2>Top customers (6 months)</h2>
            {sales.top_customers.length === 0 ? <p className="ent-muted">No confirmed sales yet.</p> : (
              <ul className="ent-list">
                {sales.top_customers.map((customer) => (
                  <li key={customer.id}>
                    <span>{customer.full_name}{customer.organization ? <span className="ent-muted"> · {customer.organization}</span> : null}</span>
                    <span className="ent-num ent-strong">{money(customer.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {inventory && (
          <section className="admin-card ent-panel" aria-label="Low stock">
            <div className="ent-panel-head">
              <h2>Low stock</h2>
              <Link className="admin-outline-btn compact" href="/admin/inventory/alerts">Reorder</Link>
            </div>
            {inventory.alerts.length === 0 ? <p className="ent-muted">All items are above their reorder point.</p> : (
              <ul className="ent-list">
                {inventory.alerts.map((item) => (
                  <li key={item.id}>
                    <span>
                      <Link href={`/admin/inventory/${item.id}`}>{item.item_name}</Link>
                      <span className="ent-muted"> · {item.sku}</span>
                    </span>
                    <span className="ent-num">{item.quantity} / min {item.minimum_quantity} <Pill>{item.status}</Pill></span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {people && (people.on_leave_today || people.attendance_today) && (
          <section className="admin-card ent-panel" aria-label="Today's team">
            <h2>Today&apos;s team</h2>
            {people.attendance_today && (
              <p className="ent-muted">
                {Object.keys(people.attendance_today).length === 0
                  ? "Attendance has not been recorded yet today."
                  : Object.entries(people.attendance_today).map(([status, count]) => `${count} ${status}`).join(" · ")}
              </p>
            )}
            {people.on_leave_today && people.on_leave_today.length > 0 ? (
              <ul className="ent-list">
                {people.on_leave_today.map((leave) => (
                  <li key={leave.id}>
                    <span>{leave.full_name}</span>
                    <span className="ent-muted">{leave.leave_type} leave until {formatDate(leave.end_date)}</span>
                  </li>
                ))}
              </ul>
            ) : people.on_leave_today ? <p className="ent-muted">Nobody is on approved leave today.</p> : null}
          </section>
        )}
      </div>
    </>
  );
}
