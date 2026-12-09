"use client";

import { useState } from "react";
import { PlusIcon } from "../../../components/admin-icons";
import { ErrorNote, ExportButton, Field, PageHead, Pill, StatCard, apiSend, formatDate, money, todayIso, useAction } from "../_enterprise/ui";
import { useSession } from "../_enterprise/session";
import type { Expense, SupplierOption } from "../_enterprise/types";

type FormState = {
  expense_date: string;
  category: string;
  description: string;
  amount: string;
  payment_method: string;
  reference: string;
  supplier_id: string;
};

function emptyForm(categories: string[], methods: string[]): FormState {
  return {
    expense_date: todayIso(),
    category: categories[0] ?? "Other",
    description: "",
    amount: "",
    payment_method: methods[0] ?? "Cash",
    reference: "",
    supplier_id: "",
  };
}

export default function Expenses({
  expenses,
  categories,
  methods,
  suppliers,
}: {
  expenses: Expense[];
  categories: string[];
  methods: string[];
  suppliers: SupplierOption[];
}) {
  const session = useSession();
  const canEdit = session.canWrite("expenses");
  const { busy, error, run } = useAction();
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  const [form, setForm] = useState<FormState>(() => emptyForm(categories, methods));
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const [category, setCategory] = useState("All");

  const visible = expenses.filter((expense) =>
    (!month || expense.expense_date.startsWith(month)) && (category === "All" || expense.category === category));
  const recorded = visible.filter((expense) => expense.status === "Recorded");
  const total = recorded.reduce((sum, expense) => sum + expense.amount, 0);
  const byCategory = Object.entries(recorded.reduce<Record<string, number>>((acc, expense) => {
    acc[expense.category] = (acc[expense.category] || 0) + expense.amount;
    return acc;
  }, {})).sort((a, b) => b[1] - a[1]);

  function startNew() {
    setForm(emptyForm(categories, methods));
    setEditing("new");
  }

  function startEdit(expense: Expense) {
    setForm({
      expense_date: expense.expense_date,
      category: expense.category,
      description: expense.description,
      amount: String(expense.amount),
      payment_method: expense.payment_method,
      reference: expense.reference,
      supplier_id: expense.supplier_id ?? "",
    });
    setEditing(expense);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = { ...form, amount: Number(form.amount), supplier_id: form.supplier_id || null };
    const saved = await run(() => apiSend(
      editing && editing !== "new" ? `/api/admin/expenses/${editing.id}` : "/api/admin/expenses",
      editing && editing !== "new" ? "PUT" : "POST",
      body,
    ));
    if (saved) setEditing(null);
  }

  async function voidExpense(expense: Expense) {
    if (!confirm(`Void "${expense.description}"? It will stay on record but no longer count as a cost.`)) return;
    await run(() => apiSend(`/api/admin/expenses/${expense.id}/status`, "PATCH", { status: "Void" }));
  }

  async function remove(expense: Expense) {
    if (!confirm(`Permanently delete "${expense.description}"?`)) return;
    await run(() => apiSend(`/api/admin/expenses/${expense.id}`, "DELETE"));
  }

  return (
    <>
      <PageHead
        title="Expenses"
        description="Day-to-day running costs: rent, utilities, transport, and so on. Inventory purchases and payroll are tracked separately."
        actions={(
          <>
            <ExportButton dataset="expenses" query={month ? `month=${month}` : ""} />
            {canEdit && <button type="button" className="primary-button admin-new-btn" onClick={startNew}><PlusIcon /> Add Expense</button>}
          </>
        )}
      />

      {editing && (
        <form className="admin-card ent-panel" onSubmit={save}>
          <h2>{editing === "new" ? "New expense" : "Edit expense"}</h2>
          <div className="ent-form-grid three">
            <Field label="Date *"><input required type="date" value={form.expense_date} onChange={(event) => setForm({ ...form, expense_date: event.target.value })} /></Field>
            <Field label="Category *">
              <select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                {categories.map((value) => <option key={value}>{value}</option>)}
              </select>
            </Field>
            <Field label="Amount *"><input required type="number" min={0.01} step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></Field>
            <Field label="Description *" wide><input required maxLength={1000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>
            <Field label="Paid with">
              <select value={form.payment_method} onChange={(event) => setForm({ ...form, payment_method: event.target.value })}>
                {methods.map((value) => <option key={value}>{value}</option>)}
              </select>
            </Field>
            <Field label="Reference / receipt no."><input maxLength={200} value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} /></Field>
            <Field label="Supplier (optional)">
              <select value={form.supplier_id} onChange={(event) => setForm({ ...form, supplier_id: event.target.value })}>
                <option value="">None</option>
                {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.supplier_name}</option>)}
              </select>
            </Field>
          </div>
          <div className="ent-form-footer">
            <span />
            <div className="admin-form-actions">
              <button type="button" className="admin-outline-btn compact" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="primary-button admin-new-btn" disabled={busy}>{busy ? "Saving..." : "Save expense"}</button>
            </div>
          </div>
        </form>
      )}
      <ErrorNote message={error} />

      <div className="ent-stats">
        <StatCard label={month ? `Total for ${month}` : "Total"} value={money(total)} hint={`${recorded.length} expense(s)`} tone="info" />
        {byCategory.slice(0, 3).map(([name, value]) => <StatCard key={name} label={name} value={money(value)} />)}
      </div>

      <section className="admin-card admin-products-card">
        <div className="ent-toolbar">
          <Field label="Month"><input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></Field>
          <Field label="Category">
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option>All</option>
              {categories.map((value) => <option key={value}>{value}</option>)}
            </select>
          </Field>
          {month && <button type="button" className="admin-outline-btn compact" onClick={() => setMonth("")}>Show all months</button>}
        </div>
        <div className="admin-table-wrapper flush">
          <table className="admin-table">
            <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Supplier</th><th>Paid with</th><th className="ent-num">Amount</th><th>Status</th>{canEdit && <th>Actions</th>}</tr></thead>
            <tbody>
              {visible.map((expense) => (
                <tr key={expense.id}>
                  <td>{formatDate(expense.expense_date)}</td>
                  <td>{expense.category}</td>
                  <td>{expense.description}{expense.reference ? <span className="ent-muted"> · {expense.reference}</span> : null}</td>
                  <td>{expense.supplier_name || "—"}</td>
                  <td>{expense.payment_method}</td>
                  <td className="ent-num">{money(expense.amount)}</td>
                  <td><Pill>{expense.status}</Pill></td>
                  {canEdit && (
                    <td>
                      {expense.status === "Recorded" && (
                        <div className="admin-form-actions">
                          <button type="button" className="admin-outline-btn compact" onClick={() => startEdit(expense)}>Edit</button>
                          <button type="button" className="admin-outline-btn compact" disabled={busy} onClick={() => voidExpense(expense)}>Void</button>
                          {session.canDelete && <button type="button" className="admin-btn-danger" disabled={busy} onClick={() => remove(expense)}>Delete</button>}
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {visible.length === 0 && <tr><td colSpan={canEdit ? 8 : 7} className="admin-empty-row">No expenses for this period.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
