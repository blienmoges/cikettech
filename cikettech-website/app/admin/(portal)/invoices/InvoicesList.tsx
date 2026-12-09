"use client";

import Link from "next/link";
import { useState } from "react";
import { PlusIcon, SearchIcon } from "../../../components/admin-icons";
import { ExportButton, PageHead, Pill, StatCard, formatDate, money } from "../_enterprise/ui";
import { useSession } from "../_enterprise/session";
import type { InvoiceSummary } from "../_enterprise/types";

const FILTERS = ["All", "Overdue", "Draft", "Issued", "Partially Paid", "Paid", "Void"];

export default function InvoicesList({ invoices, initialFilter }: { invoices: InvoiceSummary[]; initialFilter: string }) {
  const session = useSession();
  const [filter, setFilter] = useState(FILTERS.includes(initialFilter) ? initialFilter : "All");
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const filtered = invoices.filter((invoice) => {
    if (filter === "Overdue" && !invoice.is_overdue) return false;
    if (filter !== "All" && filter !== "Overdue" && invoice.status !== filter) return false;
    return !term || [invoice.invoice_number, invoice.customer_name, invoice.customer_organization]
      .some((value) => value?.toLowerCase().includes(term));
  });
  const open = invoices.filter((invoice) => invoice.status === "Issued" || invoice.status === "Partially Paid");
  const overdue = open.filter((invoice) => invoice.is_overdue);

  return (
    <>
      <PageHead
        title="Invoices"
        description="Bill customers, record payments, and track what is owed."
        actions={(
          <>
            <ExportButton dataset="invoices" />
            {session.canWrite("invoices") && <Link className="primary-button admin-new-btn" href="/admin/invoices/new"><PlusIcon /> New Invoice</Link>}
          </>
        )}
      />
      <div className="ent-stats">
        <StatCard label="Outstanding" value={money(open.reduce((sum, invoice) => sum + invoice.balance_due, 0))} hint={`${open.length} open invoice(s)`} tone="info" />
        <StatCard label="Overdue" value={money(overdue.reduce((sum, invoice) => sum + invoice.balance_due, 0))} hint={`${overdue.length} invoice(s) past due`} tone={overdue.length ? "bad" : "good"} />
        <StatCard label="Drafts" value={invoices.filter((invoice) => invoice.status === "Draft").length} hint="not yet sent to customers" />
      </div>
      <section className="admin-card admin-products-card" aria-label="Invoices">
        <div className="ent-toolbar">
          <label className="admin-search">
            <SearchIcon />
            <span className="sr-only">Search invoices</span>
            <input type="search" placeholder="Search number or customer..." value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <select className="ent-input" style={{ width: "auto" }} aria-label="Filter by status" value={filter} onChange={(event) => setFilter(event.target.value)}>
            {FILTERS.map((value) => <option key={value}>{value}</option>)}
          </select>
        </div>
        <div className="admin-table-wrapper flush">
          <table className="admin-table">
            <thead>
              <tr><th>Number</th><th>Customer</th><th>Issued</th><th>Due</th><th>Status</th><th className="ent-num">Total</th><th className="ent-num">Balance</th></tr>
            </thead>
            <tbody>
              {filtered.map((invoice) => (
                <tr key={invoice.id}>
                  <td className="admin-table-name"><Link href={`/admin/invoices/${invoice.id}`}>{invoice.invoice_number}</Link></td>
                  <td>{invoice.customer_name}{invoice.customer_organization ? <span className="ent-muted"> · {invoice.customer_organization}</span> : null}</td>
                  <td>{formatDate(invoice.issue_date)}</td>
                  <td>{formatDate(invoice.due_date)}</td>
                  <td><Pill>{invoice.status}</Pill>{invoice.is_overdue && <> <Pill tone="bad">Overdue</Pill></>}</td>
                  <td className="ent-num">{money(invoice.total)}</td>
                  <td className="ent-num ent-strong">{money(invoice.balance_due)}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={7} className="admin-empty-row">{invoices.length ? "No invoices match." : "No invoices yet. Create one, or open a confirmed sale and choose Create Invoice."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="admin-table-footer"><span>Showing {filtered.length} of {invoices.length} invoices</span></div>
      </section>
    </>
  );
}
