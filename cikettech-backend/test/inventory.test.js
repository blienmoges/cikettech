const request = require("supertest");
const app = require("../src/app");
const { DEMO_PASSWORD } = require("../src/data/admin/users");

async function login(email = "admin@cikettech.com", password = DEMO_PASSWORD) {
  const response = await request(app).post("/api/admin/auth/login").send({ email, password });
  return response.body.token;
}

describe("admin inventory", () => {
  test("requires authentication and has no public inventory endpoint", async () => {
    expect((await request(app).get("/api/admin/inventory")).status).toBe(401);
    expect((await request(app).post("/api/admin/inventory").send({ item_name: "Private" })).status).toBe(401);
    expect((await request(app).get("/api/inventory")).status).toBe(404);
  });

  test("validates quantities and derives stock status across CRUD operations", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);

    const negative = await auth(request(app).post("/api/admin/inventory")).send({
      item_name: "Negative stock",
      sku: "NEGATIVE-1",
      quantity: -1,
      minimum_quantity: 0,
    });
    expect(negative.status).toBe(400);

    const created = await auth(request(app).post("/api/admin/inventory")).send({
      item_name: "Network Controller",
      sku: `CTRL-${Date.now()}`,
      item_type: "Component",
      quantity: 5,
      minimum_quantity: 5,
      storage_location: "Shelf A",
    });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe("Low Stock");
    expect(created.body.created_at).toBeTruthy();

    const id = created.body.id;
    const updated = await auth(request(app).patch(`/api/admin/inventory/${id}`)).send({
      quantity: 8,
      minimum_quantity: 5,
    });
    expect(updated.status).toBe(200);
    expect(updated.body.status).toBe("In Stock");

    const outOfStock = await auth(request(app).patch(`/api/admin/inventory/${id}`)).send({ quantity: 0 });
    expect(outOfStock.status).toBe(200);
    expect(outOfStock.body.status).toBe("Out of Stock");

    const fetched = await auth(request(app).get(`/api/admin/inventory/${id}`));
    expect(fetched.status).toBe(200);
    expect(fetched.body.quantity).toBe(0);

    const deleted = await auth(request(app).delete(`/api/admin/inventory/${id}`));
    expect(deleted.status).toBe(200);
    expect((await auth(request(app).get(`/api/admin/inventory/${id}`))).status).toBe(404);
  });

  test("rejects duplicate SKUs", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const sku = `UNIQUE-${Date.now()}`;
    const payload = { item_name: "Unique item", sku, item_type: "Product", quantity: 1, minimum_quantity: 0 };

    expect((await auth(request(app).post("/api/admin/inventory")).send(payload)).status).toBe(201);
    expect((await auth(request(app).post("/api/admin/inventory")).send(payload)).status).toBe(409);
  });

  test("Editors cannot delete inventory items", async () => {
    const adminToken = await login();
    await request(app)
      .post("/api/admin/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ email: "inventory-editor@example.com", password: "EditorPass123", role: "Editor" });

    const editorToken = await login("inventory-editor@example.com", "EditorPass123");
    const created = await request(app)
      .post("/api/admin/inventory")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ item_name: "Retained item", sku: `KEEP-${Date.now()}`, item_type: "Product" });
    const deleted = await request(app)
      .delete(`/api/admin/inventory/${created.body.id}`)
      .set("Authorization", `Bearer ${editorToken}`);
    expect(deleted.status).toBe(403);
  });
});
