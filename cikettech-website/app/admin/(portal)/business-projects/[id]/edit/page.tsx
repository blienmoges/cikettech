import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getServerApiBase } from "../../../../../lib/api";
import { apiGet } from "../../../../../lib/server-content";
import BusinessProjectForm from "../../BusinessProjectForm";
import type { BusinessProjectDetails } from "../BusinessProjectDetail";

type CustomerOption = { id: string; full_name: string; organization: string };

export const metadata = {
  title: "Edit Business Project | CIKETTECH Admin",
  description: "Update a business project.",
};

export default async function EditBusinessProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = (await cookies()).get("cikettech_admin_session")?.value;
  const response = await fetch(`${getServerApiBase()}/api/admin/business-projects/${encodeURIComponent(id)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cache: "no-store",
  });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`Could not load business project (${response.status}).`);
  const [project, customers] = await Promise.all([
    response.json() as Promise<BusinessProjectDetails>,
    apiGet<CustomerOption[]>("/api/admin/customers"),
  ]);
  return <BusinessProjectForm project={project} customers={customers} />;
}
