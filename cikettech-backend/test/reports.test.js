const request = require("supertest");
const app = require("../src/app");
const { DEMO_PASSWORD } = require("../src/data/admin/users");

async function login() {
  const response = await request(app)
    .post("/api/admin/auth/login")
    .send({ email: "admin@cikettech.com", password: DEMO_PASSWORD });
  return response.body.token;
}

describe("admin reports", () => {
  test("requires authentication and validates report date filters", async () => {
    expect((await request(app).get("/api/admin/reports")).status).toBe(401);
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);

    expect((await auth(request(app).get("/api/admin/reports?from=2026-02-31"))).status).toBe(400);
    expect((await auth(request(app).get("/api/admin/reports?from=2026-12-01&to=2026-11-01"))).status).toBe(400);
    const valid = await auth(request(app).get("/api/admin/reports?from=2026-10-01&to=2026-10-31"));
    expect(valid.status).toBe(200);
    expect(valid.body.period).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(valid.body).toHaveProperty("sales.by_month");
    expect(valid.body).toHaveProperty("purchases.by_month");
    expect(valid.body).toHaveProperty("inventory.low_stock_count");
    expect(valid.body).toHaveProperty("business_projects.by_status");
    expect(valid.body).toHaveProperty("employees.by_status");
  });

  test("aggregates only confirmed sales and received purchases within the date range", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const suffix = `${Date.now()}-${Math.random()}`;
    const customer = await auth(request(app).post("/api/admin/customers"))
      .send({ full_name: `Report customer ${suffix}` });
    const supplier = await auth(request(app).post("/api/admin/suppliers"))
      .send({ supplier_name: `Report supplier ${suffix}` });
    const inventory = await auth(request(app).post("/api/admin/inventory"))
      .send({
        item_name: "Report product",
        sku: `REPORT-${suffix}`,
        item_type: "Product",
        quantity: 8,
        minimum_quantity: 2,
      });

    const sale = await auth(request(app).post("/api/admin/sales")).send({
      customer_id: customer.body.id,
      sale_date: "2026-10-15",
      items: [{ inventory_item_id: inventory.body.id, quantity: 2, unit_price: 25 }],
    });
    await auth(request(app).patch(`/api/admin/sales/${sale.body.id}/status`)).send({ status: "Confirmed" });

    const purchase = await auth(request(app).post("/api/admin/purchases")).send({
      supplier_id: supplier.body.id,
      purchase_date: "2026-10-20",
      items: [{ inventory_item_id: inventory.body.id, quantity: 1, unit_cost: 10 }],
    });
    expect(purchase.status).toBe(201);
    await auth(request(app).patch(`/api/admin/purchases/${purchase.body.id}/approval`)).send({ action: "submit" });
    await auth(request(app).patch(`/api/admin/purchases/${purchase.body.id}/approval`)).send({ action: "approve" });
    expect((await auth(request(app).patch(`/api/admin/purchases/${purchase.body.id}`)).send({ status: "Received" })).status).toBe(200);

    const project = await auth(request(app).post("/api/admin/business-projects")).send({
      project_name: `Report project ${suffix}`,
      status: "In Progress",
    });
    const employee = await auth(request(app).post("/api/admin/employees")).send({
      employee_number: `REPORT-${suffix}`,
      full_name: "Report employee",
      status: "Active",
    });
    expect(project.status).toBe(201);
    expect(employee.status).toBe(201);

    const report = await auth(request(app).get("/api/admin/reports?from=2026-10-01&to=2026-10-31"));
    expect(report.status).toBe(200);
    expect(report.body.sales.total_amount).toBe(50);
    expect(report.body.sales.count).toBe(1);
    expect(report.body.sales.by_month[0]).toEqual({ month: "2026-10", count: 1, total_amount: 50 });
    expect(report.body.purchases.total_amount).toBe(10);
    expect(report.body.purchases.count).toBe(1);
    expect(report.body.inventory.total_units).toBe(7);
    expect(report.body.business_projects.by_status["In Progress"]).toBeGreaterThanOrEqual(1);
    expect(report.body.employees.by_status.Active).toBeGreaterThanOrEqual(1);
  });
});
