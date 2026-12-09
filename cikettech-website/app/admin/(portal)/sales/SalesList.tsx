"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EyeIcon, PencilIcon, PlusIcon, SearchIcon, TrashIcon } from "../../../components/admin-icons";
import { adminFetch } from "../../../lib/api";
import { ExportButton } from "../_enterprise/ui";
import { useSession } from "../_enterprise/session";

export type SaleStatus = "Draft" | "Confirmed" | "Cancelled";

export type Sale = {
  id: string;
  customer_id: string;
  customer_name: string;
  customer_organization: string;
  sale_date: string;
  status: SaleStatus;
  warehouse_id: string | null;
  warehouse_name: string | null;
  invoice_id: string | null;
  total_amount: number;
  notes: string;
  created_at: string;
  updated_at: string;
};

export function formatSaleAmount(amount: number) {
  return amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString();
}

function statusClass(status: SaleStatus) {
  return `admin-sale-status admin-sale-status-${status.toLowerCase()}`;
}

export default function SalesList({ sales }: { sales: Sale[] }) {
  const router = useRouter();
  const canEdit = useSession().canWrite("sales");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const normalizedSearch = search.trim().toLowerCase();
  const filtered = sales.filter((sale) =>
    [sale.id, sale.customer_name, sale.customer_organization, sale.status, sale.sale_date]
      .some((value) => value?.toLowerCase().includes(normalizedSearch))
  );

  async function remove(sale: Sale) {
    if (!confirm(`Delete draft sale ${sale.id.slice(0, 8)}? This cannot be undone.`)) return;
    setError("");
    try {
      const response = await adminFetch(`/api/admin/sales/${sale.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete sale.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete sale.");
    }
  }

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h1>Sales</h1>
          <p>Manage customer sales and inventory deductions.</p>
        </div>
        <div className="admin-form-actions ent-head-actions">
          <ExportButton dataset="sales" />
          {canEdit && (
            <Link className="primary-button admin-new-btn" href="/admin/sales/new">
              <PlusIcon /> Add Sale
            </Link>
          )}
        </div>
      </div>
      {error && <p className="admin-login-error" role="alert">{error}</p>}
      <section className="admin-card admin-products-card" aria-label="Sales list">
        <div className="admin-search-row">
          <label className="admin-search">
            <SearchIcon />
            <span className="sr-only">Search sales</span>
            <input
              type="search"
              placeholder="Search customer or status..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
        <div className="admin-table-wrapper flush admin-sales-desktop">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Sale ID</th>
                <th>Customer</th>
                <th>Sale date</th>
                <th>Status</th>
                <th>Total amount</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((sale) => (
                <tr key={sale.id}>
                  <td className="admin-table-name">{sale.id.slice(0, 8)}</td>
                  <td>{sale.customer_name}{sale.customer_organization ? ` · ${sale.customer_organization}` : ""}</td>
                  <td>{formatDate(sale.sale_date)}</td>
                  <td><span className={statusClass(sale.status)}>{sale.status}</span></td>
                  <td>{formatSaleAmount(sale.total_amount)}</td>
                  <td>{new Date(sale.created_at).toLocaleDateString()}</td>
                  <td>
                    <div className="admin-row-actions">
                      <Link href={`/admin/sales/${sale.id}`} aria-label="View sale"><EyeIcon /></Link>
                      {sale.status === "Draft" && <Link href={`/admin/sales/${sale.id}/edit`} aria-label="Edit sale"><PencilIcon /></Link>}
                      <button type="button" className="danger" aria-label="Delete draft sale" disabled={sale.status !== "Draft"} onClick={() => remove(sale)}><TrashIcon /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={7} className="admin-empty-row">{sales.length ? "No sales match your search." : "No sales yet. Add a sale to get started."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="admin-sales-mobile">
          {filtered.map((sale) => (
            <article className="admin-sale-mobile-card" key={sale.id}>
              <div className="admin-inventory-mobile-title">
                <div><h2>{sale.customer_name}</h2><p>Sale {sale.id.slice(0, 8)}</p></div>
                <span className={statusClass(sale.status)}>{sale.status}</span>
              </div>
              <dl>
                <div><dt>Sale date</dt><dd>{formatDate(sale.sale_date)}</dd></div>
                <div><dt>Total amount</dt><dd>{formatSaleAmount(sale.total_amount)}</dd></div>
                <div><dt>Created</dt><dd>{new Date(sale.created_at).toLocaleDateString()}</dd></div>
              </dl>
              <div className="admin-inventory-mobile-actions">
                <Link className="admin-outline-btn compact" href={`/admin/sales/${sale.id}`}>View</Link>
                {sale.status === "Draft" && <Link className="admin-outline-btn compact" href={`/admin/sales/${sale.id}/edit`}>Edit</Link>}
                {sale.status === "Draft" && <button type="button" className="admin-btn-danger" onClick={() => remove(sale)}>Delete</button>}
              </div>
            </article>
          ))}
          {filtered.length === 0 && <p className="admin-empty">{sales.length ? "No sales match your search." : "No sales yet. Add a sale to get started."}</p>}
        </div>
        <div className="admin-table-footer"><span>Showing {filtered.length} of {sales.length} sales</span></div>
      </section>
    </>
  );
}
