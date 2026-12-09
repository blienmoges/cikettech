const express = require("express");
const { db } = require("../../db");
const {
  listWarehouses,
  getWarehouseDetails,
  getWarehouse,
  createWarehouse,
  updateWarehouse,
  deleteWarehouse,
  transferStock,
  listTransfers,
} = require("../../data/admin/warehouses");
const { text } = require("../../utils/validation");

const router = express.Router();
const inventoryItemExists = db.prepare("SELECT 1 FROM inventory_items WHERE id = ?");
const activeWarehouseExists = db.prepare("SELECT 1 FROM warehouses WHERE id = ? AND is_active = 1");

function validate(body, existing) {
  const errors = [];
  const values = {};
  const name = text(errors, body.name === undefined ? existing?.name : body.name, "Warehouse name", { required: true, max: 120 });
  if (name !== undefined) values.name = name;
  const code = text(errors, body.code === undefined ? existing?.code : body.code, "Code", { required: true, max: 20 });
  if (code !== undefined) {
    if (code && !/^[A-Za-z0-9_-]+$/.test(code)) errors.push("Code can contain only letters, numbers, dashes, and underscores.");
    else values.code = code.toUpperCase();
  }
  const location = text(errors, body.location === undefined ? existing?.location ?? "" : body.location, "Location", { max: 500 });
  if (location !== undefined) values.location = location;
  for (const flag of ["is_active", "is_default"]) {
    if (body[flag] === undefined) continue;
    if (typeof body[flag] !== "boolean") errors.push(`${flag.replace("_", " ")} must be true or false.`);
    else values[flag] = body[flag];
  }
  return { errors, values };
}

function respond(error, res) {
  if (error.code === "DB_UNIQUE") {
    return res.status(409).json({ error: "A warehouse with that name or code already exists." });
  }
  if (["WAREHOUSE_DEFAULT", "WAREHOUSE_HAS_STOCK", "WAREHOUSE_IN_USE", "STOCK_INSUFFICIENT", "INVENTORY_QUANTITY_OVERFLOW"].includes(error.code)) {
    return res.status(409).json({ error: error.message });
  }
  throw error;
}

router.get("/", async (req, res) => {
  res.json(await listWarehouses());
});

router.get("/transfers", async (req, res) => {
  const warehouseId = typeof req.query.warehouse_id === "string" ? req.query.warehouse_id : null;
  res.json(await listTransfers({ warehouseId }));
});

router.post("/transfers", async (req, res) => {
  const body = req.body || {};
  const errors = [];
  if (typeof body.inventory_item_id !== "string" || !await inventoryItemExists.get(body.inventory_item_id)) {
    errors.push("Select an inventory item.");
  }
  for (const [field, label] of [["from_warehouse_id", "Source"], ["to_warehouse_id", "Destination"]]) {
    if (typeof body[field] !== "string" || !await activeWarehouseExists.get(body[field])) errors.push(`${label} must be an active warehouse.`);
  }
  if (body.from_warehouse_id && body.from_warehouse_id === body.to_warehouse_id) {
    errors.push("Source and destination warehouses must be different.");
  }
  if (!Number.isSafeInteger(body.quantity) || body.quantity <= 0) errors.push("Quantity must be a positive whole number.");
  const note = text(errors, body.note ?? "", "Note", { max: 1000 });
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.locals.auditAction = "STOCK_TRANSFER";
    const transfer = await transferStock({
      inventoryItemId: body.inventory_item_id,
      fromWarehouseId: body.from_warehouse_id,
      toWarehouseId: body.to_warehouse_id,
      quantity: body.quantity,
      note,
    }, { actorEmail: req.user.email });
    res.locals.auditEntityId = transfer.id;
    res.status(201).json(transfer);
  } catch (error) {
    return respond(error, res);
  }
});

router.post("/", async (req, res) => {
  const { errors, values } = await validate(req.body || {});
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.status(201).json(await createWarehouse(values));
  } catch (error) {
    return respond(error, res);
  }
});

router.get("/:id", async (req, res) => {
  const warehouse = await getWarehouseDetails(req.params.id);
  if (!warehouse) return res.status(404).json({ error: "Warehouse not found." });
  res.json(warehouse);
});

async function handleUpdate(req, res) {
  const existing = await getWarehouse(req.params.id);
  if (!existing) return res.status(404).json({ error: "Warehouse not found." });
  const { errors, values } = await validate(req.body || {}, existing);
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.json(await updateWarehouse(req.params.id, values));
  } catch (error) {
    return respond(error, res);
  }
}

router.put("/:id", handleUpdate);
router.patch("/:id", handleUpdate);

router.delete("/:id", async (req, res) => {
  if (req.user?.role !== "Administrator") {
    return res.status(403).json({ error: "Only Administrators can delete warehouses." });
  }
  try {
    const warehouse = await deleteWarehouse(req.params.id);
    if (!warehouse) return res.status(404).json({ error: "Warehouse not found." });
    res.json({ message: "Deleted.", warehouse });
  } catch (error) {
    return respond(error, res);
  }
});

module.exports = router;
