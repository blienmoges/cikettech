"use client";

import Link from "next/link";
import { ExportButton } from "../_enterprise/ui";
import { useSession } from "../_enterprise/session";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EyeIcon, PencilIcon, PlusIcon, SearchIcon, TrashIcon } from "../../../components/admin-icons";
import { adminFetch } from "../../../lib/api";

export type Supplier = {
  id: string;
  supplier_name: string;
  contact_person: string;
  email: string;
  phone: string;
  address: string;
  products_supplied: string[];
  created_at: string;
  updated_at: string;
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString();
}

export default function SuppliersList({ suppliers }: { suppliers: Supplier[] }) {
  const canEdit = useSession().canWrite("suppliers");
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const normalizedSearch = search.trim().toLowerCase();
  const filtered = suppliers.filter((supplier) =>
    [
      supplier.supplier_name,
      supplier.contact_person,
      supplier.email,
      supplier.phone,
      ...supplier.products_supplied,
    ].some((value) => value?.toLowerCase().includes(normalizedSearch))
  );

  async function remove(supplier: Supplier) {
    if (!confirm(`Delete ${supplier.supplier_name}? This cannot be undone.`)) return;
    setError("");
    try {
      const response = await adminFetch(`/api/admin/suppliers/${supplier.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete supplier.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete supplier.");
    }
  }

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h1>Suppliers</h1>
          <p>Manage supplier contacts and the products or components they provide.</p>
        </div>
        <div className="admin-form-actions ent-head-actions">
          <ExportButton dataset="suppliers" />
          {canEdit && (
          <Link className="primary-button admin-new-btn" href="/admin/suppliers/new">
            <PlusIcon /> Add Supplier
          </Link>
          )}
        </div>
      </div>
      {error && <p className="admin-login-error" role="alert">{error}</p>}
      <section className="admin-card admin-products-card" aria-label="Supplier list">
        <div className="admin-search-row">
          <label className="admin-search">
            <SearchIcon />
            <span className="sr-only">Search suppliers</span>
            <input
              type="search"
              placeholder="Search suppliers..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
        <div className="admin-table-wrapper flush admin-suppliers-desktop">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Contact person</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Products / components</th>
                <th>Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((supplier) => (
                <tr key={supplier.id}>
                  <td>
                    <div className="admin-table-name">{supplier.supplier_name}</div>
                    <small>ID: {supplier.id.slice(0, 8)}</small>
                  </td>
                  <td>{supplier.contact_person || "—"}</td>
                  <td>{supplier.email || "—"}</td>
                  <td>{supplier.phone || "—"}</td>
                  <td>{supplier.products_supplied.join(", ") || "—"}</td>
                  <td>{formatDate(supplier.updated_at)}</td>
                  <td>
                    <div className="admin-row-actions">
                      <Link href={`/admin/suppliers/${supplier.id}`} aria-label={`View ${supplier.supplier_name}`}><EyeIcon /></Link>
                      <Link href={`/admin/suppliers/${supplier.id}/edit`} aria-label={`Edit ${supplier.supplier_name}`}><PencilIcon /></Link>
                      <button type="button" className="danger" aria-label={`Delete ${supplier.supplier_name}`} onClick={() => remove(supplier)}><TrashIcon /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="admin-empty-row">
                    {suppliers.length ? "No suppliers match your search." : "No suppliers yet. Add a supplier to get started."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="admin-suppliers-mobile">
          {filtered.map((supplier) => (
            <article className="admin-supplier-mobile-card" key={supplier.id}>
              <div className="admin-inventory-mobile-title">
                <div>
                  <h2>{supplier.supplier_name}</h2>
                  <p>{supplier.contact_person || "No contact person"}</p>
                </div>
              </div>
              <dl>
                <div><dt>Email</dt><dd>{supplier.email || "—"}</dd></div>
                <div><dt>Phone</dt><dd>{supplier.phone || "—"}</dd></div>
                <div className="admin-supplier-mobile-wide"><dt>Products / components</dt><dd>{supplier.products_supplied.join(", ") || "—"}</dd></div>
                <div><dt>Updated</dt><dd>{formatDate(supplier.updated_at)}</dd></div>
              </dl>
              <div className="admin-inventory-mobile-actions">
                <Link className="admin-outline-btn compact" href={`/admin/suppliers/${supplier.id}`}>View</Link>
                <Link className="admin-outline-btn compact" href={`/admin/suppliers/${supplier.id}/edit`}>Edit</Link>
                <button type="button" className="admin-btn-danger" onClick={() => remove(supplier)}>Delete</button>
              </div>
            </article>
          ))}
          {filtered.length === 0 && (
            <p className="admin-empty">{suppliers.length ? "No suppliers match your search." : "No suppliers yet. Add a supplier to get started."}</p>
          )}
        </div>
        <div className="admin-table-footer">
          <span>Showing {filtered.length} of {suppliers.length} suppliers</span>
        </div>
      </section>
    </>
  );
}
