import { apiGet } from "../../../lib/server-content";
import EmployeesList, { type Employee } from "./EmployeesList";

export const metadata = {
  title: "Employees | CIKETTECH Admin",
  description: "Manage employee records.",
};

export default async function EmployeesPage() {
  const employees = await apiGet<Employee[]>("/api/admin/employees");
  return <EmployeesList employees={employees} />;
}
