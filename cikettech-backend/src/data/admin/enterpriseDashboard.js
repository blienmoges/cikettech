const { db } = require("../../db");
const { canRead } = require("../../utils/permissions");
const { today, addDays } = require("../../utils/validation");
const { listStockAlerts } = require("./inventory");
const { listOnLeave } = require("./leave");

const amount = (minor) => (minor || 0) / 100;

function monthStart(date) {
  return `${date.slice(0, 7)}-01`;
}

function previousMonthRange(date) {
  const first = new Date(`${monthStart(date)}T00:00:00.000Z`);
  first.setUTCMonth(first.getUTCMonth() - 1);
  const from = first.toISOString().slice(0, 10);
  const to = addDays(monthStart(date), -1);
  return { from, to };
}

function lastMonths(date, count) {
  const months = [];
  const cursor = new Date(`${monthStart(date)}T00:00:00.000Z`);
  for (let i = 0; i < count; i += 1) {
    months.unshift(cursor.toISOString().slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() - 1);
  }
  return months;
}

const statements = {
  salesInRange: db.prepare(`
    SELECT COUNT(*) AS count, COALESCE(SUM(total_amount_minor), 0) AS total
    FROM sales WHERE status = 'Confirmed' AND sale_date BETWEEN ? AND ?
  `),
  salesByMonth: db.prepare(`
    SELECT substr(sale_date, 1, 7) AS month, COALESCE(SUM(total_amount_minor), 0) AS total, COUNT(*) AS count
    FROM sales WHERE status = 'Confirmed' AND sale_date >= ? GROUP BY month
  `),
  draftSales: db.prepare("SELECT COUNT(*) AS count FROM sales WHERE status = 'Draft'"),
  topCustomers: db.prepare(`
    SELECT c.id, c.full_name, c.organization, COALESCE(SUM(s.total_amount_minor), 0) AS total
    FROM sales s JOIN customers c ON c.id = s.customer_id
    WHERE s.status = 'Confirmed' AND s.sale_date >= ?
    GROUP BY c.id ORDER BY total DESC LIMIT 5
  `),
  receivables: db.prepare(`
    SELECT COUNT(*) AS count, COALESCE(SUM(total_minor - amount_paid_minor), 0) AS total,
           COALESCE(SUM(CASE WHEN due_date < ? THEN 1 ELSE 0 END), 0) AS overdue_count,
           COALESCE(SUM(CASE WHEN due_date < ? THEN total_minor - amount_paid_minor ELSE 0 END), 0) AS overdue_total
    FROM invoices WHERE status IN ('Issued', 'Partially Paid')
  `),
  cashInRange: db.prepare("SELECT COALESCE(SUM(amount_minor), 0) AS total FROM payments WHERE payment_date BETWEEN ? AND ?"),
  expensesInRange: db.prepare(`
    SELECT COALESCE(SUM(amount_minor), 0) AS total FROM expenses WHERE status = 'Recorded' AND expense_date BETWEEN ? AND ?
  `),
  draftInvoices: db.prepare("SELECT COUNT(*) AS count FROM invoices WHERE status = 'Draft'"),
  inventory: db.prepare(`
    SELECT COUNT(*) AS items, COALESCE(SUM(quantity), 0) AS units,
           COALESCE(SUM(quantity * unit_cost_minor), 0) AS value_minor,
           COALESCE(SUM(CASE WHEN quantity = 0 THEN 1 ELSE 0 END), 0) AS out_of_stock,
           COALESCE(SUM(CASE WHEN quantity > 0 AND quantity <= minimum_quantity THEN 1 ELSE 0 END), 0) AS low_stock
    FROM inventory_items
  `),
  warehouses: db.prepare("SELECT COUNT(*) AS count FROM warehouses WHERE is_active = 1"),
  purchaseQueues: db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN status = 'Draft' AND approval_status = 'Pending' THEN 1 ELSE 0 END), 0) AS pending_approval,
      COALESCE(SUM(CASE WHEN status = 'Draft' AND approval_status = 'Approved' THEN 1 ELSE 0 END), 0) AS approved_not_ordered,
      COALESCE(SUM(CASE WHEN status = 'Ordered' THEN 1 ELSE 0 END), 0) AS awaiting_receipt,
      COALESCE(SUM(CASE WHEN status = 'Ordered' THEN total_amount_minor ELSE 0 END), 0) AS awaiting_receipt_minor
    FROM purchases
  `),
  employees: db.prepare(`
    SELECT COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END), 0) AS active,
           COALESCE(SUM(CASE WHEN status = 'On Leave' THEN 1 ELSE 0 END), 0) AS on_leave
    FROM employees WHERE status <> 'Inactive'
  `),
  attendanceToday: db.prepare(`
    SELECT status, COUNT(*) AS count FROM attendance_records WHERE attendance_date = ? GROUP BY status
  `),
  pendingLeave: db.prepare("SELECT COUNT(*) AS count FROM leave_requests WHERE status = 'Pending'"),
  payrollQueues: db.prepare(`
    SELECT r.id, r.period, r.status, COALESCE(SUM(l.net_minor), 0) AS net
    FROM payroll_runs r LEFT JOIN payroll_lines l ON l.payroll_run_id = r.id
    WHERE r.status IN ('Draft', 'Approved') GROUP BY r.id ORDER BY r.period DESC
  `),
  projects: db.prepare(`
    SELECT COALESCE(SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END), 0) AS in_progress,
           COALESCE(SUM(CASE WHEN status = 'Planned' THEN 1 ELSE 0 END), 0) AS planned,
           COALESCE(SUM(CASE WHEN status IN ('Planned', 'In Progress', 'On Hold') AND target_date < ? THEN 1 ELSE 0 END), 0) AS overdue
    FROM business_projects
  `),
};

/**
 * One payload for the enterprise overview. Each section is only included when
 * the viewer's role may read the underlying module.
 */
async function getEnterpriseDashboard(role, onDate = today()) {
  const from = monthStart(onDate);
  const previous = previousMonthRange(onDate);
  const result = { as_of: new Date().toISOString(), date: onDate };

  if (canRead(role, "sales")) {
    const months = lastMonths(onDate, 6);
    const series = new Map((await statements.salesByMonth.all(`${months[0]}-01`)).map((row) => [row.month, row]));
    const current = await statements.salesInRange.get(from, onDate);
    const last = await statements.salesInRange.get(previous.from, previous.to);
    result.sales = {
      month_to_date: amount(current.total),
      month_to_date_count: current.count,
      previous_month: amount(last.total),
      draft_count: (await statements.draftSales.get()).count,
      by_month: months.map((month) => ({
        month,
        total: amount(series.get(month)?.total),
        count: series.get(month)?.count || 0,
      })),
      top_customers: (await statements.topCustomers.all(`${months[0]}-01`)).map((row) => ({ ...row, total: amount(row.total) })),
    };
  }

  if (canRead(role, "invoices") || canRead(role, "finance_reports")) {
    const open = await statements.receivables.get(onDate, onDate);
    result.finance = {
      receivables: amount(open.total),
      open_invoices: open.count,
      overdue_invoices: open.overdue_count,
      overdue_amount: amount(open.overdue_total),
      draft_invoices: (await statements.draftInvoices.get()).count,
    };
    if (canRead(role, "finance_reports")) {
      result.finance.cash_received_month = amount((await statements.cashInRange.get(from, onDate)).total);
      result.finance.expenses_month = amount((await statements.expensesInRange.get(from, onDate)).total);
    }
  }

  if (canRead(role, "inventory")) {
    const stock = await statements.inventory.get();
    result.inventory = {
      items: stock.items,
      units: stock.units,
      value: amount(stock.value_minor),
      low_stock: stock.low_stock,
      out_of_stock: stock.out_of_stock,
      warehouses: (await statements.warehouses.get()).count,
      alerts: (await listStockAlerts()).slice(0, 8).map((item) => ({
        id: item.id,
        item_name: item.item_name,
        sku: item.sku,
        quantity: item.quantity,
        minimum_quantity: item.minimum_quantity,
        status: item.status,
        suggested_order_quantity: item.suggested_order_quantity,
      })),
    };
  }

  if (canRead(role, "purchases")) {
    const queues = await statements.purchaseQueues.get();
    result.purchases = {
      pending_approval: queues.pending_approval,
      approved_not_ordered: queues.approved_not_ordered,
      awaiting_receipt: queues.awaiting_receipt,
      awaiting_receipt_amount: amount(queues.awaiting_receipt_minor),
    };
  }

  if (canRead(role, "employees")) {
    const staff = await statements.employees.get();
    result.people = { total: staff.total, active: staff.active, on_leave_status: staff.on_leave };
    if (canRead(role, "attendance")) {
      const counts = Object.fromEntries((await statements.attendanceToday.all(onDate)).map((row) => [row.status, row.count]));
      result.people.attendance_today = counts;
      result.people.attendance_recorded = Object.values(counts).reduce((sum, value) => sum + value, 0);
    }
    if (canRead(role, "leave")) {
      result.people.pending_leave = (await statements.pendingLeave.get()).count;
      result.people.on_leave_today = (await listOnLeave(onDate)).map((row) => ({
        id: row.id,
        full_name: row.full_name,
        leave_type: row.leave_type,
        end_date: row.end_date,
      }));
    }
    if (canRead(role, "payroll")) {
      result.people.open_payroll = (await statements.payrollQueues.all()).map((row) => ({ ...row, net: amount(row.net) }));
    }
  }

  if (canRead(role, "business_projects")) {
    result.projects = await statements.projects.get(onDate);
  }

  return result;
}

module.exports = { getEnterpriseDashboard };
