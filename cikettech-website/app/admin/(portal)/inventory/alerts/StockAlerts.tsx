"use client";

import Link from "next/link";
import { useState } from "react";
import { ErrorNote, Field, PageHead, Pill, SuccessNote, apiSend, money, useAction } from "../../_enterprise/ui";
import { useSession } from "../../_enterprise/session";
import type { SupplierOption, Warehouse } from "../../_enterprise/types";

export type StockAlert = {
  id: string;
  item_name: string;
  sku: string;
  quantity: number;
  minimum_quantity: number;
  reorder_quantity: number;
  unit_cost: number;
  status: string;
  preferred_supplier_id: string | null;
  preferred_supplier_name: string | null;
  on_order_quantity: number;
  shortfall: number;
  suggested_order_quantity: number;
};

type Row = { selected: boolean; quantity: string; supplier_id: string };

type ReorderResult = {
  purchases: { id: string; supplier_name: string; total_amount: number; items: unknown[] }[];
  skipped: { item_name: string; reason: string }[];
};

export default function StockAlerts({
  alerts,
  suppliers,
  warehouses,
}: {
  alerts: StockAlert[];
  suppliers: SupplierOption[];
  warehouses: Warehouse[];
}) {
  const session = useSession();
  const canOrder = session.canWrite("purchases");
  const { busy, error, run } = useAction();
  const [result, setResult] = useState<ReorderResult | null>(null);
  const [warehouseId, setWarehouseId] = useState(warehouses.find((w) => w.is_default)?.id ?? "");
  const [rows, setRows] = useState<Record<string, Row>>(() => Object.fromEntries(alerts.map((alert) => [alert.id, {
    selected: alert.suggested_order_quantity > 0 && Boolean(alert.preferred_supplier_id),
    quantity: String(alert.suggested_order_quantity || alert.reorder_quantity || 1),
    supplier_id: alert.preferred_supplier_id ?? "",
  }])));

  const selected = alerts.filter((alert) => rows[alert.id]?.selected);
  const estimated = selected.reduce((sum, alert) => sum + alert.unit_cost * (Number(rows[alert.id].quantity) || 0), 0);

  function update(id: string, patch: Partial<Row>) {
    setRows((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }

  async function reorder() {
    setResult(null);
    const created = await run(() => apiSend<ReorderResult>("/api/admin/inventory/reorder", "POST", {
      warehouse_id: warehouseId || null,
      items: selected.map((alert) => ({
        inventory_item_id: alert.id,
        quantity: Number(rows[alert.id].quantity),
        supplier_id: rows[alert.id].supplier_id || undefined,
      })),
    }));
    if (created) setResult(created);
  }

  return (
    <>
      <PageHead
        title="Stock Alerts"
        description="Items at or below their reorder point. Quantities already on open purchase orders are taken into account."
        back={{ href: "/admin/inventory", label: "Back to Inventory" }}
      />
      {result && (
        <div className="ent-callout info">
          <p>
            Created {result.purchases.length} draft purchase order(s):{" "}
            {result.purchases.map((purchase, index) => (
              <span key={purchase.id}>
                {index > 0 && ", "}
                <Link href={`/admin/purchases/${purchase.id}`}>{purchase.supplier_name} ({money(purchase.total_amount)})</Link>
              </span>
            ))}
            . Submit them for approval from each purchase page.
            {result.skipped.length > 0 && ` Skipped: ${result.skipped.map((entry) => `${entry.item_name} (${entry.reason})`).join("; ")}.`}
          </p>
        </div>
      )}
      <ErrorNote message={error} />
      {alerts.length === 0 ? (
        <section className="admin-card ent-panel"><SuccessNote message="Every item is above its reorder point." /></section>
      ) : (
        <section className="admin-card admin-products-card">
          {canOrder && (
            <div className="ent-toolbar">
              <Field label="Receive into">
                <select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}>
                  {warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
                </select>
              </Field>
              <span className="ent-muted">{selected.length} selected · estimated {money(estimated)}</span>
              <button type="button" className="primary-button admin-new-btn" disabled={busy || selected.length === 0} onClick={reorder}>
                {busy ? "Creating..." : "Create draft purchase orders"}
              </button>
            </div>
          )}
          <div className="admin-table-wrapper flush">
            <table className="admin-table">
              <thead>
                <tr>
                  {canOrder && <th aria-label="Select" />}
                  <th>Item</th>
                  <th>Status</th>
                  <th className="ent-num">On hand</th>
                  <th className="ent-num">Reorder point</th>
                  <th className="ent-num">On order</th>
                  {canOrder ? <><th>Order qty</th><th>Supplier</th></> : <th className="ent-num">Suggested</th>}
                  <th className="ent-num">Unit cost</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((alert) => {
                  const row = rows[alert.id];
                  return (
                    <tr key={alert.id}>
                      {canOrder && (
                        <td><input type="checkbox" aria-label={`Reorder ${alert.item_name}`} checked={row.selected} onChange={(event) => update(alert.id, { selected: event.target.checked })} /></td>
                      )}
                      <td className="admin-table-name"><Link href={`/admin/inventory/${alert.id}`}>{alert.item_name}</Link> <span className="ent-muted">{alert.sku}</span></td>
                      <td><Pill>{alert.status}</Pill></td>
                      <td className="ent-num">{alert.quantity}</td>
                      <td className="ent-num">{alert.minimum_quantity}</td>
                      <td className="ent-num">{alert.on_order_quantity || "—"}</td>
                      {canOrder ? (
                        <>
                          <td><input className="ent-input compact" style={{ width: 90 }} type="number" min={1} step={1} value={row.quantity} onChange={(event) => update(alert.id, { quantity: event.target.value })} /></td>
                          <td>
                            <select className="ent-input compact" value={row.supplier_id} onChange={(event) => update(alert.id, { supplier_id: event.target.value })}>
                              <option value="">No supplier</option>
                              {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.supplier_name}</option>)}
                            </select>
                          </td>
                        </>
                      ) : <td className="ent-num">{alert.suggested_order_quantity}</td>}
                      <td className="ent-num">{money(alert.unit_cost)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="ent-muted">Set a preferred supplier and reorder quantity on each item to pre-fill this list.</p>
        </section>
      )}
    </>
  );
}
