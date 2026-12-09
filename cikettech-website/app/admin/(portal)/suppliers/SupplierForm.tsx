"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon } from "../../../components/admin-icons";
import { adminFetch } from "../../../lib/api";
import type { Supplier } from "./SuppliersList";

export default function SupplierForm({ supplier }: { supplier?: Supplier }) {
  const router = useRouter();
  const [form, setForm] = useState({
    supplier_name: supplier?.supplier_name ?? "",
    contact_person: supplier?.contact_person ?? "",
    email: supplier?.email ?? "",
    phone: supplier?.phone ?? "",
    address: supplier?.address ?? "",
    products_supplied: supplier?.products_supplied.join("\n") ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function updateField(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setError("");
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const body = {
        ...form,
        products_supplied: form.products_supplied
          .split("\n")
          .map((item) => item.trim())
          .filter(Boolean),
      };
      const response = await adminFetch(`/api/admin/suppliers${supplier ? `/${supplier.id}` : ""}`, {
        method: supplier ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.details?.join(" ") || data.error || "Could not save supplier.");
      router.push(supplier ? `/admin/suppliers/${supplier.id}` : `/admin/suppliers/${data.id}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save supplier.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Link className="admin-back-link" href={supplier ? `/admin/suppliers/${supplier.id}` : "/admin/suppliers"}>
        <ArrowLeftIcon /> {supplier ? "Back to Supplier" : "Back to Suppliers"}
      </Link>
      <div className="admin-page-head">
        <div>
          <h1>{supplier ? "Edit Supplier" : "Add Supplier"}</h1>
          {supplier && <p>Supplier ID: {supplier.id}</p>}
        </div>
      </div>
      <form className="admin-card admin-supplier-form" onSubmit={save}>
        <h3>Supplier Information</h3>
        <div className="admin-card-divider" />
        <div className="admin-supplier-form-grid">
          <label>
            Supplier name *
            <input required maxLength={200} value={form.supplier_name} onChange={(event) => updateField("supplier_name", event.target.value)} />
          </label>
          <label>
            Contact person
            <input maxLength={200} value={form.contact_person} onChange={(event) => updateField("contact_person", event.target.value)} />
          </label>
          <label>
            Email
            <input type="email" maxLength={254} value={form.email} onChange={(event) => updateField("email", event.target.value)} />
          </label>
          <label>
            Phone
            <input type="tel" maxLength={100} value={form.phone} onChange={(event) => updateField("phone", event.target.value)} />
          </label>
          <label className="admin-supplier-form-wide">
            Address
            <textarea rows={3} maxLength={1000} value={form.address} onChange={(event) => updateField("address", event.target.value)} />
          </label>
          <label className="admin-supplier-form-wide">
            Products / components supplied
            <textarea
              rows={5}
              placeholder={"Enter one product or component per line"}
              value={form.products_supplied}
              onChange={(event) => updateField("products_supplied", event.target.value)}
            />
            <span className="admin-supplier-form-hint">Enter up to 100 items, one per line.</span>
          </label>
        </div>
        {error && <p className="admin-login-error" role="alert">{error}</p>}
        <div className="admin-form-actions admin-supplier-form-actions">
          <Link className="admin-outline-btn compact" href={supplier ? `/admin/suppliers/${supplier.id}` : "/admin/suppliers"}>Cancel</Link>
          <button type="submit" className="primary-button admin-new-btn" disabled={saving}>
            {saving ? "Saving..." : supplier ? "Save Changes" : "Create Supplier"}
          </button>
        </div>
      </form>
    </>
  );
}
