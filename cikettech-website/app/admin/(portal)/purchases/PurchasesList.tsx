"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EyeIcon, PencilIcon, PlusIcon, SearchIcon, TrashIcon } from "../../../components/admin-icons";
import { adminFetch } from "../../../lib/api";
import { ExportButton, Pill } from "../_enterprise/ui";

export type PurchaseStatus = "Draft" | "Ordered" | "Received" | "Cancelled";

export type Purchase = {
  id: string;
  supplier_id: string;
  supplier_name: string;
  purchase_date: string;
  status: PurchaseStatus;
  approval_status: "Not Submitted" | "Pending" | "Approved" | "Rejected";
  approval_required: boolean;
  warehouse_id: string | null;
  warehouse_name: string | null;
  requested_by: string | null;
  requested_at: string | null;
  decided_by: string | null;
  decided_at: string | null;
  approval_note: string;
  total_amount: number;
  notes: string;
  created_at: string;
  updated_at: string;
};

export function formatAmount(amount: number) {
  return amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString();
}

function statusClass(status: PurchaseStatus) {
  return `admin-status admin-purchase-status-${status.toLowerCase()}`;
}

export default function PurchasesList({ purchases }: { purchases: Purchase[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const normalizedSearch = search.trim().toLowerCase();
  const filtered = purchases.filter((purchase) =>
    [purchase.id, purchase.supplier_name, purchase.status, purchase.purchase_date]
      .some((value) => value?.toLowerCase().includes(normalizedSearch))
  );

  async function remove(purchase: Purchase) {
    if (!confirm(`Delete purchase ${purchase.id.slice(0, 8)}? This cannot be undone.`)) return;
    setError("");
    try {
      const response = await adminFetch(`/api/admin/purchases/${purchase.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete purchase.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete purchase.");
    }
  }

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h1>Purchases</h1>
          <p>Track supplier orders and received inventory.</p>
        </div>
        <ExportButton dataset="purchases" />
        <Link className="primary-button admin-new-btn" href="/admin/purchases/new">
          <PlusIcon /> Add Purchase
        </Link>
      </div>
      {error && <p className="admin-login-error" role="alert">{error}</p>}
      <section className="admin-card admin-products-card" aria-label="Purchase list">
        <div className="admin-search-row">
          <label className="admin-search">
            <SearchIcon />
            <span className="sr-only">Search purchases</span>
            <input
              type="search"
              placeholder="Search supplier or status..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
        <div className="admin-table-wrapper flush admin-purchases-desktop">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Purchase ID</th>
                <th>Supplier</th>
                <th>Purchase date</th>
                <th>Status</th>
                <th>Approval</th>
                <th>Total amount</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((purchase) => (
                <tr key={purchase.id}>
                  <td className="admin-table-name">{purchase.id.slice(0, 8)}</td>
                  <td>{purchase.supplier_name}</td>
                  <td>{formatDate(purchase.purchase_date)}</td>
                  <td><span className={statusClass(purchase.status)}>{purchase.status}</span></td>
                  <td>{purchase.status === "Draft" ? (purchase.approval_required ? <Pill>{purchase.approval_status}</Pill> : <span className="ent-muted">Not needed</span>) : <span className="ent-muted">—</span>}</td>
                  <td>{formatAmount(purchase.total_amount)}</td>
                  <td>{new Date(purchase.created_at).toLocaleDateString()}</td>
                  <td>
                    <div className="admin-row-actions">
                      <Link href={`/admin/purchases/${purchase.id}`} aria-label="View purchase"><EyeIcon /></Link>
                      {!["Received", "Cancelled"].includes(purchase.status) && (
                        <Link href={`/admin/purchases/${purchase.id}/edit`} aria-label="Edit purchase"><PencilIcon /></Link>
                      )}
                      <button type="button" className="danger" aria-label="Delete purchase" disabled={["Ordered", "Received"].includes(purchase.status)} onClick={() => remove(purchase)}><TrashIcon /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={8} className="admin-empty-row">{purchases.length ? "No purchases match your search." : "No purchases yet. Add a purchase to get started."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="admin-purchases-mobile">
          {filtered.map((purchase) => (
            <article className="admin-purchase-mobile-card" key={purchase.id}>
              <div className="admin-inventory-mobile-title">
                <div><h2>{purchase.supplier_name}</h2><p>Purchase {purchase.id.slice(0, 8)}</p></div>
                <span className={statusClass(purchase.status)}>{purchase.status}</span>
              </div>
              <dl>
                <div><dt>Purchase date</dt><dd>{formatDate(purchase.purchase_date)}</dd></div>
                <div><dt>Total amount</dt><dd>{formatAmount(purchase.total_amount)}</dd></div>
                <div><dt>Created</dt><dd>{new Date(purchase.created_at).toLocaleDateString()}</dd></div>
              </dl>
              <div className="admin-inventory-mobile-actions">
                <Link className="admin-outline-btn compact" href={`/admin/purchases/${purchase.id}`}>View</Link>
                {!["Received", "Cancelled"].includes(purchase.status) && <Link className="admin-outline-btn compact" href={`/admin/purchases/${purchase.id}/edit`}>Edit</Link>}
                {!["Ordered", "Received"].includes(purchase.status) && <button type="button" className="admin-btn-danger" onClick={() => remove(purchase)}>Delete</button>}
              </div>
            </article>
          ))}
          {filtered.length === 0 && <p className="admin-empty">{purchases.length ? "No purchases match your search." : "No purchases yet. Add a purchase to get started."}</p>}
        </div>
        <div className="admin-table-footer"><span>Showing {filtered.length} of {purchases.length} purchases</span></div>
      </section>
    </>
  );
}
