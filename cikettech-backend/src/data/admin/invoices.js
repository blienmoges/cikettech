const { randomUUID } = require("crypto");
const { db } = require("../../db");
const { getSetting, nextSequence } = require("./enterpriseSettings");
const { addDays, today } = require("../../utils/validation");

const INVOICE_STATUSES = ["Draft", "Issued", "Partially Paid", "Paid", "Void"];
const PAYMENT_METHODS = ["Cash", "Bank Transfer", "Mobile Money", "Cheque", "Card", "Other"];

const SELECT_INVOICE = `
  SELECT inv.*, c.full_name AS customer_name, c.organization AS customer_organization,
         c.email AS customer_email, c.phone AS customer_phone, c.address AS customer_address
  FROM invoices inv
  JOIN customers c ON c.id = inv.customer_id
`;
const getStatement = db.prepare(`${SELECT_INVOICE} WHERE inv.id = ?`);
const listStatement = db.prepare(`
  ${SELECT_INVOICE}
  WHERE (@status IS NULL OR inv.status = @status)
    AND (@customer IS NULL OR inv.customer_id = @customer)
  ORDER BY inv.issue_date DESC, inv.created_at DESC
`);
const itemsStatement = db.prepare(`
  SELECT id, description, quantity, unit_price_minor, line_total_minor
  FROM invoice_items WHERE invoice_id = ? ORDER BY seq
`);
const paymentsForInvoiceStatement = db.prepare(`
  SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date, created_at
`);
const listPaymentsStatement = db.prepare(`
  SELECT p.*, inv.invoice_number, c.full_name AS customer_name
  FROM payments p
  JOIN invoices inv ON inv.id = p.invoice_id
  JOIN customers c ON c.id = inv.customer_id
  WHERE (@from_date IS NULL OR p.payment_date >= @from_date)
    AND (@to_date IS NULL OR p.payment_date <= @to_date)
  ORDER BY p.payment_date DESC, p.created_at DESC
`);
const getPaymentStatement = db.prepare("SELECT * FROM payments WHERE id = ?");
const insertInvoiceStatement = db.prepare(`
  INSERT INTO invoices (id, invoice_number, customer_id, sale_id, issue_date, due_date, status, subtotal_minor,
                        tax_rate_bp, tax_minor, total_minor, amount_paid_minor, notes, created_by, created_at, updated_at)
  VALUES (@id, @invoice_number, @customer_id, @sale_id, @issue_date, @due_date, 'Draft', @subtotal_minor,
          @tax_rate_bp, @tax_minor, @total_minor, 0, @notes, @created_by, @created_at, @updated_at)
`);
const updateInvoiceStatement = db.prepare(`
  UPDATE invoices
  SET customer_id = @customer_id, issue_date = @issue_date, due_date = @due_date, subtotal_minor = @subtotal_minor,
      tax_rate_bp = @tax_rate_bp, tax_minor = @tax_minor, total_minor = @total_minor, notes = @notes, updated_at = @updated_at
  WHERE id = @id AND status = 'Draft'
`);
const setStatusStatement = db.prepare(`
  UPDATE invoices SET status = ?, amount_paid_minor = ?, updated_at = ? WHERE id = ?
`);
const insertItemStatement = db.prepare(`
  INSERT INTO invoice_items (id, invoice_id, description, quantity, unit_price_minor, line_total_minor)
  VALUES (@id, @invoice_id, @description, @quantity, @unit_price_minor, @line_total_minor)
`);
const deleteItemsStatement = db.prepare("DELETE FROM invoice_items WHERE invoice_id = ?");
const deleteInvoiceStatement = db.prepare("DELETE FROM invoices WHERE id = ? AND status = 'Draft'");
const insertPaymentStatement = db.prepare(`
  INSERT INTO payments (id, invoice_id, payment_date, amount_minor, method, reference, notes, recorded_by, created_at)
  VALUES (@id, @invoice_id, @payment_date, @amount_minor, @method, @reference, @notes, @recorded_by, @created_at)
`);
const deletePaymentStatement = db.prepare("DELETE FROM payments WHERE id = ?");
const sumPaymentsStatement = db.prepare("SELECT COALESCE(SUM(amount_minor), 0) AS total FROM payments WHERE invoice_id = ?");
const saleStatement = db.prepare(`
  SELECT s.*, (SELECT id FROM invoices WHERE sale_id = s.id AND status <> 'Void') AS invoice_id
  FROM sales s WHERE s.id = ?
`);
const saleItemsStatement = db.prepare(`
  SELECT si.quantity, si.unit_price_minor, si.line_total_minor, i.item_name, i.sku
  FROM sale_items si JOIN inventory_items i ON i.id = si.inventory_item_id
  WHERE si.sale_id = ? ORDER BY si.seq
`);

function invoiceError(message, code, status = 409) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

const amount = (minor) => (minor || 0) / 100;

function isOverdue(row, onDate = today()) {
  return (row.status === "Issued" || row.status === "Partially Paid") && row.due_date < onDate;
}

function decodeSummary(row) {
  return {
    id: row.id,
    invoice_number: row.invoice_number,
    customer_id: row.customer_id,
    customer_name: row.customer_name,
    customer_organization: row.customer_organization,
    sale_id: row.sale_id,
    issue_date: row.issue_date,
    due_date: row.due_date,
    status: row.status,
    is_overdue: isOverdue(row),
    subtotal: amount(row.subtotal_minor),
    tax_rate: row.tax_rate_bp / 100,
    tax_amount: amount(row.tax_minor),
    total: amount(row.total_minor),
    amount_paid: amount(row.amount_paid_minor),
    balance_due: row.status === "Void" ? 0 : amount(row.total_minor - row.amount_paid_minor),
    notes: row.notes,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function decodePayment(row) {
  const { amount_minor: amountMinor, ...rest } = row;
  return { ...rest, amount: amount(amountMinor) };
}

async function getInvoice(id) {
  const row = await getStatement.get(id);
  if (!row) return null;
  return {
    ...decodeSummary(row),
    customer_email: row.customer_email,
    customer_phone: row.customer_phone,
    customer_address: row.customer_address,
    items: (await itemsStatement.all(id)).map((item) => ({
      id: item.id,
      description: item.description,
      quantity: item.quantity,
      unit_price: amount(item.unit_price_minor),
      line_total: amount(item.line_total_minor),
    })),
    payments: (await paymentsForInvoiceStatement.all(id)).map(decodePayment),
  };
}

async function listInvoices({ status = null, customerId = null, overdueOnly = false } = {}) {
  const rows = (await listStatement.all({ status, customer: customerId })).map(decodeSummary);
  return overdueOnly ? rows.filter((row) => row.is_overdue) : rows;
}

/** items: [{ description, quantity, unit_price_minor }] → computed lines and totals. */
function computeTotals(items, taxRateBp) {
  const lines = items.map((item) => ({
    id: randomUUID(),
    description: item.description,
    quantity: item.quantity,
    unit_price_minor: item.unit_price_minor,
    line_total_minor: item.unit_price_minor * item.quantity,
  }));
  const subtotal = lines.reduce((sum, line) => sum + line.line_total_minor, 0);
  const tax = Math.round((subtotal * taxRateBp) / 10000);
  const total = subtotal + tax;
  if (!Number.isSafeInteger(total)) throw invoiceError("Invoice total exceeds the supported amount.", "INVOICE_TOTAL_OVERFLOW", 400);
  return { lines, subtotal, tax, total };
}

async function newInvoiceNumber(issueDate) {
  const year = issueDate.slice(0, 4);
  return `INV-${year}-${String(await nextSequence(`invoice-${year}`)).padStart(4, "0")}`;
}

async function createInvoice(fields, { actorEmail = "" } = {}) {
  const { lines, subtotal, tax, total } = computeTotals(fields.items, fields.tax_rate_bp);
  const now = new Date().toISOString();
  const id = randomUUID();
  await db.transaction(async () => {
    await insertInvoiceStatement.run({
      id,
      invoice_number: await newInvoiceNumber(fields.issue_date),
      customer_id: fields.customer_id,
      sale_id: fields.sale_id || null,
      issue_date: fields.issue_date,
      due_date: fields.due_date,
      subtotal_minor: subtotal,
      tax_rate_bp: fields.tax_rate_bp,
      tax_minor: tax,
      total_minor: total,
      notes: fields.notes || "",
      created_by: actorEmail,
      created_at: now,
      updated_at: now,
    });
    for (const line of lines) await insertItemStatement.run({ ...line, invoice_id: id });
  })();
  return await getInvoice(id);
}

async function createInvoiceFromSale(saleId, { actorEmail = "", issueDate = today() } = {}) {
  const sale = await saleStatement.get(saleId);
  if (!sale) return null;
  if (sale.status !== "Confirmed") throw invoiceError("Only confirmed sales can be invoiced.", "INVOICE_SALE_NOT_CONFIRMED");
  if (sale.invoice_id) throw invoiceError("This sale already has an invoice.", "INVOICE_SALE_INVOICED");
  const items = (await saleItemsStatement.all(saleId)).map((item) => ({
    description: `${item.item_name} (${item.sku})`,
    quantity: item.quantity,
    unit_price_minor: item.unit_price_minor,
  }));
  const taxRate = Number(await getSetting("default_invoice_tax_rate") || 0);
  const terms = Number(await getSetting("invoice_payment_terms_days") || 0);
  return await createInvoice({
    customer_id: sale.customer_id,
    sale_id: saleId,
    issue_date: issueDate,
    due_date: addDays(issueDate, terms),
    tax_rate_bp: Math.round(taxRate * 100),
    notes: `Invoice for sale ${saleId.slice(0, 8)}.`,
    items,
  }, { actorEmail });
}

async function updateInvoice(id, fields) {
  const existing = await getStatement.get(id);
  if (!existing) return null;
  if (existing.status !== "Draft") throw invoiceError("Only draft invoices can be edited.", "INVOICE_FINALIZED");
  const items = fields.items ?? (await itemsStatement.all(id)).map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unit_price_minor: item.unit_price_minor,
  }));
  const taxRateBp = fields.tax_rate_bp ?? existing.tax_rate_bp;
  const { lines, subtotal, tax, total } = computeTotals(items, taxRateBp);
  const issueDate = fields.issue_date ?? existing.issue_date;
  const dueDate = fields.due_date ?? existing.due_date;
  if (dueDate < issueDate) throw invoiceError("Due date cannot be before the issue date.", "INVOICE_DATES", 400);
  await db.transaction(async () => {
    const result = await updateInvoiceStatement.run({
      id,
      // Invoices created from a sale stay attached to that sale's customer.
      customer_id: existing.sale_id ? existing.customer_id : fields.customer_id ?? existing.customer_id,
      issue_date: issueDate,
      due_date: dueDate,
      subtotal_minor: subtotal,
      tax_rate_bp: taxRateBp,
      tax_minor: tax,
      total_minor: total,
      notes: fields.notes ?? existing.notes,
      updated_at: new Date().toISOString(),
    });
    if (result.changes !== 1) throw invoiceError("The invoice is no longer a draft.", "INVOICE_FINALIZED");
    if (fields.items) {
      await deleteItemsStatement.run(id);
      for (const line of lines) await insertItemStatement.run({ ...line, invoice_id: id });
    }
  })();
  return await getInvoice(id);
}

function paidStatusFor(row, paidMinor) {
  if (paidMinor <= 0) return "Issued";
  if (paidMinor >= row.total_minor) return "Paid";
  return "Partially Paid";
}

/** Draft → Issued, or Draft/Issued (with no payments) → Void. */
async function changeInvoiceStatus(id, nextStatus) {
  const row = await getStatement.get(id);
  if (!row) return null;
  const now = new Date().toISOString();
  if (nextStatus === "Issued") {
    if (row.status !== "Draft") throw invoiceError("Only draft invoices can be issued.", "INVOICE_INVALID_TRANSITION");
    if (row.total_minor <= 0) throw invoiceError("An invoice must have a total above zero to be issued.", "INVOICE_INVALID_TRANSITION");
    await setStatusStatement.run("Issued", 0, now, id);
  } else if (nextStatus === "Void") {
    if (!["Draft", "Issued"].includes(row.status)) {
      throw invoiceError("Only draft or unpaid issued invoices can be voided. Remove payments first.", "INVOICE_INVALID_TRANSITION");
    }
    await setStatusStatement.run("Void", 0, now, id);
  } else {
    throw invoiceError("Status can only be changed to Issued or Void; payments set the paid statuses.", "INVOICE_INVALID_TRANSITION", 400);
  }
  return await getInvoice(id);
}

async function deleteInvoice(id) {
  const invoice = await getInvoice(id);
  if (!invoice) return null;
  if (invoice.status !== "Draft") throw invoiceError("Only draft invoices can be deleted. Void issued invoices instead.", "INVOICE_FINALIZED");
  await db.transaction(async () => {
    await deleteItemsStatement.run(id);
    await deleteInvoiceStatement.run(id);
  })();
  return invoice;
}

async function recordPayment(invoiceId, fields, { actorEmail = "" } = {}) {
  const now = new Date().toISOString();
  const paymentId = randomUUID();
  let found = true;
  await db.transaction(async () => {
    const row = await getStatement.get(invoiceId);
    if (!row) {
      found = false;
      return;
    }
    if (!["Issued", "Partially Paid"].includes(row.status)) {
      throw invoiceError("Payments can only be recorded against issued, unpaid invoices.", "INVOICE_NOT_PAYABLE");
    }
    if (fields.payment_date < row.issue_date) {
      throw invoiceError("Payment date cannot be before the invoice issue date.", "PAYMENT_DATE", 400);
    }
    const balance = row.total_minor - row.amount_paid_minor;
    if (fields.amount_minor > balance) {
      throw invoiceError(`Payment exceeds the balance due (${amount(balance).toFixed(2)}).`, "PAYMENT_OVERPAID", 400);
    }
    await insertPaymentStatement.run({
      id: paymentId,
      invoice_id: invoiceId,
      payment_date: fields.payment_date,
      amount_minor: fields.amount_minor,
      method: fields.method,
      reference: fields.reference || "",
      notes: fields.notes || "",
      recorded_by: actorEmail,
      created_at: now,
    });
    const paid = row.amount_paid_minor + fields.amount_minor;
    await setStatusStatement.run(paidStatusFor(row, paid), paid, now, invoiceId);
  })();
  if (!found) return null;
  return { payment: decodePayment(await getPaymentStatement.get(paymentId)), invoice: await getInvoice(invoiceId) };
}

async function deletePayment(paymentId) {
  const payment = await getPaymentStatement.get(paymentId);
  if (!payment) return null;
  const now = new Date().toISOString();
  await db.transaction(async () => {
    const row = await getStatement.get(payment.invoice_id);
    if (row.status === "Void") throw invoiceError("Payments on void invoices cannot be changed.", "INVOICE_FINALIZED");
    await deletePaymentStatement.run(paymentId);
    const paid = (await sumPaymentsStatement.get(payment.invoice_id)).total;
    await setStatusStatement.run(paidStatusFor(row, paid), paid, now, payment.invoice_id);
  })();
  return { payment: decodePayment(payment), invoice: await getInvoice(payment.invoice_id) };
}

async function listPayments({ fromDate = null, toDate = null } = {}) {
  return (await listPaymentsStatement.all({ from_date: fromDate, to_date: toDate })).map(decodePayment);
}

// Mutations run atomically (see db.atomic).
module.exports = {
  INVOICE_STATUSES,
  PAYMENT_METHODS,
  listInvoices,
  getInvoice,
  createInvoice: db.atomic(createInvoice),
  createInvoiceFromSale: db.atomic(createInvoiceFromSale),
  updateInvoice: db.atomic(updateInvoice),
  changeInvoiceStatus: db.atomic(changeInvoiceStatus),
  deleteInvoice: db.atomic(deleteInvoice),
  recordPayment: db.atomic(recordPayment),
  deletePayment: db.atomic(deletePayment),
  listPayments,
};
