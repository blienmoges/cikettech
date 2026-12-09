"use client";

import { useState } from "react";
import { PlusIcon } from "../../../components/admin-icons";
import { ErrorNote, ExportButton, Field, PageHead, Pill, apiSend, formatDate, todayIso, useAction } from "../_enterprise/ui";
import { useSession } from "../_enterprise/session";
import type { EmployeeOption, LeaveBalance, LeaveRequest } from "../_enterprise/types";

/** Monday–Friday working days, matching the server's calculation. */
function workingDays(start: string, end: string) {
  if (!start || !end || end < start) return 0;
  let count = 0;
  const cursor = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (cursor <= last) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

const FILTERS = ["Pending", "Approved", "Rejected", "Cancelled", "All"];

export default function Leave({
  requests,
  types,
  year,
  balances,
  employees,
}: {
  requests: LeaveRequest[];
  types: string[];
  year: string;
  balances: LeaveBalance[];
  employees: EmployeeOption[];
}) {
  const session = useSession();
  const canEdit = session.canWrite("leave");
  const canDecide = session.can("leave_decide");
  const { busy, error, run, router } = useAction();
  const [tab, setTab] = useState<"requests" | "balances">("requests");
  const [filter, setFilter] = useState(requests.some((request) => request.status === "Pending") ? "Pending" : "All");
  const [showForm, setShowForm] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ employee_id: "", leave_type: types[0] ?? "Annual", start_date: todayIso(), end_date: todayIso(), reason: "" });
  const days = workingDays(form.start_date, form.end_date);
  const balance = balances.find((row) => row.employee_id === form.employee_id);
  const visible = requests.filter((request) => filter === "All" || request.status === filter);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const saved = await run(() => apiSend("/api/admin/leave", "POST", form));
    if (saved) {
      setShowForm(false);
      setForm({ ...form, employee_id: "", reason: "" });
      setFilter("Pending");
    }
  }

  async function decide(request: LeaveRequest, status: "Approved" | "Rejected" | "Cancelled") {
    if (status === "Cancelled" && !confirm(`Cancel ${request.full_name}'s ${request.leave_type.toLowerCase()} leave?`)) return;
    await run(() => apiSend(`/api/admin/leave/${request.id}/status`, "PATCH", { status, note: notes[request.id] ?? "" }));
  }

  return (
    <>
      <PageHead
        title="Leave"
        description="Requests are counted in working days (Monday–Friday). Annual leave is checked against each employee's yearly entitlement."
        actions={(
          <>
            <ExportButton dataset="leave" />
            <button type="button" className={tab === "requests" ? "primary-button admin-new-btn" : "admin-outline-btn compact"} onClick={() => setTab("requests")}>Requests</button>
            <button type="button" className={tab === "balances" ? "primary-button admin-new-btn" : "admin-outline-btn compact"} onClick={() => setTab("balances")}>Balances</button>
            {canEdit && <button type="button" className="admin-outline-btn compact" onClick={() => { setShowForm(true); setTab("requests"); }}><PlusIcon /> New request</button>}
          </>
        )}
      />
      <ErrorNote message={error} />

      {showForm && (
        <form className="admin-card ent-panel" onSubmit={submit}>
          <h2>New leave request</h2>
          <div className="ent-form-grid three">
            <Field label="Employee *">
              <select required value={form.employee_id} onChange={(event) => setForm({ ...form, employee_id: event.target.value })}>
                <option value="">Select an employee</option>
                {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.full_name} ({employee.employee_number})</option>)}
              </select>
            </Field>
            <Field label="Type *">
              <select value={form.leave_type} onChange={(event) => setForm({ ...form, leave_type: event.target.value })}>
                {types.map((type) => <option key={type}>{type}</option>)}
              </select>
            </Field>
            <Field label="Working days" hint={form.leave_type === "Annual" && balance ? `${balance.remaining} annual day(s) left in ${year}` : undefined}>
              <input readOnly value={days} />
            </Field>
            <Field label="From *"><input required type="date" value={form.start_date} onChange={(event) => setForm({ ...form, start_date: event.target.value, end_date: event.target.value > form.end_date ? event.target.value : form.end_date })} /></Field>
            <Field label="To *"><input required type="date" min={form.start_date} value={form.end_date} onChange={(event) => setForm({ ...form, end_date: event.target.value })} /></Field>
            <Field label="Reason"><input maxLength={2000} value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} /></Field>
          </div>
          <div className="ent-form-footer">
            <span />
            <div className="admin-form-actions">
              <button type="button" className="admin-outline-btn compact" onClick={() => setShowForm(false)}>Cancel</button>
              <button type="submit" className="primary-button admin-new-btn" disabled={busy || days === 0}>{busy ? "Saving..." : "Submit request"}</button>
            </div>
          </div>
        </form>
      )}

      {tab === "requests" ? (
        <section className="admin-card admin-products-card">
          <div className="ent-toolbar">
            {FILTERS.map((value) => (
              <button type="button" key={value} className={filter === value ? "primary-button admin-new-btn" : "admin-outline-btn compact"} onClick={() => setFilter(value)}>
                {value}{value !== "All" ? ` (${requests.filter((request) => request.status === value).length})` : ""}
              </button>
            ))}
          </div>
          <div className="admin-table-wrapper flush">
            <table className="admin-table">
              <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th className="ent-num">Days</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {visible.map((request) => (
                  <tr key={request.id}>
                    <td className="admin-table-name">{request.full_name}<div className="ent-muted">{request.department}</div></td>
                    <td>{request.leave_type}</td>
                    <td>{formatDate(request.start_date)} – {formatDate(request.end_date)}</td>
                    <td className="ent-num">{request.days}</td>
                    <td>{request.reason || "—"}</td>
                    <td>
                      <Pill>{request.status}</Pill>
                      {request.decided_by && <div className="ent-muted">{request.decided_by}{request.decision_note ? `: ${request.decision_note}` : ""}</div>}
                    </td>
                    <td>
                      {request.status === "Pending" && canDecide && (
                        <div className="admin-form-actions">
                          <input className="ent-input compact" style={{ width: 140 }} placeholder="Note" aria-label="Decision note" value={notes[request.id] ?? ""} onChange={(event) => setNotes({ ...notes, [request.id]: event.target.value })} />
                          <button type="button" className="primary-button admin-new-btn" disabled={busy} onClick={() => decide(request, "Approved")}>Approve</button>
                          <button type="button" className="admin-btn-danger" disabled={busy || !(notes[request.id] ?? "").trim()} title="Add a note to reject" onClick={() => decide(request, "Rejected")}>Reject</button>
                        </div>
                      )}
                      {(request.status === "Pending" || request.status === "Approved") && canEdit && (
                        <button type="button" className="admin-outline-btn compact" disabled={busy} onClick={() => decide(request, "Cancelled")}>Cancel</button>
                      )}
                    </td>
                  </tr>
                ))}
                {visible.length === 0 && <tr><td colSpan={7} className="admin-empty-row">No {filter === "All" ? "" : filter.toLowerCase()} leave requests.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="admin-card admin-products-card">
          <div className="ent-toolbar">
            <Field label="Year">
              <select value={year} onChange={(event) => router.push(`/admin/leave?year=${event.target.value}`)}>
                {[0, 1, 2].map((offset) => {
                  const value = String(new Date().getFullYear() - offset);
                  return <option key={value}>{value}</option>;
                })}
              </select>
            </Field>
            <span className="ent-muted">Entitlement is set per employee on the employee form.</span>
          </div>
          <div className="admin-table-wrapper flush">
            <table className="admin-table">
              <thead><tr><th>Employee</th><th className="ent-num">Annual entitlement</th><th className="ent-num">Used</th><th className="ent-num">Pending</th><th className="ent-num">Remaining</th><th className="ent-num">Other leave taken</th></tr></thead>
              <tbody>
                {balances.map((row) => (
                  <tr key={row.employee_id}>
                    <td className="admin-table-name">{row.full_name} <span className="ent-muted">{row.employee_number}</span></td>
                    <td className="ent-num">{row.entitlement}</td>
                    <td className="ent-num">{row.used}</td>
                    <td className="ent-num">{row.pending || "—"}</td>
                    <td className={`ent-num ent-strong${row.remaining <= 0 ? " ent-negative" : ""}`}>{row.remaining}</td>
                    <td className="ent-num">{row.other_leave || "—"}</td>
                  </tr>
                ))}
                {balances.length === 0 && <tr><td colSpan={6} className="admin-empty-row">No active employees.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
