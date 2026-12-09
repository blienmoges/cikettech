const request = require("supertest");
const {
  app,
  adminClient,
  roleClient,
  createItem,
  createCustomer,
  createEmployee,
  confirmedSale,
} = require("./enterpriseHelpers");
const { incomeTaxMinor, DEFAULTS } = require("../src/data/admin/enterpriseSettings");
const { workingDays } = require("../src/data/admin/leave");

describe("invoices and payments", () => {
  test("invoice from a sale, issue, partial and full payment, overpayment blocked", async () => {
    const admin = await adminClient();
    const customer = await createCustomer(admin);
    const item = await createItem(admin, { quantity: 10 });
    const sale = await confirmedSale(admin, { customer, item, quantity: 2, unitPrice: 500 });

    const invoice = await admin.post(`/api/admin/invoices/from-sale/${sale.id}`);
    expect(invoice.status).toBe(201);
    expect(invoice.body.invoice_number).toMatch(/^INV-\d{4}-\d{4}$/);
    expect(invoice.body.subtotal).toBe(1000);
    expect(invoice.body.tax_amount).toBe(150);
    expect(invoice.body.total).toBe(1150);
    expect((await admin.post(`/api/admin/invoices/from-sale/${sale.id}`)).status).toBe(409);
    expect((await admin.get(`/api/admin/sales/${sale.id}`)).body.invoice_id).toBe(invoice.body.id);

    // Draft invoices can't take payments.
    expect((await admin.post(`/api/admin/invoices/${invoice.body.id}/payments`, { amount: 100, method: "Cash" })).status).toBe(409);
    expect((await admin.patch(`/api/admin/invoices/${invoice.body.id}/status`, { status: "Issued" })).status).toBe(200);

    const partial = await admin.post(`/api/admin/invoices/${invoice.body.id}/payments`, {
      amount: 150.5, method: "Bank Transfer", reference: "TX-1", payment_date: invoice.body.issue_date,
    });
    expect(partial.status).toBe(201);
    expect(partial.body.invoice.status).toBe("Partially Paid");
    expect(partial.body.invoice.balance_due).toBe(999.5);

    expect((await admin.post(`/api/admin/invoices/${invoice.body.id}/payments`, { amount: 1000, method: "Cash" })).status).toBe(400);
    const full = await admin.post(`/api/admin/invoices/${invoice.body.id}/payments`, { amount: 999.5, method: "Cash" });
    expect(full.body.invoice.status).toBe("Paid");

    // A paid sale's invoice blocks cancelling the sale; paid invoices cannot be voided.
    expect((await admin.patch(`/api/admin/sales/${sale.id}/status`, { status: "Cancelled" })).status).toBe(409);
    expect((await admin.patch(`/api/admin/invoices/${invoice.body.id}/status`, { status: "Void" })).status).toBe(409);

    // Removing a payment reopens the balance.
    const reverted = await admin.delete(`/api/admin/payments/${full.body.payment.id}`);
    expect(reverted.status).toBe(200);
    expect(reverted.body.invoice.status).toBe("Partially Paid");
  });

  test("manual invoices validate lines and dates", async () => {
    const admin = await adminClient();
    const customer = await createCustomer(admin);
    const invalid = await admin.post("/api/admin/invoices", {
      customer_id: customer.id, issue_date: "2026-10-10", due_date: "2026-10-01", items: [{ description: "", quantity: 0, unit_price: -1 }],
    });
    expect(invalid.status).toBe(400);
    const valid = await admin.post("/api/admin/invoices", {
      customer_id: customer.id, issue_date: "2026-10-10", due_date: "2026-11-10", tax_rate: 0,
      items: [{ description: "Installation service", quantity: 3, unit_price: 1200 }],
    });
    expect(valid.status).toBe(201);
    expect(valid.body.total).toBe(3600);
  });
});

describe("expenses and profit & loss", () => {
  test("P&L combines invoices, uninvoiced sales, purchases, expenses, and payroll", async () => {
    const admin = await adminClient();
    const range = "from=2031-01-01&to=2031-01-31";
    const before = (await admin.get(`/api/admin/enterprise/profit-loss?${range}`)).body;
    expect(before.net_profit).toBe(0);

    const expense = await admin.post("/api/admin/expenses", {
      expense_date: "2031-01-05", category: "Rent", description: "January rent", amount: 2000, payment_method: "Bank Transfer",
    });
    expect(expense.status).toBe(201);
    const voided = await admin.post("/api/admin/expenses", {
      expense_date: "2031-01-06", category: "Utilities", description: "Duplicate", amount: 50,
    });
    expect((await admin.patch(`/api/admin/expenses/${voided.body.id}/status`, { status: "Void" })).status).toBe(200);

    const customer = await createCustomer(admin);
    const invoice = await admin.post("/api/admin/invoices", {
      customer_id: customer.id, issue_date: "2031-01-10", due_date: "2031-02-10", tax_rate: 15,
      items: [{ description: "Consulting", quantity: 1, unit_price: 10000 }],
    });
    await admin.patch(`/api/admin/invoices/${invoice.body.id}/status`, { status: "Issued" });

    const pnl = (await admin.get(`/api/admin/enterprise/profit-loss?${range}`)).body;
    expect(pnl.revenue.invoiced).toBe(10000);
    expect(pnl.tax_collected).toBe(1500);
    expect(pnl.costs.expenses).toBe(2000);
    expect(pnl.costs.expenses_by_category).toEqual([{ category: "Rent", total: 2000 }]);
    expect(pnl.net_profit).toBe(8000);
    expect(pnl.by_month).toEqual([expect.objectContaining({ month: "2031-01", revenue: 10000, net: 8000 })]);
  });
});

describe("payroll", () => {
  test("income tax uses the bracket table", () => {
    const brackets = DEFAULTS.income_tax_brackets;
    expect(incomeTaxMinor(150000, brackets)).toBe(0);
    expect(incomeTaxMinor(500000, brackets)).toBe(50000); // 5000 * 20% - 500
    expect(incomeTaxMinor(2000000, brackets)).toBe(495000); // 20000 * 35% - 2050
  });

  test("run lifecycle: generate, edit, HR cannot approve, accountant approves and pays", async () => {
    const admin = await adminClient();
    await createEmployee(admin, { base_salary: 10000, hire_date: "2020-01-01" });
    const { api: hr } = await roleClient("HR");
    const { api: accountant } = await roleClient("Accountant");

    const run = await hr.post("/api/admin/payroll", { period: "2031-03" });
    expect(run.status).toBe(201);
    expect((await hr.post("/api/admin/payroll", { period: "2031-03" })).status).toBe(409);
    const line = run.body.lines.find((entry) => entry.base_salary === 10000);
    expect(line.income_tax).toBe(1650); // 10000 * 25% - 850
    expect(line.employee_pension).toBe(700);
    expect(line.employer_pension).toBe(1100);
    expect(line.net).toBe(7650);

    const edited = await hr.put(`/api/admin/payroll/${run.body.id}/lines/${line.id}`, { allowances: 1000, other_deductions: 100 });
    const updated = edited.body.lines.find((entry) => entry.id === line.id);
    expect(updated.gross).toBe(11000);
    expect(updated.income_tax).toBe(1950); // 11000 * 30% - 1350
    expect(updated.net).toBe(11000 - 1950 - 700 - 100);

    expect((await hr.patch(`/api/admin/payroll/${run.body.id}/status`, { status: "Approved" })).status).toBe(403);
    expect((await accountant.patch(`/api/admin/payroll/${run.body.id}/status`, { status: "Paid" })).status).toBe(409);
    expect((await accountant.patch(`/api/admin/payroll/${run.body.id}/status`, { status: "Approved" })).status).toBe(200);
    expect((await hr.put(`/api/admin/payroll/${run.body.id}/lines/${line.id}`, { allowances: 0 })).status).toBe(409);
    const paid = await accountant.patch(`/api/admin/payroll/${run.body.id}/status`, { status: "Paid", pay_date: "2031-03-28" });
    expect(paid.status).toBe(200);
    expect(paid.body.pay_date).toBe("2031-03-28");

    const pnl = (await admin.get("/api/admin/enterprise/profit-loss?from=2031-03-01&to=2031-03-31")).body;
    expect(pnl.costs.payroll_gross).toBeGreaterThanOrEqual(11000);
    expect(pnl.costs.employer_pension).toBeGreaterThanOrEqual(1100);

    const csv = await admin.get(`/api/admin/exports/payroll/${run.body.id}`);
    expect(csv.status).toBe(200);
    expect(csv.headers["content-type"]).toMatch(/text\/csv/);
  });
});

describe("attendance and leave", () => {
  test("working days skip weekends", () => {
    expect(workingDays("2026-11-06", "2026-11-09")).toBe(2); // Fri + Mon
  });

  test("daily register saves, clears, and summarizes", async () => {
    const admin = await adminClient();
    const employee = await createEmployee(admin);
    const saved = await admin.put("/api/admin/attendance/bulk", {
      date: "2026-10-05",
      records: [{ employee_id: employee.id, status: "Late", check_in: "09:40", check_out: "17:00" }],
    });
    expect(saved.status).toBe(200);
    expect(saved.body.register.find((row) => row.employee_id === employee.id).status).toBe("Late");

    const badTimes = await admin.put("/api/admin/attendance/bulk", {
      date: "2026-10-05", records: [{ employee_id: employee.id, status: "Present", check_in: "18:00", check_out: "09:00" }],
    });
    expect(badTimes.status).toBe(400);

    const summary = await admin.get("/api/admin/attendance/summary?month=2026-10");
    expect(summary.body.employees.find((row) => row.employee_id === employee.id).counts.Late).toBe(1);

    await admin.put("/api/admin/attendance/bulk", { date: "2026-10-05", records: [{ employee_id: employee.id, status: null }] });
    const cleared = await admin.get("/api/admin/attendance?date=2026-10-05");
    expect(cleared.body.register.find((row) => row.employee_id === employee.id).status).toBeNull();
  });

  test("leave requests enforce overlap and annual balance", async () => {
    const admin = await adminClient();
    const employee = await createEmployee(admin, { annual_leave_days: 3 });
    const first = await admin.post("/api/admin/leave", {
      employee_id: employee.id, leave_type: "Annual", start_date: "2026-12-07", end_date: "2026-12-09", reason: "Family",
    });
    expect(first.status).toBe(201);
    expect(first.body.days).toBe(3);
    expect((await admin.post("/api/admin/leave", {
      employee_id: employee.id, leave_type: "Sick", start_date: "2026-12-09", end_date: "2026-12-10",
    })).status).toBe(409);

    expect((await admin.patch(`/api/admin/leave/${first.body.id}/status`, { status: "Approved" })).status).toBe(200);
    const second = await admin.post("/api/admin/leave", {
      employee_id: employee.id, leave_type: "Annual", start_date: "2026-12-14", end_date: "2026-12-14",
    });
    const denied = await admin.patch(`/api/admin/leave/${second.body.id}/status`, { status: "Approved" });
    expect(denied.status).toBe(409);
    expect(denied.body.error).toMatch(/Not enough annual leave/);

    const balances = (await admin.get("/api/admin/leave/balances?year=2026")).body.balances;
    expect(balances.find((row) => row.employee_id === employee.id)).toMatchObject({ entitlement: 3, used: 3, remaining: 0 });

    // Employees with HR history cannot be deleted.
    expect((await admin.delete(`/api/admin/employees/${employee.id}`)).status).toBe(409);
  });
});

describe("exports and dashboard", () => {
  test("CSV exports respect permissions and neutralise formulas", async () => {
    const admin = await adminClient();
    await admin.post("/api/admin/customers", { full_name: "=HYPERLINK(\"http://evil\")", customer_type: "Individual" });
    const csv = await admin.get("/api/admin/exports/customers");
    expect(csv.status).toBe(200);
    expect(csv.text.charCodeAt(0)).toBe(0xfeff);
    expect(csv.text).toContain("\"'=HYPERLINK(\"\"http://evil\"\")\"");

    const { api: sales } = await roleClient("Sales");
    expect((await sales.get("/api/admin/exports/payroll/x")).status).toBe(403);
    expect((await sales.get("/api/admin/exports/expenses")).status).toBe(403);
    const available = (await sales.get("/api/admin/exports")).body.map((entry) => entry.name);
    expect(available).toEqual(expect.arrayContaining(["customers", "sales", "invoices"]));
    expect(available).not.toContain("employees");
    expect((await request(app).get("/api/admin/exports/customers")).status).toBe(401);
  });

  test("dashboard sections follow the viewer's role", async () => {
    const admin = await adminClient();
    const full = (await admin.get("/api/admin/enterprise/dashboard")).body;
    expect(full).toHaveProperty("sales.by_month");
    expect(full.sales.by_month).toHaveLength(6);
    expect(full).toHaveProperty("finance.receivables");
    expect(full).toHaveProperty("inventory.alerts");
    expect(full).toHaveProperty("purchases.pending_approval");
    expect(full).toHaveProperty("people.pending_leave");

    const { api: warehouse } = await roleClient("Warehouse");
    const limited = (await warehouse.get("/api/admin/enterprise/dashboard")).body;
    expect(limited).toHaveProperty("inventory");
    expect(limited).not.toHaveProperty("finance");
    expect(limited).not.toHaveProperty("people");
  });

  test("audit log records workflow actions", async () => {
    const admin = await adminClient();
    const customer = await createCustomer(admin);
    const invoice = await admin.post("/api/admin/invoices", {
      customer_id: customer.id, items: [{ description: "Audit", quantity: 1, unit_price: 1 }],
    });
    await admin.patch(`/api/admin/invoices/${invoice.body.id}/status`, { status: "Issued" });
    const logs = (await admin.get("/api/admin/audit-logs?entity_type=invoices")).body.items;
    expect(logs.find((entry) => entry.entity_id === invoice.body.id && entry.action === "ISSUE")).toBeTruthy();
  });
});
