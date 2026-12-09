"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon } from "../../../components/admin-icons";
import { adminFetch } from "../../../lib/api";
import { formatProjectAmount, type BusinessProject, type BusinessProjectStatus } from "./BusinessProjectsList";

type CustomerOption = { id: string; full_name: string; organization: string };
const statuses: BusinessProjectStatus[] = ["Planned", "In Progress", "On Hold", "Completed", "Cancelled"];

export default function BusinessProjectForm({
  project,
  customers,
}: {
  project?: BusinessProject;
  customers: CustomerOption[];
}) {
  const router = useRouter();
  const [name, setName] = useState(project?.project_name ?? "");
  const [customerId, setCustomerId] = useState(project?.customer_id ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [status, setStatus] = useState<BusinessProjectStatus>(project?.status ?? "Planned");
  const [startDate, setStartDate] = useState(project?.start_date ?? "");
  const [targetDate, setTargetDate] = useState(project?.target_date ?? "");
  const [budget, setBudget] = useState<string>(project?.budget === null || project?.budget === undefined ? "" : String(project.budget));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/business-projects${project ? `/${project.id}` : ""}`, {
        method: project ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_name: name,
          customer_id: customerId,
          description,
          status,
          start_date: startDate,
          target_date: targetDate,
          budget: budget === "" ? null : Number(budget),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.details?.join(" ") || data.error || "Could not save business project.");
      router.push(`/admin/business-projects/${data.id}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save business project.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Link className="admin-back-link" href={project ? `/admin/business-projects/${project.id}` : "/admin/business-projects"}>
        <ArrowLeftIcon /> {project ? "Back to Project" : "Back to Business Projects"}
      </Link>
      <div className="admin-page-head">
        <div>
          <h1>{project ? "Edit Business Project" : "Add Business Project"}</h1>
          {project && <p>Project ID: {project.id}</p>}
        </div>
      </div>
      <form className="admin-card admin-business-project-form" onSubmit={save}>
        <h3>Project Information</h3>
        <div className="admin-card-divider" />
        <div className="admin-business-project-form-grid">
          <label>
            Project name *
            <input required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            Customer
            <select value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
              <option value="">Internal project / no customer</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.full_name}{customer.organization ? ` · ${customer.organization}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status *
            <select value={status} onChange={(event) => setStatus(event.target.value as BusinessProjectStatus)}>
              {statuses.map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label>
            Budget
            <input type="number" min={0} step="0.01" value={budget} placeholder="Optional" onChange={(event) => setBudget(event.target.value)} />
          </label>
          <label>
            Start date
            <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          </label>
          <label>
            Target date
            <input type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} />
          </label>
          <label className="admin-business-project-description">
            Description
            <textarea rows={5} maxLength={5000} value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
        </div>
        {project && (
          <p className="admin-business-project-current-budget">
            Current budget: {formatProjectAmount(project.budget)}
          </p>
        )}
        {error && <p className="admin-login-error" role="alert">{error}</p>}
        <div className="admin-form-actions admin-business-project-form-actions">
          <Link className="admin-outline-btn compact" href={project ? `/admin/business-projects/${project.id}` : "/admin/business-projects"}>Cancel</Link>
          <button type="submit" className="primary-button admin-new-btn" disabled={saving}>
            {saving ? "Saving..." : project ? "Save Changes" : "Create Project"}
          </button>
        </div>
      </form>
    </>
  );
}
