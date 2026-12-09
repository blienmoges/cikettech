import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getServerApiBase } from "../../../../lib/api";
import SupplierDetail from "./SupplierDetail";
import type { Supplier } from "../SuppliersList";

export const metadata = {
  title: "Supplier Details | CIKETTECH Admin",
  description: "View supplier contact details.",
};

export default async function SupplierDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = (await cookies()).get("cikettech_admin_session")?.value;
  const response = await fetch(`${getServerApiBase()}/api/admin/suppliers/${encodeURIComponent(id)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cache: "no-store",
  });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`Could not load supplier (${response.status}).`);
  const supplier: Supplier = await response.json();
  return <SupplierDetail supplier={supplier} />;
}
