"use client";

import { useState } from "react";
import { ErrorNote, Field, apiSend, useAction } from "../_enterprise/ui";
import type { Warehouse } from "../_enterprise/types";

export default function WarehouseForm({
  warehouse,
  onDone,
}: {
  warehouse?: Warehouse;
  onDone: () => void;
}) {
  const { busy, error, run } = useAction();
  const [form, setForm] = useState({
    name: warehouse?.name ?? "",
    code: warehouse?.code ?? "",
    location: warehouse?.location ?? "",
    is_default: warehouse?.is_default ?? false,
    is_active: warehouse?.is_active ?? true,
  });

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const saved = await run(() => apiSend(
      warehouse ? `/api/admin/warehouses/${warehouse.id}` : "/api/admin/warehouses",
      warehouse ? "PUT" : "POST",
      form,
    ));
    if (saved) onDone();
  }

  return (
    <form className="admin-card ent-panel" onSubmit={save}>
      <h2>{warehouse ? `Edit ${warehouse.name}` : "New warehouse"}</h2>
      <div className="ent-form-grid three">
        <Field label="Name *">
          <input required maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
        </Field>
        <Field label="Code *" hint="Short code, e.g. MAIN or BOLE">
          <input required maxLength={20} pattern="[A-Za-z0-9_\-]+" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} />
        </Field>
        <Field label="Location / address">
          <input maxLength={500} value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} />
        </Field>
      </div>
      <div className="ent-form-footer">
        <div className="admin-form-actions">
          <label className="ent-checkbox">
            <input type="checkbox" checked={form.is_default} disabled={warehouse?.is_default} onChange={(event) => setForm({ ...form, is_default: event.target.checked })} />
            Default warehouse (new stock, sales, and purchases use it unless another is chosen)
          </label>
          {warehouse && !warehouse.is_default && (
            <label className="ent-checkbox">
              <input type="checkbox" checked={form.is_active} onChange={(event) => setForm({ ...form, is_active: event.target.checked })} />
              Active
            </label>
          )}
        </div>
        <div className="admin-form-actions">
          <button type="button" className="admin-outline-btn compact" onClick={onDone}>Cancel</button>
          <button type="submit" className="primary-button admin-new-btn" disabled={busy}>{busy ? "Saving..." : "Save warehouse"}</button>
        </div>
      </div>
      <ErrorNote message={error} />
    </form>
  );
}
