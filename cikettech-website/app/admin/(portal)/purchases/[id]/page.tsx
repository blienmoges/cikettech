import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getServerApiBase } from "../../../../lib/api";
import PurchaseDetail, { type PurchaseDetails } from "./PurchaseDetail";

export const metadata = {
  title: "Purchase Details | CIKETTECH Admin",
  description: "View purchase details and receiving status.",
};

export default async function PurchaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = (await cookies()).get("cikettech_admin_session")?.value;
  const response = await fetch(`${getServerApiBase()}/api/admin/purchases/${encodeURIComponent(id)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cache: "no-store",
  });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`Could not load purchase (${response.status}).`);
  const purchase: PurchaseDetails = await response.json();
  return <PurchaseDetail purchase={purchase} />;
}
