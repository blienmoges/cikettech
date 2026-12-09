const request = require("supertest");
const app = require("../src/app");
const { DEMO_PASSWORD } = require("../src/data/admin/users");

async function login(email = "admin@cikettech.com", password = DEMO_PASSWORD) {
  const response = await request(app).post("/api/admin/auth/login").send({ email, password });
  return response.body.token;
}

async function createFixtures(token, quantity = 7) {
  const auth = (call) => call.set("Authorization", `Bearer ${token}`);
  const customer = await auth(request(app).post("/api/admin/customers"))
    .send({ full_name: `Sale customer ${Date.now()}-${Math.random()}` });
  const inventory = await auth(request(app).post("/api/admin/inventory"))
    .send({
      item_name: "Sale test item",
      sku: `SALE-${Date.now()}-${Math.random()}`,
      item_type: "Product",
      quantity,
      minimum_quantity: 0,
    });
  return { customer: customer.body, inventory: inventory.body };
}

function saleBody(customerId, itemId, overrides = {}) {
  return {
    customer_id: customerId,
    sale_date: "2026-10-29",
    notes: "Test sale",
    items: [{ inventory_item_id: itemId, quantity: 3, unit_price: 12.34 }],
    ...overrides,
  };
}

describe("admin sales", () => {
  test("requires authentication and has no public sales endpoint", async () => {
    expect((await request(app).get("/api/admin/sales")).status).toBe(401);
    expect((await request(app).post("/api/admin/sales").send({})).status).toBe(401);
    expect((await request(app).get("/api/sales")).status).toBe(404);
  });

  test("validates customer and inventory references, dates, quantities, and prices", async () => {
    const token = await login();
    const invalid = await request(app)
      .post("/api/admin/sales")
      .set("Authorization", `Bearer ${token}`)
      .send({
        customer_id: "missing",
        sale_date: "2026-02-31",
        items: [{ inventory_item_id: "missing", quantity: -1, unit_price: -2 }],
      });
    expect(invalid.status).toBe(400);
    expect(invalid.body.details.length).toBeGreaterThan(1);
  });

  test("deducts inventory exactly once on confirmation and restores it on cancellation", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const { customer, inventory } = await createFixtures(token);
    const created = await auth(request(app).post("/api/admin/sales"))
      .send(saleBody(customer.id, inventory.id));

    expect(created.status).toBe(201);
    expect(created.body.status).toBe("Draft");
    expect(created.body.total_amount).toBe(37.02);
    expect(created.body.items[0].line_total).toBe(37.02);
    expect((await auth(request(app).get(`/api/admin/inventory/${inventory.id}`))).body.quantity).toBe(7);

    const confirmed = await auth(request(app).patch(`/api/admin/sales/${created.body.id}/status`))
      .send({ status: "Confirmed" });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.status).toBe("Confirmed");
    expect((await auth(request(app).get(`/api/admin/inventory/${inventory.id}`))).body.quantity).toBe(4);

    const duplicateConfirmation = await auth(request(app).patch(`/api/admin/sales/${created.body.id}/status`))
      .send({ status: "Confirmed" });
    expect(duplicateConfirmation.status).toBe(409);
    expect((await auth(request(app).get(`/api/admin/inventory/${inventory.id}`))).body.quantity).toBe(4);

    const cancelled = await auth(request(app).patch(`/api/admin/sales/${created.body.id}/status`))
      .send({ status: "Cancelled" });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe("Cancelled");
    expect((await auth(request(app).get(`/api/admin/inventory/${inventory.id}`))).body.quantity).toBe(7);

    const duplicateCancellation = await auth(request(app).patch(`/api/admin/sales/${created.body.id}/status`))
      .send({ status: "Cancelled" });
    expect(duplicateCancellation.status).toBe(409);
    expect((await auth(request(app).get(`/api/admin/inventory/${inventory.id}`))).body.quantity).toBe(7);
  });

  test("insufficient inventory rolls back all item deductions and status changes", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const { customer, inventory } = await createFixtures(token, 2);
    const secondItem = await auth(request(app).post("/api/admin/inventory")).send({
      item_name: "Second sale item",
      sku: `SALE-SECOND-${Date.now()}-${Math.random()}`,
      item_type: "Product",
      quantity: 10,
      minimum_quantity: 0,
    });
    const created = await auth(request(app).post("/api/admin/sales")).send(saleBody(customer.id, inventory.id, {
      items: [
        { inventory_item_id: secondItem.body.id, quantity: 2, unit_price: 1 },
        { inventory_item_id: inventory.id, quantity: 3, unit_price: 1 },
      ],
    }));
    expect(created.status).toBe(201);

    const confirmed = await auth(request(app).patch(`/api/admin/sales/${created.body.id}/status`))
      .send({ status: "Confirmed" });
    expect(confirmed.status).toBe(409);
    expect((await auth(request(app).get(`/api/admin/sales/${created.body.id}`))).body.status).toBe("Draft");
    expect((await auth(request(app).get(`/api/admin/inventory/${secondItem.body.id}`))).body.quantity).toBe(10);
    expect((await auth(request(app).get(`/api/admin/inventory/${inventory.id}`))).body.quantity).toBe(2);
  });

  test("retains sales references and only allows draft deletion", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const { customer, inventory } = await createFixtures(token);
    const created = await auth(request(app).post("/api/admin/sales"))
      .send(saleBody(customer.id, inventory.id));
    expect(created.status).toBe(201);

    expect((await auth(request(app).delete(`/api/admin/customers/${customer.id}`))).status).toBe(409);
    expect((await auth(request(app).delete(`/api/admin/inventory/${inventory.id}`))).status).toBe(409);

    const confirmed = await auth(request(app).patch(`/api/admin/sales/${created.body.id}/status`))
      .send({ status: "Confirmed" });
    expect(confirmed.status).toBe(200);
    expect((await auth(request(app).delete(`/api/admin/sales/${created.body.id}`))).status).toBe(409);
  });

  test("concurrent confirmations cannot sell the same last units twice", async () => {
    const token = await login();
    const auth = (call) => call.set("Authorization", `Bearer ${token}`);
    const { customer, inventory } = await createFixtures(token, 3);
    const drafts = await Promise.all([1, 2, 3].map(() => auth(request(app).post("/api/admin/sales"))
      .send(saleBody(customer.id, inventory.id))));
    drafts.forEach((draft) => expect(draft.status).toBe(201));

    // Three requests race for the same 3 units; each wants all 3.
    const results = await Promise.all(drafts.map((draft) => auth(request(app).patch(`/api/admin/sales/${draft.body.id}/status`))
      .send({ status: "Confirmed" })));
    const statuses = results.map((result) => result.status).sort();
    expect(statuses).toEqual([200, 409, 409]);
    expect((await auth(request(app).get(`/api/admin/inventory/${inventory.id}`))).body.quantity).toBe(0);
  });
});
