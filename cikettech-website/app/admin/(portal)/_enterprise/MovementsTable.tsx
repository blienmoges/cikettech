import Link from "next/link";
import type { StockMovement } from "./types";

const REFERENCE_LINKS: Record<string, string> = {
  purchase: "/admin/purchases",
  sale: "/admin/sales",
};

/** Ledger of stock movements; server-renderable. */
export default function MovementsTable({ movements, showItem = false }: { movements: StockMovement[]; showItem?: boolean }) {
  return (
    <div className="admin-table-wrapper flush">
      <table className="admin-table">
        <thead>
          <tr>
            <th>When</th>
            {showItem && <th>Item</th>}
            <th>Warehouse</th>
            <th>Type</th>
            <th className="ent-num">Change</th>
            <th>Reference / note</th>
            <th>By</th>
          </tr>
        </thead>
        <tbody>
          {movements.map((movement) => {
            const base = movement.reference_type ? REFERENCE_LINKS[movement.reference_type] : undefined;
            return (
              <tr key={movement.id}>
                <td>{new Date(movement.created_at).toLocaleString()}</td>
                {showItem && <td><Link href={`/admin/inventory/${movement.inventory_item_id}`}>{movement.item_name}</Link> <span className="ent-muted">{movement.sku}</span></td>}
                <td>{movement.warehouse_name}</td>
                <td>{movement.movement_type}</td>
                <td className={`ent-num ent-strong ${movement.quantity_change < 0 ? "ent-negative" : "ent-positive"}`}>
                  {movement.quantity_change > 0 ? "+" : ""}{movement.quantity_change.toLocaleString()}
                </td>
                <td>
                  {base && movement.reference_id ? (
                    <Link href={`${base}/${movement.reference_id}`}>{movement.reference_type} {movement.reference_id.slice(0, 8)}</Link>
                  ) : null}
                  {movement.note ? <span className="ent-muted"> {movement.note}</span> : null}
                </td>
                <td className="ent-muted">{movement.actor_email || "system"}</td>
              </tr>
            );
          })}
          {movements.length === 0 && <tr><td colSpan={showItem ? 7 : 6} className="admin-empty-row">No stock movements yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
