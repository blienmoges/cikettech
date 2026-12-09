const request = require("supertest");
const app = require("../src/app");
const { DEMO_PASSWORD } = require("../src/data/admin/users");

async function login(email = "admin@cikettech.com", password = DEMO_PASSWORD) {
  const response = await request(app).post("/api/admin/auth/login").send({ email, password });
  return response.body.token;
}

describe("admin authorization and audit logs", () => {
  test("refreshes role claims so a downgraded Administrator token loses access", async () => {
    const adminToken = await login();
    const suffix = `${Date.now()}-${Math.random()}`;
    const email = `editor-${suffix}@example.com`;
    const created = await request(app)
      .post("/api/admin/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ email, password: "A-long-test-password-2026", name: "Test Editor", role: "Editor" });
    expect(created.status).toBe(201);
    const editorToken = await login(email, "A-long-test-password-2026");

    await request(app)
      .patch(`/api/admin/users/${encodeURIComponent(email)}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "Administrator" });
    const formerEditorToken = await login(email, "A-long-test-password-2026");
    await request(app)
      .patch(`/api/admin/users/${encodeURIComponent(email)}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "Editor" });

    const denied = await request(app)
      .get("/api/admin/audit-logs")
      .set("Authorization", `Bearer ${formerEditorToken}`);
    expect(denied.status).toBe(403);

    await request(app)
      .delete(`/api/admin/users/${encodeURIComponent(email)}`)
      .set("Authorization", `Bearer ${adminToken}`);
  });

  test("records successful enterprise mutations and exposes logs to Administrators only", async () => {
    const adminToken = await login();
    const suffix = `${Date.now()}-${Math.random()}`;
    const email = `audit-editor-${suffix}@example.com`;
    const createdUser = await request(app)
      .post("/api/admin/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ email, password: "A-long-test-password-2026", name: "Audit Editor", role: "Editor" });
    expect(createdUser.status).toBe(201);
    const editorToken = await login(email, "A-long-test-password-2026");

    const createdCustomer = await request(app)
      .post("/api/admin/customers")
      .set("Authorization", `Bearer ${editorToken}`)
      .send({ full_name: `Audit customer ${suffix}` });
    expect(createdCustomer.status).toBe(201);

    const forbiddenDelete = await request(app)
      .delete(`/api/admin/customers/${createdCustomer.body.id}`)
      .set("Authorization", `Bearer ${editorToken}`);
    expect(forbiddenDelete.status).toBe(403);

    const forbiddenLogs = await request(app)
      .get("/api/admin/audit-logs")
      .set("Authorization", `Bearer ${editorToken}`);
    expect(forbiddenLogs.status).toBe(403);

    const logs = await request(app)
      .get("/api/admin/audit-logs?entity_type=customers&limit=10")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(logs.status).toBe(200);
    expect(logs.body.items).toEqual(expect.arrayContaining([
      expect.objectContaining({
        actor_email: email,
        actor_role: "Editor",
        action: "CREATE",
        entity_type: "customers",
        entity_id: createdCustomer.body.id,
      }),
    ]));
    expect(logs.body.items[0]).not.toHaveProperty("request_body");
    expect((await request(app).get("/api/admin/audit-logs")).status).toBe(401);

    await request(app)
      .delete(`/api/admin/users/${encodeURIComponent(email)}`)
      .set("Authorization", `Bearer ${adminToken}`);
  });

  test("validates audit-log filters and pagination", async () => {
    const adminToken = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${adminToken}`);
    expect((await auth(request(app).get("/api/admin/audit-logs?limit=201"))).status).toBe(400);
    expect((await auth(request(app).get("/api/admin/audit-logs?entity_type=unknown"))).status).toBe(400);
  });
});
