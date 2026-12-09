const express = require("express");
const { db } = require("../../db");
const {
  INVOICE_STATUSES,
  PAYMENT_METHODS,
  listInvoices,
  getInvoice,
  createInvoice,
  createInvoiceFromSale,
  updateInvoice,
  changeInvoiceStatus,
  deleteInvoice,
  recordPayment,
} = require("../../data/admin/invoices");
const { getSetting } = require("../../data/admin/enterpriseSettings");
const { addDays, date, money, oneOf, text, today } = require("../../utils/validation");
const { isForeignKeyError } = require("../../utils/dbErrors");

const router = express.Router();
const customerExists = db.prepare("SELECT 1 FROM customers WHERE id = ?");

async function validate(body, existing) {
  const errors = [];
  const values = {};
  if (!existing || (body.customer_id !== undefined && !existing.sale_id)) {
    const customerId = body.customer_id;
    if (typeof customerId !== "string" || !await customerExists.get(customerId)) errors.push("Select an existing customer.");
    else values.customer_id = customerId;
  }
  const issueDate = date(errors, body.issue_date ?? existing?.issue_date ?? today(), "Issue date");
  if (issueDate) values.issue_date = issueDate;
  const defaultDue = issueDate ? addDays(issueDate, Number(await getSetting("invoice_payment_terms_days") || 0)) : undefined;
  const dueDate = date(errors, body.due_date ?? existing?.due_date ?? defaultDue, "Due date");
  if (dueDate) values.due_date = dueDate;
  if (issueDate && dueDate && dueDate < issueDate) errors.push("Due date cannot be before the issue date.");

  const rate = body.tax_rate ?? (existing ? existing.tax_rate : Number(await getSetting("default_invoice_tax_rate") || 0));
  if (typeof rate !== "number" || !Number.isFinite(rate) || rate < 0 || rate > 100 || Math.abs(rate * 100 - Math.round(rate * 100)) > 1e-7) {
    errors.push("Tax rate must be a percentage between 0 and 100 with at most 2 decimals.");
  } else {
    values.tax_rate_bp = Math.round(rate * 100);
  }

  const notes = text(errors, body.notes ?? existing?.notes ?? "", "Notes", { max: 5000 });
  if (notes !== undefined) values.notes = notes;

  if (body.items !== undefined || !existing) {
    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
      errors.push("An invoice must contain between 1 and 100 lines.");
    } else {
      const items = [];
      body.items.forEach((item, index) => {
        const label = `Line ${index + 1}`;
        if (!item || typeof item !== "object") {
          errors.push(`${label} is invalid.`);
          return;
        }
        const lineErrors = [];
        const description = text(lineErrors, item.description, `${label} description`, { required: true, max: 500 });
        if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) lineErrors.push(`${label} quantity must be a positive whole number.`);
        const unitPrice = money(lineErrors, item.unit_price, `${label} unit price`);
        if (unitPrice !== undefined && Number.isSafeInteger(item.quantity) && !Number.isSafeInteger(unitPrice * item.quantity)) {
          lineErrors.push(`${label} total exceeds the supported amount.`);
        }
        errors.push(...lineErrors);
        if (!lineErrors.length) items.push({ description, quantity: item.quantity, unit_price_minor: unitPrice });
      });
      if (items.length === body.items.length) values.items = items;
    }
  }
  return { errors, values };
}

function respond(error, res) {
  if (error.status && error.code) return res.status(error.status).json({ error: error.message });
  if (isForeignKeyError(error)) return res.status(409).json({ error: "The invoice is referenced by other records." });
  if (error.code === "DB_UNIQUE") return res.status(409).json({ error: "This sale already has an invoice." });
  throw error;
}

router.get("/", async (req, res) => {
  const status = typeof req.query.status === "string" && INVOICE_STATUSES.includes(req.query.status) ? req.query.status : null;
  const customerId = typeof req.query.customer_id === "string" ? req.query.customer_id : null;
  res.json(await listInvoices({ status, customerId, overdueOnly: req.query.overdue === "1" }));
});

router.get("/meta", async (req, res) => {
  res.json({
    statuses: INVOICE_STATUSES,
    payment_methods: PAYMENT_METHODS,
    default_tax_rate: Number(await getSetting("default_invoice_tax_rate") || 0),
    payment_terms_days: Number(await getSetting("invoice_payment_terms_days") || 0),
    currency: await getSetting("currency"),
  });
});

router.post("/", async (req, res) => {
  const { errors, values } = await validate(req.body || {});
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.status(201).json(await createInvoice(values, { actorEmail: req.user.email }));
  } catch (error) {
    return respond(error, res);
  }
});

router.post("/from-sale/:saleId", async (req, res) => {
  try {
    const invoice = await createInvoiceFromSale(req.params.saleId, { actorEmail: req.user.email });
    if (!invoice) return res.status(404).json({ error: "Sale not found." });
    res.locals.auditEntityId = invoice.id;
    res.status(201).json(invoice);
  } catch (error) {
    return respond(error, res);
  }
});

router.get("/:id", async (req, res) => {
  const invoice = await getInvoice(req.params.id);
  if (!invoice) return res.status(404).json({ error: "Invoice not found." });
  res.json(invoice);
});

router.put("/:id", async (req, res) => {
  const existing = await getInvoice(req.params.id);
  if (!existing) return res.status(404).json({ error: "Invoice not found." });
  const { errors, values } = await validate(req.body || {}, existing);
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.json(await updateInvoice(req.params.id, values));
  } catch (error) {
    return respond(error, res);
  }
});

router.patch("/:id/status", async (req, res) => {
  const status = req.body?.status;
  if (!["Issued", "Void"].includes(status)) return res.status(400).json({ error: "Status must be Issued or Void." });
  try {
    const invoice = await changeInvoiceStatus(req.params.id, status);
    if (!invoice) return res.status(404).json({ error: "Invoice not found." });
    res.locals.auditAction = status === "Issued" ? "ISSUE" : "VOID";
    res.json(invoice);
  } catch (error) {
    return respond(error, res);
  }
});

router.post("/:id/payments", async (req, res) => {
  const body = req.body || {};
  const errors = [];
  const paymentDate = date(errors, body.payment_date ?? today(), "Payment date");
  const amountMinor = money(errors, body.amount, "Amount", { positive: true });
  const method = oneOf(errors, body.method, "Payment method", PAYMENT_METHODS);
  const reference = text(errors, body.reference ?? "", "Reference", { max: 200 });
  const notes = text(errors, body.notes ?? "", "Notes", { max: 2000 });
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    const result = await recordPayment(req.params.id, {
      payment_date: paymentDate,
      amount_minor: amountMinor,
      method,
      reference,
      notes,
    }, { actorEmail: req.user.email });
    if (!result) return res.status(404).json({ error: "Invoice not found." });
    res.locals.auditAction = "PAYMENT";
    res.status(201).json(result);
  } catch (error) {
    return respond(error, res);
  }
});

router.delete("/:id", async (req, res) => {
  if (req.user?.role !== "Administrator") {
    return res.status(403).json({ error: "Only Administrators can delete invoices." });
  }
  try {
    const invoice = await deleteInvoice(req.params.id);
    if (!invoice) return res.status(404).json({ error: "Invoice not found." });
    res.json({ message: "Deleted.", invoice });
  } catch (error) {
    return respond(error, res);
  }
});

module.exports = router;
