const express = require("express");
const { isForeignKeyError } = require("../../utils/dbErrors");
const { db } = require("../../db");
const { canWrite } = require("../../utils/permissions");
const {
  ITEM_TYPES,
  listInventory,
  getInventoryItem,
  getInventoryItemDetails,
  createInventoryItem,
  updateInventoryItem,
  adjustStock,
  deleteInventoryItem,
  listStockAlerts,
} = require("../../data/admin/inventory");
const { createPurchase } = require("../../data/admin/purchases");
const { today } = require("../../utils/validation");

const router = express.Router();
const supplierExists = db.prepare("SELECT 1 FROM suppliers WHERE id = ?");
const activeWarehouseExists = db.prepare("SELECT 1 FROM warehouses WHERE id = ? AND is_active = 1");

async function validate(body, existing) {
  const errors = [];
  const values = {};
  for (const field of ["item_name", "sku"]) {
    const value = body[field] === undefined && existing ? existing[field] : body[field];
    const label = field === "item_name" ? "Item name" : "SKU";
    if (typeof value !== "string" || !value.trim()) errors.push(`${label} is required.`);
    else if (value.trim().length > 200) errors.push(`${label} must be 200 characters or fewer.`);
    else values[field] = value.trim();
  }

  const type = body.item_type === undefined ? existing?.item_type ?? "Product" : body.item_type;
  if (!ITEM_TYPES.includes(type)) errors.push(`Item type must be one of: ${ITEM_TYPES.join(", ")}.`);
  else values.item_type = type;

  const counts = { quantity: "Quantity", minimum_quantity: "Minimum quantity", reorder_quantity: "Reorder quantity" };
  for (const [field, label] of Object.entries(counts)) {
    const value = body[field] === undefined ? existing?.[field] ?? 0 : body[field];
    if (!Number.isSafeInteger(value) || value < 0) errors.push(`${label} must be a non-negative integer.`);
    else values[field] = value;
  }

  const unitCost = body.unit_cost === undefined ? existing?.unit_cost ?? 0 : body.unit_cost;
  if (typeof unitCost !== "number" || !Number.isFinite(unitCost) || unitCost < 0 || unitCost > Number.MAX_SAFE_INTEGER / 100) {
    errors.push("Unit cost must be a non-negative amount.");
  } else if (Math.abs(unitCost * 100 - Math.round(unitCost * 100)) > 1e-7) {
    errors.push("Unit cost can have at most 2 decimal places.");
  } else {
    values.unit_cost_minor = Math.round(unitCost * 100);
  }

  const supplierId = body.preferred_supplier_id === undefined
    ? existing?.preferred_supplier_id ?? null
    : body.preferred_supplier_id || null;
  if (supplierId !== null && (typeof supplierId !== "string" || !await supplierExists.get(supplierId))) {
    errors.push("Preferred supplier must be an existing supplier.");
  } else {
    values.preferred_supplier_id = supplierId;
  }

  const location = body.storage_location === undefined ? existing?.storage_location ?? "" : body.storage_location ?? "";
  if (typeof location !== "string") errors.push("Storage location must be text.");
  else if (location.trim().length > 200) errors.push("Storage location must be 200 characters or fewer.");
  else values.storage_location = location.trim();

  return { errors, values };
}

function isDuplicateSku(error) {
  return error.code === "DB_UNIQUE" && error.constraint === "inventory_items_sku_key";
}

function respondWithStockError(error, res) {
  if (["STOCK_INSUFFICIENT", "INVENTORY_QUANTITY_OVERFLOW"].includes(error.code)) {
    return res.status(409).json({ error: error.message });
  }
  if (["STOCK_NO_WAREHOUSE", "STOCK_INVALID", "INVENTORY_ITEM_MISSING"].includes(error.code)) {
    return res.status(400).json({ error: error.message });
  }
  if (isDuplicateSku(error)) return res.status(409).json({ error: "An inventory item with that SKU already exists." });
  throw error;
}

router.get("/", async (req, res) => {
  res.json(await listInventory());
});

router.get("/alerts", async (req, res) => {
  res.json(await listStockAlerts());
});

/**
 * Turns low-stock alerts into draft purchase orders, one per preferred
 * supplier. Body: { items?: [{ inventory_item_id, quantity, supplier_id? }], warehouse_id? }.
 * Without `items`, every alert with a preferred supplier and a positive
 * suggested quantity is included.
 */
router.post("/reorder", async (req, res) => {
  if (!canWrite(req.user.role, "purchases")) {
    return res.status(403).json({ error: "You don't have permission to create purchase orders." });
  }
  const body = req.body || {};
  const warehouseId = body.warehouse_id || null;
  if (warehouseId && !await activeWarehouseExists.get(warehouseId)) {
    return res.status(400).json({ error: "Select an active warehouse to receive the stock." });
  }
  const alerts = new Map((await listStockAlerts()).map((item) => [item.id, item]));
  let requested;
  if (body.items === undefined) {
    requested = [...alerts.values()]
      .filter((item) => item.preferred_supplier_id && item.suggested_order_quantity > 0)
      .map((item) => ({ inventory_item_id: item.id, quantity: item.suggested_order_quantity }));
  } else if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 200) {
    return res.status(400).json({ error: "Select between 1 and 200 items to reorder." });
  } else {
    requested = body.items;
  }

  const errors = [];
  const bySupplier = new Map();
  const skipped = [];
  const seen = new Set();
  for (const [index, entry] of requested.entries()) {
    const item = entry && await getInventoryItem(entry.inventory_item_id);
    if (!item) {
      errors.push(`Item ${index + 1} is not a known inventory item.`);
      continue;
    }
    if (seen.has(item.id)) {
      errors.push(`${item.item_name} is listed more than once.`);
      continue;
    }
    seen.add(item.id);
    if (!Number.isSafeInteger(entry.quantity) || entry.quantity <= 0) {
      errors.push(`${item.item_name}: quantity must be a positive whole number.`);
      continue;
    }
    const supplierId = entry.supplier_id || item.preferred_supplier_id;
    if (!supplierId || !await supplierExists.get(supplierId)) {
      skipped.push({ inventory_item_id: item.id, item_name: item.item_name, reason: "No supplier selected." });
      continue;
    }
    if (!bySupplier.has(supplierId)) bySupplier.set(supplierId, []);
    bySupplier.get(supplierId).push({ inventory_item_id: item.id, quantity: entry.quantity, unit_cost: item.unit_cost });
  }
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  if (bySupplier.size === 0) {
    return res.status(400).json({ error: "Nothing to reorder: choose items with a supplier and a quantity.", skipped });
  }

  // One draft purchase per supplier; all of them or none.
  const purchases = await db.transaction(async () => {
    const created = [];
    for (const [supplierId, items] of bySupplier.entries()) {
      created.push(await createPurchase({
        supplier_id: supplierId,
        purchase_date: today(),
        status: "Draft",
        notes: "Created from low-stock alerts.",
        warehouse_id: warehouseId,
        items,
      }, { actorEmail: req.user.email }));
    }
    return created;
  })();
  res.locals.auditAction = "REORDER";
  res.locals.auditEntityId = purchases.map((purchase) => purchase.id).join(",");
  res.status(201).json({ purchases, skipped });
});

router.post("/", async (req, res) => {
  const { errors, values } = await validate(req.body || {});
  const warehouseId = req.body?.warehouse_id || null;
  if (warehouseId && !await activeWarehouseExists.get(warehouseId)) errors.push("Opening stock warehouse must be an active warehouse.");
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.status(201).json(await createInventoryItem(values, { actorEmail: req.user.email, warehouseId }));
  } catch (error) {
    return respondWithStockError(error, res);
  }
});

router.get("/:id", async (req, res) => {
  const item = await getInventoryItemDetails(req.params.id);
  if (!item) return res.status(404).json({ error: "Inventory item not found." });
  res.json(item);
});

async function handleUpdate(req, res) {
  const existing = await getInventoryItem(req.params.id);
  if (!existing) return res.status(404).json({ error: "Inventory item not found." });
  const { errors, values } = await validate(req.body || {}, existing);
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.json(await updateInventoryItem(req.params.id, values, { actorEmail: req.user.email }));
  } catch (error) {
    return respondWithStockError(error, res);
  }
}

router.put("/:id", handleUpdate);
router.patch("/:id", handleUpdate);

router.post("/:id/adjustments", async (req, res) => {
  const existing = await getInventoryItem(req.params.id);
  if (!existing) return res.status(404).json({ error: "Inventory item not found." });
  const { warehouse_id: warehouseId, quantity_change: change, note } = req.body || {};
  const errors = [];
  if (typeof warehouseId !== "string" || !await activeWarehouseExists.get(warehouseId)) errors.push("Select an active warehouse.");
  if (!Number.isSafeInteger(change) || change === 0) errors.push("Quantity change must be a non-zero whole number (negative to remove stock).");
  if (typeof note !== "string" || !note.trim()) errors.push("A reason is required for stock adjustments.");
  else if (note.length > 1000) errors.push("Reason must be 1000 characters or fewer.");
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.locals.auditAction = "STOCK_ADJUSTMENT";
    res.json(await adjustStock(req.params.id, { warehouseId, change, note: note.trim() }, { actorEmail: req.user.email }));
  } catch (error) {
    return respondWithStockError(error, res);
  }
});

router.delete("/:id", async (req, res) => {
  if (req.user?.role !== "Administrator") {
    return res.status(403).json({ error: "Only Administrators can delete inventory items." });
  }
  let item;
  try {
    item = await deleteInventoryItem(req.params.id);
  } catch (error) {
    if (isForeignKeyError(error)) {
      return res.status(409).json({ error: "Inventory items used by purchase or sales records cannot be deleted." });
    }
    throw error;
  }
  if (!item) return res.status(404).json({ error: "Inventory item not found." });
  res.json({ message: "Deleted.", item });
});

module.exports = router;
