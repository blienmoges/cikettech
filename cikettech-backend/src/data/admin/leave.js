const { randomUUID } = require("crypto");
const { db } = require("../../db");

const LEAVE_TYPES = ["Annual", "Sick", "Maternity", "Paternity", "Bereavement", "Unpaid", "Other"];
const LEAVE_STATUSES = ["Pending", "Approved", "Rejected", "Cancelled"];

const SELECT_LEAVE = `
  SELECT l.*, e.full_name, e.employee_number, e.department
  FROM leave_requests l JOIN employees e ON e.id = l.employee_id
`;
const listStatement = db.prepare(`
  ${SELECT_LEAVE}
  WHERE (@status IS NULL OR l.status = @status) AND (@employee IS NULL OR l.employee_id = @employee)
  ORDER BY CASE l.status WHEN 'Pending' THEN 0 ELSE 1 END, l.start_date DESC
`);
const getStatement = db.prepare(`${SELECT_LEAVE} WHERE l.id = ?`);
const overlapStatement = db.prepare(`
  SELECT id FROM leave_requests
  WHERE employee_id = @employee AND status IN ('Pending', 'Approved') AND id <> @id
    AND start_date <= @end_date AND end_date >= @start_date
  LIMIT 1
`);
const usedAnnualStatement = db.prepare(`
  SELECT COALESCE(SUM(CASE WHEN status = 'Approved' THEN days ELSE 0 END), 0) AS used,
         COALESCE(SUM(CASE WHEN status = 'Pending' THEN days ELSE 0 END), 0) AS pending
  FROM leave_requests
  WHERE employee_id = @employee AND leave_type = 'Annual' AND substr(start_date, 1, 4) = @year AND id <> @exclude
`);
const balancesStatement = db.prepare(`
  SELECT e.id AS employee_id, e.employee_number, e.full_name, e.department, e.annual_leave_days AS entitlement,
         COALESCE(SUM(CASE WHEN l.status = 'Approved' AND l.leave_type = 'Annual' THEN l.days ELSE 0 END), 0) AS used,
         COALESCE(SUM(CASE WHEN l.status = 'Pending' AND l.leave_type = 'Annual' THEN l.days ELSE 0 END), 0) AS pending,
         COALESCE(SUM(CASE WHEN l.status = 'Approved' AND l.leave_type <> 'Annual' THEN l.days ELSE 0 END), 0) AS other_leave
  FROM employees e
  LEFT JOIN leave_requests l ON l.employee_id = e.id AND substr(l.start_date, 1, 4) = @year
  WHERE e.status <> 'Inactive'
  GROUP BY e.id
  ORDER BY lower(e.full_name)
`);
const onLeaveTodayStatement = db.prepare(`
  ${SELECT_LEAVE} WHERE l.status = 'Approved' AND l.start_date <= @date AND l.end_date >= @date
  ORDER BY lower(e.full_name)
`);
const employeeStatement = db.prepare("SELECT id, annual_leave_days, status FROM employees WHERE id = ?");
const insertStatement = db.prepare(`
  INSERT INTO leave_requests (id, employee_id, leave_type, start_date, end_date, days, reason, status, requested_by, created_at, updated_at)
  VALUES (@id, @employee_id, @leave_type, @start_date, @end_date, @days, @reason, 'Pending', @requested_by, @now, @now)
`);
const decideStatement = db.prepare(`
  UPDATE leave_requests SET status = @status, decided_by = @decided_by, decided_at = @now, decision_note = @note, updated_at = @now
  WHERE id = @id AND status = @expected
`);
const deleteStatement = db.prepare("DELETE FROM leave_requests WHERE id = ?");

function leaveError(message, code = "LEAVE_CONFLICT", status = 409) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

/** Working days (Monday–Friday) between two dates, inclusive. */
function workingDays(startDate, endDate) {
  let count = 0;
  const cursor = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  while (cursor <= end) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

async function annualBalance(employeeId, year, excludeId = "") {
  const employee = await employeeStatement.get(employeeId);
  const usage = await usedAnnualStatement.get({ employee: employeeId, year, exclude: excludeId });
  return {
    entitlement: employee?.annual_leave_days ?? 0,
    used: usage.used,
    pending: usage.pending,
    remaining: (employee?.annual_leave_days ?? 0) - usage.used,
  };
}

async function listLeave({ status = null, employeeId = null } = {}) {
  return await listStatement.all({ status, employee: employeeId });
}

async function getLeave(id) {
  const row = await getStatement.get(id);
  if (!row) return null;
  return { ...row, balance: row.leave_type === "Annual" ? await annualBalance(row.employee_id, row.start_date.slice(0, 4), row.id) : null };
}

async function assertNoOverlap({ id = "", employeeId, startDate, endDate }) {
  if (await overlapStatement.get({ id, employee: employeeId, start_date: startDate, end_date: endDate })) {
    throw leaveError("This employee already has pending or approved leave overlapping those dates.");
  }
}

async function createLeave(fields, { actorEmail = "" } = {}) {
  if (fields.start_date.slice(0, 4) !== fields.end_date.slice(0, 4)) {
    throw leaveError("Leave cannot span two calendar years. Split it into two requests.", "LEAVE_INVALID", 400);
  }
  const days = workingDays(fields.start_date, fields.end_date);
  if (days === 0) throw leaveError("The selected dates contain no working days (Monday–Friday).", "LEAVE_INVALID", 400);
  await assertNoOverlap({ employeeId: fields.employee_id, startDate: fields.start_date, endDate: fields.end_date });
  const id = randomUUID();
  await insertStatement.run({ id, ...fields, days, requested_by: actorEmail, now: new Date().toISOString() });
  return await getLeave(id);
}

const TRANSITIONS = { Pending: ["Approved", "Rejected", "Cancelled"], Approved: ["Cancelled"], Rejected: [], Cancelled: [] };

async function decideLeave(id, nextStatus, { actorEmail = "", note = "" } = {}) {
  const row = await getStatement.get(id);
  if (!row) return null;
  if (!TRANSITIONS[row.status].includes(nextStatus)) {
    throw leaveError(`Leave cannot move from ${row.status} to ${nextStatus}.`);
  }
  if (nextStatus === "Rejected" && !note.trim()) throw leaveError("Give a reason when rejecting leave.", "LEAVE_INVALID", 400);
  if (nextStatus === "Approved") {
    await assertNoOverlap({ id, employeeId: row.employee_id, startDate: row.start_date, endDate: row.end_date });
    if (row.leave_type === "Annual") {
      const balance = await annualBalance(row.employee_id, row.start_date.slice(0, 4), id);
      if (row.days > balance.remaining) {
        throw leaveError(`Not enough annual leave: ${balance.remaining} day(s) remaining, ${row.days} requested.`);
      }
    }
  }
  const result = await decideStatement.run({
    id,
    status: nextStatus,
    expected: row.status,
    decided_by: actorEmail,
    note: note.trim(),
    now: new Date().toISOString(),
  });
  if (result.changes !== 1) throw leaveError("The leave request changed. Reload and try again.");
  return await getLeave(id);
}

async function deleteLeave(id) {
  const leave = await getLeave(id);
  if (!leave) return null;
  await deleteStatement.run(id);
  return leave;
}

async function listBalances(year) {
  return (await balancesStatement.all({ year })).map((row) => ({ ...row, remaining: row.entitlement - row.used }));
}

async function listOnLeave(date) {
  return await onLeaveTodayStatement.all({ date });
}

// Mutations run atomically (see db.atomic).
module.exports = {
  LEAVE_TYPES,
  LEAVE_STATUSES,
  workingDays,
  listLeave,
  getLeave,
  createLeave: db.atomic(createLeave),
  decideLeave: db.atomic(decideLeave),
  deleteLeave: db.atomic(deleteLeave),
  listBalances,
  listOnLeave,
};
