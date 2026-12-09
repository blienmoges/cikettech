"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon, CheckCircleIcon, PencilIcon, TrashIcon } from "../../../../components/admin-icons";
import { adminFetch } from "../../../../lib/api";
import { formatSaleAmount, type Sale, type SaleStatus } from "../SalesList";
import { useSession } from "../../_enterprise/session";

type SaleLine = {
  id: string;
  inventory_item_id: string;
  item_name: string;
  sku: string;
  quantity: number;
  unit_price: number;
  line_total: number;
};

export type SaleDetails = Sale & {
  items: SaleLine[];
};

const transitions: Record<SaleStatus, SaleStatus[]> = {
  Draft: ["Confirmed", "Cancelled"],
  Confirmed: ["Cancelled"],
  Cancelled: [],
};

function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString();
}

function statusClass(status: SaleStatus) {
  return `admin-sale-status admin-sale-status-${status.toLowerCase()}`;
}

export default function SaleDetail({ sale }: { sale: SaleDetails }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const session = useSession();
  const canEdit = session.canWrite("sales");
  const nextStatuses = canEdit ? transitions[sale.status] : [];

  async function createInvoice() {
    setUpdating(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/invoices/from-sale/${sale.id}`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create invoice.");
      router.push(`/admin/invoices/${data.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create invoice.");
    } finally {
      setUpdating(false);
    }
  }

  async function changeStatus(status: SaleStatus) {
    const message = status === "Confirmed"
      ? "Confirm this sale? The listed quantities will be deducted from inventory."
      : sale.status === "Confirmed"
        ? "Cancel this confirmed sale? Its quantities will be restored to inventory."
        : "Cancel this draft sale?";
    if (!confirm(message)) return;
    setUpdating(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/sales/${sale.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update sale status.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update sale status.");
    } finally {
      setUpdating(false);
    }
  }

  async function remove() {
    if (!confirm("Delete this draft sale? This cannot be undone.")) return;
    setDeleting(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/sales/${sale.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete sale.");
      router.push("/admin/sales");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete sale.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Link className="admin-back-link" href="/admin/sales"><ArrowLeftIcon /> Back to Sales</Link>
      <div className="admin-page-head">
        <div className="admin-purchase-detail-heading">
          <h1>Sale {sale.id.slice(0, 8)}</h1>
          <span className={statusClass(sale.status)}>{sale.status}</span>
        </div>
        <div className="admin-form-actions">
          {sale.invoice_id && session.canRead("invoices") && <Link className="admin-outline-btn compact" href={`/admin/invoices/${sale.invoice_id}`}>View Invoice</Link>}
          {!sale.invoice_id && sale.status === "Confirmed" && session.canWrite("invoices") && (
            <button type="button" className="primary-button admin-new-btn" onClick={createInvoice} disabled={updating}>Create Invoice</button>
          )}
          {sale.status === "Draft" && canEdit && <Link className="admin-outline-btn compact" href={`/admin/sales/${sale.id}/edit`}><PencilIcon /> Edit Sale</Link>}
          {sale.status === "Draft" && session.canDelete && <button type="button" className="admin-btn-danger" onClick={remove} disabled={deleting}><TrashIcon /> {deleting ? "Deleting..." : "Delete"}</button>}
        </div>
      </div>
      {error && <p className="admin-login-error" role="alert">{error}</p>}
      {nextStatuses.length > 0 && (
        <section className="admin-card admin-purchase-transition-card">
          <div><h2>Update status</h2><p>Confirming deducts stock; cancelling a confirmed sale restores it transactionally.</p></div>
          <div className="admin-form-actions">
            {nextStatuses.map((status) => (
              <button
                type="button"
                key={status}
                className={status === "Confirmed" ? "primary-button admin-new-btn" : "admin-outline-btn compact"}
                disabled={updating}
                onClick={() => changeStatus(status)}
              >
                {status === "Confirmed" && <CheckCircleIcon />}
                {updating ? "Updating..." : status === "Confirmed" ? "Confirm Sale" : "Cancel Sale"}
              </button>
            ))}
          </div>
        </section>
      )}
      {sale.status === "Cancelled" && <p className="admin-purchase-notice">Cancelled sales are retained for records.</p>}
      <section className="admin-card admin-purchase-detail-card">
        <h2>Sale Information</h2>
        <div className="admin-card-divider" />
        <dl className="admin-purchase-detail-grid">
          <div><dt>Customer</dt><dd>{sale.customer_name}{sale.customer_organization ? ` · ${sale.customer_organization}` : ""}</dd></div>
          <div><dt>Sale date</dt><dd>{formatDate(sale.sale_date)}</dd></div>
          <div><dt>Warehouse</dt><dd>{sale.warehouse_name || "Default"}</dd></div>
          <div><dt>Created</dt><dd>{new Date(sale.created_at).toLocaleString()}</dd></div>
          <div><dt>Updated</dt><dd>{new Date(sale.updated_at).toLocaleString()}</dd></div>
          <div className="admin-purchase-notes"><dt>Notes</dt><dd>{sale.notes || "—"}</dd></div>
        </dl>
      </section>
      <section className="admin-card admin-purchase-detail-card">
        <h2>Items</h2>
        <div className="admin-card-divider" />
        <div className="admin-table-wrapper flush">
          <table className="admin-table">
            <thead><tr><th>Item</th><th>SKU</th><th>Quantity</th><th>Unit price</th><th>Line total</th></tr></thead>
            <tbody>
              {sale.items.map((item) => (
                <tr key={item.id}>
                  <td className="admin-table-name">{item.item_name}</td>
                  <td>{item.sku}</td>
                  <td>{item.quantity}</td>
                  <td>{formatSaleAmount(item.unit_price)}</td>
                  <td>{formatSaleAmount(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={4}>Total amount</td><td>{formatSaleAmount(sale.total_amount)}</td></tr></tfoot>
          </table>
        </div>
      </section>
    </>
  );
}
