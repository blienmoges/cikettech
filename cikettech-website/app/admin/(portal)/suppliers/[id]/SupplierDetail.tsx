"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon, PencilIcon, TrashIcon } from "../../../../components/admin-icons";
import { adminFetch } from "../../../../lib/api";
import type { Supplier } from "../SuppliersList";

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

export default function SupplierDetail({ supplier }: { supplier: Supplier }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function remove() {
    if (!confirm(`Delete ${supplier.supplier_name}? This cannot be undone.`)) return;
    setDeleting(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/suppliers/${supplier.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete supplier.");
      router.push("/admin/suppliers");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete supplier.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Link className="admin-back-link" href="/admin/suppliers">
        <ArrowLeftIcon /> Back to Suppliers
      </Link>
      <div className="admin-page-head">
        <div>
          <h1>{supplier.supplier_name}</h1>
          <p>Supplier ID: {supplier.id}</p>
        </div>
        <div className="admin-form-actions">
          <Link className="admin-outline-btn compact" href={`/admin/suppliers/${supplier.id}/edit`}>
            <PencilIcon /> Edit Supplier
          </Link>
          <button type="button" className="admin-btn-danger" onClick={remove} disabled={deleting}>
            <TrashIcon /> {deleting ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
      {error && <p className="admin-login-error" role="alert">{error}</p>}
      <section className="admin-card admin-supplier-detail">
        <h3>Supplier Information</h3>
        <div className="admin-card-divider" />
        <dl className="admin-supplier-detail-grid">
          <div><dt>Supplier name</dt><dd>{supplier.supplier_name}</dd></div>
          <div><dt>Contact person</dt><dd>{supplier.contact_person || "—"}</dd></div>
          <div><dt>Email</dt><dd>{supplier.email || "—"}</dd></div>
          <div><dt>Phone</dt><dd>{supplier.phone || "—"}</dd></div>
          <div className="admin-supplier-detail-wide"><dt>Address</dt><dd>{supplier.address || "—"}</dd></div>
          <div className="admin-supplier-detail-wide">
            <dt>Products / components supplied</dt>
            {supplier.products_supplied.length
              ? <ul>{supplier.products_supplied.map((item) => <li key={item}>{item}</li>)}</ul>
              : <dd>—</dd>}
          </div>
          <div><dt>Created</dt><dd>{formatDate(supplier.created_at)}</dd></div>
          <div><dt>Updated</dt><dd>{formatDate(supplier.updated_at)}</dd></div>
        </dl>
      </section>
    </>
  );
}
