"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon, TrashIcon } from "../../../components/admin-icons";
import { adminFetch } from "../../../lib/api";
import type { Customer } from "./CustomersList";

const customerTypes = ["Individual", "Business", "Government", "Nonprofit", "Other"];

export default function CustomerForm({
  customer,
  initialSuccess = "",
}: {
  customer?: Customer;
  initialSuccess?: string;
}) {
  const router = useRouter();
  const [form, setForm] = useState({
    full_name: customer?.full_name ?? "",
    organization: customer?.organization ?? "",
    email: customer?.email ?? "",
    phone: customer?.phone ?? "",
    address: customer?.address ?? "",
    customer_type: customer?.customer_type ?? "Business",
  });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(initialSuccess);

  function updateField(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setError("");
    setSuccess("");
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const response = await adminFetch(`/api/admin/customers${customer ? `/${customer.id}` : ""}`, {
        method: customer ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.details?.join(" ") || data.error || "Could not save customer.");
      setSuccess(customer ? "Customer updated." : "Customer created.");
      if (!customer) {
        router.push(`/admin/customers/${data.id}?created=1`);
      }
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save customer.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!customer || !confirm(`Delete ${customer.full_name}? This cannot be undone.`)) return;
    setDeleting(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/customers/${customer.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete customer.");
      router.push("/admin/customers");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete customer.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Link className="admin-back-link" href="/admin/customers">
        <ArrowLeftIcon /> Back to Customers
      </Link>
      <div className="admin-page-head">
        <div>
          <h1>{customer ? "Customer Details" : "Add Customer"}</h1>
          {customer && <p>Customer ID: {customer.id}</p>}
        </div>
        {customer && (
          <button type="button" className="admin-btn-danger" onClick={remove} disabled={deleting}>
            <TrashIcon /> {deleting ? "Deleting..." : "Delete Customer"}
          </button>
        )}
      </div>

      <form className="admin-card admin-customer-form" onSubmit={save}>
        <h3>Customer Information</h3>
        <div className="admin-card-divider" />
        <div className="admin-customer-form-grid">
          <label>
            Full name *
            <input required maxLength={200} value={form.full_name} onChange={(event) => updateField("full_name", event.target.value)} />
          </label>
          <label>
            Organization / company
            <input maxLength={254} value={form.organization} onChange={(event) => updateField("organization", event.target.value)} />
          </label>
          <label>
            Email
            <input type="email" maxLength={254} value={form.email} onChange={(event) => updateField("email", event.target.value)} />
          </label>
          <label>
            Phone
            <input type="tel" maxLength={254} value={form.phone} onChange={(event) => updateField("phone", event.target.value)} />
          </label>
          <label>
            Customer type
            <select value={form.customer_type} onChange={(event) => updateField("customer_type", event.target.value)}>
              {customerTypes.map((type) => <option key={type}>{type}</option>)}
            </select>
          </label>
          <label className="admin-customer-address">
            Address
            <textarea rows={3} maxLength={1000} value={form.address} onChange={(event) => updateField("address", event.target.value)} />
          </label>
        </div>
        {error && <p className="admin-login-error" role="alert">{error}</p>}
        {success && <p className="admin-customer-success" role="status">{success}</p>}
        <div className="admin-form-actions admin-customer-form-actions">
          <Link className="admin-outline-btn compact" href="/admin/customers">Cancel</Link>
          <button type="submit" className="primary-button admin-new-btn" disabled={saving}>
            {saving ? "Saving..." : customer ? "Save Changes" : "Create Customer"}
          </button>
        </div>
      </form>
    </>
  );
}
