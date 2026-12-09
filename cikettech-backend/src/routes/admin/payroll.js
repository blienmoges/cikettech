const express = require("express");
const {
  listRuns,
  getRun,
  createRun,
  updateLine,
  recalculateRun,
  changeRunStatus,
  deleteRun,
} = require("../../data/admin/payroll");
const { can } = require("../../utils/permissions");
const { date, isValidMonth, money, text, today } = require("../../utils/validation");

const router = express.Router();

function respond(error, res) {
  if (error.status && error.code) return res.status(error.status).json({ error: error.message });
  if (error.code === "DB_UNIQUE") {
    return res.status(409).json({ error: "A payroll run already exists for this period. Cancel it first to start over." });
  }
  throw error;
}

router.get("/", async (req, res) => {
  res.json(await listRuns());
});

router.post("/", async (req, res) => {
  const body = req.body || {};
  const errors = [];
  if (!isValidMonth(body.period)) errors.push("Period must be a month in YYYY-MM format.");
  const notes = text(errors, body.notes ?? "", "Notes", { max: 2000 });
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.status(201).json(await createRun({ period: body.period, notes }, { actorEmail: req.user.email }));
  } catch (error) {
    return respond(error, res);
  }
});

router.get("/:id", async (req, res) => {
  const run = await getRun(req.params.id);
  if (!run) return res.status(404).json({ error: "Payroll run not found." });
  res.json(run);
});

router.put("/:id/lines/:lineId", async (req, res) => {
  const body = req.body || {};
  const errors = [];
  const fields = {};
  for (const [field, label] of [
    ["base_salary", "Base salary"],
    ["allowances", "Allowances"],
    ["overtime", "Overtime"],
    ["other_deductions", "Other deductions"],
  ]) {
    if (body[field] === undefined) continue;
    const minor = money(errors, body[field], label);
    if (minor !== undefined) fields[`${field}_minor`] = minor;
  }
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    const run = await updateLine(req.params.id, req.params.lineId, fields);
    if (!run) return res.status(404).json({ error: "Payroll line not found." });
    res.json(run);
  } catch (error) {
    return respond(error, res);
  }
});

router.post("/:id/recalculate", async (req, res) => {
  try {
    const run = await recalculateRun(req.params.id);
    if (!run) return res.status(404).json({ error: "Payroll run not found." });
    res.locals.auditAction = "RECALCULATE";
    res.json(run);
  } catch (error) {
    return respond(error, res);
  }
});

router.patch("/:id/status", async (req, res) => {
  const { status } = req.body || {};
  if (!["Approved", "Paid", "Draft", "Cancelled"].includes(status)) {
    return res.status(400).json({ error: "Status must be Approved, Paid, Draft, or Cancelled." });
  }
  if ((status === "Approved" || status === "Draft") && !can(req.user.role, "payroll_approve")) {
    return res.status(403).json({ error: "Only Administrators and Accountants can approve or reopen payroll." });
  }
  if (status === "Paid" && !can(req.user.role, "payroll_pay")) {
    return res.status(403).json({ error: "Only Administrators and Accountants can mark payroll as paid." });
  }
  const errors = [];
  const payDate = status === "Paid" ? date(errors, req.body.pay_date ?? today(), "Pay date") : null;
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    const run = await changeRunStatus(req.params.id, status, { actorEmail: req.user.email, payDate });
    if (!run) return res.status(404).json({ error: "Payroll run not found." });
    res.locals.auditAction = { Approved: "APPROVE", Paid: "PAY", Draft: "REOPEN", Cancelled: "CANCEL" }[status];
    res.json(run);
  } catch (error) {
    return respond(error, res);
  }
});

router.delete("/:id", async (req, res) => {
  if (req.user?.role !== "Administrator") {
    return res.status(403).json({ error: "Only Administrators can delete payroll runs." });
  }
  try {
    const run = await deleteRun(req.params.id);
    if (!run) return res.status(404).json({ error: "Payroll run not found." });
    res.json({ message: "Deleted.", run });
  } catch (error) {
    return respond(error, res);
  }
});

module.exports = router;
