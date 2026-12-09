const express = require("express");
const { isForeignKeyError } = require("../../utils/dbErrors");
const { db } = require("../../db");
const {
  BUSINESS_PROJECT_STATUSES,
  listBusinessProjects,
  getBusinessProject,
  createBusinessProject,
  updateBusinessProject,
  deleteBusinessProject,
} = require("../../data/admin/businessProjects");

const router = express.Router();
const MAX_BUDGET = Number.MAX_SAFE_INTEGER / 100;
const customerExists = db.prepare("SELECT 1 FROM customers WHERE id = ?");

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function validate(body, existing) {
  const errors = [];
  const values = {};
  const name = body.project_name === undefined && existing ? existing.project_name : body.project_name;
  if (typeof name !== "string" || !name.trim()) {
    errors.push("Project name is required.");
  } else if (name.trim().length > 200) {
    errors.push("Project name must be 200 characters or fewer.");
  } else {
    values.project_name = name.trim();
  }

  const customerId = body.customer_id === undefined && existing
    ? existing.customer_id
    : body.customer_id === "" || body.customer_id === undefined
      ? null
      : body.customer_id;
  if (customerId !== null && typeof customerId !== "string") {
    errors.push("Customer is invalid.");
  } else if (customerId && !await customerExists.get(customerId)) {
    errors.push("Select an existing customer.");
  } else {
    values.customer_id = customerId;
  }

  const description = body.description === undefined && existing ? existing.description : body.description ?? "";
  if (typeof description !== "string") {
    errors.push("Description must be text.");
  } else if (description.length > 5000) {
    errors.push("Description must be 5000 characters or fewer.");
  } else {
    values.description = description.trim();
  }

  const status = body.status === undefined && existing ? existing.status : body.status ?? "Planned";
  if (!BUSINESS_PROJECT_STATUSES.includes(status)) {
    errors.push(`Status must be one of: ${BUSINESS_PROJECT_STATUSES.join(", ")}.`);
  } else {
    values.status = status;
  }

  for (const field of ["start_date", "target_date"]) {
    const raw = body[field] === undefined && existing ? existing[field] : body[field] ?? null;
    if (raw === "" || raw === null) {
      values[field] = null;
    } else if (!isValidDate(raw)) {
      errors.push(`${field === "start_date" ? "Start date" : "Target date"} must be a valid date in YYYY-MM-DD format.`);
    } else {
      values[field] = raw;
    }
  }
  if (values.start_date && values.target_date && values.target_date < values.start_date) {
    errors.push("Target date cannot be before the start date.");
  }

  const budget = body.budget === undefined && existing ? existing.budget : body.budget ?? null;
  if (budget === "" || budget === null) {
    values.budget = null;
  } else if (
    typeof budget !== "number" ||
    !Number.isFinite(budget) ||
    budget < 0 ||
    budget > MAX_BUDGET ||
    Math.abs(budget * 100 - Math.round(budget * 100)) > 1e-7
  ) {
    errors.push("Budget must be a non-negative amount with at most 2 decimal places.");
  } else {
    values.budget = budget;
  }
  return { errors, values };
}

function respondWithProjectError(error, res) {
  if (isForeignKeyError(error)) {
    return res.status(400).json({ error: "The selected customer is no longer available." });
  }
  if (error.code === "DB_CHECK") {
    return res.status(400).json({ error: "The project dates or budget are invalid." });
  }
  throw error;
}

router.get("/", async (req, res) => {
  res.json(await listBusinessProjects());
});

router.post("/", async (req, res) => {
  const { errors, values } = await validate(req.body || {});
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.status(201).json(await createBusinessProject(values));
  } catch (error) {
    return respondWithProjectError(error, res);
  }
});

router.get("/:id", async (req, res) => {
  const project = await getBusinessProject(req.params.id);
  if (!project) return res.status(404).json({ error: "Business project not found." });
  res.json(project);
});

async function handleUpdate(req, res) {
  const existing = await getBusinessProject(req.params.id);
  if (!existing) return res.status(404).json({ error: "Business project not found." });
  const { errors, values } = await validate(req.body || {}, existing);
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.json(await updateBusinessProject(req.params.id, values));
  } catch (error) {
    return respondWithProjectError(error, res);
  }
}

router.put("/:id", handleUpdate);
router.patch("/:id", handleUpdate);

router.delete("/:id", async (req, res) => {
  if (req.user?.role !== "Administrator") {
    return res.status(403).json({ error: "Only Administrators can delete business projects." });
  }
  const project = await deleteBusinessProject(req.params.id);
  if (!project) return res.status(404).json({ error: "Business project not found." });
  res.json({ message: "Deleted.", project });
});

module.exports = router;
