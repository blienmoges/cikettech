"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeftIcon, PencilIcon, TrashIcon } from "../../../../components/admin-icons";
import type { InventoryItem } from "../InventoryList";
import type { StockMovement } from "../../_enterprise/types";
import { ErrorNote, Field, Pill, apiSend, money, useAction } from "../../_enterprise/ui";
import { useSession } from "../../_enterprise/session";
import MovementsTable from "../../_enterprise/MovementsTable";

export type InventoryItemDetails = InventoryItem & {
  stock_by_warehouse: {
    warehouse_id: string;
    warehouse_name: string;
    warehouse_code: string;
    is_default: boolean;
    is_active: boolean;
    quantity: number;
  }[];
  recent_movements: StockMovement[];
};

export default function InventoryDetail({ item }: { item: InventoryItemDetails }) {
  const session = useSession();
  const canEdit = session.canWrite("inventory");
  const { busy, error, run, router } = useAction();
  const activeStock = item.stock_by_warehouse.filter((row) => row.is_active);
  const [adjust, setAdjust] = useState({
    warehouse_id: activeStock.find((row) => row.is_default)?.warehouse_id ?? activeStock[0]?.warehouse_id ?? "",
    direction: "add" as "add" | "remove",
    quantity: "1",
    note: "",
  });
  const [showAdjust, setShowAdjust] = useState(false);

  async function remove() {
    if (!confirm(`Delete ${item.item_name} (${item.sku})? This cannot be undone.`)) return;
    const deleted = await run(() => apiSend(`/api/admin/inventory/${item.id}`, "DELETE"), { refresh: false });
    if (deleted) {
      router.push("/admin/inventory");
      router.refresh();
    }
  }

  async function submitAdjustment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(adjust.quantity);
    const saved = await run(() => apiSend(`/api/admin/inventory/${item.id}/adjustments`, "POST", {
      warehouse_id: adjust.warehouse_id,
      quantity_change: adjust.direction === "add" ? amount : -amount,
      note: adjust.note,
    }));
    if (saved) {
      setShowAdjust(false);
      setAdjust({ ...adjust, quantity: "1", note: "" });
    }
  }

  return (
    <>
      <Link className="admin-back-link" href="/admin/inventory">
        <ArrowLeftIcon /> Back to Inventory
      </Link>
      <div className="admin-page-head">
        <div>
          <h1>{item.item_name}</h1>
          <p>{item.item_type} · SKU {item.sku}</p>
        </div>
        <div className="admin-form-actions ent-head-actions">
          {canEdit && <button type="button" className="admin-outline-btn compact" onClick={() => setShowAdjust((value) => !value)}>Adjust stock</button>}
          {session.canWrite("warehouses") && <Link className="admin-outline-btn compact" href={`/admin/warehouses/transfers?item=${item.id}`}>Transfer</Link>}
          {canEdit && (
            <Link className="admin-outline-btn compact" href={`/admin/inventory/${item.id}/edit`}>
              <PencilIcon /> Edit Item
            </Link>
          )}
          {session.canDelete && (
            <button type="button" className="admin-btn-danger" onClick={remove} disabled={busy}>
              <TrashIcon /> Delete
            </button>
          )}
        </div>
      </div>
      <ErrorNote message={error} />

      {showAdjust && (
        <form className="admin-card ent-panel" onSubmit={submitAdjustment}>
          <h2>Adjust stock</h2>
          <p className="ent-muted">Use adjustments for stock counts, damage, or loss. Purchases, sales, and transfers update stock automatically.</p>
          <div className="ent-form-grid three">
            <Field label="Warehouse *">
              <select required value={adjust.warehouse_id} onChange={(event) => setAdjust({ ...adjust, warehouse_id: event.target.value })}>
                {activeStock.map((row) => <option key={row.warehouse_id} value={row.warehouse_id}>{row.warehouse_name} ({row.quantity} on hand)</option>)}
              </select>
            </Field>
            <Field label="Change *">
              <select value={adjust.direction} onChange={(event) => setAdjust({ ...adjust, direction: event.target.value as "add" | "remove" })}>
                <option value="add">Add stock</option>
                <option value="remove">Remove stock</option>
              </select>
            </Field>
            <Field label="Quantity *">
              <input required type="number" min={1} step={1} value={adjust.quantity} onChange={(event) => setAdjust({ ...adjust, quantity: event.target.value })} />
            </Field>
            <Field label="Reason *" wide>
              <input required maxLength={1000} value={adjust.note} placeholder="e.g. Stock count 2026-11-09, 2 units damaged" onChange={(event) => setAdjust({ ...adjust, note: event.target.value })} />
            </Field>
          </div>
          <div className="ent-form-footer">
            <span />
            <div className="admin-form-actions">
              <button type="button" className="admin-outline-btn compact" onClick={() => setShowAdjust(false)}>Cancel</button>
              <button type="submit" className="primary-button admin-new-btn" disabled={busy}>{busy ? "Saving..." : "Save adjustment"}</button>
            </div>
          </div>
        </form>
      )}

      <section className="admin-card admin-inventory-detail">
        <h3>Inventory Details</h3>
        <div className="admin-card-divider" />
        <dl className="admin-inventory-detail-grid">
          <div><dt>Status</dt><dd><Pill>{item.status}</Pill></dd></div>
          <div><dt>Total quantity</dt><dd>{item.quantity}</dd></div>
          <div><dt>Reorder point</dt><dd>{item.minimum_quantity}</dd></div>
          <div><dt>Reorder quantity</dt><dd>{item.reorder_quantity || "Auto"}</dd></div>
          <div><dt>Unit cost</dt><dd>{money(item.unit_cost)}</dd></div>
          <div><dt>Stock value</dt><dd>{money(item.unit_cost * item.quantity)}</dd></div>
          <div><dt>Preferred supplier</dt><dd>{item.preferred_supplier_name || "—"}</dd></div>
          <div><dt>Storage location</dt><dd>{item.storage_location || "—"}</dd></div>
          <div><dt>Updated</dt><dd>{new Date(item.updated_at).toLocaleString()}</dd></div>
        </dl>
      </section>

      <section className="admin-card ent-panel">
        <h2>Stock by warehouse</h2>
        <ul className="ent-list">
          {item.stock_by_warehouse.map((row) => (
            <li key={row.warehouse_id}>
              <span>
                <Link href={`/admin/warehouses/${row.warehouse_id}`}>{row.warehouse_name}</Link>
                {row.is_default && <> <Pill tone="info">Default</Pill></>}
                {!row.is_active && <> <Pill>Inactive</Pill></>}
              </span>
              <span className="ent-num ent-strong">{row.quantity.toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="admin-card ent-panel">
        <h2>Stock history</h2>
        <MovementsTable movements={item.recent_movements} />
      </section>
    </>
  );
}
