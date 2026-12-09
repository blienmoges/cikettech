"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EyeIcon, PencilIcon, PlusIcon, SearchIcon, TrashIcon } from "../../../components/admin-icons";
import { adminFetch } from "../../../lib/api";
import { ExportButton } from "../_enterprise/ui";
import { useSession } from "../_enterprise/session";

export type InventoryItem = {
  id: string;
  item_name: string;
  sku: string;
  item_type: "Product" | "Component";
  quantity: number;
  minimum_quantity: number;
  storage_location: string;
  reorder_quantity: number;
  unit_cost: number;
  preferred_supplier_id: string | null;
  preferred_supplier_name: string | null;
  status: "In Stock" | "Low Stock" | "Out of Stock";
  created_at: string;
  updated_at: string;
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString();
}

function statusClass(status: InventoryItem["status"]) {
  return `admin-status admin-inventory-status-${status.toLowerCase().replace(/\s+/g, "-")}`;
}

export default function InventoryList({ items }: { items: InventoryItem[] }) {
  const router = useRouter();
  const canEdit = useSession().canWrite("inventory");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const normalizedSearch = search.trim().toLowerCase();
  const filtered = items.filter((item) =>
    [item.item_name, item.sku, item.item_type, item.storage_location]
      .some((value) => value?.toLowerCase().includes(normalizedSearch))
  );

  async function remove(item: InventoryItem) {
    if (!confirm(`Delete ${item.item_name} (${item.sku})? This cannot be undone.`)) return;
    setError("");
    try {
      const response = await adminFetch(`/api/admin/inventory/${item.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete inventory item.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete inventory item.");
    }
  }

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h1>Inventory</h1>
          <p>Track product and component stock levels.</p>
        </div>
        <div className="admin-form-actions ent-head-actions">
          <ExportButton dataset="inventory" />
          <ExportButton dataset="stock-movements" label="Stock ledger" />
          <Link className="admin-outline-btn compact" href="/admin/inventory/alerts">Stock alerts</Link>
          {canEdit && (
            <Link className="primary-button admin-new-btn" href="/admin/inventory/new">
              <PlusIcon /> Add Inventory Item
            </Link>
          )}
        </div>
      </div>

      {error && <p className="admin-login-error" role="alert">{error}</p>}

      <section className="admin-card admin-products-card" aria-label="Inventory list">
        <div className="admin-search-row">
          <label className="admin-search">
            <SearchIcon />
            <span className="sr-only">Search inventory</span>
            <input
              type="search"
              placeholder="Search inventory..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
        <div className="admin-table-wrapper flush admin-inventory-desktop">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>SKU</th>
                <th>Quantity</th>
                <th>Minimum</th>
                <th>Location</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="admin-table-name">{item.item_name}</div>
                    <small>{item.item_type} · Updated {formatDate(item.updated_at)}</small>
                  </td>
                  <td>{item.sku}</td>
                  <td>{item.quantity}</td>
                  <td>{item.minimum_quantity}</td>
                  <td>{item.storage_location || "—"}</td>
                  <td><span className={statusClass(item.status)}>{item.status}</span></td>
                  <td>
                    <div className="admin-row-actions">
                      <Link href={`/admin/inventory/${item.id}`} aria-label={`View ${item.item_name}`}><EyeIcon /></Link>
                      <Link href={`/admin/inventory/${item.id}/edit`} aria-label={`Edit ${item.item_name}`}><PencilIcon /></Link>
                      <button type="button" className="danger" aria-label={`Delete ${item.item_name}`} onClick={() => remove(item)}><TrashIcon /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="admin-empty-row">
                    {items.length ? "No inventory items match your search." : "No inventory items yet. Add an item to get started."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="admin-inventory-mobile">
          {filtered.map((item) => (
            <article className="admin-inventory-mobile-card" key={item.id}>
              <div className="admin-inventory-mobile-title">
                <div>
                  <h2>{item.item_name}</h2>
                  <p>{item.item_type} · {item.sku}</p>
                </div>
                <span className={statusClass(item.status)}>{item.status}</span>
              </div>
              <dl>
                <div><dt>Quantity</dt><dd>{item.quantity}</dd></div>
                <div><dt>Minimum</dt><dd>{item.minimum_quantity}</dd></div>
                <div><dt>Location</dt><dd>{item.storage_location || "—"}</dd></div>
                <div><dt>Updated</dt><dd>{formatDate(item.updated_at)}</dd></div>
              </dl>
              <div className="admin-inventory-mobile-actions">
                <Link className="admin-outline-btn compact" href={`/admin/inventory/${item.id}`}>View</Link>
                <Link className="admin-outline-btn compact" href={`/admin/inventory/${item.id}/edit`}>Edit</Link>
                <button type="button" className="admin-btn-danger" onClick={() => remove(item)}>Delete</button>
              </div>
            </article>
          ))}
          {filtered.length === 0 && (
            <p className="admin-empty">{items.length ? "No inventory items match your search." : "No inventory items yet. Add an item to get started."}</p>
          )}
        </div>
        <div className="admin-table-footer">
          <span>Showing {filtered.length} of {items.length} inventory items</span>
        </div>
      </section>
    </>
  );
}
