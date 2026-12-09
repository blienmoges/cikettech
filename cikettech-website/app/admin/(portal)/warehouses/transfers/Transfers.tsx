"use client";

import Link from "next/link";
import { useState } from "react";
import { ErrorNote, Field, PageHead, SuccessNote, apiSend, formatDateTime, useAction } from "../../_enterprise/ui";
import { useSession } from "../../_enterprise/session";
import type { InventoryOption, StockTransfer, Warehouse } from "../../_enterprise/types";

export default function Transfers({
  warehouses,
  items,
  transfers,
  initialFrom,
  initialItem,
}: {
  warehouses: Warehouse[];
  items: InventoryOption[];
  transfers: StockTransfer[];
  initialFrom?: string;
  initialItem?: string;
}) {
  const session = useSession();
  const { busy, error, run } = useAction();
  const [success, setSuccess] = useState("");
  const defaultFrom = initialFrom && warehouses.some((w) => w.id === initialFrom)
    ? initialFrom
    : warehouses.find((warehouse) => warehouse.is_default)?.id ?? "";
  const [form, setForm] = useState({
    inventory_item_id: initialItem ?? "",
    from_warehouse_id: defaultFrom,
    to_warehouse_id: warehouses.find((warehouse) => warehouse.id !== defaultFrom)?.id ?? "",
    quantity: "1",
    note: "",
  });

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSuccess("");
    const transfer = await run(() => apiSend<StockTransfer>("/api/admin/warehouses/transfers", "POST", {
      ...form,
      quantity: Number(form.quantity),
    }));
    if (transfer) {
      setSuccess(`Moved ${transfer.quantity} × ${transfer.item_name} from ${transfer.from_warehouse_name} to ${transfer.to_warehouse_name}.`);
      setForm({ ...form, quantity: "1", note: "" });
    }
  }

  return (
    <>
      <PageHead
        title="Stock Transfers"
        description="Move stock from one warehouse to another. Both sides are recorded in the stock ledger."
        back={{ href: "/admin/warehouses", label: "Back to Warehouses" }}
      />
      {session.canWrite("warehouses") && (
        warehouses.length < 2 ? (
          <div className="ent-callout info"><p>Add a second warehouse before transferring stock.</p><Link className="admin-outline-btn compact" href="/admin/warehouses">Warehouses</Link></div>
        ) : (
          <form className="admin-card ent-panel" onSubmit={submit}>
            <h2>New transfer</h2>
            <div className="ent-form-grid three">
              <Field label="Item *" wide>
                <select required value={form.inventory_item_id} onChange={(event) => setForm({ ...form, inventory_item_id: event.target.value })}>
                  <option value="">Select an item</option>
                  {items.map((item) => <option key={item.id} value={item.id}>{item.item_name} ({item.sku}) — {item.quantity} total</option>)}
                </select>
              </Field>
              <Field label="From *">
                <select
                  required
                  value={form.from_warehouse_id}
                  onChange={(event) => {
                    const from = event.target.value;
                    const to = form.to_warehouse_id === from
                      ? warehouses.find((warehouse) => warehouse.id !== from)?.id ?? ""
                      : form.to_warehouse_id;
                    setForm({ ...form, from_warehouse_id: from, to_warehouse_id: to });
                  }}
                >
                  {warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
                </select>
              </Field>
              <Field label="To *">
                <select required value={form.to_warehouse_id} onChange={(event) => setForm({ ...form, to_warehouse_id: event.target.value })}>
                  {warehouses.filter((warehouse) => warehouse.id !== form.from_warehouse_id).map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Quantity *">
                <input required type="number" min={1} step={1} value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} />
              </Field>
              <Field label="Note" wide>
                <input maxLength={1000} value={form.note} placeholder="e.g. Restocking the Bole shop" onChange={(event) => setForm({ ...form, note: event.target.value })} />
              </Field>
            </div>
            <div className="ent-form-footer">
              <span className="ent-muted">The transfer fails if the source warehouse does not hold enough stock.</span>
              <button type="submit" className="primary-button admin-new-btn" disabled={busy}>{busy ? "Moving..." : "Transfer stock"}</button>
            </div>
            <ErrorNote message={error} />
            <SuccessNote message={success} />
          </form>
        )
      )}
      <section className="admin-card ent-panel">
        <h2>Transfer history</h2>
        <div className="admin-table-wrapper flush">
          <table className="admin-table">
            <thead><tr><th>When</th><th>Item</th><th>From</th><th>To</th><th className="ent-num">Qty</th><th>Note</th><th>By</th></tr></thead>
            <tbody>
              {transfers.map((transfer) => (
                <tr key={transfer.id}>
                  <td>{formatDateTime(transfer.created_at)}</td>
                  <td><Link href={`/admin/inventory/${transfer.inventory_item_id}`}>{transfer.item_name}</Link> <span className="ent-muted">{transfer.sku}</span></td>
                  <td>{transfer.from_warehouse_name}</td>
                  <td>{transfer.to_warehouse_name}</td>
                  <td className="ent-num">{transfer.quantity}</td>
                  <td>{transfer.note || "—"}</td>
                  <td className="ent-muted">{transfer.actor_email}</td>
                </tr>
              ))}
              {transfers.length === 0 && <tr><td colSpan={7} className="admin-empty-row">No transfers yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
