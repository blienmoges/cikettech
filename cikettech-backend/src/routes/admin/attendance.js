const express = require("express");
const { db } = require("../../db");
const {
  ATTENDANCE_STATUSES,
  getRegister,
  listRecords,
  saveRegister,
  getMonthlySummary,
} = require("../../data/admin/attendance");
const { isValidDate, isValidMonth, isValidTime, today } = require("../../utils/validation");

const router = express.Router();
const employeeExists = db.prepare("SELECT 1 FROM employees WHERE id = ?");

router.get("/", async (req, res) => {
  const date = req.query.date || today();
  if (!isValidDate(date)) return res.status(400).json({ error: "Date must be a valid date in YYYY-MM-DD format." });
  res.json({ date, statuses: ATTENDANCE_STATUSES, register: await getRegister(date) });
});

router.get("/records", async (req, res) => {
  const fromDate = req.query.from || null;
  const toDate = req.query.to || null;
  if ((fromDate && !isValidDate(fromDate)) || (toDate && !isValidDate(toDate))) {
    return res.status(400).json({ error: "Dates must be valid dates in YYYY-MM-DD format." });
  }
  const employeeId = typeof req.query.employee_id === "string" ? req.query.employee_id : null;
  res.json(await listRecords({ employeeId, fromDate, toDate }));
});

router.get("/summary", async (req, res) => {
  const month = req.query.month || today().slice(0, 7);
  if (!isValidMonth(month)) return res.status(400).json({ error: "Month must be in YYYY-MM format." });
  res.json(await getMonthlySummary(month));
});

/** Save a day's register. Body: { date, records: [{ employee_id, status|null, check_in?, check_out?, notes? }] }. */
router.put("/bulk", async (req, res) => {
  const { date, records } = req.body || {};
  const errors = [];
  if (!isValidDate(date)) errors.push("Date must be a valid date in YYYY-MM-DD format.");
  else if (date > today()) errors.push("Attendance cannot be recorded for a future date.");
  if (!Array.isArray(records) || records.length === 0 || records.length > 1000) {
    errors.push("Provide between 1 and 1000 attendance records.");
  } else {
    const seen = new Set();
    for (const [index, record] of records.entries()) {
      const label = `Row ${index + 1}`;
      if (!record || typeof record.employee_id !== "string" || !await employeeExists.get(record.employee_id)) {
        errors.push(`${label} must reference an existing employee.`);
        continue;
      }
      if (seen.has(record.employee_id)) errors.push(`${label} repeats an employee.`);
      seen.add(record.employee_id);
      if (record.status && !ATTENDANCE_STATUSES.includes(record.status)) {
        errors.push(`${label} status must be one of: ${ATTENDANCE_STATUSES.join(", ")}.`);
      }
      for (const field of ["check_in", "check_out"]) {
        if (record[field] && !isValidTime(record[field])) errors.push(`${label} ${field.replace("_", " ")} must be HH:MM.`);
      }
      if (record.check_in && record.check_out && record.check_out < record.check_in) {
        errors.push(`${label} check-out cannot be before check-in.`);
      }
      if (record.notes !== undefined && (typeof record.notes !== "string" || record.notes.length > 500)) {
        errors.push(`${label} notes must be text of 500 characters or fewer.`);
      }
    }
  }
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  res.locals.auditAction = "ATTENDANCE_SAVE";
  res.locals.auditEntityId = date;
  res.json({ date, statuses: ATTENDANCE_STATUSES, register: await saveRegister(date, records, { actorEmail: req.user.email }) });
});

module.exports = router;
