"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EyeIcon, PencilIcon, PlusIcon, SearchIcon, TrashIcon } from "../../../components/admin-icons";
import { adminFetch } from "../../../lib/api";

export type BusinessProjectStatus = "Planned" | "In Progress" | "On Hold" | "Completed" | "Cancelled";

export type BusinessProject = {
  id: string;
  project_name: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_organization: string | null;
  description: string;
  status: BusinessProjectStatus;
  start_date: string | null;
  target_date: string | null;
  budget: number | null;
  created_at: string;
  updated_at: string;
};

export function formatProjectAmount(amount: number | null) {
  return amount === null ? "—" : amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(value: string | null) {
  return value ? new Date(`${value}T00:00:00`).toLocaleDateString() : "—";
}

function statusClass(status: BusinessProjectStatus) {
  return `admin-business-project-status admin-business-project-status-${status.toLowerCase().replaceAll(" ", "-")}`;
}

export default function BusinessProjectsList({ projects }: { projects: BusinessProject[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const normalizedSearch = search.trim().toLowerCase();
  const filtered = projects.filter((project) =>
    [project.project_name, project.customer_name, project.customer_organization, project.status]
      .some((value) => value?.toLowerCase().includes(normalizedSearch))
  );

  async function remove(project: BusinessProject) {
    if (!confirm(`Delete business project "${project.project_name}"? This cannot be undone.`)) return;
    setError("");
    try {
      const response = await adminFetch(`/api/admin/business-projects/${project.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete business project.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete business project.");
    }
  }

  return (
    <>
      <div className="admin-page-head">
        <div>
          <h1>Business Projects</h1>
          <p>Track internal and customer project schedules, budgets, and status.</p>
        </div>
        <Link className="primary-button admin-new-btn" href="/admin/business-projects/new">
          <PlusIcon /> Add Project
        </Link>
      </div>
      {error && <p className="admin-login-error" role="alert">{error}</p>}
      <section className="admin-card admin-products-card" aria-label="Business project list">
        <div className="admin-search-row">
          <label className="admin-search">
            <SearchIcon />
            <span className="sr-only">Search business projects</span>
            <input
              type="search"
              placeholder="Search project, customer, or status..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
        <div className="admin-table-wrapper flush admin-business-projects-desktop">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Customer</th>
                <th>Status</th>
                <th>Start date</th>
                <th>Target date</th>
                <th>Budget</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((project) => (
                <tr key={project.id}>
                  <td className="admin-table-name">{project.project_name}</td>
                  <td>{project.customer_name || "Internal"}</td>
                  <td><span className={statusClass(project.status)}>{project.status}</span></td>
                  <td>{formatDate(project.start_date)}</td>
                  <td>{formatDate(project.target_date)}</td>
                  <td>{formatProjectAmount(project.budget)}</td>
                  <td>
                    <div className="admin-row-actions">
                      <Link href={`/admin/business-projects/${project.id}`} aria-label="View business project"><EyeIcon /></Link>
                      <Link href={`/admin/business-projects/${project.id}/edit`} aria-label="Edit business project"><PencilIcon /></Link>
                      <button type="button" className="danger" aria-label="Delete business project" onClick={() => remove(project)}><TrashIcon /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={7} className="admin-empty-row">{projects.length ? "No projects match your search." : "No business projects yet. Add one to get started."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="admin-business-projects-mobile">
          {filtered.map((project) => (
            <article className="admin-business-project-mobile-card" key={project.id}>
              <div className="admin-inventory-mobile-title">
                <div><h2>{project.project_name}</h2><p>{project.customer_name || "Internal project"}</p></div>
                <span className={statusClass(project.status)}>{project.status}</span>
              </div>
              <dl>
                <div><dt>Start date</dt><dd>{formatDate(project.start_date)}</dd></div>
                <div><dt>Target date</dt><dd>{formatDate(project.target_date)}</dd></div>
                <div><dt>Budget</dt><dd>{formatProjectAmount(project.budget)}</dd></div>
              </dl>
              <div className="admin-inventory-mobile-actions">
                <Link className="admin-outline-btn compact" href={`/admin/business-projects/${project.id}`}>View</Link>
                <Link className="admin-outline-btn compact" href={`/admin/business-projects/${project.id}/edit`}>Edit</Link>
                <button type="button" className="admin-btn-danger" onClick={() => remove(project)}>Delete</button>
              </div>
            </article>
          ))}
          {filtered.length === 0 && <p className="admin-empty">{projects.length ? "No projects match your search." : "No business projects yet. Add one to get started."}</p>}
        </div>
        <div className="admin-table-footer"><span>Showing {filtered.length} of {projects.length} business projects</span></div>
      </section>
    </>
  );
}
