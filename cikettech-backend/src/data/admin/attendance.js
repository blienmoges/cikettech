const { randomUUID } = require("crypto");
const { db } = require("../../db");

const ATTENDANCE_STATUSES = ["Present", "Late", "Half Day", "Remote", "Absent", "On Leave"];

const registerStatement = db.prepare(`
  SELECT e.id AS employee_id, e.employee_number, e.full_name, e.department, e.job_title, e.status AS employee_status,
         a.id, a.status, a.check_in, a.check_out, a.notes, a.recorded_by, a.updated_at
  FROM employees e
  LEFT JOIN attendance_records a ON a.employee_id = e.id AND a.attendance_date = @date
  WHERE e.status <> 'Inactive' OR a.id IS NOT NULL
  ORDER BY lower(e.department), lower(e.full_name)
`);
const recordsStatement = db.prepare(`
  SELECT a.*, e.full_name, e.employee_number, e.department
  FROM attendance_records a JOIN employees e ON e.id = a.employee_id
  WHERE (@employee IS NULL OR a.employee_id = @employee)
    AND (@from_date IS NULL OR a.attendance_date >= @from_date)
    AND (@to_date IS NULL OR a.attendance_date <= @to_date)
  ORDER BY a.attendance_date DESC, lower(e.full_name)
  LIMIT 5000
`);
const summaryStatement = db.prepare(`
  SELECT e.id AS employee_id, e.employee_number, e.full_name, e.department, a.status, COUNT(a.id) AS days
  FROM employees e
  JOIN attendance_records a ON a.employee_id = e.id
  WHERE a.attendance_date >= @from_date AND a.attendance_date <= @to_date
  GROUP BY e.id, a.status
  ORDER BY lower(e.full_name)
`);
const upsertStatement = db.prepare(`
  INSERT INTO attendance_records (id, employee_id, attendance_date, status, check_in, check_out, notes, recorded_by, created_at, updated_at)
  VALUES (@id, @employee_id, @attendance_date, @status, @check_in, @check_out, @notes, @recorded_by, @now, @now)
  ON CONFLICT(employee_id, attendance_date) DO UPDATE SET
    status = excluded.status, check_in = excluded.check_in, check_out = excluded.check_out,
    notes = excluded.notes, recorded_by = excluded.recorded_by, updated_at = excluded.updated_at
`);
const deleteStatement = db.prepare("DELETE FROM attendance_records WHERE employee_id = ? AND attendance_date = ?");

async function getRegister(date) {
  return await registerStatement.all({ date });
}

async function listRecords({ employeeId = null, fromDate = null, toDate = null } = {}) {
  return await recordsStatement.all({ employee: employeeId, from_date: fromDate, to_date: toDate });
}

/** records: [{ employee_id, status | null, check_in, check_out, notes }] — a null status clears the day. */
async function saveRegister(date, records, { actorEmail = "" } = {}) {
  const now = new Date().toISOString();
  await db.transaction(async () => {
    for (const record of records) {
      if (!record.status) {
        await deleteStatement.run(record.employee_id, date);
        continue;
      }
      await upsertStatement.run({
        id: randomUUID(),
        employee_id: record.employee_id,
        attendance_date: date,
        status: record.status,
        check_in: record.check_in || null,
        check_out: record.check_out || null,
        notes: record.notes || "",
        recorded_by: actorEmail,
        now,
      });
    }
  })();
  return await getRegister(date);
}

async function getMonthlySummary(month) {
  const fromDate = `${month}-01`;
  const toDate = `${month}-31`;
  const employees = new Map();
  for (const row of await summaryStatement.all({ from_date: fromDate, to_date: toDate })) {
    if (!employees.has(row.employee_id)) {
      employees.set(row.employee_id, {
        employee_id: row.employee_id,
        employee_number: row.employee_number,
        full_name: row.full_name,
        department: row.department,
        counts: Object.fromEntries(ATTENDANCE_STATUSES.map((status) => [status, 0])),
        recorded_days: 0,
      });
    }
    const entry = employees.get(row.employee_id);
    entry.counts[row.status] = row.days;
    entry.recorded_days += row.days;
  }
  return { month, statuses: ATTENDANCE_STATUSES, employees: [...employees.values()] };
}

// Mutations run atomically (see db.atomic).
module.exports = {
  ATTENDANCE_STATUSES,
  getRegister,
  listRecords,
  saveRegister: db.atomic(saveRegister),
  getMonthlySummary,
};
