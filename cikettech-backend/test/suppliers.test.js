const request = require("supertest");
const app = require("../src/app");
const { DEMO_PASSWORD } = require("../src/data/admin/users");

async function login(email = "admin@cikettech.com", password = DEMO_PASSWORD) {
  const response = await request(app).post("/api/admin/auth/login").send({ email, password });
  return response.body.token;
}

describe("admin suppliers", () => {
  test("requires authentication and has no public supplier endpoint", async () => {
    expect((await request(app).get("/api/admin/suppliers")).status).toBe(401);
    expect((await request(app).post("/api/admin/suppliers").send({ supplier_name: "Private" })).status).toBe(401);
    expect((await request(app).get("/api/suppliers")).status).toBe(404);
  });

  test("validates and persists suppliers through create, read, and update", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);

    const invalid = await auth(request(app).post("/api/admin/suppliers")).send({
      supplier_name: "Supplier",
      email: "not-an-email",
    });
    expect(invalid.status).toBe(400);

    const created = await auth(request(app).post("/api/admin/suppliers")).send({
      supplier_name: "Example Components",
      contact_person: "Alex Example",
      email: "alex@example.com",
      phone: "+251900000000",
      address: "Addis Ababa",
      products_supplied: ["Controllers", "Sensors"],
    });
    expect(created.status).toBe(201);
    expect(created.body.products_supplied).toEqual(["Controllers", "Sensors"]);
    expect(created.body.created_at).toBeTruthy();

    const fetched = await auth(request(app).get(`/api/admin/suppliers/${created.body.id}`));
    expect(fetched.status).toBe(200);
    expect(fetched.body.supplier_name).toBe("Example Components");

    const updated = await auth(request(app).patch(`/api/admin/suppliers/${created.body.id}`)).send({
      products_supplied: ["Controllers", "Controllers", "Cables"],
    });
    expect(updated.status).toBe(200);
    expect(updated.body.products_supplied).toEqual(["Controllers", "Cables"]);
    expect(updated.body.supplier_name).toBe("Example Components");
    expect(Date.parse(updated.body.updated_at)).toBeGreaterThanOrEqual(Date.parse(created.body.updated_at));
  });

  test("Administrators can delete suppliers and Editors cannot", async () => {
    const adminToken = await login();
    await request(app)
      .post("/api/admin/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ email: "supplier-editor@example.com", password: "EditorPass123", role: "Editor" });

    const editorToken = await login("supplier-editor@example.com", "EditorPass123");
    const created = await request(app)
      .post("/api/admin/suppliers")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ supplier_name: "Retained Supplier" });
    const denied = await request(app)
      .delete(`/api/admin/suppliers/${created.body.id}`)
      .set("Authorization", `Bearer ${editorToken}`);
    expect(denied.status).toBe(403);

    const deleted = await request(app)
      .delete(`/api/admin/suppliers/${created.body.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(deleted.status).toBe(200);
  });
});
