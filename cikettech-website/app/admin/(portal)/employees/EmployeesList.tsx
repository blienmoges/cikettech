"use client";

import Link from "next/link";
import { ExportButton } from "../_enterprise/ui";
import { useSession } from "../_enterprise/session";
import { useState } from "react";
import { EyeIcon, PlusIcon, SearchIcon } from "../../../components/admin-icons";

export type EmployeeStatus = "Active" | "On Leave" | "Inactive";

export type Employee = {
  id: string;
  employee_number: string;
  full_name: string;
  email: string;
  phone: string;
  job_title: string;
  department: string;
  hire_date: string | null;
  status: EmployeeStatus;
  notes: string;
  annual_leave_days: number;
  base_salary?: number;
  created_at: string;
  updated_at: string;
};

function formatDate(value: string | null) {
  return value ? new Date(`${value}T00:00:00`).toLocaleDateString() : "—";
}

function statusClass(status: EmployeeStatus) {
  return `admin-employee-status admin-employee-status-${status.toLowerCase().replaceAll(" ", "-")}`;
}

export default function EmployeesList({ employees }: { employees: Employee[] }) {
  const canEdit = useSession().canWrite("employees");
  const [search, setSearch] = useState("");
  const normalizedSearch = search.trim().toLowerCase();
  const filtered = employees.filter((employee) =>
    [
      employee.employee_number,
      employee.full_name,
      employee.email,
      employee.phone,
      employee.job_title,
      employee.department,
      employee.status,
    ].some((value) => value?.toLowerCase().includes(normalizedSearch))
  );

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h1>Employees</h1>
          <p>Manage employee contact details, roles, and work status.</p>
        </div>
        <div className="admin-form-actions ent-head-actions">
          <ExportButton dataset="employees" />
          {canEdit && (
          <Link className="primary-button admin-new-btn" href="/admin/employees/new">
            <PlusIcon /> Add Employee
          </Link>
          )}
        </div>
      </div>
      <section className="admin-card admin-products-card" aria-label="Employee list">
        <div className="admin-search-row">
          <label className="admin-search">
            <SearchIcon />
            <span className="sr-only">Search employees</span>
            <input
              type="search"
              placeholder="Search name, number, title, or department..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
        <div className="admin-table-wrapper flush admin-employees-desktop">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Employee number</th>
                <th>Employee</th>
                <th>Job title</th>
                <th>Department</th>
                <th>Email</th>
                <th>Hire date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((employee) => (
                <tr key={employee.id}>
                  <td className="admin-table-name">{employee.employee_number}</td>
                  <td>{employee.full_name}</td>
                  <td>{employee.job_title || "—"}</td>
                  <td>{employee.department || "—"}</td>
                  <td>{employee.email || "—"}</td>
                  <td>{formatDate(employee.hire_date)}</td>
                  <td><span className={statusClass(employee.status)}>{employee.status}</span></td>
                  <td>
                    <Link
                      className="admin-view-btn"
                      href={`/admin/employees/${employee.id}`}
                      aria-label={`View ${employee.full_name}`}
                    >
                      <EyeIcon />
                    </Link>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="admin-empty-row">
                    {employees.length ? "No employees match your search." : "No employees yet. Add an employee to get started."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="admin-employees-mobile">
          {filtered.map((employee) => (
            <article className="admin-employee-mobile-card" key={employee.id}>
              <div className="admin-inventory-mobile-title">
                <div><h2>{employee.full_name}</h2><p>{employee.employee_number}</p></div>
                <span className={statusClass(employee.status)}>{employee.status}</span>
              </div>
              <dl>
                <div><dt>Job title</dt><dd>{employee.job_title || "—"}</dd></div>
                <div><dt>Department</dt><dd>{employee.department || "—"}</dd></div>
                <div><dt>Email</dt><dd>{employee.email || "—"}</dd></div>
                <div><dt>Hire date</dt><dd>{formatDate(employee.hire_date)}</dd></div>
              </dl>
              <Link className="admin-outline-btn compact" href={`/admin/employees/${employee.id}`}>View Employee</Link>
            </article>
          ))}
          {filtered.length === 0 && <p className="admin-empty">{employees.length ? "No employees match your search." : "No employees yet. Add an employee to get started."}</p>}
        </div>
        <div className="admin-table-footer"><span>Showing {filtered.length} of {employees.length} employees</span></div>
      </section>
    </>
  );
}
