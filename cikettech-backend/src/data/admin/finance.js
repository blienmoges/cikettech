const { db } = require("../../db");
const { today } = require("../../utils/validation");

/**
 * Management profit & loss. This is a simplified view for running the
 * business — not a statutory financial statement:
 *   Revenue   = issued invoices (net of tax, by issue date)
 *             + confirmed sales that have no issued invoice (by sale date)
 *   Costs     = received purchases (by purchase date)
 *             + recorded expenses (by expense date)
 *             + paid payroll: gross pay + employer pension (by pay date)
 */

const RANGE = (column) => `(@from_date IS NULL OR ${column} >= @from_date) AND (@to_date IS NULL OR ${column} <= @to_date)`;
const ISSUED = "('Issued', 'Partially Paid', 'Paid')";

const invoicedRevenue = db.prepare(`
  SELECT substr(issue_date, 1, 7) AS month, COALESCE(SUM(subtotal_minor), 0) AS total, COALESCE(SUM(tax_minor), 0) AS tax
  FROM invoices WHERE status IN ${ISSUED} AND ${RANGE("issue_date")}
  GROUP BY month
`);
const uninvoicedSales = db.prepare(`
  SELECT substr(s.sale_date, 1, 7) AS month, COALESCE(SUM(s.total_amount_minor), 0) AS total
  FROM sales s
  WHERE s.status = 'Confirmed' AND ${RANGE("s.sale_date")}
    AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.sale_id = s.id AND i.status IN ${ISSUED})
  GROUP BY month
`);
const purchaseCosts = db.prepare(`
  SELECT substr(purchase_date, 1, 7) AS month, COALESCE(SUM(total_amount_minor), 0) AS total
  FROM purchases WHERE status = 'Received' AND ${RANGE("purchase_date")}
  GROUP BY month
`);
const expenseCosts = db.prepare(`
  SELECT substr(expense_date, 1, 7) AS month, category, COALESCE(SUM(amount_minor), 0) AS total
  FROM expenses WHERE status = 'Recorded' AND ${RANGE("expense_date")}
  GROUP BY month, category
`);
const payrollCosts = db.prepare(`
  SELECT substr(r.pay_date, 1, 7) AS month,
         COALESCE(SUM(l.gross_minor), 0) AS gross,
         COALESCE(SUM(l.employer_pension_minor), 0) AS employer_pension
  FROM payroll_runs r JOIN payroll_lines l ON l.payroll_run_id = r.id
  WHERE r.status = 'Paid' AND ${RANGE("r.pay_date")}
  GROUP BY month
`);
const cashReceived = db.prepare(`
  SELECT COALESCE(SUM(amount_minor), 0) AS total FROM payments WHERE ${RANGE("payment_date")}
`);
const receivables = db.prepare(`
  SELECT COUNT(*) AS count, COALESCE(SUM(total_minor - amount_paid_minor), 0) AS total,
         COALESCE(SUM(CASE WHEN due_date < @today THEN total_minor - amount_paid_minor ELSE 0 END), 0) AS overdue_total,
         COALESCE(SUM(CASE WHEN due_date < @today THEN 1 ELSE 0 END), 0) AS overdue_count
  FROM invoices WHERE status IN ('Issued', 'Partially Paid')
`);

const amount = (minor) => Math.round(minor) / 100;

async function getProfitAndLoss({ fromDate = null, toDate = null } = {}) {
  const filters = { from_date: fromDate, to_date: toDate };
  const months = new Map();
  const month = (key) => {
    if (!months.has(key)) months.set(key, { month: key, revenue: 0, purchases: 0, expenses: 0, payroll: 0 });
    return months.get(key);
  };

  let invoiced = 0;
  let taxCollected = 0;
  for (const row of await invoicedRevenue.all(filters)) {
    invoiced += row.total;
    taxCollected += row.tax;
    month(row.month).revenue += row.total;
  }
  let salesRevenue = 0;
  for (const row of await uninvoicedSales.all(filters)) {
    salesRevenue += row.total;
    month(row.month).revenue += row.total;
  }
  let purchases = 0;
  for (const row of await purchaseCosts.all(filters)) {
    purchases += row.total;
    month(row.month).purchases += row.total;
  }
  const byCategory = new Map();
  let expenses = 0;
  for (const row of await expenseCosts.all(filters)) {
    expenses += row.total;
    byCategory.set(row.category, (byCategory.get(row.category) || 0) + row.total);
    month(row.month).expenses += row.total;
  }
  let payrollGross = 0;
  let employerPension = 0;
  for (const row of await payrollCosts.all(filters)) {
    payrollGross += row.gross;
    employerPension += row.employer_pension;
    month(row.month).payroll += row.gross + row.employer_pension;
  }

  const revenue = invoiced + salesRevenue;
  const totalCosts = purchases + expenses + payrollGross + employerPension;
  const open = await receivables.get({ today: today() });

  return {
    period: { from: fromDate, to: toDate },
    revenue: {
      invoiced: amount(invoiced),
      uninvoiced_sales: amount(salesRevenue),
      total: amount(revenue),
    },
    costs: {
      purchases: amount(purchases),
      expenses: amount(expenses),
      expenses_by_category: [...byCategory.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([category, total]) => ({ category, total: amount(total) })),
      payroll_gross: amount(payrollGross),
      employer_pension: amount(employerPension),
      total: amount(totalCosts),
    },
    gross_profit: amount(revenue - purchases),
    net_profit: amount(revenue - totalCosts),
    margin_percent: revenue > 0 ? Math.round(((revenue - totalCosts) / revenue) * 1000) / 10 : null,
    tax_collected: amount(taxCollected),
    cash_received: amount((await cashReceived.get(filters)).total),
    receivables: {
      open_invoices: open.count,
      outstanding: amount(open.total),
      overdue_invoices: open.overdue_count,
      overdue: amount(open.overdue_total),
    },
    by_month: [...months.values()]
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((row) => ({
        month: row.month,
        revenue: amount(row.revenue),
        costs: amount(row.purchases + row.expenses + row.payroll),
        purchases: amount(row.purchases),
        expenses: amount(row.expenses),
        payroll: amount(row.payroll),
        net: amount(row.revenue - row.purchases - row.expenses - row.payroll),
      })),
  };
}

module.exports = { getProfitAndLoss };
