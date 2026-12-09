"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon, PencilIcon, TrashIcon } from "../../../../components/admin-icons";
import { adminFetch } from "../../../../lib/api";
import { formatProjectAmount, type BusinessProject, type BusinessProjectStatus } from "../BusinessProjectsList";

export type BusinessProjectDetails = BusinessProject;

function formatDate(value: string | null) {
  return value ? new Date(`${value}T00:00:00`).toLocaleDateString() : "—";
}

function statusClass(status: BusinessProjectStatus) {
  return `admin-business-project-status admin-business-project-status-${status.toLowerCase().replaceAll(" ", "-")}`;
}

export default function BusinessProjectDetail({ project }: { project: BusinessProjectDetails }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function remove() {
    if (!confirm(`Delete business project "${project.project_name}"? This cannot be undone.`)) return;
    setDeleting(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/business-projects/${project.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete business project.");
      router.push("/admin/business-projects");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete business project.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Link className="admin-back-link" href="/admin/business-projects"><ArrowLeftIcon /> Back to Business Projects</Link>
      <div className="admin-page-head">
        <div className="admin-purchase-detail-heading">
          <h1>{project.project_name}</h1>
          <span className={statusClass(project.status)}>{project.status}</span>
        </div>
        <div className="admin-form-actions">
          <Link className="admin-outline-btn compact" href={`/admin/business-projects/${project.id}/edit`}><PencilIcon /> Edit Project</Link>
          <button type="button" className="admin-btn-danger" onClick={remove} disabled={deleting}><TrashIcon /> {deleting ? "Deleting..." : "Delete"}</button>
        </div>
      </div>
      {error && <p className="admin-login-error" role="alert">{error}</p>}
      <section className="admin-card admin-business-project-detail">
        <h2>Project Information</h2>
        <div className="admin-card-divider" />
        <dl className="admin-business-project-detail-grid">
          <div><dt>Customer</dt><dd>{project.customer_name ? `${project.customer_name}${project.customer_organization ? ` · ${project.customer_organization}` : ""}` : "Internal project"}</dd></div>
          <div><dt>Status</dt><dd><span className={statusClass(project.status)}>{project.status}</span></dd></div>
          <div><dt>Start date</dt><dd>{formatDate(project.start_date)}</dd></div>
          <div><dt>Target date</dt><dd>{formatDate(project.target_date)}</dd></div>
          <div><dt>Budget</dt><dd>{formatProjectAmount(project.budget)}</dd></div>
          <div><dt>Created</dt><dd>{new Date(project.created_at).toLocaleString()}</dd></div>
          <div><dt>Updated</dt><dd>{new Date(project.updated_at).toLocaleString()}</dd></div>
          <div className="admin-business-project-detail-wide"><dt>Description</dt><dd className="admin-business-project-description-text">{project.description || "—"}</dd></div>
        </dl>
      </section>
    </>
  );
}
