const request = require("supertest");
const app = require("../src/app");
const { DEMO_PASSWORD } = require("../src/data/admin/users");

let counter = 0;
const unique = (prefix) => `${prefix}-${Date.now()}-${++counter}`;

async function login(email = "admin@cikettech.com", password = DEMO_PASSWORD) {
  const response = await request(app).post("/api/admin/auth/login").send({ email, password });
  if (!response.body.token) throw new Error(`Login failed for ${email}: ${JSON.stringify(response.body)}`);
  return response.body.token;
}

function client(token) {
  const withAuth = (call) => call.set("Authorization", `Bearer ${token}`);
  return {
    get: (path) => withAuth(request(app).get(path)),
    post: (path, body = {}) => withAuth(request(app).post(path)).send(body),
    put: (path, body = {}) => withAuth(request(app).put(path)).send(body),
    patch: (path, body = {}) => withAuth(request(app).patch(path)).send(body),
    delete: (path) => withAuth(request(app).delete(path)),
  };
}

async function adminClient() {
  return client(await login());
}

/** Creates a user with the given role and returns an API client signed in as them. */
async function roleClient(role) {
  const admin = await adminClient();
  const email = `${unique(role.toLowerCase())}@example.com`;
  const password = "Password!234";
  const created = await admin.post("/api/admin/users", { email, password, name: role, role });
  if (created.status !== 201) throw new Error(`Could not create ${role}: ${JSON.stringify(created.body)}`);
  return { api: client(await login(email, password)), email };
}

async function createItem(api, overrides = {}) {
  const response = await api.post("/api/admin/inventory", {
    item_name: unique("Item"),
    sku: unique("SKU"),
    item_type: "Product",
    quantity: 0,
    minimum_quantity: 0,
    ...overrides,
  });
  if (response.status !== 201) throw new Error(JSON.stringify(response.body));
  return response.body;
}

async function createSupplier(api) {
  const response = await api.post("/api/admin/suppliers", { supplier_name: unique("Supplier") });
  return response.body;
}

async function createCustomer(api) {
  const response = await api.post("/api/admin/customers", { full_name: unique("Customer"), customer_type: "Business" });
  return response.body;
}

async function createEmployee(api, overrides = {}) {
  const response = await api.post("/api/admin/employees", {
    employee_number: unique("EMP"),
    full_name: unique("Employee"),
    status: "Active",
    ...overrides,
  });
  if (response.status !== 201) throw new Error(JSON.stringify(response.body));
  return response.body;
}

async function confirmedSale(api, { customer, item, quantity = 1, unitPrice = 100 }) {
  const sale = await api.post("/api/admin/sales", {
    customer_id: customer.id,
    sale_date: "2026-10-15",
    items: [{ inventory_item_id: item.id, quantity, unit_price: unitPrice }],
  });
  const confirmed = await api.patch(`/api/admin/sales/${sale.body.id}/status`, { status: "Confirmed" });
  if (confirmed.status !== 200) throw new Error(JSON.stringify(confirmed.body));
  return confirmed.body;
}

module.exports = {
  app,
  unique,
  login,
  client,
  adminClient,
  roleClient,
  createItem,
  createSupplier,
  createCustomer,
  createEmployee,
  confirmedSale,
};
