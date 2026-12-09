const express = require("express");
const { isForeignKeyError } = require("../../utils/dbErrors");
const {
  CUSTOMER_TYPES,
  listCustomers,
  getCustomer,
  createCustomer,
  updateCustomer,
  deleteCustomer,
} = require("../../data/admin/customers");

const router = express.Router();
const fields = ["full_name", "organization", "email", "phone", "address", "customer_type"];

function validate(body, existing) {
  const errors = [];
  const values = {};
  for (const field of fields) {
    const value = body[field] === undefined && existing ? existing[field] : body[field];
    if (field === "full_name") {
      if (typeof value !== "string" || !value.trim()) errors.push("Full name is required.");
      else if (value.trim().length > 200) errors.push("Full name must be 200 characters or fewer.");
      else values[field] = value.trim();
      continue;
    }
    if (field === "customer_type") {
      const type = value === undefined ? "Business" : value;
      if (!CUSTOMER_TYPES.includes(type)) errors.push(`Customer type must be one of: ${CUSTOMER_TYPES.join(", ")}.`);
      else values[field] = type;
      continue;
    }
    const text = value === undefined || value === null ? "" : value;
    if (typeof text !== "string") {
      errors.push(`${field.replace("_", " ")} must be text.`);
    } else if (text.length > (field === "address" ? 1000 : 254)) {
      errors.push(`${field.replace("_", " ")} is too long.`);
    } else {
      values[field] = text.trim();
    }
  }
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    errors.push("A valid email address is required.");
  }
  return { errors, values };
}

router.get("/", async (req, res) => {
  res.json(await listCustomers());
});

router.post("/", async (req, res) => {
  const { errors, values } = await validate(req.body || {});
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  res.status(201).json(await createCustomer(values));
});

router.get("/:id", async (req, res) => {
  const customer = await getCustomer(req.params.id);
  if (!customer) return res.status(404).json({ error: "Customer not found." });
  res.json(customer);
});

async function handleUpdate(req, res) {
  const existing = await getCustomer(req.params.id);
  if (!existing) return res.status(404).json({ error: "Customer not found." });
  const { errors, values } = await validate(req.body || {}, existing);
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  res.json(await updateCustomer(req.params.id, values));
}

router.put("/:id", handleUpdate);
router.patch("/:id", handleUpdate);

router.delete("/:id", async (req, res) => {
  if (req.user?.role !== "Administrator") {
    return res.status(403).json({ error: "Only Administrators can delete customers." });
  }
  let customer;
  try {
    customer = await deleteCustomer(req.params.id);
  } catch (error) {
    if (isForeignKeyError(error)) {
      return res.status(409).json({ error: "Customers referenced by sales records cannot be deleted." });
    }
    throw error;
  }
  if (!customer) return res.status(404).json({ error: "Customer not found." });
  res.json({ message: "Deleted.", customer });
});

module.exports = router;
