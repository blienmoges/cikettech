import { apiGet } from "../../../lib/server-content";
import BusinessProjectsList, { type BusinessProject } from "./BusinessProjectsList";

export const metadata = {
  title: "Business Projects | CIKETTECH Admin",
  description: "Manage internal and customer business projects.",
};

export default async function BusinessProjectsPage() {
  const projects = await apiGet<BusinessProject[]>("/api/admin/business-projects");
  return <BusinessProjectsList projects={projects} />;
}
