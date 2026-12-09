import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getServerApiBase } from "../../../../lib/api";
import SaleDetail, { type SaleDetails } from "./SaleDetail";

export const metadata = {
  title: "Sale Details | CIKETTECH Admin",
  description: "View sale details and inventory status.",
};

export default async function SaleDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = (await cookies()).get("cikettech_admin_session")?.value;
  const response = await fetch(`${getServerApiBase()}/api/admin/sales/${encodeURIComponent(id)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cache: "no-store",
  });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`Could not load sale (${response.status}).`);
  const sale: SaleDetails = await response.json();
  return <SaleDetail sale={sale} />;
}
