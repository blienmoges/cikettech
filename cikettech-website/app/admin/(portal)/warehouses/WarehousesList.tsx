"use client";

import Link from "next/link";
import { useState } from "react";
import { PlusIcon } from "../../../components/admin-icons";
import { ErrorNote, ExportButton, PageHead, Pill, apiSend, useAction } from "../_enterprise/ui";
import { useSession } from "../_enterprise/session";
import type { Warehouse } from "../_enterprise/types";
import WarehouseForm from "./WarehouseForm";

export default function WarehousesList({ warehouses }: { warehouses: Warehouse[] }) {
  const session = useSession();
  const canEdit = session.canWrite("warehouses");
  const { error, run } = useAction();
  const [editing, setEditing] = useState<Warehouse | "new" | null>(null);

  async function remove(warehouse: Warehouse) {
    if (!confirm(`Delete ${warehouse.name}? Only empty warehouses with no history can be deleted.`)) return;
    await run(() => apiSend(`/api/admin/warehouses/${warehouse.id}`, "DELETE"));
  }

  return (
    <>
      <PageHead
        title="Warehouses"
        description="Stock locations. Each item's quantity is tracked per warehouse; transfers move stock between them."
        actions={(
          <>
            <ExportButton dataset="warehouses" />
            <Link className="admin-outline-btn compact" href="/admin/warehouses/transfers">Stock transfers</Link>
            {canEdit && <button type="button" className="primary-button admin-new-btn" onClick={() => setEditing("new")}><PlusIcon /> Add Warehouse</button>}
          </>
        )}
      />
      {editing && (
        <WarehouseForm
          key={editing === "new" ? "new" : editing.id}
          warehouse={editing === "new" ? undefined : editing}
          onDone={() => setEditing(null)}
        />
      )}
      <ErrorNote message={error} />
      <section className="admin-card admin-products-card" aria-label="Warehouses">
        <div className="admin-table-wrapper flush">
          <table className="admin-table">
            <thead>
              <tr><th>Name</th><th>Code</th><th>Location</th><th>Status</th><th className="ent-num">Items</th><th className="ent-num">Units</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {warehouses.map((warehouse) => (
                <tr key={warehouse.id}>
                  <td className="admin-table-name"><Link href={`/admin/warehouses/${warehouse.id}`}>{warehouse.name}</Link></td>
                  <td>{warehouse.code}</td>
                  <td>{warehouse.location || "—"}</td>
                  <td>
                    {warehouse.is_default && <Pill tone="info">Default</Pill>}{" "}
                    <Pill>{warehouse.is_active ? "Active" : "Inactive"}</Pill>
                  </td>
                  <td className="ent-num">{warehouse.item_count}</td>
                  <td className="ent-num">{warehouse.total_units.toLocaleString()}</td>
                  <td>
                    <div className="admin-form-actions">
                      <Link className="admin-outline-btn compact" href={`/admin/warehouses/${warehouse.id}`}>Stock</Link>
                      {canEdit && <button type="button" className="admin-outline-btn compact" onClick={() => setEditing(warehouse)}>Edit</button>}
                      {session.canDelete && !warehouse.is_default && (
                        <button type="button" className="admin-btn-danger" onClick={() => remove(warehouse)}>Delete</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {warehouses.length === 0 && <tr><td colSpan={7} className="admin-empty-row">No warehouses yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
