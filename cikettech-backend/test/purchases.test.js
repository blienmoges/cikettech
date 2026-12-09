const request = require("supertest");
const app = require("../src/app");
const { DEMO_PASSWORD } = require("../src/data/admin/users");

async function login(email = "admin@cikettech.com", password = DEMO_PASSWORD) {
  const response = await request(app).post("/api/admin/auth/login").send({ email, password });
  return response.body.token;
}

async function createFixtures(token, quantity = 7) {
  const supplier = await request(app)
    .post("/api/admin/suppliers")
    .set("Authorization", `Bearer ${token}`)
    .send({ supplier_name: `Purchase supplier ${Date.now()}-${Math.random()}` });
  const inventory = await request(app)
    .post("/api/admin/inventory")
    .set("Authorization", `Bearer ${token}`)
    .send({
      item_name: "Purchase test item",
      sku: `PURCHASE-${Date.now()}-${Math.random()}`,
      item_type: "Component",
      quantity,
      minimum_quantity: 0,
    });
  return { supplier: supplier.body, inventory: inventory.body };
}

function purchaseBody(supplierId, itemId, overrides = {}) {
  return {
    supplier_id: supplierId,
    purchase_date: "2026-10-29",
    status: "Draft",
    notes: "Test purchase",
    items: [{ inventory_item_id: itemId, quantity: 3, unit_cost: 12.34 }],
    ...overrides,
  };
}

async function approve(auth, id) {
  expect((await auth(request(app).patch(`/api/admin/purchases/${id}/approval`)).send({ action: "submit" })).status).toBe(200);
  expect((await auth(request(app).patch(`/api/admin/purchases/${id}/approval`)).send({ action: "approve" })).status).toBe(200);
}

describe("admin purchases", () => {
  test("requires authentication and has no public purchase endpoint", async () => {
    expect((await request(app).get("/api/admin/purchases")).status).toBe(401);
    expect((await request(app).post("/api/admin/purchases").send({})).status).toBe(401);
    expect((await request(app).get("/api/purchases")).status).toBe(404);
  });

  test("validates purchase references, dates, quantities, and costs", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const invalid = await auth(request(app).post("/api/admin/purchases")).send({
      supplier_id: "missing",
      purchase_date: "2026-02-31",
      items: [{ inventory_item_id: "missing", quantity: -1, unit_cost: -2 }],
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body.details.length).toBeGreaterThan(1);
  });

  test("calculates totals and adds inventory exactly once when received", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const { supplier, inventory } = await createFixtures(token);
    const created = await auth(request(app).post("/api/admin/purchases"))
      .send(purchaseBody(supplier.id, inventory.id));

    expect(created.status).toBe(201);
    expect(created.body.total_amount).toBe(37.02);
    expect(created.body.items[0].line_total).toBe(37.02);
    expect((await auth(request(app).get(`/api/admin/inventory/${inventory.id}`))).body.quantity).toBe(7);

    const unapproved = await auth(request(app).patch(`/api/admin/purchases/${created.body.id}`))
      .send({ status: "Ordered" });
    expect(unapproved.status).toBe(409);
    await approve(auth, created.body.id);

    const ordered = await auth(request(app).patch(`/api/admin/purchases/${created.body.id}`))
      .send({ status: "Ordered" });
    expect(ordered.status).toBe(200);
    expect((await auth(request(app).get(`/api/admin/inventory/${inventory.id}`))).body.quantity).toBe(7);

    const received = await auth(request(app).patch(`/api/admin/purchases/${created.body.id}`))
      .send({ status: "Received" });
    expect(received.status).toBe(200);
    expect(received.body.status).toBe("Received");
    expect((await auth(request(app).get(`/api/admin/inventory/${inventory.id}`))).body.quantity).toBe(10);

    const duplicateReceipt = await auth(request(app).patch(`/api/admin/purchases/${created.body.id}`))
      .send({ status: "Received" });
    expect(duplicateReceipt.status).toBe(409);
    expect((await auth(request(app).get(`/api/admin/inventory/${inventory.id}`))).body.quantity).toBe(10);

    const immutable = await auth(request(app).put(`/api/admin/purchases/${created.body.id}`))
      .send(purchaseBody(supplier.id, inventory.id));
    expect(immutable.status).toBe(409);
  });

  test("a failed receipt rolls back the status and inventory update", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const { supplier, inventory } = await createFixtures(token, Number.MAX_SAFE_INTEGER);
    const created = await auth(request(app).post("/api/admin/purchases"))
      .send(purchaseBody(supplier.id, inventory.id, {
        items: [{ inventory_item_id: inventory.id, quantity: 1, unit_cost: 0 }],
      }));
    expect(created.status).toBe(201);
    await approve(auth, created.body.id);
    expect((await auth(request(app).patch(`/api/admin/purchases/${created.body.id}`)).send({ status: "Ordered" })).status).toBe(200);

    const received = await auth(request(app).patch(`/api/admin/purchases/${created.body.id}`))
      .send({ status: "Received" });
    expect(received.status).toBe(400);

    const purchase = await auth(request(app).get(`/api/admin/purchases/${created.body.id}`));
    const item = await auth(request(app).get(`/api/admin/inventory/${inventory.id}`));
    expect(purchase.body.status).toBe("Ordered");
    expect(item.body.quantity).toBe(Number.MAX_SAFE_INTEGER);
  });

  test("received purchases preserve referenced suppliers and inventory records", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const { supplier, inventory } = await createFixtures(token);
    const created = await auth(request(app).post("/api/admin/purchases"))
      .send(purchaseBody(supplier.id, inventory.id));
    expect(created.status).toBe(201);
    await approve(auth, created.body.id);
    expect((await auth(request(app).patch(`/api/admin/purchases/${created.body.id}`)).send({ status: "Received" })).status).toBe(200);

    expect((await auth(request(app).delete(`/api/admin/suppliers/${supplier.id}`))).status).toBe(409);
    expect((await auth(request(app).delete(`/api/admin/inventory/${inventory.id}`))).status).toBe(409);
    expect((await auth(request(app).delete(`/api/admin/purchases/${created.body.id}`))).status).toBe(409);
  });
});
