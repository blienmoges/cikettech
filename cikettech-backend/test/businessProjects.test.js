const request = require("supertest");
const app = require("../src/app");
const { DEMO_PASSWORD } = require("../src/data/admin/users");

async function login() {
  const response = await request(app)
    .post("/api/admin/auth/login")
    .send({ email: "admin@cikettech.com", password: DEMO_PASSWORD });
  return response.body.token;
}

describe("admin business projects", () => {
  test("requires authentication and has no public business-project endpoint", async () => {
    expect((await request(app).get("/api/admin/business-projects")).status).toBe(401);
    expect((await request(app).post("/api/admin/business-projects").send({})).status).toBe(401);
    expect((await request(app).get("/api/business-projects")).status).toBe(404);
  });

  test("validates names, statuses, dates, budgets, and optional customer references", async () => {
    const token = await login();
    const invalid = await request(app)
      .post("/api/admin/business-projects")
      .set("Authorization", `Bearer ${token}`)
      .send({
        project_name: " ",
        customer_id: "missing",
        status: "Unknown",
        start_date: "2026-02-31",
        target_date: "2026-01-01",
        budget: -2,
      });
    expect(invalid.status).toBe(400);
    expect(invalid.body.details.length).toBeGreaterThan(1);
  });

  test("creates, updates, and deletes a customer-linked project", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const customer = await auth(request(app).post("/api/admin/customers"))
      .send({ full_name: `Project customer ${Date.now()}-${Math.random()}` });
    const created = await auth(request(app).post("/api/admin/business-projects")).send({
      project_name: "Warehouse automation",
      customer_id: customer.body.id,
      description: "Deploy warehouse workflow tools.",
      status: "In Progress",
      start_date: "2026-10-01",
      target_date: "2026-12-01",
      budget: 12000.50,
    });

    expect(created.status).toBe(201);
    expect(created.body.customer_name).toBe(customer.body.full_name);
    expect(created.body.budget).toBe(12000.5);

    const updated = await auth(request(app).patch(`/api/admin/business-projects/${created.body.id}`))
      .send({ status: "Completed", budget: null });
    expect(updated.status).toBe(200);
    expect(updated.body.status).toBe("Completed");
    expect(updated.body.budget).toBeNull();

    const deleted = await auth(request(app).delete(`/api/admin/business-projects/${created.body.id}`));
    expect(deleted.status).toBe(200);
    expect((await auth(request(app).get(`/api/admin/business-projects/${created.body.id}`))).status).toBe(404);
  });

  test("permits internal projects and clears a deleted optional customer reference", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const customer = await auth(request(app).post("/api/admin/customers"))
      .send({ full_name: `Temporary customer ${Date.now()}-${Math.random()}` });
    const created = await auth(request(app).post("/api/admin/business-projects")).send({
      project_name: "Internal platform upgrade",
      customer_id: customer.body.id,
    });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe("Planned");
    expect(created.body.budget).toBeNull();

    expect((await auth(request(app).delete(`/api/admin/customers/${customer.body.id}`))).status).toBe(200);
    const refreshed = await auth(request(app).get(`/api/admin/business-projects/${created.body.id}`));
    expect(refreshed.body.customer_id).toBeNull();
    expect(refreshed.body.customer_name).toBeNull();
  });
});
