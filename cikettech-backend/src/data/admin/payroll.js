const { randomUUID } = require("crypto");
const { db } = require("../../db");
const { getSettings, incomeTaxMinor } = require("./enterpriseSettings");

const PAYROLL_STATUSES = ["Draft", "Approved", "Paid", "Cancelled"];

const runTotalsSql = `
  SELECT r.*,
         COUNT(l.id) AS employee_count,
         COALESCE(SUM(l.gross_minor), 0) AS gross_minor,
         COALESCE(SUM(l.income_tax_minor), 0) AS tax_minor,
         COALESCE(SUM(l.employee_pension_minor), 0) AS pension_minor,
         COALESCE(SUM(l.other_deductions_minor), 0) AS other_minor,
         COALESCE(SUM(l.net_minor), 0) AS net_minor,
         COALESCE(SUM(l.employer_pension_minor), 0) AS employer_pension_minor
  FROM payroll_runs r LEFT JOIN payroll_lines l ON l.payroll_run_id = r.id
`;
const listStatement = db.prepare(`${runTotalsSql} GROUP BY r.id ORDER BY r.period DESC, r.created_at DESC`);
const getStatement = db.prepare(`${runTotalsSql} WHERE r.id = ? GROUP BY r.id`);
const linesStatement = db.prepare(`
  SELECT l.*, e.full_name, e.employee_number, e.department, e.job_title, e.email
  FROM payroll_lines l JOIN employees e ON e.id = l.employee_id
  WHERE l.payroll_run_id = ?
  ORDER BY e.department COLLATE NOCASE, e.full_name COLLATE NOCASE
`);
const lineStatement = db.prepare("SELECT * FROM payroll_lines WHERE id = ? AND payroll_run_id = ?");
const eligibleEmployeesStatement = db.prepare(`
  SELECT id, base_salary_minor FROM employees
  WHERE status IN ('Active', 'On Leave') AND (hire_date IS NULL OR hire_date <= @period_end)
  ORDER BY full_name COLLATE NOCASE
`);
const insertRunStatement = db.prepare(`
  INSERT INTO payroll_runs (id, period, status, notes, created_by, created_at, updated_at)
  VALUES (@id, @period, 'Draft', @notes, @created_by, @now, @now)
`);
const insertLineStatement = db.prepare(`
  INSERT INTO payroll_lines (id, payroll_run_id, employee_id, base_salary_minor, allowances_minor, overtime_minor,
    gross_minor, income_tax_minor, employee_pension_minor, other_deductions_minor, net_minor, employer_pension_minor)
  VALUES (@id, @payroll_run_id, @employee_id, @base_salary_minor, @allowances_minor, @overtime_minor,
    @gross_minor, @income_tax_minor, @employee_pension_minor, @other_deductions_minor, @net_minor, @employer_pension_minor)
`);
const updateLineStatement = db.prepare(`
  UPDATE payroll_lines SET base_salary_minor = @base_salary_minor, allowances_minor = @allowances_minor,
    overtime_minor = @overtime_minor, gross_minor = @gross_minor, income_tax_minor = @income_tax_minor,
    employee_pension_minor = @employee_pension_minor, other_deductions_minor = @other_deductions_minor,
    net_minor = @net_minor, employer_pension_minor = @employer_pension_minor
  WHERE id = @id
`);
const updateRunStatement = db.prepare(`
  UPDATE payroll_runs SET status = @status, pay_date = @pay_date, approved_by = @approved_by, approved_at = @approved_at,
    paid_by = @paid_by, paid_at = @paid_at, updated_at = @now
  WHERE id = @id AND status = @expected
`);
const touchRunStatement = db.prepare("UPDATE payroll_runs SET updated_at = ? WHERE id = ?");
const deleteRunStatement = db.prepare("DELETE FROM payroll_runs WHERE id = ?");

function payrollError(message, code = "PAYROLL_CONFLICT", status = 409) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

const amount = (minor) => (minor || 0) / 100;

/** Gross = base + allowances + overtime. Pension is on base salary; income tax on gross. */
function computeLine({ base_salary_minor: base, allowances_minor: allowances = 0, overtime_minor: overtime = 0, other_deductions_minor: other = 0 }, settings = getSettings()) {
  const gross = base + allowances + overtime;
  const tax = incomeTaxMinor(gross, settings.income_tax_brackets);
  const employeePension = Math.round((base * Number(settings.employee_pension_rate || 0)) / 100);
  const employerPension = Math.round((base * Number(settings.employer_pension_rate || 0)) / 100);
  const net = gross - tax - employeePension - other;
  return {
    base_salary_minor: base,
    allowances_minor: allowances,
    overtime_minor: overtime,
    gross_minor: gross,
    income_tax_minor: tax,
    employee_pension_minor: employeePension,
    other_deductions_minor: other,
    net_minor: net,
    employer_pension_minor: employerPension,
  };
}

function decodeLine(row) {
  return {
    id: row.id,
    employee_id: row.employee_id,
    full_name: row.full_name,
    employee_number: row.employee_number,
    department: row.department,
    job_title: row.job_title,
    email: row.email,
    base_salary: amount(row.base_salary_minor),
    allowances: amount(row.allowances_minor),
    overtime: amount(row.overtime_minor),
    gross: amount(row.gross_minor),
    income_tax: amount(row.income_tax_minor),
    employee_pension: amount(row.employee_pension_minor),
    other_deductions: amount(row.other_deductions_minor),
    net: amount(row.net_minor),
    employer_pension: amount(row.employer_pension_minor),
  };
}

function decodeRun(row) {
  return {
    id: row.id,
    period: row.period,
    status: row.status,
    pay_date: row.pay_date,
    notes: row.notes,
    created_by: row.created_by,
    approved_by: row.approved_by,
    approved_at: row.approved_at,
    paid_by: row.paid_by,
    paid_at: row.paid_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    employee_count: row.employee_count,
    totals: {
      gross: amount(row.gross_minor),
      income_tax: amount(row.tax_minor),
      employee_pension: amount(row.pension_minor),
      other_deductions: amount(row.other_minor),
      net: amount(row.net_minor),
      employer_pension: amount(row.employer_pension_minor),
      employer_cost: amount(row.gross_minor + row.employer_pension_minor),
    },
  };
}

function listRuns() {
  return listStatement.all().map(decodeRun);
}

function getRun(id) {
  const row = getStatement.get(id);
  if (!row) return null;
  return { ...decodeRun(row), lines: linesStatement.all(id).map(decodeLine) };
}

function periodEnd(period) {
  const [year, month] = period.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

function createRun({ period, notes = "" }, { actorEmail = "" } = {}) {
  const settings = getSettings();
  const employees = eligibleEmployeesStatement.all({ period_end: periodEnd(period) });
  if (employees.length === 0) throw payrollError("There are no active employees to pay for this period.", "PAYROLL_EMPTY", 400);
  const id = randomUUID();
  const now = new Date().toISOString();
  db.transaction(() => {
    insertRunStatement.run({ id, period, notes, created_by: actorEmail, now });
    for (const employee of employees) {
      insertLineStatement.run({
        id: randomUUID(),
        payroll_run_id: id,
        employee_id: employee.id,
        ...computeLine({ base_salary_minor: employee.base_salary_minor }, settings),
      });
    }
  })();
  return getRun(id);
}

function updateLine(runId, lineId, fields) {
  const run = getStatement.get(runId);
  if (!run) return null;
  if (run.status !== "Draft") throw payrollError("Only draft payroll runs can be edited.");
  const line = lineStatement.get(lineId, runId);
  if (!line) return null;
  const computed = computeLine({ ...line, ...fields });
  if (computed.net_minor < 0) throw payrollError("Deductions cannot exceed gross pay.", "PAYROLL_NEGATIVE", 400);
  db.transaction(() => {
    updateLineStatement.run({ id: lineId, ...computed });
    touchRunStatement.run(new Date().toISOString(), runId);
  })();
  return getRun(runId);
}

/** Recalculate every line in a draft run with current settings (tax brackets, pension rates). */
function recalculateRun(runId) {
  const run = getStatement.get(runId);
  if (!run) return null;
  if (run.status !== "Draft") throw payrollError("Only draft payroll runs can be recalculated.");
  const settings = getSettings();
  db.transaction(() => {
    for (const line of linesStatement.all(runId)) {
      const computed = computeLine(line, settings);
      if (computed.net_minor < 0) throw payrollError(`Deductions exceed gross pay for ${line.full_name}.`, "PAYROLL_NEGATIVE", 400);
      updateLineStatement.run({ id: line.id, ...computed });
    }
    touchRunStatement.run(new Date().toISOString(), runId);
  })();
  return getRun(runId);
}

const TRANSITIONS = {
  Draft: ["Approved", "Cancelled"],
  Approved: ["Paid", "Draft", "Cancelled"],
  Paid: [],
  Cancelled: [],
};

function changeRunStatus(id, nextStatus, { actorEmail = "", payDate = null } = {}) {
  const run = getStatement.get(id);
  if (!run) return null;
  if (!TRANSITIONS[run.status].includes(nextStatus)) {
    throw payrollError(`A payroll run cannot move from ${run.status} to ${nextStatus}.`);
  }
  if (nextStatus === "Approved" && run.employee_count === 0) throw payrollError("A payroll run needs at least one employee.");
  const now = new Date().toISOString();
  const next = {
    id,
    expected: run.status,
    status: nextStatus,
    pay_date: run.pay_date,
    approved_by: run.approved_by,
    approved_at: run.approved_at,
    paid_by: run.paid_by,
    paid_at: run.paid_at,
    now,
  };
  if (nextStatus === "Approved") Object.assign(next, { approved_by: actorEmail, approved_at: now });
  if (nextStatus === "Draft") Object.assign(next, { approved_by: null, approved_at: null });
  if (nextStatus === "Paid") Object.assign(next, { paid_by: actorEmail, paid_at: now, pay_date: payDate });
  if (updateRunStatement.run(next).changes !== 1) throw payrollError("The payroll run changed. Reload and try again.");
  return getRun(id);
}

function deleteRun(id) {
  const run = getRun(id);
  if (!run) return null;
  if (!["Draft", "Cancelled"].includes(run.status)) {
    throw payrollError("Only draft or cancelled payroll runs can be deleted.");
  }
  deleteRunStatement.run(id);
  return run;
}

module.exports = {
  PAYROLL_STATUSES,
  computeLine,
  listRuns,
  getRun,
  createRun,
  updateLine,
  recalculateRun,
  changeRunStatus,
  deleteRun,
};
