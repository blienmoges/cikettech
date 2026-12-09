const express = require("express");
const { isForeignKeyError } = require("../../utils/dbErrors");
const {
  listSuppliers,
  getSupplier,
  createSupplier,
  updateSupplier,
  deleteSupplier,
} = require("../../data/admin/suppliers");

const router = express.Router();
const textFields = ["supplier_name", "contact_person", "email", "phone", "address"];
const maxLengths = { supplier_name: 200, contact_person: 200, email: 254, phone: 100, address: 1000 };

function validate(body, existing) {
  const errors = [];
  const values = {};
  for (const field of textFields) {
    const value = body[field] === undefined && existing ? existing[field] : body[field];
    if (field === "supplier_name") {
      if (typeof value !== "string" || !value.trim()) {
        errors.push("Supplier name is required.");
        continue;
      }
    } else if (value !== undefined && value !== null && typeof value !== "string") {
      errors.push(`${field.replace("_", " ")} must be text.`);
      continue;
    }
    const text = typeof value === "string" ? value.trim() : "";
    if (text.length > maxLengths[field]) {
      errors.push(`${field.replace("_", " ")} is too long.`);
    } else {
      values[field] = text;
    }
  }

  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    errors.push("A valid email address is required.");
  }

  const supplied = body.products_supplied === undefined && existing
    ? existing.products_supplied
    : body.products_supplied === undefined
      ? []
      : body.products_supplied;
  if (!Array.isArray(supplied) || supplied.some((item) => typeof item !== "string" || !item.trim() || item.trim().length > 200)) {
    errors.push("Products/components supplied must be a list of non-empty names (200 characters or fewer each).");
  } else if (supplied.length > 100) {
    errors.push("A supplier can have at most 100 supplied products/components.");
  } else {
    values.products_supplied = [...new Set(supplied.map((item) => item.trim()))];
  }

  return { errors, values };
}

router.get("/", async (req, res) => {
  res.json(await listSuppliers());
});

router.post("/", async (req, res) => {
  const { errors, values } = await validate(req.body || {});
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  res.status(201).json(await createSupplier(values));
});

router.get("/:id", async (req, res) => {
  const supplier = await getSupplier(req.params.id);
  if (!supplier) return res.status(404).json({ error: "Supplier not found." });
  res.json(supplier);
});

async function handleUpdate(req, res) {
  const existing = await getSupplier(req.params.id);
  if (!existing) return res.status(404).json({ error: "Supplier not found." });
  const { errors, values } = await validate(req.body || {}, existing);
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  res.json(await updateSupplier(req.params.id, values));
}

router.put("/:id", handleUpdate);
router.patch("/:id", handleUpdate);

router.delete("/:id", async (req, res) => {
  if (req.user?.role !== "Administrator") {
    return res.status(403).json({ error: "Only Administrators can delete suppliers." });
  }
  let supplier;
  try {
    supplier = await deleteSupplier(req.params.id);
  } catch (error) {
    if (isForeignKeyError(error)) {
      return res.status(409).json({ error: "Suppliers with purchase records cannot be deleted." });
    }
    throw error;
  }
  if (!supplier) return res.status(404).json({ error: "Supplier not found." });
  res.json({ message: "Deleted.", supplier });
});

module.exports = router;
