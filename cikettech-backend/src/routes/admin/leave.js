const express = require("express");
const { db } = require("../../db");
const {
  LEAVE_TYPES,
  LEAVE_STATUSES,
  listLeave,
  getLeave,
  createLeave,
  decideLeave,
  deleteLeave,
  listBalances,
} = require("../../data/admin/leave");
const { can } = require("../../utils/permissions");
const { date, oneOf, text, today } = require("../../utils/validation");

const router = express.Router();
const employeeExists = db.prepare("SELECT 1 FROM employees WHERE id = ? AND status <> 'Inactive'");

function respond(error, res) {
  if (error.status && error.code) return res.status(error.status).json({ error: error.message });
  throw error;
}

router.get("/", async (req, res) => {
  const status = LEAVE_STATUSES.includes(req.query.status) ? req.query.status : null;
  const employeeId = typeof req.query.employee_id === "string" ? req.query.employee_id : null;
  res.json(await listLeave({ status, employeeId }));
});

router.get("/meta", async (req, res) => {
  res.json({ types: LEAVE_TYPES, statuses: LEAVE_STATUSES });
});

router.get("/balances", async (req, res) => {
  const year = /^\d{4}$/.test(req.query.year || "") ? req.query.year : today().slice(0, 4);
  res.json({ year, balances: await listBalances(year) });
});

router.post("/", async (req, res) => {
  const body = req.body || {};
  const errors = [];
  if (typeof body.employee_id !== "string" || !await employeeExists.get(body.employee_id)) errors.push("Select an active employee.");
  const leaveType = oneOf(errors, body.leave_type, "Leave type", LEAVE_TYPES);
  const startDate = date(errors, body.start_date, "Start date");
  const endDate = date(errors, body.end_date, "End date");
  if (startDate && endDate && endDate < startDate) errors.push("End date cannot be before the start date.");
  const reason = text(errors, body.reason ?? "", "Reason", { max: 2000 });
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.status(201).json(await createLeave({
      employee_id: body.employee_id,
      leave_type: leaveType,
      start_date: startDate,
      end_date: endDate,
      reason,
    }, { actorEmail: req.user.email }));
  } catch (error) {
    return respond(error, res);
  }
});

router.get("/:id", async (req, res) => {
  const leave = await getLeave(req.params.id);
  if (!leave) return res.status(404).json({ error: "Leave request not found." });
  res.json(leave);
});

router.patch("/:id/status", async (req, res) => {
  const { status, note = "" } = req.body || {};
  if (!["Approved", "Rejected", "Cancelled"].includes(status)) {
    return res.status(400).json({ error: "Status must be Approved, Rejected, or Cancelled." });
  }
  if (typeof note !== "string" || note.length > 2000) return res.status(400).json({ error: "Note must be 2000 characters or fewer." });
  if (status !== "Cancelled" && !can(req.user.role, "leave_decide")) {
    return res.status(403).json({ error: "You don't have permission to approve or reject leave." });
  }
  try {
    const leave = await decideLeave(req.params.id, status, { actorEmail: req.user.email, note });
    if (!leave) return res.status(404).json({ error: "Leave request not found." });
    res.locals.auditAction = status === "Approved" ? "APPROVE" : status === "Rejected" ? "REJECT" : "CANCEL";
    res.json(leave);
  } catch (error) {
    return respond(error, res);
  }
});

router.delete("/:id", async (req, res) => {
  if (req.user?.role !== "Administrator") {
    return res.status(403).json({ error: "Only Administrators can delete leave requests." });
  }
  const leave = await deleteLeave(req.params.id);
  if (!leave) return res.status(404).json({ error: "Leave request not found." });
  res.json({ message: "Deleted.", leave });
});

module.exports = router;
