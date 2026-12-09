"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon, PlusIcon, TrashIcon } from "../../../components/admin-icons";
import { adminFetch } from "../../../lib/api";
import { formatAmount, type Purchase, type PurchaseStatus } from "./PurchasesList";

type SupplierOption = { id: string; supplier_name: string };
type WarehouseOption = { id: string; name: string; is_default: boolean; is_active: boolean };
type InventoryOption = { id: string; item_name: string; sku: string; quantity: number };
type PurchaseItem = { inventory_item_id: string; quantity: number; unit_cost: number };

const statuses: PurchaseStatus[] = ["Draft", "Ordered", "Received", "Cancelled"];

function today() {
  return new Date().toISOString().slice(0, 10);
}

export default function PurchaseForm({
  purchase,
  suppliers,
  inventoryItems,
  warehouses,
}: {
  purchase?: Purchase & { items: PurchaseItem[] };
  suppliers: SupplierOption[];
  inventoryItems: InventoryOption[];
  warehouses: WarehouseOption[];
}) {
  const router = useRouter();
  const [supplierId, setSupplierId] = useState(purchase?.supplier_id ?? "");
  const [purchaseDate, setPurchaseDate] = useState(purchase?.purchase_date ?? today());
  const [status, setStatus] = useState<PurchaseStatus>(purchase?.status ?? "Draft");
  const [notes, setNotes] = useState(purchase?.notes ?? "");
  const activeWarehouses = warehouses.filter((warehouse) => warehouse.is_active || warehouse.id === purchase?.warehouse_id);
  const [warehouseId, setWarehouseId] = useState(
    purchase?.warehouse_id ?? activeWarehouses.find((warehouse) => warehouse.is_default)?.id ?? ""
  );
  const [items, setItems] = useState<PurchaseItem[]>(
    purchase?.items.map((item) => ({
      inventory_item_id: item.inventory_item_id,
      quantity: item.quantity,
      unit_cost: item.unit_cost,
    })) ?? [{ inventory_item_id: "", quantity: 1, unit_cost: 0 }]
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const finalized = purchase?.status === "Received" || purchase?.status === "Cancelled";
  const total = items.reduce(
    (sum, item) =>
      sum +
      (Number.isFinite(item.quantity) ? item.quantity : 0) *
        (Number.isFinite(item.unit_cost) ? item.unit_cost : 0),
    0
  );

  function updateItem(index: number, patch: Partial<PurchaseItem>) {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
    setError("");
  }

  function addItem() {
    setItems((current) => [...current, { inventory_item_id: "", quantity: 1, unit_cost: 0 }]);
  }

  function removeItem(index: number) {
    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/purchases${purchase ? `/${purchase.id}` : ""}`, {
        method: purchase ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplier_id: supplierId,
          purchase_date: purchaseDate,
          warehouse_id: warehouseId || null,
          status,
          notes,
          items: items.map((item) => ({
            ...item,
            quantity: Number(item.quantity),
            unit_cost: Number(item.unit_cost),
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.details?.join(" ") || data.error || "Could not save purchase.");
      router.push(`/admin/purchases/${data.id}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save purchase.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Link className="admin-back-link" href={purchase ? `/admin/purchases/${purchase.id}` : "/admin/purchases"}>
        <ArrowLeftIcon /> {purchase ? "Back to Purchase" : "Back to Purchases"}
      </Link>
      <div className="admin-page-head">
        <div>
          <h1>{purchase ? "Edit Purchase" : "Add Purchase"}</h1>
          {purchase && <p>Purchase ID: {purchase.id}</p>}
        </div>
      </div>
      <form className="admin-card admin-purchase-form" onSubmit={save}>
        <h3>Purchase Information</h3>
        <div className="admin-card-divider" />
        {finalized && <p className="admin-purchase-notice">Received and cancelled purchases are locked to preserve inventory history.</p>}
        {!finalized && (
          <p className="ent-muted">
            Purchases need approval before they can be marked Ordered or Received (see the approval threshold in Enterprise Settings).
            {purchase && purchase.approval_status !== "Not Submitted" && " Changing the supplier or items resets the current approval."}
          </p>
        )}
        <div className="admin-purchase-form-grid">
          <label>
            Supplier *
            <select required value={supplierId} disabled={finalized} onChange={(event) => setSupplierId(event.target.value)}>
              <option value="">Select a supplier</option>
              {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.supplier_name}</option>)}
            </select>
          </label>
          <label>
            Purchase date *
            <input required type="date" value={purchaseDate} disabled={finalized} onChange={(event) => setPurchaseDate(event.target.value)} />
          </label>
          <label>
            Status *
            <select value={status} disabled={finalized} onChange={(event) => setStatus(event.target.value as PurchaseStatus)}>
              {statuses.filter((value) => purchase?.status !== "Ordered" || value !== "Draft").map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label>
            Receive into warehouse *
            <select required value={warehouseId} disabled={finalized} onChange={(event) => setWarehouseId(event.target.value)}>
              {activeWarehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
            </select>
          </label>
          <label className="admin-purchase-notes-field">
            Notes
            <textarea rows={3} maxLength={5000} value={notes} disabled={finalized} onChange={(event) => setNotes(event.target.value)} />
          </label>
        </div>
        {(suppliers.length === 0 || inventoryItems.length === 0) && (
          <p className="admin-purchase-notice">
            {suppliers.length === 0 && inventoryItems.length === 0
              ? "Add a supplier and at least one inventory item before creating a purchase."
              : suppliers.length === 0
                ? "Add a supplier before creating a purchase."
                : "Add an inventory item before creating a purchase."}
          </p>
        )}

        <div className="admin-purchase-items-head">
          <div><h3>Purchase Items</h3><p>Received items are added to inventory once.</p></div>
          {!finalized && <button type="button" className="admin-outline-btn compact" onClick={addItem}><PlusIcon /> Add Item</button>}
        </div>
        {items.length === 0 && <p className="admin-empty">Add at least one item to this purchase.</p>}
        <div className="admin-purchase-items">
          {items.map((item, index) => {
            const selectedItem = inventoryItems.find((inventoryItem) => inventoryItem.id === item.inventory_item_id);
            return (
              <div className="admin-purchase-item-row" key={`${item.inventory_item_id || "new"}-${index}`}>
                <label>
                  Item *
                  <select
                    required
                    value={item.inventory_item_id}
                    disabled={finalized}
                    onChange={(event) => updateItem(index, { inventory_item_id: event.target.value })}
                  >
                    <option value="">Select inventory item</option>
                    {inventoryItems.map((inventoryItem) => (
                      <option key={inventoryItem.id} value={inventoryItem.id}>
                        {inventoryItem.item_name} ({inventoryItem.sku}) · stock {inventoryItem.quantity}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Quantity *
                  <input required type="number" min={1} step={1} value={item.quantity} disabled={finalized} onChange={(event) => updateItem(index, { quantity: event.target.value === "" ? Number.NaN : Number(event.target.value) })} />
                </label>
                <label>
                  Unit cost *
                  <input required type="number" min={0} step="0.01" value={Number.isNaN(item.unit_cost) ? "" : item.unit_cost} disabled={finalized} onChange={(event) => updateItem(index, { unit_cost: event.target.value === "" ? Number.NaN : Number(event.target.value) })} />
                </label>
                <div className="admin-purchase-line-total">
                  <span>Line total</span>
                  <strong>{formatAmount((Number.isFinite(item.quantity) ? item.quantity : 0) * (Number.isFinite(item.unit_cost) ? item.unit_cost : 0))}</strong>
                </div>
                {!finalized && <button type="button" className="admin-purchase-remove-item" aria-label={`Remove ${selectedItem?.item_name ?? "item"}`} onClick={() => removeItem(index)}><TrashIcon /></button>}
              </div>
            );
          })}
        </div>
        <div className="admin-purchase-total"><span>Total amount</span><strong>{formatAmount(total)}</strong></div>
        {error && <p className="admin-login-error" role="alert">{error}</p>}
        {!finalized && (
          <div className="admin-form-actions admin-purchase-form-actions">
            <Link className="admin-outline-btn compact" href={purchase ? `/admin/purchases/${purchase.id}` : "/admin/purchases"}>Cancel</Link>
            <button type="submit" className="primary-button admin-new-btn" disabled={saving || suppliers.length === 0 || inventoryItems.length === 0}>
              {saving ? "Saving..." : purchase ? "Save Changes" : "Create Purchase"}
            </button>
          </div>
        )}
      </form>
    </>
  );
}
