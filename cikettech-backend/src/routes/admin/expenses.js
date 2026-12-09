const express = require("express");
const { db } = require("../../db");
const {
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  listExpenses,
  getExpense,
  createExpense,
  updateExpense,
  voidExpense,
  deleteExpense,
} = require("../../data/admin/expenses");
const { date, isValidDate, money, oneOf, text } = require("../../utils/validation");

const router = express.Router();
const supplierExists = db.prepare("SELECT 1 FROM suppliers WHERE id = ?");

async function validate(body, existing) {
  const errors = [];
  const values = {};
  const pick = (field) => (body[field] === undefined ? existing?.[field] : body[field]);
  const expenseDate = date(errors, pick("expense_date"), "Expense date");
  if (expenseDate) values.expense_date = expenseDate;
  const category = oneOf(errors, pick("category"), "Category", EXPENSE_CATEGORIES);
  if (category) values.category = category;
  const description = text(errors, pick("description"), "Description", { required: true, max: 1000 });
  if (description !== undefined) values.description = description;
  const amountMinor = money(errors, pick("amount"), "Amount", { positive: true });
  if (amountMinor !== undefined) values.amount_minor = amountMinor;
  const method = oneOf(errors, pick("payment_method") ?? "Cash", "Payment method", EXPENSE_PAYMENT_METHODS);
  if (method) values.payment_method = method;
  const reference = text(errors, pick("reference") ?? "", "Reference", { max: 200 });
  if (reference !== undefined) values.reference = reference;
  const supplierId = pick("supplier_id") || null;
  if (supplierId !== null && (typeof supplierId !== "string" || !await supplierExists.get(supplierId))) {
    errors.push("Supplier must be an existing supplier.");
  } else {
    values.supplier_id = supplierId;
  }
  return { errors, values };
}

router.get("/", async (req, res) => {
  const fromDate = isValidDate(req.query.from) ? req.query.from : null;
  const toDate = isValidDate(req.query.to) ? req.query.to : null;
  const category = EXPENSE_CATEGORIES.includes(req.query.category) ? req.query.category : null;
  res.json(await listExpenses({ fromDate, toDate, category }));
});

router.get("/meta", async (req, res) => {
  res.json({ categories: EXPENSE_CATEGORIES, payment_methods: EXPENSE_PAYMENT_METHODS });
});

router.post("/", async (req, res) => {
  const { errors, values } = await validate(req.body || {});
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  res.status(201).json(await createExpense(values, { actorEmail: req.user.email }));
});

router.get("/:id", async (req, res) => {
  const expense = await getExpense(req.params.id);
  if (!expense) return res.status(404).json({ error: "Expense not found." });
  res.json(expense);
});

router.put("/:id", async (req, res) => {
  const existing = await getExpense(req.params.id);
  if (!existing) return res.status(404).json({ error: "Expense not found." });
  const { errors, values } = await validate(req.body || {}, existing);
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.json(await updateExpense(req.params.id, values));
  } catch (error) {
    if (error.code === "EXPENSE_VOID") return res.status(409).json({ error: error.message });
    throw error;
  }
});

router.patch("/:id/status", async (req, res) => {
  if (req.body?.status !== "Void") return res.status(400).json({ error: "Expenses can only be changed to Void." });
  try {
    const expense = await voidExpense(req.params.id);
    if (!expense) return res.status(404).json({ error: "Expense not found." });
    res.locals.auditAction = "VOID";
    res.json(expense);
  } catch (error) {
    if (error.code === "EXPENSE_VOID") return res.status(409).json({ error: error.message });
    throw error;
  }
});

router.delete("/:id", async (req, res) => {
  if (req.user?.role !== "Administrator") {
    return res.status(403).json({ error: "Only Administrators can delete expenses." });
  }
  const expense = await deleteExpense(req.params.id);
  if (!expense) return res.status(404).json({ error: "Expense not found." });
  res.json({ message: "Deleted.", expense });
});

module.exports = router;
