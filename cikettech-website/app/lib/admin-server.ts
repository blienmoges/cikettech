import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getServerApiBase } from "./api";
import type { Permissions } from "./permissions";

/**
 * Server Components only. Authenticated GET against the admin API using the
 * session cookie; 404 renders the Next.js not-found page.
 */
export async function adminGet<T>(path: string): Promise<T> {
  const token = (await cookies()).get("cikettech_admin_session")?.value;
  const response = await fetch(`${getServerApiBase()}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cache: "no-store",
  });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`Could not load ${path} (${response.status}).`);
  return response.json() as Promise<T>;
}

export type Session = {
  user: { email: string; name: string; role: string };
  permissions: Permissions;
};

export async function getSession(): Promise<Session> {
  return adminGet<Session>("/api/admin/auth/me");
}
