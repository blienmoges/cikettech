"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon, PlusIcon, TrashIcon } from "../../../components/admin-icons";
import { adminFetch } from "../../../lib/api";
import { formatSaleAmount, type Sale } from "./SalesList";

type CustomerOption = { id: string; full_name: string; organization: string };
type WarehouseOption = { id: string; name: string; is_default: boolean; is_active: boolean };
type InventoryOption = { id: string; item_name: string; sku: string; quantity: number };
type SaleItem = { inventory_item_id: string; quantity: number; unit_price: number };

function today() {
  return new Date().toISOString().slice(0, 10);
}

export default function SaleForm({
  sale,
  customers,
  inventoryItems,
  warehouses,
}: {
  sale?: Sale & { items: SaleItem[] };
  customers: CustomerOption[];
  inventoryItems: InventoryOption[];
  warehouses: WarehouseOption[];
}) {
  const router = useRouter();
  const [customerId, setCustomerId] = useState(sale?.customer_id ?? "");
  const [saleDate, setSaleDate] = useState(sale?.sale_date ?? today());
  const [notes, setNotes] = useState(sale?.notes ?? "");
  const activeWarehouses = warehouses.filter((warehouse) => warehouse.is_active || warehouse.id === sale?.warehouse_id);
  const [warehouseId, setWarehouseId] = useState(
    sale?.warehouse_id ?? activeWarehouses.find((warehouse) => warehouse.is_default)?.id ?? ""
  );
  const [items, setItems] = useState<SaleItem[]>(
    sale?.items.map((item) => ({
      inventory_item_id: item.inventory_item_id,
      quantity: item.quantity,
      unit_price: item.unit_price,
    })) ?? [{ inventory_item_id: "", quantity: 1, unit_price: 0 }]
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const total = items.reduce(
    (sum, item) => sum + (Number.isFinite(item.quantity) ? item.quantity : 0) *
      (Number.isFinite(item.unit_price) ? item.unit_price : 0),
    0
  );

  function updateItem(index: number, patch: Partial<SaleItem>) {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
    setError("");
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/sales${sale ? `/${sale.id}` : ""}`, {
        method: sale ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: customerId,
          sale_date: saleDate,
          warehouse_id: warehouseId || null,
          notes,
          items: items.map((item) => ({
            ...item,
            quantity: Number(item.quantity),
            unit_price: Number(item.unit_price),
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.details?.join(" ") || data.error || "Could not save sale.");
      router.push(`/admin/sales/${data.id}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save sale.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Link className="admin-back-link" href={sale ? `/admin/sales/${sale.id}` : "/admin/sales"}>
        <ArrowLeftIcon /> {sale ? "Back to Sale" : "Back to Sales"}
      </Link>
      <div className="admin-page-head">
        <div>
          <h1>{sale ? "Edit Sale" : "Add Sale"}</h1>
          {sale && <p>Sale ID: {sale.id}</p>}
        </div>
      </div>
      <form className="admin-card admin-sale-form" onSubmit={save}>
        <h3>Sale Information</h3>
        <div className="admin-card-divider" />
        <div className="admin-sale-form-grid">
          <label>
            Customer *
            <select required value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
              <option value="">Select a customer</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.full_name}{customer.organization ? ` · ${customer.organization}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sale date *
            <input required type="date" value={saleDate} onChange={(event) => setSaleDate(event.target.value)} />
          </label>
          <label>
            Ship from warehouse *
            <select required value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}>
              {activeWarehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
            </select>
          </label>
          <label className="admin-sale-notes">
            Notes
            <textarea rows={3} maxLength={5000} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </label>
        </div>
        {(customers.length === 0 || inventoryItems.length === 0) && (
          <p className="admin-purchase-notice">
            {customers.length === 0 && inventoryItems.length === 0
              ? "Add a customer and at least one inventory item before creating a sale."
              : customers.length === 0
                ? "Add a customer before creating a sale."
                : "Add an inventory item before creating a sale."}
          </p>
        )}
        <div className="admin-purchase-items-head">
          <div><h3>Sale Items</h3><p>Confirming deducts stock. Cancelling a confirmed sale restores it.</p></div>
          <button type="button" className="admin-outline-btn compact" onClick={() => setItems((current) => [...current, { inventory_item_id: "", quantity: 1, unit_price: 0 }])}>
            <PlusIcon /> Add Item
          </button>
        </div>
        {items.length === 0 && <p className="admin-empty">Add at least one item to this sale.</p>}
        <div className="admin-purchase-items">
          {items.map((item, index) => {
            const selectedItem = inventoryItems.find((inventoryItem) => inventoryItem.id === item.inventory_item_id);
            return (
              <div className="admin-sale-item-row" key={`${item.inventory_item_id || "new"}-${index}`}>
                <label>
                  Item *
                  <select
                    required
                    value={item.inventory_item_id}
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
                  <input required type="number" min={1} step={1} value={Number.isNaN(item.quantity) ? "" : item.quantity} onChange={(event) => updateItem(index, { quantity: event.target.value === "" ? Number.NaN : Number(event.target.value) })} />
                </label>
                <label>
                  Unit price *
                  <input required type="number" min={0} step="0.01" value={Number.isNaN(item.unit_price) ? "" : item.unit_price} onChange={(event) => updateItem(index, { unit_price: event.target.value === "" ? Number.NaN : Number(event.target.value) })} />
                </label>
                <div className="admin-purchase-line-total">
                  <span>Line total</span>
                  <strong>{formatSaleAmount((Number.isFinite(item.quantity) ? item.quantity : 0) * (Number.isFinite(item.unit_price) ? item.unit_price : 0))}</strong>
                  {selectedItem && <small>{selectedItem.quantity} currently in stock</small>}
                </div>
                <button type="button" className="admin-purchase-remove-item" aria-label={`Remove ${selectedItem?.item_name ?? "item"}`} onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}><TrashIcon /></button>
              </div>
            );
          })}
        </div>
        <div className="admin-purchase-total"><span>Total amount</span><strong>{formatSaleAmount(total)}</strong></div>
        {error && <p className="admin-login-error" role="alert">{error}</p>}
        <div className="admin-form-actions admin-sale-form-actions">
          <Link className="admin-outline-btn compact" href={sale ? `/admin/sales/${sale.id}` : "/admin/sales"}>Cancel</Link>
          <button type="submit" className="primary-button admin-new-btn" disabled={saving || customers.length === 0 || inventoryItems.length === 0}>
            {saving ? "Saving..." : sale ? "Save Changes" : "Create Sale"}
          </button>
        </div>
      </form>
    </>
  );
}
