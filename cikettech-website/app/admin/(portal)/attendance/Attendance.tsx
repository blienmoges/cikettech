"use client";

import { useState } from "react";
import { ErrorNote, ExportButton, Field, PageHead, StatCard, SuccessNote, apiSend, formatDate, formatMonth, todayIso, useAction } from "../_enterprise/ui";
import { useSession } from "../_enterprise/session";
import type { AttendanceRow, AttendanceSummary } from "../_enterprise/types";

type Entry = { status: string | null; check_in: string; check_out: string; notes: string };

function toEntries(register: AttendanceRow[]) {
  return Object.fromEntries(register.map((row) => [row.employee_id, {
    status: row.status,
    check_in: row.check_in ?? "",
    check_out: row.check_out ?? "",
    notes: row.notes ?? "",
  }])) as Record<string, Entry>;
}

const NEEDS_TIMES = new Set(["Present", "Late", "Half Day", "Remote"]);

export default function Attendance({
  date,
  statuses,
  register,
  summary,
}: {
  date: string;
  statuses: string[];
  register: AttendanceRow[];
  summary: AttendanceSummary;
}) {
  const session = useSession();
  const canEdit = session.canWrite("attendance");
  const { busy, error, run, router } = useAction();
  const [entries, setEntries] = useState(() => toEntries(register));
  const [savedAt, setSavedAt] = useState("");
  const [tab, setTab] = useState<"day" | "month">("day");
  const isFuture = date > todayIso();

  function update(employeeId: string, patch: Partial<Entry>) {
    setEntries((current) => ({ ...current, [employeeId]: { ...current[employeeId], ...patch } }));
    setSavedAt("");
  }

  function markAll(status: string) {
    setEntries((current) => Object.fromEntries(Object.entries(current).map(([id, entry]) => [
      id,
      entry.status ? entry : { ...entry, status, check_in: entry.check_in || (status === "Present" ? "08:30" : ""), check_out: entry.check_out },
    ])));
  }

  async function save() {
    const records = register.map((row) => {
      const entry = entries[row.employee_id];
      const timed = entry.status && NEEDS_TIMES.has(entry.status);
      return {
        employee_id: row.employee_id,
        status: entry.status || null,
        check_in: timed ? entry.check_in || null : null,
        check_out: timed ? entry.check_out || null : null,
        notes: entry.notes,
      };
    });
    const saved = await run(() => apiSend("/api/admin/attendance/bulk", "PUT", { date, records }));
    if (saved) setSavedAt(new Date().toLocaleTimeString());
  }

  const counts = statuses.map((status) => [status, Object.values(entries).filter((entry) => entry.status === status).length] as const);
  const unmarked = Object.values(entries).filter((entry) => !entry.status).length;

  return (
    <>
      <PageHead
        title="Attendance"
        description="Mark the daily register. Approved leave should be marked On Leave."
        actions={(
          <>
            <ExportButton dataset="attendance" query={`month=${summary.month}`} label={`Export ${formatMonth(summary.month)}`} />
            <button type="button" className={tab === "day" ? "primary-button admin-new-btn" : "admin-outline-btn compact"} onClick={() => setTab("day")}>Daily register</button>
            <button type="button" className={tab === "month" ? "primary-button admin-new-btn" : "admin-outline-btn compact"} onClick={() => setTab("month")}>Monthly summary</button>
          </>
        )}
      />

      {tab === "day" ? (
        <>
          <section className="admin-card ent-panel">
            <div className="ent-toolbar" style={{ marginBottom: 0 }}>
              <Field label="Date">
                <input type="date" max={todayIso()} value={date} onChange={(event) => router.push(`/admin/attendance?date=${event.target.value}`)} />
              </Field>
              {canEdit && !isFuture && (
                <>
                  <button type="button" className="admin-outline-btn compact" onClick={() => markAll("Present")}>Mark unmarked as Present</button>
                  <button type="button" className="primary-button admin-new-btn" disabled={busy} onClick={save}>{busy ? "Saving..." : "Save register"}</button>
                </>
              )}
              <span className="ent-muted">{formatDate(date)} · {unmarked} not marked{savedAt ? ` · saved at ${savedAt}` : ""}</span>
            </div>
            <ErrorNote message={error} />
            <SuccessNote message={savedAt ? "Register saved." : ""} />
          </section>

          <div className="ent-stats">
            {counts.filter(([, count]) => count > 0).map(([status, count]) => <StatCard key={status} label={status} value={count} />)}
          </div>

          <section className="admin-card admin-products-card">
            <div className="admin-table-wrapper flush">
              <table className="admin-table">
                <thead><tr><th>Employee</th><th>Status</th><th>Check in / out</th><th>Notes</th></tr></thead>
                <tbody>
                  {register.map((row) => {
                    const entry = entries[row.employee_id];
                    const timed = entry.status && NEEDS_TIMES.has(entry.status);
                    return (
                      <tr key={row.employee_id}>
                        <td className="admin-table-name">
                          {row.full_name}
                          <div className="ent-muted">{row.employee_number}{row.department ? ` · ${row.department}` : ""}</div>
                        </td>
                        <td>
                          <div className="ent-status-buttons" role="group" aria-label={`Status for ${row.full_name}`}>
                            {statuses.map((status) => (
                              <button
                                type="button"
                                key={status}
                                disabled={!canEdit || isFuture}
                                className={entry.status === status ? "selected" : undefined}
                                aria-pressed={entry.status === status}
                                onClick={() => update(row.employee_id, { status: entry.status === status ? null : status })}
                              >
                                {status}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td>
                          {timed ? (
                            <div className="ent-time-inputs">
                              <input className="ent-input compact" type="time" aria-label="Check in" disabled={!canEdit} value={entry.check_in} onChange={(event) => update(row.employee_id, { check_in: event.target.value })} />
                              <input className="ent-input compact" type="time" aria-label="Check out" disabled={!canEdit} value={entry.check_out} onChange={(event) => update(row.employee_id, { check_out: event.target.value })} />
                            </div>
                          ) : <span className="ent-muted">—</span>}
                        </td>
                        <td>
                          <input className="ent-input compact" maxLength={500} aria-label="Notes" disabled={!canEdit} value={entry.notes} onChange={(event) => update(row.employee_id, { notes: event.target.value })} />
                        </td>
                      </tr>
                    );
                  })}
                  {register.length === 0 && <tr><td colSpan={4} className="admin-empty-row">No active employees. Add employees first.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="admin-card admin-products-card">
          <div className="ent-toolbar">
            <Field label="Month">
              <input type="month" value={summary.month} onChange={(event) => router.push(`/admin/attendance?date=${date}&month=${event.target.value}`)} />
            </Field>
          </div>
          <div className="admin-table-wrapper flush">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  {summary.statuses.map((status) => <th key={status} className="ent-num">{status}</th>)}
                  <th className="ent-num">Days recorded</th>
                </tr>
              </thead>
              <tbody>
                {summary.employees.map((row) => (
                  <tr key={row.employee_id}>
                    <td className="admin-table-name">{row.full_name} <span className="ent-muted">{row.employee_number}</span></td>
                    {summary.statuses.map((status) => <td key={status} className="ent-num">{row.counts[status] || "—"}</td>)}
                    <td className="ent-num ent-strong">{row.recorded_days}</td>
                  </tr>
                ))}
                {summary.employees.length === 0 && <tr><td colSpan={summary.statuses.length + 2} className="admin-empty-row">No attendance recorded in {formatMonth(summary.month)}.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
