const {
  adminClient,
  roleClient,
  createItem,
  createSupplier,
  createCustomer,
  unique,
} = require("./enterpriseHelpers");

describe("role-based access", () => {
  test("/me returns the permission map for the role", async () => {
    const { api } = await roleClient("Warehouse");
    const me = await api.get("/api/admin/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.role).toBe("Warehouse");
    expect(me.body.permissions.modules.inventory).toBe("write");
    expect(me.body.permissions.modules.payroll).toBeUndefined();
    expect(me.body.permissions.canDelete).toBe(false);
  });

  test("each role only reaches its own modules", async () => {
    const { api: sales } = await roleClient("Sales");
    expect((await sales.get("/api/admin/customers")).status).toBe(200);
    expect((await sales.get("/api/admin/invoices")).status).toBe(200);
    expect((await sales.post("/api/admin/invoices", {})).status).toBe(403);
    expect((await sales.get("/api/admin/payroll")).status).toBe(403);
    expect((await sales.get("/api/admin/products")).status).toBe(403);
    expect((await sales.post("/api/admin/inventory", { item_name: "x", sku: unique("x") })).status).toBe(403);

    const { api: hr } = await roleClient("HR");
    expect((await hr.get("/api/admin/attendance")).status).toBe(200);
    expect((await hr.get("/api/admin/sales")).status).toBe(403);
    expect((await hr.get("/api/admin/enterprise/profit-loss")).status).toBe(403);

    const { api: accountant } = await roleClient("Accountant");
    expect((await accountant.get("/api/admin/enterprise/profit-loss")).status).toBe(200);
    expect((await accountant.post("/api/admin/customers", { full_name: "No" })).status).toBe(403);
  });

  test("salaries are hidden from roles without pay access", async () => {
    const admin = await adminClient();
    const employee = await admin.post("/api/admin/employees", {
      employee_number: unique("SAL"),
      full_name: "Salaried person",
      status: "Active",
      base_salary: 12000,
    });
    expect(employee.body.base_salary).toBe(12000);
    const { api: editor } = await roleClient("Editor");
    const seen = await editor.get(`/api/admin/employees/${employee.body.id}`);
    expect(seen.status).toBe(200);
    expect(seen.body.base_salary).toBeUndefined();
    // An Editor saving the record must not wipe the salary.
    await editor.put(`/api/admin/employees/${employee.body.id}`, { job_title: "Engineer" });
    expect((await admin.get(`/api/admin/employees/${employee.body.id}`)).body.base_salary).toBe(12000);
  });

  test("users can be given the new roles", async () => {
    const admin = await adminClient();
    const bad = await admin.post("/api/admin/users", { email: `${unique("x")}@example.com`, password: "Password!234", role: "Janitor" });
    expect(bad.status).toBe(400);
    const roles = await admin.get("/api/admin/enterprise/roles");
    expect(roles.body.map((entry) => entry.role)).toEqual(
      expect.arrayContaining(["Administrator", "Editor", "Sales", "Warehouse", "HR", "Accountant"])
    );
  });
});

describe("warehouses and stock ledger", () => {
  test("opening stock goes to the default warehouse and transfers keep totals in sync", async () => {
    const admin = await adminClient();
    const warehouses = (await admin.get("/api/admin/warehouses")).body;
    const main = warehouses.find((warehouse) => warehouse.is_default);
    expect(main).toBeTruthy();

    const branch = await admin.post("/api/admin/warehouses", { name: unique("Branch"), code: unique("BR").slice(0, 18) });
    expect(branch.status).toBe(201);

    const item = await createItem(admin, { quantity: 10 });
    let details = (await admin.get(`/api/admin/inventory/${item.id}`)).body;
    expect(details.stock_by_warehouse.find((row) => row.warehouse_id === main.id).quantity).toBe(10);

    const tooMany = await admin.post("/api/admin/warehouses/transfers", {
      inventory_item_id: item.id, from_warehouse_id: main.id, to_warehouse_id: branch.body.id, quantity: 11,
    });
    expect(tooMany.status).toBe(409);

    const transfer = await admin.post("/api/admin/warehouses/transfers", {
      inventory_item_id: item.id, from_warehouse_id: main.id, to_warehouse_id: branch.body.id, quantity: 4, note: "Stock branch",
    });
    expect(transfer.status).toBe(201);

    details = (await admin.get(`/api/admin/inventory/${item.id}`)).body;
    expect(details.quantity).toBe(10);
    expect(details.stock_by_warehouse.find((row) => row.warehouse_id === main.id).quantity).toBe(6);
    expect(details.stock_by_warehouse.find((row) => row.warehouse_id === branch.body.id).quantity).toBe(4);
    expect(details.recent_movements.map((movement) => movement.movement_type)).toEqual(
      expect.arrayContaining(["Opening Balance", "Transfer In", "Transfer Out"])
    );

    // A warehouse holding stock cannot be deactivated or deleted.
    expect((await admin.patch(`/api/admin/warehouses/${branch.body.id}`, { is_active: false })).status).toBe(409);
    expect((await admin.delete(`/api/admin/warehouses/${branch.body.id}`)).status).toBe(409);
  });

  test("adjustments need a reason and cannot make stock negative", async () => {
    const admin = await adminClient();
    const main = (await admin.get("/api/admin/warehouses")).body.find((warehouse) => warehouse.is_default);
    const item = await createItem(admin, { quantity: 2 });
    expect((await admin.post(`/api/admin/inventory/${item.id}/adjustments`, { warehouse_id: main.id, quantity_change: -1 })).status).toBe(400);
    expect((await admin.post(`/api/admin/inventory/${item.id}/adjustments`, { warehouse_id: main.id, quantity_change: -3, note: "Damaged" })).status).toBe(409);
    const ok = await admin.post(`/api/admin/inventory/${item.id}/adjustments`, { warehouse_id: main.id, quantity_change: -2, note: "Damaged" });
    expect(ok.status).toBe(200);
    expect(ok.body.quantity).toBe(0);
  });

  test("sales deduct from their own warehouse", async () => {
    const admin = await adminClient();
    const main = (await admin.get("/api/admin/warehouses")).body.find((warehouse) => warehouse.is_default);
    const branch = (await admin.post("/api/admin/warehouses", { name: unique("Shop"), code: unique("SH").slice(0, 18) })).body;
    const item = await createItem(admin, { quantity: 5 });
    const customer = await createCustomer(admin);
    const sale = await admin.post("/api/admin/sales", {
      customer_id: customer.id,
      warehouse_id: branch.id,
      sale_date: "2026-10-20",
      items: [{ inventory_item_id: item.id, quantity: 2, unit_price: 10 }],
    });
    expect(sale.status).toBe(201);
    // Branch has no stock yet.
    expect((await admin.patch(`/api/admin/sales/${sale.body.id}/status`, { status: "Confirmed" })).status).toBe(409);
    await admin.post("/api/admin/warehouses/transfers", {
      inventory_item_id: item.id, from_warehouse_id: main.id, to_warehouse_id: branch.id, quantity: 3,
    });
    expect((await admin.patch(`/api/admin/sales/${sale.body.id}/status`, { status: "Confirmed" })).status).toBe(200);
    const details = (await admin.get(`/api/admin/inventory/${item.id}`)).body;
    expect(details.quantity).toBe(3);
    expect(details.stock_by_warehouse.find((row) => row.warehouse_id === branch.id).quantity).toBe(1);
  });
});

describe("low-stock alerts and reordering", () => {
  test("alerts suggest quantities and reorder creates draft purchases per supplier", async () => {
    const admin = await adminClient();
    const supplier = await createSupplier(admin);
    const item = await createItem(admin, {
      quantity: 2, minimum_quantity: 5, reorder_quantity: 20, unit_cost: 3.5, preferred_supplier_id: supplier.id,
    });
    const orphan = await createItem(admin, { quantity: 0, minimum_quantity: 1 });

    const alerts = (await admin.get("/api/admin/inventory/alerts")).body;
    const alert = alerts.find((entry) => entry.id === item.id);
    expect(alert.status).toBe("Low Stock");
    expect(alert.suggested_order_quantity).toBe(20);

    const reorder = await admin.post("/api/admin/inventory/reorder", {
      items: [
        { inventory_item_id: item.id, quantity: 20 },
        { inventory_item_id: orphan.id, quantity: 4 },
      ],
    });
    expect(reorder.status).toBe(201);
    expect(reorder.body.purchases).toHaveLength(1);
    expect(reorder.body.purchases[0].supplier_id).toBe(supplier.id);
    expect(reorder.body.purchases[0].total_amount).toBe(70);
    expect(reorder.body.skipped.map((entry) => entry.inventory_item_id)).toEqual([orphan.id]);

    // Quantity already on order reduces the next suggestion.
    const after = (await admin.get("/api/admin/inventory/alerts")).body.find((entry) => entry.id === item.id);
    expect(after.on_order_quantity).toBe(20);
    expect(after.suggested_order_quantity).toBe(0);
  });
});

describe("purchase approval workflow", () => {
  test("accountants approve, requesters cannot self-approve, edits reset approval", async () => {
    const admin = await adminClient();
    const { api: warehouse } = await roleClient("Warehouse");
    const { api: accountant } = await roleClient("Accountant");
    const supplier = await createSupplier(admin);
    const item = await createItem(admin);

    const purchase = await warehouse.post("/api/admin/purchases", {
      supplier_id: supplier.id,
      purchase_date: "2026-10-01",
      items: [{ inventory_item_id: item.id, quantity: 2, unit_cost: 50 }],
    });
    expect(purchase.status).toBe(201);
    expect(purchase.body.approval_status).toBe("Not Submitted");
    expect((await warehouse.patch(`/api/admin/purchases/${purchase.body.id}`, { status: "Ordered" })).status).toBe(409);

    expect((await warehouse.patch(`/api/admin/purchases/${purchase.body.id}/approval`, { action: "submit" })).status).toBe(200);
    expect((await warehouse.patch(`/api/admin/purchases/${purchase.body.id}/approval`, { action: "approve" })).status).toBe(403);
    expect((await accountant.patch(`/api/admin/purchases/${purchase.body.id}/approval`, { action: "reject" })).status).toBe(400);
    const approved = await accountant.patch(`/api/admin/purchases/${purchase.body.id}/approval`, { action: "approve", note: "OK" });
    expect(approved.status).toBe(200);
    expect(approved.body.approval_status).toBe("Approved");

    // Changing quantities invalidates the approval.
    const edited = await warehouse.put(`/api/admin/purchases/${purchase.body.id}`, {
      items: [{ inventory_item_id: item.id, quantity: 3, unit_cost: 50 }],
    });
    expect(edited.status).toBe(200);
    expect(edited.body.approval_status).toBe("Not Submitted");

    // Accountant who submits cannot approve their own request.
    expect((await accountant.patch(`/api/admin/purchases/${purchase.body.id}/approval`, { action: "submit" })).status).toBe(403);
  });

  test("purchases below the configured threshold skip approval", async () => {
    const admin = await adminClient();
    expect((await admin.put("/api/admin/enterprise/settings", { purchase_approval_threshold: 1000 })).status).toBe(200);
    try {
      const supplier = await createSupplier(admin);
      const item = await createItem(admin);
      const purchase = await admin.post("/api/admin/purchases", {
        supplier_id: supplier.id,
        purchase_date: "2026-10-01",
        status: "Received",
        items: [{ inventory_item_id: item.id, quantity: 2, unit_cost: 10 }],
      });
      expect(purchase.status).toBe(201);
      expect(purchase.body.approval_required).toBe(false);
      expect((await admin.get(`/api/admin/inventory/${item.id}`)).body.quantity).toBe(2);
    } finally {
      await admin.put("/api/admin/enterprise/settings", { purchase_approval_threshold: 0 });
    }
  });
});
