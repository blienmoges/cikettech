import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getServerApiBase } from "../../../../lib/api";
import CustomerForm from "../CustomerForm";
import type { Customer } from "../CustomersList";

export const metadata = {
  title: "Customer Details | CIKETTECH Admin",
  description: "View and update an enterprise customer.",
};

export default async function CustomerDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const token = (await cookies()).get("cikettech_admin_session")?.value;
  const response = await fetch(`${getServerApiBase()}/api/admin/customers/${encodeURIComponent(id)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cache: "no-store",
  });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`Could not load customer (${response.status}).`);
  const customer: Customer = await response.json();

  return (
    <CustomerForm
      customer={customer}
      initialSuccess={query.created === "1" ? "Customer created." : ""}
    />
  );
}
