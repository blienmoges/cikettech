import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getServerApiBase } from "../../../../lib/api";
import BusinessProjectDetail, { type BusinessProjectDetails } from "./BusinessProjectDetail";

export const metadata = {
  title: "Business Project Details | CIKETTECH Admin",
  description: "View business project details.",
};

export default async function BusinessProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = (await cookies()).get("cikettech_admin_session")?.value;
  const response = await fetch(`${getServerApiBase()}/api/admin/business-projects/${encodeURIComponent(id)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cache: "no-store",
  });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`Could not load business project (${response.status}).`);
  const project: BusinessProjectDetails = await response.json();
  return <BusinessProjectDetail project={project} />;
}
