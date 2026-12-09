const express = require("express");
const { canRead, can } = require("../../utils/permissions");
const { isValidDate, isValidMonth } = require("../../utils/validation");
const { listCustomers } = require("../../data/admin/customers");
const { listSuppliers } = require("../../data/admin/suppliers");
const { listInventory } = require("../../data/admin/inventory");
const { listSales } = require("../../data/admin/sales");
const { listPurchases } = require("../../data/admin/purchases");
const { listEmployees } = require("../../data/admin/employees");
const { listInvoices, listPayments } = require("../../data/admin/invoices");
const { listExpenses } = require("../../data/admin/expenses");
const { listRecords } = require("../../data/admin/attendance");
const { listLeave } = require("../../data/admin/leave");
const { getRun } = require("../../data/admin/payroll");
const { listWarehouses } = require("../../data/admin/warehouses");
const { listMovements } = require("../../data/admin/stock");
const { getProfitAndLoss } = require("../../data/admin/finance");

/**
 * CSV exports for spreadsheets. Files start with a UTF-8 byte-order mark so
 * Excel shows Amharic and other non-Latin text correctly, and cells that
 * begin with = + - @ are prefixed with ' to prevent spreadsheet formula
 * injection from user-entered text.
 */
const router = express.Router();

function inRange(value, from, to) {
  return (!from || value >= from) && (!to || value <= to);
}

const DATASETS = {
  customers: {
    module: "customers",
    columns: ["full_name", "organization", "customer_type", "email", "phone", "address", "created_at"],
    rows: async () => await listCustomers(),
  },
  suppliers: {
    module: "suppliers",
    columns: ["supplier_name", "contact_person", "email", "phone", "address", "products_supplied"],
    rows: async () => (await listSuppliers()).map((row) => ({ ...row, products_supplied: row.products_supplied.join("; ") })),
  },
  inventory: {
    module: "inventory",
    columns: ["item_name", "sku", "item_type", "quantity", "minimum_quantity", "reorder_quantity", "unit_cost", "status", "preferred_supplier_name", "storage_location"],
    rows: async () => await listInventory(),
  },
  "stock-movements": {
    module: "inventory",
    columns: ["created_at", "item_name", "sku", "warehouse_name", "movement_type", "quantity_change", "reference_type", "reference_id", "note", "actor_email"],
    rows: async () => await listMovements({ limit: 50000 }),
  },
  warehouses: {
    module: "warehouses",
    columns: ["name", "code", "location", "is_default", "is_active", "item_count", "total_units"],
    rows: async () => await listWarehouses(),
  },
  sales: {
    module: "sales",
    dateField: "sale_date",
    columns: ["id", "sale_date", "customer_name", "customer_organization", "warehouse_name", "status", "total_amount", "notes"],
    rows: async () => await listSales(),
  },
  purchases: {
    module: "purchases",
    dateField: "purchase_date",
    columns: ["id", "purchase_date", "supplier_name", "warehouse_name", "status", "approval_status", "total_amount", "decided_by", "notes"],
    rows: async () => await listPurchases(),
  },
  invoices: {
    module: "invoices",
    dateField: "issue_date",
    columns: ["invoice_number", "issue_date", "due_date", "customer_name", "status", "is_overdue", "subtotal", "tax_rate", "tax_amount", "total", "amount_paid", "balance_due"],
    rows: async () => await listInvoices(),
  },
  payments: {
    module: "payments",
    dateField: "payment_date",
    columns: ["payment_date", "invoice_number", "customer_name", "amount", "method", "reference", "recorded_by", "notes"],
    rows: async () => await listPayments(),
  },
  expenses: {
    module: "expenses",
    dateField: "expense_date",
    columns: ["expense_date", "category", "description", "amount", "supplier_name", "payment_method", "reference", "status", "recorded_by"],
    rows: async () => await listExpenses(),
  },
  employees: {
    module: "employees",
    columns: (role) => [
      "employee_number", "full_name", "job_title", "department", "email", "phone", "hire_date", "status", "annual_leave_days",
      ...(can(role, "view_salaries") ? ["base_salary"] : []),
    ],
    rows: async () => await listEmployees(),
  },
  attendance: {
    module: "attendance",
    dateField: "attendance_date",
    columns: ["attendance_date", "employee_number", "full_name", "department", "status", "check_in", "check_out", "notes"],
    rows: async ({ from, to }) => await listRecords({ fromDate: from, toDate: to }),
  },
  leave: {
    module: "leave",
    dateField: "start_date",
    columns: ["employee_number", "full_name", "leave_type", "start_date", "end_date", "days", "status", "reason", "decided_by", "decision_note"],
    rows: async () => await listLeave(),
  },
  "profit-loss": {
    module: "finance_reports",
    columns: ["month", "revenue", "purchases", "expenses", "payroll", "costs", "net"],
    rows: async ({ from, to }) => (await getProfitAndLoss({ fromDate: from, toDate: to })).by_month,
    ownRange: true,
  },
};

function csvCell(value) {
  if (value === null || value === undefined) return "";
  let text = typeof value === "boolean" ? (value ? "Yes" : "No") : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(columns, rows) {
  const header = columns.map((column) => csvCell(column.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())));
  const lines = [header.join(",")];
  for (const row of rows) lines.push(columns.map((column) => csvCell(row[column])).join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
}

function sendCsv(res, filename, csv) {
  res.set("Content-Type", "text/csv; charset=utf-8");
  res.set("Content-Disposition", `attachment; filename="${filename}"`);
  res.set("Cache-Control", "no-store");
  res.send(csv);
}

router.get("/", async (req, res) => {
  res.json(Object.entries(DATASETS)
    .filter(([, dataset]) => canRead(req.user.role, dataset.module))
    .map(([name, dataset]) => ({ name, date_filter: Boolean(dataset.dateField || dataset.ownRange) })));
});

router.get("/payroll/:runId", async (req, res) => {
  if (!canRead(req.user.role, "payroll")) return res.status(403).json({ error: "You don't have permission to do that." });
  const run = await getRun(req.params.runId);
  if (!run) return res.status(404).json({ error: "Payroll run not found." });
  const columns = ["employee_number", "full_name", "department", "base_salary", "allowances", "overtime", "gross", "income_tax", "employee_pension", "other_deductions", "net", "employer_pension"];
  sendCsv(res, `payroll-${run.period}.csv`, toCsv(columns, run.lines));
});

router.get("/:dataset", async (req, res) => {
  const dataset = DATASETS[req.params.dataset];
  if (!dataset) return res.status(404).json({ error: "Unknown export." });
  if (!canRead(req.user.role, dataset.module)) return res.status(403).json({ error: "You don't have permission to do that." });
  let from = req.query.from || null;
  let to = req.query.to || null;
  if (req.query.month) {
    if (!isValidMonth(req.query.month)) return res.status(400).json({ error: "Month must be in YYYY-MM format." });
    from = `${req.query.month}-01`;
    to = `${req.query.month}-31`;
  }
  if ((from && !isValidDate(from) && !req.query.month) || (to && !isValidDate(to) && !req.query.month)) {
    return res.status(400).json({ error: "Dates must be valid dates in YYYY-MM-DD format." });
  }
  let rows = await dataset.rows({ from, to });
  if (dataset.dateField && (from || to)) rows = rows.filter((row) => inRange(row[dataset.dateField] || "", from, to));
  const columns = typeof dataset.columns === "function" ? dataset.columns(req.user.role) : dataset.columns;
  const suffix = from || to ? `-${from || "start"}-to-${to || "today"}` : "";
  sendCsv(res, `${req.params.dataset}${suffix}.csv`, toCsv(columns, rows));
});

module.exports = router;
