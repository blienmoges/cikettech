"use client";

import Link from "next/link";
import { ArrowLeftIcon, PencilIcon } from "../../../../components/admin-icons";
import type { Employee, EmployeeStatus } from "../EmployeesList";

export type EmployeeDetails = Employee;

function formatDate(value: string | null) {
  return value ? new Date(`${value}T00:00:00`).toLocaleDateString() : "—";
}

function statusClass(status: EmployeeStatus) {
  return `admin-employee-status admin-employee-status-${status.toLowerCase().replaceAll(" ", "-")}`;
}

export default function EmployeeDetail({ employee }: { employee: EmployeeDetails }) {
  return (
    <>
      <Link className="admin-back-link" href="/admin/employees"><ArrowLeftIcon /> Back to Employees</Link>
      <div className="admin-page-head">
        <div className="admin-purchase-detail-heading">
          <h1>{employee.full_name}</h1>
          <span className={statusClass(employee.status)}>{employee.status}</span>
        </div>
        <Link className="admin-outline-btn compact" href={`/admin/employees/${employee.id}/edit`}><PencilIcon /> Edit Employee</Link>
      </div>
      <section className="admin-card admin-employee-detail">
        <h2>Employee Information</h2>
        <div className="admin-card-divider" />
        <dl className="admin-employee-detail-grid">
          <div><dt>Employee number</dt><dd>{employee.employee_number}</dd></div>
          <div><dt>Status</dt><dd><span className={statusClass(employee.status)}>{employee.status}</span></dd></div>
          <div><dt>Job title</dt><dd>{employee.job_title || "—"}</dd></div>
          <div><dt>Department</dt><dd>{employee.department || "—"}</dd></div>
          <div><dt>Email</dt><dd>{employee.email || "—"}</dd></div>
          <div><dt>Phone</dt><dd>{employee.phone || "—"}</dd></div>
          <div><dt>Hire date</dt><dd>{formatDate(employee.hire_date)}</dd></div>
          <div><dt>Annual leave</dt><dd>{employee.annual_leave_days} working days / year</dd></div>
          {employee.base_salary !== undefined && (
            <div><dt>Monthly base salary</dt><dd>{employee.base_salary.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</dd></div>
          )}
          <div><dt>Created</dt><dd>{new Date(employee.created_at).toLocaleString()}</dd></div>
          <div className="admin-employee-detail-wide"><dt>Notes</dt><dd className="admin-employee-notes-text">{employee.notes || "—"}</dd></div>
        </dl>
      </section>
    </>
  );
}
