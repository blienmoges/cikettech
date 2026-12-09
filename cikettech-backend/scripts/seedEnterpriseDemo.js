/**
 * Fills the enterprise modules with realistic sample data so the admin portal
 * can be explored: warehouses, stock, purchases (incl. one awaiting approval),
 * six months of sales, invoices and payments, expenses, employees, attendance,
 * leave, payroll, projects, and one demo login per role.
 *
 *   npm run seed:demo
 *
 * Uses the same data layer as the API, so every business rule (stock ledger,
 * approvals, invoice totals, payroll tax) applies. Runs once per database;
 * a marker in enterprise_settings prevents duplicates.
 */
require("dotenv").config();
const app = require("../src/app"); // queues migrations and the base seed

const { db } = require("../src/db");
const { createUser, findUser } = require("../src/data/admin/users");
const { getDefaultWarehouse } = require("../src/data/admin/stock");
const { createWarehouse, transferStock } = require("../src/data/admin/warehouses");
const { createSupplier } = require("../src/data/admin/suppliers");
const { createCustomer } = require("../src/data/admin/customers");
const { createInventoryItem } = require("../src/data/admin/inventory");
const { createPurchase, submitPurchaseForApproval, decidePurchaseApproval, updatePurchase } = require("../src/data/admin/purchases");
const { createSale, changeSaleStatus } = require("../src/data/admin/sales");
const { createInvoiceFromSale, changeInvoiceStatus, recordPayment } = require("../src/data/admin/invoices");
const { createExpense } = require("../src/data/admin/expenses");
const { createEmployee } = require("../src/data/admin/employees");
const { saveRegister } = require("../src/data/admin/attendance");
const { createLeave, decideLeave } = require("../src/data/admin/leave");
const { createRun, updateLine, changeRunStatus } = require("../src/data/admin/payroll");
const { createBusinessProject } = require("../src/data/admin/businessProjects");
const { getSettings, updateSettings } = require("../src/data/admin/enterpriseSettings");
const { today: todayIso, addDays } = require("../src/utils/validation");

const ADMIN = "admin@cikettech.com";
const DEMO_PASSWORD = "Demo!2026pass";

async function main() {
await app.locals.ready;
if ((await getSettings()).demo_seeded) {
  console.log("Demo data is already loaded in this database. Nothing to do.");
  return;
}

const today = todayIso();
const monthsAgo = (n, day = 10) => {
  const date = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - n);
  return `${date.toISOString().slice(0, 8)}${String(day).padStart(2, "0")}`;
};
const lastWeekdays = (count) => {
  const days = [];
  let cursor = today;
  while (days.length < count) {
    const day = new Date(`${cursor}T00:00:00Z`).getUTCDay();
    if (day !== 0 && day !== 6) days.push(cursor);
    cursor = addDays(cursor, -1);
  }
  return days.reverse();
};
const pick = (list, index) => list[index % list.length];
// Runs an async step per element, one after another (keeps creation order).
const mapSeries = async (list, fn) => {
  const results = [];
  for (const [index, value] of list.entries()) results.push(await fn(value, index));
  return results;
};
const nextWeekday = (date) => {
  let cursor = date;
  while ([0, 6].includes(new Date(`${cursor}T00:00:00Z`).getUTCDay())) cursor = addDays(cursor, 1);
  return cursor;
};

await db.transaction(async () => {
  // ---------- company settings
  await updateSettings({
    company_name: "CIKETTECH",
    company_address: "Bole Road, Addis Ababa, Ethiopia",
    company_tax_id: "0012345678",
    currency: "ETB",
    purchase_approval_threshold: 20000,
  });

  // ---------- demo users (one per role)
  const roles = [
    ["sales@cikettech.demo", "Selam Getachew", "Sales"],
    ["warehouse@cikettech.demo", "Dawit Alemu", "Warehouse"],
    ["hr@cikettech.demo", "Meron Tadesse", "HR"],
    ["accountant@cikettech.demo", "Yonas Bekele", "Accountant"],
    ["editor@cikettech.demo", "Liya Haile", "Editor"],
  ];
  for (const [email, name, role] of roles) {
    if (!await findUser(email)) await createUser({ email, password: DEMO_PASSWORD, name, role });
  }

  // ---------- warehouses
  const main = await getDefaultWarehouse();
  const bole = await createWarehouse({ name: "Bole Showroom", code: "BOLE", location: "Bole, Addis Ababa" });
  const adama = await createWarehouse({ name: "Adama Branch", code: "ADAMA", location: "Adama, Oromia" });

  // ---------- suppliers
  const suppliers = [
    await createSupplier({ supplier_name: "Merkato Electronics PLC", contact_person: "Abel Girma", email: "sales@merkato-electronics.example", phone: "+251 911 234 567", address: "Merkato, Addis Ababa", products_supplied: ["Fingerprint modules", "LCD displays", "Cables"] }),
    await createSupplier({ supplier_name: "Shenzhen Components Ltd", contact_person: "Li Wei", email: "export@szcomponents.example", phone: "+86 755 0000 0000", address: "Shenzhen, China", products_supplied: ["Microcontrollers", "RFID readers", "Power supplies"] }),
    await createSupplier({ supplier_name: "Addis Metal Works", contact_person: "Kebede Worku", email: "info@addismetal.example", phone: "+251 912 345 678", address: "Akaki, Addis Ababa", products_supplied: ["Gate arms", "Enclosures"] }),
  ];

  // ---------- customers
  const customers = await mapSeries([
    ["Abebe Kebede", "Unity Primary School", "Business"],
    ["Tigist Mengistu", "Addis Ababa City Administration", "Government"],
    ["Samuel Tesfaye", "Bole Medhanialem Church", "Nonprofit"],
    ["Hirut Alemayehu", "Sunshine Real Estate", "Business"],
    ["Mekdes Asfaw", "", "Individual"],
    ["Ermias Fikru", "Ethio Logistics Hub", "Business"],
  ], ([full_name, organization, customer_type], index) => createCustomer({
    full_name,
    organization,
    customer_type,
    email: `customer${index + 1}@example.com`,
    phone: `+251 91${index} 00${index} 1${index}${index}`,
    address: "Addis Ababa",
  }));

  // ---------- inventory (opening stock goes to Main Warehouse)
  const itemSpecs = [
    ["School Bell Controller", "SBC-200", "Product", 40, 8, 20, 2400, 2],
    ["Biometric Attendance Device", "BAD-310", "Product", 25, 6, 15, 5200, 1],
    ["Parking Gate Controller", "PGC-120", "Product", 12, 4, 10, 9800, 2],
    ["Day Counter Display", "DCD-050", "Product", 18, 5, 10, 1800, 0],
    ["Fingerprint Module", "CMP-FP1", "Component", 3, 10, 50, 450, 0],
    ["16x2 LCD Display", "CMP-LCD", "Component", 60, 20, 100, 120, 0],
    ["12V Power Supply", "CMP-PSU", "Component", 0, 15, 60, 300, 1],
    ["RFID Reader Module", "CMP-RFID", "Component", 35, 10, 40, 380, 1],
  ];
  const items = await mapSeries(itemSpecs, ([item_name, sku, item_type, quantity, minimum_quantity, reorder_quantity, cost, supplierIndex]) =>
    createInventoryItem({
      item_name,
      sku,
      item_type,
      quantity,
      minimum_quantity,
      reorder_quantity,
      unit_cost_minor: cost * 100,
      preferred_supplier_id: suppliers[supplierIndex].id,
      storage_location: item_type === "Product" ? "Shelf A" : "Bin C",
    }, { actorEmail: ADMIN, warehouseId: main.id }));
  const [bell, biometric, gate, counter] = items;

  // Stock the branches.
  await transferStock({ inventoryItemId: bell.id, fromWarehouseId: main.id, toWarehouseId: bole.id, quantity: 12, note: "Showroom stock" }, { actorEmail: "warehouse@cikettech.demo" });
  await transferStock({ inventoryItemId: biometric.id, fromWarehouseId: main.id, toWarehouseId: bole.id, quantity: 8, note: "Showroom stock" }, { actorEmail: "warehouse@cikettech.demo" });
  await transferStock({ inventoryItemId: counter.id, fromWarehouseId: main.id, toWarehouseId: adama.id, quantity: 6, note: "Adama opening" }, { actorEmail: "warehouse@cikettech.demo" });

  // ---------- purchases: received, ordered, awaiting approval, draft
  const approve = async (purchase) => {
    await submitPurchaseForApproval(purchase.id, { actorEmail: "warehouse@cikettech.demo" });
    await decidePurchaseApproval(purchase.id, "Approved", { actorEmail: "accountant@cikettech.demo", actorRole: "Accountant", note: "Within budget." });
  };
  const received = await createPurchase({
    supplier_id: suppliers[0].id, purchase_date: monthsAgo(2, 5), status: "Draft", warehouse_id: main.id,
    notes: "Quarterly component restock.",
    items: [{ inventory_item_id: items[5].id, quantity: 100, unit_cost: 115 }, { inventory_item_id: items[4].id, quantity: 40, unit_cost: 440 }],
  }, { actorEmail: "warehouse@cikettech.demo" });
  await approve(received);
  await updatePurchase(received.id, { status: "Received" }, { actorEmail: "warehouse@cikettech.demo" });

  const ordered = await createPurchase({
    supplier_id: suppliers[2].id, purchase_date: addDays(today, -6), status: "Draft", warehouse_id: main.id,
    notes: "Gate arms for the Ethio Logistics project.",
    items: [{ inventory_item_id: gate.id, quantity: 5, unit_cost: 9500 }],
  }, { actorEmail: "warehouse@cikettech.demo" });
  await approve(ordered);
  await updatePurchase(ordered.id, { status: "Ordered" }, { actorEmail: "warehouse@cikettech.demo" });

  const pending = await createPurchase({
    supplier_id: suppliers[1].id, purchase_date: addDays(today, -1), status: "Draft", warehouse_id: main.id,
    notes: "Power supplies are out of stock — urgent.",
    items: [{ inventory_item_id: items[6].id, quantity: 60, unit_cost: 290 }, { inventory_item_id: items[7].id, quantity: 40, unit_cost: 370 }],
  }, { actorEmail: "warehouse@cikettech.demo" });
  await submitPurchaseForApproval(pending.id, { actorEmail: "warehouse@cikettech.demo" });

  await createPurchase({
    supplier_id: suppliers[0].id, purchase_date: today, status: "Draft", warehouse_id: bole.id,
    notes: "Small showroom top-up (below the approval threshold).",
    items: [{ inventory_item_id: counter.id, quantity: 4, unit_cost: 1750 }],
  }, { actorEmail: "warehouse@cikettech.demo" });

  // ---------- sales across six months, with invoices
  const products = [
    [bell, 4200], [biometric, 8500], [counter, 3200], [gate, 16500],
  ];
  const saleCount = [3, 4, 3, 5, 4, 3]; // per month, oldest first
  const invoices = [];
  let n = 0;
  for (const [i, count] of saleCount.entries()) {
    const offset = 5 - i;
    for (let k = 0; k < count; k += 1) {
      const [product, price] = pick(products, n);
      const fromBole = (product.id === bell.id || product.id === biometric.id) && n % 3 === 0;
      const saleDate = offset === 0 ? addDays(today, -Math.min(k * 2, 10)) : monthsAgo(offset, 4 + k * 5);
      const sale = await createSale({
        customer_id: pick(customers, n).id,
        sale_date: saleDate > today ? today : saleDate,
        warehouse_id: fromBole ? bole.id : main.id,
        notes: "",
        items: [{ inventory_item_id: product.id, quantity: 1 + (n % 3), unit_price: price }],
      });
      await changeSaleStatus(sale.id, "Confirmed", { actorEmail: "sales@cikettech.demo" });
      if (n % 2 === 0) invoices.push({ saleId: sale.id, date: sale.sale_date, offset });
      n += 1;
    }
  }
  // A draft sale waiting to be confirmed.
  await createSale({
    customer_id: customers[3].id, sale_date: today, warehouse_id: main.id,
    notes: "Quote accepted, awaiting deposit.",
    items: [{ inventory_item_id: biometric.id, quantity: 3, unit_price: 8300 }],
  });

  for (const [index, { saleId, date, offset }] of invoices.entries()) {
    const invoice = await createInvoiceFromSale(saleId, { actorEmail: "accountant@cikettech.demo", issueDate: date });
    await changeInvoiceStatus(invoice.id, "Issued");
    const totalMinor = Math.round(invoice.total * 100);
    if (offset >= 2 || index % 3 === 0) {
      await recordPayment(invoice.id, { payment_date: addDays(date, 7) > today ? today : addDays(date, 7), amount_minor: totalMinor, method: "Bank Transfer", reference: `CBE-${1000 + index}`, notes: "" }, { actorEmail: "accountant@cikettech.demo" });
    } else if (index % 3 === 1) {
      await recordPayment(invoice.id, { payment_date: date, amount_minor: Math.round(totalMinor / 2), method: "Mobile Money", reference: `TB-${2000 + index}`, notes: "50% deposit" }, { actorEmail: "accountant@cikettech.demo" });
    }
    // others stay unpaid (older ones become overdue)
  }

  // ---------- expenses (monthly running costs)
  for (let offset = 5; offset >= 0; offset -= 1) {
    const day = (d) => (offset === 0 && monthsAgo(0, d) > today ? today : monthsAgo(offset, d));
    await createExpense({ expense_date: day(1), category: "Rent", description: "Office and workshop rent", amount_minor: 4500000, supplier_id: null, payment_method: "Bank Transfer", reference: "" }, { actorEmail: "accountant@cikettech.demo" });
    await createExpense({ expense_date: day(8), category: "Utilities", description: "Electricity and water", amount_minor: 380000 + offset * 15000, supplier_id: null, payment_method: "Mobile Money", reference: "" }, { actorEmail: "accountant@cikettech.demo" });
    await createExpense({ expense_date: day(12), category: "Transport & Fuel", description: "Installation trips", amount_minor: 620000, supplier_id: null, payment_method: "Cash", reference: "" }, { actorEmail: "accountant@cikettech.demo" });
    if (offset % 2 === 0) {
      await createExpense({ expense_date: day(15), category: "Marketing", description: "Social media ads", amount_minor: 250000, supplier_id: null, payment_method: "Card", reference: "" }, { actorEmail: "accountant@cikettech.demo" });
    }
  }

  // ---------- employees
  const staff = [
    ["CT-001", "Hanna Tesfaye", "Lead Engineer", "Engineering", 32000, "2021-03-01"],
    ["CT-002", "Bereket Lemma", "Embedded Developer", "Engineering", 24000, "2022-07-15"],
    ["CT-003", "Selam Getachew", "Sales Officer", "Sales", 15000, "2023-01-09"],
    ["CT-004", "Dawit Alemu", "Storekeeper", "Operations", 9500, "2022-11-01"],
    ["CT-005", "Meron Tadesse", "HR Officer", "Administration", 14000, "2023-05-20"],
    ["CT-006", "Yonas Bekele", "Accountant", "Finance", 18000, "2021-09-01"],
    ["CT-007", "Kalkidan Assefa", "Installation Technician", "Operations", 8000, "2024-02-12"],
  ];
  const employees = await mapSeries(staff, ([employee_number, full_name, job_title, department, salary, hire_date]) => createEmployee({
    employee_number,
    full_name,
    job_title,
    department,
    email: `${full_name.split(" ")[0].toLowerCase()}@cikettech.demo`,
    phone: "",
    hire_date,
    status: "Active",
    notes: "",
    base_salary_minor: salary * 100,
    annual_leave_days: 16,
  }));

  // ---------- attendance for the last 5 working days
  const statuses = ["Present", "Present", "Present", "Late", "Present", "Remote", "Present"];
  for (const [dayIndex, date] of lastWeekdays(5).entries()) {
    await saveRegister(date, employees.map((employee, index) => {
      const onLeave = index === 1 && date >= addDays(today, -1);
      const status = onLeave ? "On Leave" : index === 6 && dayIndex === 4 ? "Absent" : pick(statuses, index + dayIndex);
      const late = status === "Late";
      return {
        employee_id: employee.id,
        status,
        check_in: status === "Absent" || onLeave ? null : late ? "09:25" : "08:30",
        check_out: status === "Absent" || onLeave ? null : "17:30",
        notes: late ? "Traffic" : "",
      };
    }), { actorEmail: "hr@cikettech.demo" });
  }

  // ---------- leave
  const approvedLeave = await createLeave({
    employee_id: employees[1].id, leave_type: "Annual", start_date: addDays(today, -1), end_date: addDays(today, 3), reason: "Family visit in Bahir Dar",
  }, { actorEmail: "hr@cikettech.demo" });
  await decideLeave(approvedLeave.id, "Approved", { actorEmail: "hr@cikettech.demo" });
  await createLeave({
    employee_id: employees[2].id, leave_type: "Annual", start_date: addDays(today, 14), end_date: addDays(today, 18), reason: "Family travel",
  }, { actorEmail: "hr@cikettech.demo" });
  await createLeave({
    employee_id: employees[6].id, leave_type: "Sick", start_date: nextWeekday(addDays(today, 1)), end_date: nextWeekday(addDays(today, 1)), reason: "Medical appointment",
  }, { actorEmail: "hr@cikettech.demo" });

  // ---------- payroll: last month paid, this month in draft
  const lastMonth = monthsAgo(1).slice(0, 7);
  const paidRun = await createRun({ period: lastMonth, notes: "" }, { actorEmail: "hr@cikettech.demo" });
  await updateLine(paidRun.id, paidRun.lines.find((line) => line.employee_number === "CT-007").id, { allowances_minor: 150000, overtime_minor: 80000 });
  await changeRunStatus(paidRun.id, "Approved", { actorEmail: "accountant@cikettech.demo" });
  await changeRunStatus(paidRun.id, "Paid", { actorEmail: "accountant@cikettech.demo", payDate: monthsAgo(1, 28) });
  await createRun({ period: today.slice(0, 7), notes: "Prepared by HR — awaiting approval." }, { actorEmail: "hr@cikettech.demo" });

  // ---------- business projects
  await createBusinessProject({ project_name: "Unity School bell system", customer_id: customers[0].id, description: "Automatic bells for 3 campuses.", status: "In Progress", start_date: monthsAgo(1, 2), target_date: addDays(today, 20), budget: 120000 });
  await createBusinessProject({ project_name: "City Admin attendance rollout", customer_id: customers[1].id, description: "40 biometric devices across sub-city offices.", status: "Planned", start_date: addDays(today, 10), target_date: addDays(today, 90), budget: 450000 });
  await createBusinessProject({ project_name: "Ethio Logistics parking gates", customer_id: customers[5].id, description: "Two-lane gate with RFID access.", status: "In Progress", start_date: monthsAgo(2, 1), target_date: addDays(today, -3), budget: 210000 });

  await updateSettings({ demo_seeded: true });
})();

console.log(`Demo data loaded.

Log in at http://localhost:3000/admin/login with any of these:
  Administrator  ${ADMIN} (your existing password)
  Sales          sales@cikettech.demo
  Warehouse      warehouse@cikettech.demo
  HR             hr@cikettech.demo
  Accountant     accountant@cikettech.demo
  Editor         editor@cikettech.demo
Password for the demo accounts: ${DEMO_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(() => db.close());
