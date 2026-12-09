"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon } from "../../../components/admin-icons";
import { adminFetch } from "../../../lib/api";
import type { InventoryItem } from "./InventoryList";
import type { SupplierOption, Warehouse } from "../_enterprise/types";

type CountField = "quantity" | "minimum_quantity" | "reorder_quantity";

export default function InventoryForm({
  item,
  suppliers,
  warehouses,
}: {
  item?: InventoryItem;
  suppliers: SupplierOption[];
  warehouses: Warehouse[];
}) {
  const router = useRouter();
  const activeWarehouses = warehouses.filter((warehouse) => warehouse.is_active);
  const [form, setForm] = useState({
    item_name: item?.item_name ?? "",
    sku: item?.sku ?? "",
    item_type: item?.item_type ?? "Product",
    quantity: item?.quantity ?? 0,
    minimum_quantity: item?.minimum_quantity ?? 0,
    reorder_quantity: item?.reorder_quantity ?? 0,
    unit_cost: item ? String(item.unit_cost ?? 0) : "0",
    preferred_supplier_id: item?.preferred_supplier_id ?? "",
    storage_location: item?.storage_location ?? "",
    warehouse_id: activeWarehouses.find((warehouse) => warehouse.is_default)?.id ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function updateText(field: "item_name" | "sku" | "item_type" | "storage_location" | "preferred_supplier_id" | "warehouse_id" | "unit_cost", value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setError("");
  }

  function updateCount(field: CountField, value: string) {
    setForm((current) => ({ ...current, [field]: value === "" ? Number.NaN : Number(value) }));
    setError("");
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const { quantity, warehouse_id: warehouseId, unit_cost: unitCost, ...rest } = form;
      // Stock levels change through warehouse adjustments once an item exists.
      const body = {
        ...rest,
        unit_cost: Number(unitCost || 0),
        preferred_supplier_id: rest.preferred_supplier_id || null,
        ...(item ? {} : { quantity, warehouse_id: warehouseId || null }),
      };
      const response = await adminFetch(`/api/admin/inventory${item ? `/${item.id}` : ""}`, {
        method: item ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.details?.join(" ") || data.error || "Could not save inventory item.");
      router.push(item ? `/admin/inventory/${item.id}` : `/admin/inventory/${data.id}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save inventory item.");
    } finally {
      setSaving(false);
    }
  }

  const countValue = (field: CountField) => (Number.isNaN(form[field]) ? "" : form[field]);

  return (
    <>
      <Link className="admin-back-link" href={item ? `/admin/inventory/${item.id}` : "/admin/inventory"}>
        <ArrowLeftIcon /> {item ? "Back to Item" : "Back to Inventory"}
      </Link>
      <div className="admin-page-head">
        <div>
          <h1>{item ? "Edit Inventory Item" : "Add Inventory Item"}</h1>
          {item && <p>Item ID: {item.id}</p>}
        </div>
      </div>
      <form className="admin-card admin-inventory-form" onSubmit={save}>
        <h3>Item Information</h3>
        <div className="admin-card-divider" />
        <div className="admin-inventory-form-grid">
          <label>
            Item name *
            <input required maxLength={200} value={form.item_name} onChange={(event) => updateText("item_name", event.target.value)} />
          </label>
          <label>
            SKU *
            <input required maxLength={200} value={form.sku} onChange={(event) => updateText("sku", event.target.value)} />
          </label>
          <label>
            Item type *
            <select value={form.item_type} onChange={(event) => updateText("item_type", event.target.value)}>
              <option>Product</option>
              <option>Component</option>
            </select>
          </label>
          <label>
            Storage location
            <input maxLength={200} value={form.storage_location} onChange={(event) => updateText("storage_location", event.target.value)} />
          </label>
          {!item && (
            <>
              <label>
                Opening quantity
                <input type="number" min={0} step={1} value={countValue("quantity")} onChange={(event) => updateCount("quantity", event.target.value)} />
              </label>
              <label>
                Opening stock warehouse
                <select value={form.warehouse_id} onChange={(event) => updateText("warehouse_id", event.target.value)}>
                  {activeWarehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
                </select>
              </label>
            </>
          )}
        </div>
        {item && (
          <p className="ent-muted">
            Current stock: <strong>{item.quantity}</strong> across all warehouses. To change it, use <em>Adjust stock</em> on the item page, or record a purchase, sale, or transfer.
          </p>
        )}

        <h3 style={{ marginTop: 24 }}>Reordering</h3>
        <div className="admin-card-divider" />
        <div className="admin-inventory-form-grid">
          <label>
            Reorder point (minimum quantity) *
            <input required type="number" min={0} step={1} value={countValue("minimum_quantity")} onChange={(event) => updateCount("minimum_quantity", event.target.value)} />
          </label>
          <label>
            Reorder quantity
            <input type="number" min={0} step={1} value={countValue("reorder_quantity")} onChange={(event) => updateCount("reorder_quantity", event.target.value)} />
          </label>
          <label>
            Unit cost
            <input type="number" min={0} step="0.01" value={form.unit_cost} onChange={(event) => updateText("unit_cost", event.target.value)} />
          </label>
          <label>
            Preferred supplier
            <select value={form.preferred_supplier_id} onChange={(event) => updateText("preferred_supplier_id", event.target.value)}>
              <option value="">None</option>
              {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.supplier_name}</option>)}
            </select>
          </label>
        </div>
        <p className="ent-muted">
          When stock falls to the reorder point the item appears in Stock Alerts. The reorder quantity is the amount suggested for a new purchase order (0 = just enough to get back above the reorder point). Unit cost updates automatically when a purchase is received.
        </p>
        {error && <p className="admin-login-error" role="alert">{error}</p>}
        <div className="admin-form-actions admin-inventory-form-actions">
          <Link className="admin-outline-btn compact" href={item ? `/admin/inventory/${item.id}` : "/admin/inventory"}>Cancel</Link>
          <button type="submit" className="primary-button admin-new-btn" disabled={saving}>
            {saving ? "Saving..." : item ? "Save Changes" : "Create Item"}
          </button>
        </div>
      </form>
    </>
  );
}
