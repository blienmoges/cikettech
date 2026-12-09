const request = require("supertest");
const app = require("../src/app");
const { DEMO_PASSWORD } = require("../src/data/admin/users");

async function login(email = "admin@cikettech.com", password = DEMO_PASSWORD) {
  const response = await request(app).post("/api/admin/auth/login").send({ email, password });
  return response.body.token;
}

describe("admin customers", () => {
  test("requires authentication and has no public customer endpoint", async () => {
    expect((await request(app).get("/api/admin/customers")).status).toBe(401);
    expect((await request(app).post("/api/admin/customers").send({ full_name: "Private" })).status).toBe(401);
    expect((await request(app).get("/api/customers")).status).toBe(404);
  });

  test("validates and persists customer records through create, read, update, and delete", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);

    const invalid = await auth(request(app).post("/api/admin/customers")).send({ full_name: " " });
    expect(invalid.status).toBe(400);

    const created = await auth(request(app).post("/api/admin/customers")).send({
      full_name: "Example Customer",
      organization: "Example Organization",
      email: "customer@example.com",
      customer_type: "Business",
    });
    expect(created.status).toBe(201);
    expect(created.body.created_at).toBeTruthy();
    expect(created.body.updated_at).toBe(created.body.created_at);

    const id = created.body.id;
    const fetched = await auth(request(app).get(`/api/admin/customers/${id}`));
    expect(fetched.status).toBe(200);
    expect(fetched.body.full_name).toBe("Example Customer");

    const updated = await auth(request(app).patch(`/api/admin/customers/${id}`)).send({
      full_name: "Updated Customer",
    });
    expect(updated.status).toBe(200);
    expect(updated.body.email).toBe("customer@example.com");
    expect(updated.body.updated_at).toBeTruthy();

    const deleted = await auth(request(app).delete(`/api/admin/customers/${id}`));
    expect(deleted.status).toBe(200);
    expect((await auth(request(app).get(`/api/admin/customers/${id}`))).status).toBe(404);
  });

  test("Editors cannot delete customers", async () => {
    const adminToken = await login();
    await request(app)
      .post("/api/admin/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ email: "customer-editor@example.com", password: "EditorPass123", role: "Editor" });

    const editorToken = await login("customer-editor@example.com", "EditorPass123");
    const created = await request(app)
      .post("/api/admin/customers")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ full_name: "Keep This Customer" });
    const deleted = await request(app)
      .delete(`/api/admin/customers/${created.body.id}`)
      .set("Authorization", `Bearer ${editorToken}`);
    expect(deleted.status).toBe(403);
  });
});
