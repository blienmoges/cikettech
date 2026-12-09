"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon, TrashIcon } from "../../../components/admin-icons";
import { adminFetch } from "../../../lib/api";
import type { Employee, EmployeeStatus } from "./EmployeesList";
import { useSession } from "../_enterprise/session";

const statuses: EmployeeStatus[] = ["Active", "On Leave", "Inactive"];

export default function EmployeeForm({ employee }: { employee?: Employee }) {
  const router = useRouter();
  const [form, setForm] = useState({
    employee_number: employee?.employee_number ?? "",
    full_name: employee?.full_name ?? "",
    email: employee?.email ?? "",
    phone: employee?.phone ?? "",
    job_title: employee?.job_title ?? "",
    department: employee?.department ?? "",
    hire_date: employee?.hire_date ?? "",
    status: employee?.status ?? "Active",
    notes: employee?.notes ?? "",
    base_salary: String(employee?.base_salary ?? 0),
    annual_leave_days: String(employee?.annual_leave_days ?? 16),
  });
  const canSeePay = useSession().can("view_salaries");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  function updateField(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setError("");
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/employees${employee ? `/${employee.id}` : ""}`, {
        method: employee ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          annual_leave_days: Number(form.annual_leave_days),
          // Roles without pay access never see or send salaries.
          base_salary: canSeePay ? Number(form.base_salary) : undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.details?.join(" ") || data.error || "Could not save employee.");
      router.push(`/admin/employees/${data.id}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save employee.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!employee || !confirm(`Delete ${employee.full_name}? This cannot be undone.`)) return;
    setDeleting(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/employees/${employee.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete employee.");
      router.push("/admin/employees");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete employee.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Link className="admin-back-link" href={employee ? `/admin/employees/${employee.id}` : "/admin/employees"}>
        <ArrowLeftIcon /> {employee ? "Back to Employee" : "Back to Employees"}
      </Link>
      <div className="admin-page-head">
        <div>
          <h1>{employee ? "Edit Employee" : "Add Employee"}</h1>
          {employee && <p>Employee ID: {employee.id}</p>}
        </div>
        {employee && (
          <button type="button" className="admin-btn-danger" onClick={remove} disabled={deleting}>
            <TrashIcon /> {deleting ? "Deleting..." : "Delete Employee"}
          </button>
        )}
      </div>
      <form className="admin-card admin-employee-form" onSubmit={save}>
        <h3>Employee Information</h3>
        <div className="admin-card-divider" />
        <div className="admin-employee-form-grid">
          <label>
            Employee number *
            <input required maxLength={100} value={form.employee_number} onChange={(event) => updateField("employee_number", event.target.value)} />
          </label>
          <label>
            Full name *
            <input required maxLength={100} value={form.full_name} onChange={(event) => updateField("full_name", event.target.value)} />
          </label>
          <label>
            Email
            <input type="email" maxLength={254} value={form.email} onChange={(event) => updateField("email", event.target.value)} />
          </label>
          <label>
            Phone
            <input type="tel" maxLength={254} value={form.phone} onChange={(event) => updateField("phone", event.target.value)} />
          </label>
          <label>
            Job title
            <input maxLength={254} value={form.job_title} onChange={(event) => updateField("job_title", event.target.value)} />
          </label>
          <label>
            Department
            <input maxLength={254} value={form.department} onChange={(event) => updateField("department", event.target.value)} />
          </label>
          <label>
            Hire date
            <input type="date" value={form.hire_date} onChange={(event) => updateField("hire_date", event.target.value)} />
          </label>
          <label>
            Status *
            <select value={form.status} onChange={(event) => updateField("status", event.target.value)}>
              {statuses.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
          <label>
            Annual leave entitlement (working days) *
            <input required type="number" min={0} max={365} step={1} value={form.annual_leave_days} onChange={(event) => updateField("annual_leave_days", event.target.value)} />
          </label>
          {canSeePay && (
            <label>
              Monthly base salary
              <input type="number" min={0} step="0.01" value={form.base_salary} onChange={(event) => updateField("base_salary", event.target.value)} />
            </label>
          )}
          <label className="admin-employee-notes">
            Notes
            <textarea rows={4} maxLength={5000} value={form.notes} onChange={(event) => updateField("notes", event.target.value)} />
          </label>
        </div>
        {error && <p className="admin-login-error" role="alert">{error}</p>}
        <div className="admin-form-actions admin-employee-form-actions">
          <Link className="admin-outline-btn compact" href={employee ? `/admin/employees/${employee.id}` : "/admin/employees"}>Cancel</Link>
          <button type="submit" className="primary-button admin-new-btn" disabled={saving}>
            {saving ? "Saving..." : employee ? "Save Changes" : "Create Employee"}
          </button>
        </div>
      </form>
    </>
  );
}
