"use client";

import { useState } from "react";
import { adminFetch } from "../../../lib/api";

export type AuditLogEntry = {
  id: number;
  actor_email: string;
  actor_role: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "STATUS_CHANGE";
  entity_type: string;
  entity_id: string | null;
  created_at: string;
};

type AuditLogResponse = {
  items: AuditLogEntry[];
  total: number;
  limit: number;
  offset: number;
};

const entityTypes = [
  ["", "All records"],
  ["users", "Users"],
  ["customers", "Customers"],
  ["inventory", "Inventory"],
  ["suppliers", "Suppliers"],
  ["purchases", "Purchases"],
  ["sales", "Sales"],
  ["business_projects", "Business Projects"],
  ["employees", "Employees"],
  ["warehouses", "Warehouses"],
  ["invoices", "Invoices"],
  ["payments", "Payments"],
  ["expenses", "Expenses"],
  ["attendance", "Attendance"],
  ["leave", "Leave"],
  ["payroll", "Payroll"],
  ["enterprise_settings", "Enterprise Settings"],
];

function formatEntityType(value: string) {
  return value.split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

export default function AuditLogs({ initialData }: { initialData: AuditLogResponse }) {
  const [data, setData] = useState(initialData);
  const [entityType, setEntityType] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function load(offset: number, selectedEntityType = entityType) {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: String(data.limit), offset: String(offset) });
      if (selectedEntityType) params.set("entity_type", selectedEntityType);
      const response = await adminFetch(`/api/admin/audit-logs?${params.toString()}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load audit logs.");
      setData(result as AuditLogResponse);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load audit logs.");
    } finally {
      setLoading(false);
    }
  }

  function changeEntityType(value: string) {
    setEntityType(value);
    void load(0, value);
  }

  const firstItem = data.total === 0 ? 0 : data.offset + 1;
  const lastItem = Math.min(data.offset + data.items.length, data.total);

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h1>Audit Logs</h1>
          <p>Review successful changes to enterprise records and admin accounts.</p>
        </div>
      </div>
      <section className="admin-card admin-audit-filter">
        <label>
          Record type
          <select value={entityType} onChange={(event) => changeEntityType(event.target.value)}>
            {entityTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <p>Entries record the actor and action only; record contents, passwords, and employee notes are not stored in the audit log.</p>
      </section>
      {error && <p className="admin-login-error" role="alert">{error}</p>}
      <section className="admin-card admin-products-card" aria-label="Audit log entries">
        <div className="admin-table-wrapper flush">
          <table className="admin-table">
            <thead>
              <tr><th>Date and time</th><th>Actor</th><th>Role</th><th>Action</th><th>Record type</th><th>Record ID</th></tr>
            </thead>
            <tbody>
              {data.items.map((entry) => (
                <tr key={entry.id}>
                  <td>{new Date(entry.created_at).toLocaleString()}</td>
                  <td>{entry.actor_email}</td>
                  <td>{entry.actor_role}</td>
                  <td>{entry.action.replaceAll("_", " ")}</td>
                  <td>{formatEntityType(entry.entity_type)}</td>
                  <td>{entry.entity_id || "—"}</td>
                </tr>
              ))}
              {data.items.length === 0 && <tr><td colSpan={6} className="admin-empty-row">No audit entries found.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="admin-audit-pagination">
          <span>Showing {firstItem}–{lastItem} of {data.total} entries</span>
          <div className="admin-form-actions">
            <button type="button" className="admin-outline-btn compact" disabled={loading || data.offset === 0} onClick={() => void load(Math.max(0, data.offset - data.limit))}>Previous</button>
            <button type="button" className="admin-outline-btn compact" disabled={loading || data.offset + data.items.length >= data.total} onClick={() => void load(data.offset + data.limit)}>Next</button>
          </div>
        </div>
      </section>
    </>
  );
}
