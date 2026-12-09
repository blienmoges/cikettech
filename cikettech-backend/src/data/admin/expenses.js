const { randomUUID } = require("crypto");
const { db } = require("../../db");

const EXPENSE_CATEGORIES = [
  "Rent",
  "Utilities",
  "Transport & Fuel",
  "Marketing",
  "Office Supplies",
  "Maintenance & Repairs",
  "Professional Services",
  "Software & Subscriptions",
  "Communication",
  "Travel",
  "Taxes & Fees",
  "Bank Charges",
  "Other",
];
const EXPENSE_PAYMENT_METHODS = ["Cash", "Bank Transfer", "Mobile Money", "Cheque", "Card", "Other"];

const SELECT_EXPENSE = `
  SELECT e.*, s.supplier_name
  FROM expenses e
  LEFT JOIN suppliers s ON s.id = e.supplier_id
`;
const listStatement = db.prepare(`
  ${SELECT_EXPENSE}
  WHERE (@from_date IS NULL OR e.expense_date >= @from_date)
    AND (@to_date IS NULL OR e.expense_date <= @to_date)
    AND (@category IS NULL OR e.category = @category)
  ORDER BY e.expense_date DESC, e.created_at DESC
`);
const getStatement = db.prepare(`${SELECT_EXPENSE} WHERE e.id = ?`);
const insertStatement = db.prepare(`
  INSERT INTO expenses (id, expense_date, category, description, amount_minor, supplier_id, payment_method,
                        reference, status, recorded_by, created_at, updated_at)
  VALUES (@id, @expense_date, @category, @description, @amount_minor, @supplier_id, @payment_method,
          @reference, 'Recorded', @recorded_by, @created_at, @updated_at)
`);
const updateStatement = db.prepare(`
  UPDATE expenses
  SET expense_date = @expense_date, category = @category, description = @description, amount_minor = @amount_minor,
      supplier_id = @supplier_id, payment_method = @payment_method, reference = @reference, updated_at = @updated_at
  WHERE id = @id AND status = 'Recorded'
`);
const voidStatement = db.prepare("UPDATE expenses SET status = 'Void', updated_at = ? WHERE id = ? AND status = 'Recorded'");
const deleteStatement = db.prepare("DELETE FROM expenses WHERE id = ?");

function decode(row) {
  if (!row) return null;
  const { amount_minor: amountMinor, ...rest } = row;
  return { ...rest, amount: amountMinor / 100 };
}

async function listExpenses({ fromDate = null, toDate = null, category = null } = {}) {
  return (await listStatement.all({ from_date: fromDate, to_date: toDate, category })).map(decode);
}

async function getExpense(id) {
  return decode(await getStatement.get(id));
}

async function createExpense(fields, { actorEmail = "" } = {}) {
  const now = new Date().toISOString();
  const id = randomUUID();
  await insertStatement.run({ id, ...fields, recorded_by: actorEmail, created_at: now, updated_at: now });
  return await getExpense(id);
}

async function updateExpense(id, fields) {
  const existing = await getStatement.get(id);
  if (!existing) return null;
  if (existing.status !== "Recorded") {
    const error = new Error("Void expenses cannot be edited.");
    error.code = "EXPENSE_VOID";
    throw error;
  }
  await updateStatement.run({ ...existing, ...fields, id, updated_at: new Date().toISOString() });
  return await getExpense(id);
}

async function voidExpense(id) {
  const existing = await getStatement.get(id);
  if (!existing) return null;
  if ((await voidStatement.run(new Date().toISOString(), id)).changes !== 1) {
    const error = new Error("This expense is already void.");
    error.code = "EXPENSE_VOID";
    throw error;
  }
  return await getExpense(id);
}

async function deleteExpense(id) {
  const expense = await getExpense(id);
  if (!expense) return null;
  await deleteStatement.run(id);
  return expense;
}

// Mutations run atomically (see db.atomic).
module.exports = {
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  listExpenses,
  getExpense,
  createExpense: db.atomic(createExpense),
  updateExpense: db.atomic(updateExpense),
  voidExpense: db.atomic(voidExpense),
  deleteExpense: db.atomic(deleteExpense),
};
