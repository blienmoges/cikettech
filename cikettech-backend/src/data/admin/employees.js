const { randomUUID } = require("crypto");
const { db } = require("../../db");

const EMPLOYEE_STATUSES = ["Active", "On Leave", "Inactive"];
const listStatement = db.prepare(`
  SELECT * FROM employees
  ORDER BY CASE status WHEN 'Active' THEN 0 WHEN 'On Leave' THEN 1 ELSE 2 END,
           full_name COLLATE NOCASE
`);
const getStatement = db.prepare("SELECT * FROM employees WHERE id = ?");
const insertStatement = db.prepare(`
  INSERT INTO employees (
    id, employee_number, full_name, email, phone, job_title, department,
    hire_date, status, notes, base_salary_minor, annual_leave_days, created_at, updated_at
  ) VALUES (
    @id, @employee_number, @full_name, @email, @phone, @job_title, @department,
    @hire_date, @status, @notes, @base_salary_minor, @annual_leave_days, @created_at, @updated_at
  )
`);
const updateStatement = db.prepare(`
  UPDATE employees
  SET employee_number = @employee_number, full_name = @full_name, email = @email,
      phone = @phone, job_title = @job_title, department = @department,
      hire_date = @hire_date, status = @status, notes = @notes, base_salary_minor = @base_salary_minor,
      annual_leave_days = @annual_leave_days, updated_at = @updated_at
  WHERE id = @id
`);
const deleteStatement = db.prepare("DELETE FROM employees WHERE id = ?");

function decode(row) {
  if (!row) return null;
  const { base_salary_minor: baseSalaryMinor, ...rest } = row;
  return { ...rest, base_salary: (baseSalaryMinor || 0) / 100 };
}

function encode(employee) {
  const { base_salary: baseSalary, ...rest } = employee;
  return {
    ...rest,
    base_salary_minor: employee.base_salary_minor ?? Math.round((baseSalary || 0) * 100),
    annual_leave_days: employee.annual_leave_days ?? 16,
  };
}

function listEmployees() {
  return listStatement.all().map(decode);
}

function getEmployee(id) {
  return decode(getStatement.get(id));
}

function createEmployee(fields) {
  const now = new Date().toISOString();
  const employee = {
    id: randomUUID(),
    ...fields,
    created_at: now,
    updated_at: now,
  };
  insertStatement.run(encode(employee));
  return getEmployee(employee.id);
}

function updateEmployee(id, fields) {
  const existing = getEmployee(id);
  if (!existing) return null;
  const employee = { ...existing, ...fields, updated_at: new Date().toISOString() };
  delete employee.base_salary_minor;
  if (fields.base_salary_minor !== undefined) employee.base_salary = fields.base_salary_minor / 100;
  updateStatement.run(encode(employee));
  return getEmployee(id);
}

function deleteEmployee(id) {
  const employee = getEmployee(id);
  if (!employee) return null;
  deleteStatement.run(id);
  return employee;
}

module.exports = {
  EMPLOYEE_STATUSES,
  listEmployees,
  getEmployee,
  createEmployee,
  updateEmployee,
  deleteEmployee,
};
