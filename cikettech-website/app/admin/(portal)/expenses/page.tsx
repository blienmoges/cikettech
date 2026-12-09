import { adminGet } from "../../../lib/admin-server";
import type { Expense, SupplierOption } from "../_enterprise/types";
import Expenses from "./Expenses";

export const metadata = {
  title: "Expenses | CIKETTECH Admin",
  description: "Operating expenses.",
};

export default async function ExpensesPage() {
  const [expenses, meta, suppliers] = await Promise.all([
    adminGet<Expense[]>("/api/admin/expenses"),
    adminGet<{ categories: string[]; payment_methods: string[] }>("/api/admin/expenses/meta"),
    adminGet<SupplierOption[]>("/api/admin/suppliers").catch(() => []),
  ]);
  return <Expenses expenses={expenses} categories={meta.categories} methods={meta.payment_methods} suppliers={suppliers} />;
}
