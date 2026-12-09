import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getServerApiBase } from "../../../../../lib/api";
import EmployeeForm from "../../EmployeeForm";
import type { EmployeeDetails } from "../EmployeeDetail";

export const metadata = {
  title: "Edit Employee | CIKETTECH Admin",
  description: "Update an employee record.",
};

export default async function EditEmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = (await cookies()).get("cikettech_admin_session")?.value;
  const response = await fetch(`${getServerApiBase()}/api/admin/employees/${encodeURIComponent(id)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cache: "no-store",
  });
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`Could not load employee (${response.status}).`);
  const employee: EmployeeDetails = await response.json();
  return <EmployeeForm employee={employee} />;
}
