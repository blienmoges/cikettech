const request = require("supertest");
const app = require("../src/app");
const { DEMO_PASSWORD } = require("../src/data/admin/users");

async function login() {
  const response = await request(app)
    .post("/api/admin/auth/login")
    .send({ email: "admin@cikettech.com", password: DEMO_PASSWORD });
  return response.body.token;
}

function employeeBody(overrides = {}) {
  return {
    employee_number: `EMP-${Date.now()}-${Math.random()}`,
    full_name: "Test Employee",
    email: "employee@example.com",
    phone: "+251-900-000-000",
    job_title: "Operations Specialist",
    department: "Operations",
    hire_date: "2026-10-01",
    status: "Active",
    notes: "Test record",
    ...overrides,
  };
}

describe("admin employees", () => {
  test("requires authentication and has no public employee endpoint", async () => {
    expect((await request(app).get("/api/admin/employees")).status).toBe(401);
    expect((await request(app).post("/api/admin/employees").send({})).status).toBe(401);
    expect((await request(app).get("/api/employees")).status).toBe(404);
  });

  test("validates employee fields, email, date, and status", async () => {
    const token = await login();
    const invalid = await request(app)
      .post("/api/admin/employees")
      .set("Authorization", `Bearer ${token}`)
      .send(employeeBody({
        employee_number: "",
        full_name: "",
        email: "invalid",
        hire_date: "2026-02-31",
        status: "Unknown",
      }));
    expect(invalid.status).toBe(400);
    expect(invalid.body.details.length).toBeGreaterThan(1);
  });

  test("creates, updates, and deletes employees", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const created = await auth(request(app).post("/api/admin/employees")).send(employeeBody());
    expect(created.status).toBe(201);
    expect(created.body.status).toBe("Active");

    const updated = await auth(request(app).patch(`/api/admin/employees/${created.body.id}`))
      .send({ status: "On Leave", notes: "Temporary leave" });
    expect(updated.status).toBe(200);
    expect(updated.body.status).toBe("On Leave");
    expect(updated.body.employee_number).toBe(created.body.employee_number);

    const deleted = await auth(request(app).delete(`/api/admin/employees/${created.body.id}`));
    expect(deleted.status).toBe(200);
    expect((await auth(request(app).get(`/api/admin/employees/${created.body.id}`))).status).toBe(404);
  });

  test("enforces case-insensitive employee-number uniqueness", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const created = await auth(request(app).post("/api/admin/employees"))
      .send(employeeBody({ employee_number: `EMP-UNIQUE-${Date.now()}` }));
    expect(created.status).toBe(201);

    const duplicate = await auth(request(app).post("/api/admin/employees"))
      .send(employeeBody({ employee_number: created.body.employee_number.toLowerCase() }));
    expect(duplicate.status).toBe(409);
  });
});
