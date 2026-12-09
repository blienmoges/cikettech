import Link from "next/link";
import { adminGet } from "../../../../lib/admin-server";
import type { WarehouseDetails } from "../../_enterprise/types";
import { ArrowLeftIcon } from "../../../../components/admin-icons";
import MovementsTable from "../../_enterprise/MovementsTable";

export const metadata = {
  title: "Warehouse | CIKETTECH Admin",
  description: "Stock held in a warehouse.",
};

export default async function WarehouseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const warehouse = await adminGet<WarehouseDetails>(`/api/admin/warehouses/${encodeURIComponent(id)}`);
  return (
    <>
      <Link className="admin-back-link" href="/admin/warehouses"><ArrowLeftIcon /> Back to Warehouses</Link>
      <div className="admin-page-head">
        <div>
          <h1>{warehouse.name} <span className="ent-muted">({warehouse.code})</span></h1>
          <p>{warehouse.location || "No location set"} · {warehouse.item_count} item(s), {warehouse.total_units.toLocaleString()} unit(s){warehouse.is_default ? " · Default warehouse" : ""}{warehouse.is_active ? "" : " · Inactive"}</p>
        </div>
        <Link className="admin-outline-btn compact" href={`/admin/warehouses/transfers?from=${warehouse.id}`}>Transfer stock out</Link>
      </div>
      <section className="admin-card ent-panel">
        <h2>Stock on hand</h2>
        <div className="admin-table-wrapper flush">
          <table className="admin-table">
            <thead><tr><th>Item</th><th>SKU</th><th>Type</th><th className="ent-num">Quantity here</th></tr></thead>
            <tbody>
              {warehouse.stock.map((row) => (
                <tr key={row.inventory_item_id}>
                  <td className="admin-table-name"><Link href={`/admin/inventory/${row.inventory_item_id}`}>{row.item_name}</Link></td>
                  <td>{row.sku}</td>
                  <td>{row.item_type}</td>
                  <td className="ent-num">{row.quantity.toLocaleString()}</td>
                </tr>
              ))}
              {warehouse.stock.length === 0 && <tr><td colSpan={4} className="admin-empty-row">This warehouse holds no stock.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <section className="admin-card ent-panel">
        <h2>Recent stock movements</h2>
        <MovementsTable movements={warehouse.recent_movements} showItem />
      </section>
    </>
  );
}
