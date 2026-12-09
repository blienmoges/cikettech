import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServerApiBase } from "../../lib/api";
import { EMPTY_PERMISSIONS, type Permissions } from "../../lib/permissions";
import AdminPortalShell from "./AdminPortalShell";
import "./_enterprise/enterprise.css";

export default async function AdminPortalLayout({ children }: { children: React.ReactNode }) {
  const token = (await cookies()).get("cikettech_admin_session")?.value;
  if (!token) redirect("/admin/login");

  const session = await fetch(`${getServerApiBase()}/api/admin/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!session.ok) redirect("/admin/login");
  const { user, permissions } = await session.json() as {
    user: { email: string; name: string; role: string };
    permissions?: Permissions;
  };

  return (
    <AdminPortalShell user={user} permissions={permissions ?? EMPTY_PERMISSIONS}>
      {children}
    </AdminPortalShell>
  );
}
