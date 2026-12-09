"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon, CheckCircleIcon, PencilIcon, TrashIcon } from "../../../../components/admin-icons";
import { adminFetch } from "../../../../lib/api";
import { formatAmount, type Purchase, type PurchaseStatus } from "../PurchasesList";
import { ErrorNote, Field, Pill, apiSend, formatDateTime, useAction } from "../../_enterprise/ui";
import { useSession } from "../../_enterprise/session";

type PurchaseLine = {
  id: string;
  inventory_item_id: string;
  item_name: string;
  sku: string;
  quantity: number;
  unit_cost: number;
  line_total: number;
};

export type PurchaseDetails = Purchase & {
  items: PurchaseLine[];
};

function ApprovalPanel({ purchase }: { purchase: PurchaseDetails }) {
  const session = useSession();
  const { busy, error, run } = useAction();
  const [note, setNote] = useState("");
  const canSubmit = session.canWrite("purchases");
  const canDecide = session.can("purchase_approve");
  const ownRequest = purchase.requested_by?.toLowerCase() === session.email.toLowerCase();

  async function act(action: "submit" | "approve" | "reject") {
    const saved = await run(() => apiSend(`/api/admin/purchases/${purchase.id}/approval`, "PATCH", { action, note }));
    if (saved) setNote("");
  }

  if (purchase.status !== "Draft") return null;
  if (!purchase.approval_required) {
    return <div className="ent-callout info"><p>This purchase is below the approval threshold, so it can be ordered without approval.</p></div>;
  }
  return (
    <section className="admin-card ent-panel" aria-label="Approval">
      <div className="ent-panel-head">
        <h2>Approval</h2>
        <Pill>{purchase.approval_status}</Pill>
      </div>
      {purchase.requested_by && <p className="ent-muted">Submitted by {purchase.requested_by} on {formatDateTime(purchase.requested_at)}.</p>}
      {purchase.decided_by && (
        <p className="ent-muted">
          {purchase.approval_status} by {purchase.decided_by} on {formatDateTime(purchase.decided_at)}
          {purchase.approval_note ? ` — "${purchase.approval_note}"` : ""}.
        </p>
      )}
      {purchase.approval_status === "Pending" && canDecide && !(ownRequest && !session.isAdmin) && (
        <>
          <Field label="Note (required to reject)">
            <input maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />
          </Field>
          <div className="admin-form-actions" style={{ marginTop: 12 }}>
            <button type="button" className="primary-button admin-new-btn" disabled={busy} onClick={() => act("approve")}>Approve</button>
            <button type="button" className="admin-btn-danger" disabled={busy || !note.trim()} onClick={() => act("reject")}>Reject</button>
          </div>
        </>
      )}
      {purchase.approval_status === "Pending" && ownRequest && !session.isAdmin && (
        <p className="ent-muted">Waiting for another approver — you can&apos;t approve your own request.</p>
      )}
      {purchase.approval_status === "Pending" && !canDecide && !ownRequest && <p className="ent-muted">Waiting for an Accountant or Administrator to approve.</p>}
      {(purchase.approval_status === "Not Submitted" || purchase.approval_status === "Rejected") && canSubmit && (
        <div className="admin-form-actions">
          <button type="button" className="primary-button admin-new-btn" disabled={busy} onClick={() => act("submit")}>
            {purchase.approval_status === "Rejected" ? "Resubmit for approval" : "Submit for approval"}
          </button>
        </div>
      )}
      <ErrorNote message={error} />
    </section>
  );
}

const transitions: Record<PurchaseStatus, PurchaseStatus[]> = {
  Draft: ["Ordered", "Received", "Cancelled"],
  Ordered: ["Received", "Cancelled"],
  Received: [],
  Cancelled: [],
};

function statusClass(status: PurchaseStatus) {
  return `admin-status admin-purchase-status-${status.toLowerCase()}`;
}

function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString();
}

export default function PurchaseDetail({ purchase }: { purchase: PurchaseDetails }) {
  const router = useRouter();
  const session = useSession();
  const canEdit = session.canWrite("purchases");
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const approved = !purchase.approval_required || purchase.approval_status === "Approved";
  // Ordering and receiving wait for approval; cancelling never does.
  const nextStatuses = transitions[purchase.status].filter((status) => status === "Cancelled" || approved || purchase.status !== "Draft");
  const finalized = transitions[purchase.status].length === 0;

  async function changeStatus(status: PurchaseStatus) {
    const message = status === "Received"
      ? "Mark this purchase received? Its quantities will be added to inventory."
      : `Change purchase status to ${status}?`;
    if (!confirm(message)) return;
    setUpdating(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/purchases/${purchase.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update purchase status.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update purchase status.");
    } finally {
      setUpdating(false);
    }
  }

  async function remove() {
    if (!confirm("Delete this purchase? This cannot be undone.")) return;
    setDeleting(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/purchases/${purchase.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete purchase.");
      router.push("/admin/purchases");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete purchase.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Link className="admin-back-link" href="/admin/purchases"><ArrowLeftIcon /> Back to Purchases</Link>
      <div className="admin-page-head">
        <div className="admin-purchase-detail-heading">
          <h1>Purchase {purchase.id.slice(0, 8)}</h1>
          <span className={statusClass(purchase.status)}>{purchase.status}</span>
        </div>
        <div className="admin-form-actions">
          {!finalized && canEdit && <Link className="admin-outline-btn compact" href={`/admin/purchases/${purchase.id}/edit`}><PencilIcon /> Edit Purchase</Link>}
          {session.canDelete && !["Ordered", "Received"].includes(purchase.status) && <button type="button" className="admin-btn-danger" onClick={remove} disabled={deleting}><TrashIcon /> {deleting ? "Deleting..." : "Delete"}</button>}
        </div>
      </div>
      <ErrorNote message={error} />
      <ApprovalPanel purchase={purchase} />
      {!finalized && canEdit && (
        <section className="admin-card admin-purchase-transition-card">
          <div>
            <h2>Update status</h2>
            <p>{approved || purchase.status !== "Draft"
              ? "Receiving adds the listed quantities to the receiving warehouse in one transaction."
              : "Ordering and receiving unlock once the purchase is approved."}</p>
          </div>
          <div className="admin-form-actions">
            {nextStatuses.map((status) => (
              <button
                type="button"
                key={status}
                className={status === "Received" ? "primary-button admin-new-btn" : "admin-outline-btn compact"}
                disabled={updating}
                onClick={() => changeStatus(status)}
              >
                {status === "Received" && <CheckCircleIcon />}
                {updating ? "Updating..." : status === "Received" ? "Mark Received" : status === "Cancelled" ? "Cancel Purchase" : "Mark Ordered"}
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="admin-card admin-purchase-detail-card">
        <h2>Purchase Information</h2>
        <div className="admin-card-divider" />
        <dl className="admin-purchase-detail-grid">
          <div><dt>Supplier</dt><dd>{purchase.supplier_name}</dd></div>
          <div><dt>Purchase date</dt><dd>{formatDate(purchase.purchase_date)}</dd></div>
          <div><dt>Receiving warehouse</dt><dd>{purchase.warehouse_name || "Default"}</dd></div>
          <div><dt>Created</dt><dd>{new Date(purchase.created_at).toLocaleString()}</dd></div>
          <div><dt>Updated</dt><dd>{new Date(purchase.updated_at).toLocaleString()}</dd></div>
          <div className="admin-purchase-notes"><dt>Notes</dt><dd>{purchase.notes || "—"}</dd></div>
        </dl>
      </section>
      <section className="admin-card admin-purchase-detail-card">
        <h2>Items</h2>
        <div className="admin-card-divider" />
        <div className="admin-table-wrapper flush">
          <table className="admin-table">
            <thead><tr><th>Item</th><th>SKU</th><th>Quantity</th><th>Unit cost</th><th>Line total</th></tr></thead>
            <tbody>
              {purchase.items.map((item) => (
                <tr key={item.id}>
                  <td className="admin-table-name">{item.item_name}</td>
                  <td>{item.sku}</td>
                  <td>{item.quantity}</td>
                  <td>{formatAmount(item.unit_cost)}</td>
                  <td>{formatAmount(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={4}>Total amount</td><td>{formatAmount(purchase.total_amount)}</td></tr></tfoot>
          </table>
        </div>
      </section>
    </>
  );
}
