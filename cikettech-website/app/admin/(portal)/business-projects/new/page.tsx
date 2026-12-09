import { apiGet } from "../../../../lib/server-content";
import BusinessProjectForm from "../BusinessProjectForm";

type CustomerOption = { id: string; full_name: string; organization: string };

export const metadata = {
  title: "Add Business Project | CIKETTECH Admin",
  description: "Create an internal or customer business project.",
};

export default async function NewBusinessProjectPage() {
  const customers = await apiGet<CustomerOption[]>("/api/admin/customers");
  return <BusinessProjectForm customers={customers} />;
}
