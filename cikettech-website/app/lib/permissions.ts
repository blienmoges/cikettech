/**
 * Mirrors the backend permission map (cikettech-backend/src/utils/permissions.js).
 * The backend is the source of truth and enforces every rule; the portal only
 * uses this to hide navigation and pages a role cannot use.
 */
export type AccessLevel = "read" | "write";

export type Permissions = {
  modules: Record<string, AccessLevel>;
  actions: string[];
  canDelete: boolean;
};

export const EMPTY_PERMISSIONS: Permissions = { modules: {}, actions: [], canDelete: false };

export function canRead(permissions: Permissions, moduleName: string) {
  return Boolean(permissions.modules[moduleName]);
}

export function canWrite(permissions: Permissions, moduleName: string) {
  return permissions.modules[moduleName] === "write";
}

export function can(permissions: Permissions, action: string) {
  return permissions.actions.includes(action);
}

/** Which permission module guards each portal route (longest prefix wins). */
const ROUTE_MODULES: [string, string][] = [
  ["/admin/overview", "overview"],
  ["/admin/customers", "customers"],
  ["/admin/inventory", "inventory"],
  ["/admin/warehouses", "warehouses"],
  ["/admin/suppliers", "suppliers"],
  ["/admin/purchases", "purchases"],
  ["/admin/sales", "sales"],
  ["/admin/business-projects", "business_projects"],
  ["/admin/employees", "employees"],
  ["/admin/attendance", "attendance"],
  ["/admin/leave", "leave"],
  ["/admin/payroll", "payroll"],
  ["/admin/invoices", "invoices"],
  ["/admin/payments", "payments"],
  ["/admin/expenses", "expenses"],
  ["/admin/finance", "finance_reports"],
  ["/admin/reports", "reports"],
  ["/admin/enterprise-settings", "enterprise_settings"],
  ["/admin/users", "users"],
  ["/admin/audit-logs", "audit_logs"],
  ["/admin/settings", "*"],
  ["/admin", "website"],
];

export function moduleForPath(pathname: string): string {
  const match = ROUTE_MODULES.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return match ? match[1] : "website";
}

export function canViewPath(permissions: Permissions, role: string, pathname: string) {
  if (role === "Administrator") return true;
  const moduleName = moduleForPath(pathname);
  return moduleName === "*" || canRead(permissions, moduleName);
}

/** Where to land after login. */
export function homePathFor(role: string) {
  return role === "Administrator" || role === "Editor" ? "/admin/dashboard" : "/admin/overview";
}
