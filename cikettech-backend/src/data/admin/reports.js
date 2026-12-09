const { db } = require("../../db");

const salesSummaryStatement = db.prepare(`
  SELECT COUNT(*) AS count, COALESCE(SUM(total_amount_minor), 0) AS total_minor
  FROM sales
  WHERE status = 'Confirmed'
    AND (@from_date IS NULL OR sale_date >= @from_date)
    AND (@to_date IS NULL OR sale_date <= @to_date)
`);
const purchasesSummaryStatement = db.prepare(`
  SELECT COUNT(*) AS count, COALESCE(SUM(total_amount_minor), 0) AS total_minor
  FROM purchases
  WHERE status = 'Received'
    AND (@from_date IS NULL OR purchase_date >= @from_date)
    AND (@to_date IS NULL OR purchase_date <= @to_date)
`);
const salesByMonthStatement = db.prepare(`
  SELECT substr(sale_date, 1, 7) AS month, COUNT(*) AS count,
         COALESCE(SUM(total_amount_minor), 0) AS total_minor
  FROM sales
  WHERE status = 'Confirmed'
    AND (@from_date IS NULL OR sale_date >= @from_date)
    AND (@to_date IS NULL OR sale_date <= @to_date)
  GROUP BY substr(sale_date, 1, 7)
  ORDER BY month DESC
`);
const purchasesByMonthStatement = db.prepare(`
  SELECT substr(purchase_date, 1, 7) AS month, COUNT(*) AS count,
         COALESCE(SUM(total_amount_minor), 0) AS total_minor
  FROM purchases
  WHERE status = 'Received'
    AND (@from_date IS NULL OR purchase_date >= @from_date)
    AND (@to_date IS NULL OR purchase_date <= @to_date)
  GROUP BY substr(purchase_date, 1, 7)
  ORDER BY month DESC
`);
const inventoryStatement = db.prepare(`
  SELECT COUNT(*) AS item_count,
         COALESCE(SUM(quantity), 0) AS total_units,
         COALESCE(SUM(CASE WHEN quantity = 0 THEN 1 ELSE 0 END), 0) AS out_of_stock_count,
         COALESCE(SUM(CASE WHEN quantity > 0 AND quantity <= minimum_quantity THEN 1 ELSE 0 END), 0) AS low_stock_count
  FROM inventory_items
`);
const businessProjectStatement = db.prepare(`
  SELECT status, COUNT(*) AS count
  FROM business_projects
  GROUP BY status
`);
const employeeStatement = db.prepare(`
  SELECT status, COUNT(*) AS count
  FROM employees
  GROUP BY status
`);
const customerCountStatement = db.prepare("SELECT COUNT(*) AS count FROM customers");
// "In period" counts use the record's own date so they follow the report's date range.
const newCustomersStatement = db.prepare(`
  SELECT COUNT(*) AS count FROM customers
  WHERE (@from_date IS NULL OR substr(created_at, 1, 10) >= @from_date)
    AND (@to_date IS NULL OR substr(created_at, 1, 10) <= @to_date)
`);
const projectsStartedStatement = db.prepare(`
  SELECT COUNT(*) AS count FROM business_projects
  WHERE start_date IS NOT NULL
    AND (@from_date IS NULL OR start_date >= @from_date)
    AND (@to_date IS NULL OR start_date <= @to_date)
`);
const employeesHiredStatement = db.prepare(`
  SELECT COUNT(*) AS count FROM employees
  WHERE hire_date IS NOT NULL
    AND (@from_date IS NULL OR hire_date >= @from_date)
    AND (@to_date IS NULL OR hire_date <= @to_date)
`);

function decodeMonthly(rows) {
  return rows.map((row) => ({
    month: row.month,
    count: row.count,
    total_amount: row.total_minor / 100,
  }));
}

function countByStatus(rows, statuses) {
  const counts = Object.fromEntries(statuses.map((status) => [status, 0]));
  for (const row of rows) counts[row.status] = row.count;
  return counts;
}

async function getReport({ fromDate = null, toDate = null } = {}) {
  const filters = { from_date: fromDate, to_date: toDate };
  const sales = await salesSummaryStatement.get(filters);
  const purchases = await purchasesSummaryStatement.get(filters);
  const projectStatuses = await businessProjectStatement.all();
  const employeeStatuses = await employeeStatement.all();
  return {
    period: { from: fromDate, to: toDate },
    sales: {
      count: sales.count,
      total_amount: sales.total_minor / 100,
      by_month: decodeMonthly(await salesByMonthStatement.all(filters)),
    },
    purchases: {
      count: purchases.count,
      total_amount: purchases.total_minor / 100,
      by_month: decodeMonthly(await purchasesByMonthStatement.all(filters)),
    },
    inventory: await inventoryStatement.get(),
    business_projects: {
      total: projectStatuses.reduce((total, row) => total + row.count, 0),
      started_in_period: (await projectsStartedStatement.get(filters)).count,
      by_status: countByStatus(
        projectStatuses,
        ["Planned", "In Progress", "On Hold", "Completed", "Cancelled"]
      ),
    },
    employees: {
      total: employeeStatuses.reduce((total, row) => total + row.count, 0),
      hired_in_period: (await employeesHiredStatement.get(filters)).count,
      by_status: countByStatus(employeeStatuses, ["Active", "On Leave", "Inactive"]),
    },
    customers: { total: (await customerCountStatement.get()).count, new_in_period: (await newCustomersStatement.get(filters)).count },
  };
}

module.exports = { getReport };
