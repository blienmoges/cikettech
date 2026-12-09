const express = require("express");
const {
  EMPLOYEE_STATUSES,
  listEmployees,
  getEmployee,
  createEmployee,
  updateEmployee,
  deleteEmployee,
} = require("../../data/admin/employees");
const { can } = require("../../utils/permissions");
const { isForeignKeyError } = require("../../utils/dbErrors");
const { money } = require("../../utils/validation");

/** Salaries are visible only to roles allowed to see pay (Administrator, HR, Accountant). */
function present(employee, role) {
  if (!employee || can(role, "view_salaries")) return employee;
  const { base_salary: _salary, ...rest } = employee;
  return rest;
}

const router = express.Router();
const fields = ["employee_number", "full_name", "email", "phone", "job_title", "department", "hire_date", "status", "notes"];

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validate(body, existing, role) {
  const errors = [];
  const values = {};
  if (can(role, "view_salaries")) {
    const salary = body.base_salary === undefined ? existing?.base_salary ?? 0 : body.base_salary;
    const salaryMinor = money(errors, salary, "Base salary");
    if (salaryMinor !== undefined) values.base_salary_minor = salaryMinor;
  }
  const leaveDays = body.annual_leave_days === undefined ? existing?.annual_leave_days ?? 16 : body.annual_leave_days;
  if (!Number.isSafeInteger(leaveDays) || leaveDays < 0 || leaveDays > 365) {
    errors.push("Annual leave days must be a whole number between 0 and 365.");
  } else {
    values.annual_leave_days = leaveDays;
  }
  for (const field of fields) {
    const value = body[field] === undefined && existing ? existing[field] : body[field];
    if (field === "employee_number" || field === "full_name") {
      const label = field === "employee_number" ? "Employee number" : "Full name";
      if (typeof value !== "string" || !value.trim()) {
        errors.push(`${label} is required.`);
      } else if (value.trim().length > 100) {
        errors.push(`${label} must be 100 characters or fewer.`);
      } else {
        values[field] = value.trim();
      }
      continue;
    }
    if (field === "status") {
      const status = value === undefined ? "Active" : value;
      if (!EMPLOYEE_STATUSES.includes(status)) {
        errors.push(`Status must be one of: ${EMPLOYEE_STATUSES.join(", ")}.`);
      } else {
        values[field] = status;
      }
      continue;
    }
    if (field === "hire_date") {
      if (value === undefined || value === null || value === "") {
        values[field] = null;
      } else if (!isValidDate(value)) {
        errors.push("Hire date must be a valid date in YYYY-MM-DD format.");
      } else {
        values[field] = value;
      }
      continue;
    }
    const text = value === undefined || value === null ? "" : value;
    const maxLength = field === "notes" ? 5000 : 254;
    if (typeof text !== "string") {
      errors.push(`${field.replace("_", " ")} must be text.`);
    } else if (text.length > maxLength) {
      errors.push(`${field.replace("_", " ")} must be ${maxLength} characters or fewer.`);
    } else {
      values[field] = text.trim();
    }
  }
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    errors.push("A valid email address is required.");
  }
  return { errors, values };
}

function isDuplicateEmployeeNumber(error) {
  return error.code === "DB_UNIQUE" && error.constraint === "employees_employee_number_key";
}

router.get("/", async (req, res) => {
  res.json((await listEmployees()).map((employee) => present(employee, req.user.role)));
});

router.post("/", async (req, res) => {
  const { errors, values } = await validate(req.body || {}, undefined, req.user.role);
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.status(201).json(present(await createEmployee(values), req.user.role));
  } catch (error) {
    if (isDuplicateEmployeeNumber(error)) return res.status(409).json({ error: "An employee with that employee number already exists." });
    throw error;
  }
});

router.get("/:id", async (req, res) => {
  const employee = await getEmployee(req.params.id);
  if (!employee) return res.status(404).json({ error: "Employee not found." });
  res.json(present(employee, req.user.role));
});

async function handleUpdate(req, res) {
  const existing = await getEmployee(req.params.id);
  if (!existing) return res.status(404).json({ error: "Employee not found." });
  const { errors, values } = await validate(req.body || {}, existing, req.user.role);
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.json(present(await updateEmployee(req.params.id, values), req.user.role));
  } catch (error) {
    if (isDuplicateEmployeeNumber(error)) return res.status(409).json({ error: "An employee with that employee number already exists." });
    throw error;
  }
}

router.put("/:id", handleUpdate);
router.patch("/:id", handleUpdate);

router.delete("/:id", async (req, res) => {
  if (req.user?.role !== "Administrator") {
    return res.status(403).json({ error: "Only Administrators can delete employees." });
  }
  let employee;
  try {
    employee = await deleteEmployee(req.params.id);
  } catch (error) {
    if (isForeignKeyError(error)) {
      return res.status(409).json({ error: "Employees with attendance, leave, or payroll records cannot be deleted. Mark them Inactive instead." });
    }
    throw error;
  }
  if (!employee) return res.status(404).json({ error: "Employee not found." });
  res.json({ message: "Deleted.", employee: present(employee, req.user.role) });
});

module.exports = router;
