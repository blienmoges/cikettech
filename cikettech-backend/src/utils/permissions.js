/**
 * Central role → permission map for the admin API.
 *
 * Each module lists the roles that may read it (GET/HEAD) and the roles that
 * may write it (POST/PUT/PATCH/DELETE). Administrators can do everything.
 * Deleting records is additionally restricted to Administrators inside the
 * individual routes (unchanged from the original Administrator/Editor model).
 *
 * Actions cover workflow steps that need a different audience than plain
 * module writes (e.g. an Accountant approves purchases that Warehouse staff
 * create). The frontend receives this map via GET /api/admin/auth/me so the
 * sidebar and pages can hide what a role cannot use.
 */

const ROLES = ["Administrator", "Editor", "Sales", "Warehouse", "HR", "Accountant"];

const ROLE_DESCRIPTIONS = {
  Administrator: "Full access to everything, including deletion, users, settings, and audit logs.",
  Editor: "Website content plus day-to-day enterprise records (no finance, payroll, or deletion).",
  Sales: "Customers, sales, business projects, and invoices for their customers.",
  Warehouse: "Inventory, warehouses, stock transfers, suppliers, and purchase orders.",
  HR: "Employees, attendance, leave requests, and payroll preparation.",
  Accountant: "Invoices, payments, expenses, profit & loss, purchase approval, and payroll approval.",
};

const MODULES = {
  website: { read: ["Editor"], write: ["Editor"] },
  overview: { read: ["Editor", "Sales", "Warehouse", "HR", "Accountant"], write: [] },
  customers: { read: ["Editor", "Sales", "Accountant"], write: ["Editor", "Sales"] },
  inventory: { read: ["Editor", "Sales", "Warehouse", "Accountant"], write: ["Editor", "Warehouse"] },
  warehouses: { read: ["Editor", "Sales", "Warehouse", "Accountant"], write: ["Editor", "Warehouse"] },
  suppliers: { read: ["Editor", "Warehouse", "Accountant"], write: ["Editor", "Warehouse"] },
  purchases: { read: ["Editor", "Warehouse", "Accountant"], write: ["Editor", "Warehouse"] },
  sales: { read: ["Editor", "Sales", "Warehouse", "Accountant"], write: ["Editor", "Sales"] },
  business_projects: { read: ["Editor", "Sales"], write: ["Editor", "Sales"] },
  employees: { read: ["Editor", "HR", "Accountant"], write: ["Editor", "HR"] },
  attendance: { read: ["HR"], write: ["HR"] },
  leave: { read: ["HR"], write: ["HR"] },
  payroll: { read: ["HR", "Accountant"], write: ["HR", "Accountant"] },
  invoices: { read: ["Sales", "Accountant"], write: ["Accountant"] },
  payments: { read: ["Accountant"], write: ["Accountant"] },
  expenses: { read: ["Accountant"], write: ["Accountant"] },
  finance_reports: { read: ["Accountant"], write: [] },
  reports: { read: ["Editor", "Accountant"], write: [] },
  enterprise_settings: { read: ["Accountant", "HR"], write: [] },
  users: { read: [], write: [] },
  audit_logs: { read: [], write: [] },
};

const ACTIONS = {
  purchase_approve: ["Accountant"],
  payroll_approve: ["Accountant"],
  payroll_pay: ["Accountant"],
  leave_decide: ["HR"],
  view_salaries: ["HR", "Accountant"],
};

function isRole(role) {
  return ROLES.includes(role);
}

function canRead(role, moduleName) {
  if (role === "Administrator") return true;
  const entry = MODULES[moduleName];
  return Boolean(entry && (entry.read.includes(role) || entry.write.includes(role)));
}

function canWrite(role, moduleName) {
  if (role === "Administrator") return true;
  const entry = MODULES[moduleName];
  return Boolean(entry && entry.write.includes(role));
}

function can(role, action) {
  if (role === "Administrator") return true;
  return Boolean(ACTIONS[action] && ACTIONS[action].includes(role));
}

/** Serializable summary for the frontend: { modules: { name: "read" | "write" }, actions: [] }. */
function permissionsFor(role) {
  const modules = {};
  for (const name of Object.keys(MODULES)) {
    if (canWrite(role, name)) modules[name] = "write";
    else if (canRead(role, name)) modules[name] = "read";
  }
  return {
    modules,
    actions: Object.keys(ACTIONS).filter((action) => can(role, action)),
    canDelete: role === "Administrator",
  };
}

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Express middleware: GETs need read access, everything else needs write access. */
function requireModule(moduleName) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Authentication required." });
    const allowed = READ_METHODS.has(req.method)
      ? canRead(req.user.role, moduleName)
      : canWrite(req.user.role, moduleName);
    if (!allowed) return res.status(403).json({ error: "You don't have permission to do that." });
    next();
  };
}

module.exports = {
  ROLES,
  ROLE_DESCRIPTIONS,
  MODULES,
  ACTIONS,
  isRole,
  canRead,
  canWrite,
  can,
  permissionsFor,
  requireModule,
};
