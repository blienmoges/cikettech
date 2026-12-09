const express = require("express");
const { isForeignKeyError } = require("../../utils/dbErrors");
const { db } = require("../../db");
const {
  SALE_STATUSES,
  listSales,
  getSale,
  createSale,
  updateSale,
  changeSaleStatus,
  deleteSale,
} = require("../../data/admin/sales");

const router = express.Router();
const MAX_AMOUNT = Number.MAX_SAFE_INTEGER / 100;
const customerExists = db.prepare("SELECT 1 FROM customers WHERE id = ?");
const inventoryItemExists = db.prepare("SELECT 1 FROM inventory_items WHERE id = ?");
const activeWarehouseExists = db.prepare("SELECT 1 FROM warehouses WHERE id = ? AND is_active = 1");

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function validate(body, existing) {
  const errors = [];
  const values = {};
  const customerId = body.customer_id === undefined && existing ? existing.customer_id : body.customer_id;
  if (typeof customerId !== "string" || !customerId.trim()) {
    errors.push("Customer is required.");
  } else if (!await customerExists.get(customerId)) {
    errors.push("Select an existing customer.");
  } else {
    values.customer_id = customerId;
  }

  const saleDate = body.sale_date === undefined && existing ? existing.sale_date : body.sale_date;
  if (!isValidDate(saleDate)) {
    errors.push("Sale date must be a valid date in YYYY-MM-DD format.");
  } else {
    values.sale_date = saleDate;
  }

  if (body.warehouse_id !== undefined && body.warehouse_id !== null && body.warehouse_id !== "") {
    if (typeof body.warehouse_id !== "string" || !await activeWarehouseExists.get(body.warehouse_id)) {
      errors.push("Fulfilment warehouse must be an active warehouse.");
    } else {
      values.warehouse_id = body.warehouse_id;
    }
  } else if (!existing) {
    values.warehouse_id = null;
  }

  const notes = body.notes === undefined && existing ? existing.notes : body.notes ?? "";
  if (typeof notes !== "string") {
    errors.push("Notes must be text.");
  } else if (notes.length > 5000) {
    errors.push("Notes must be 5000 characters or fewer.");
  } else {
    values.notes = notes.trim();
  }

  if (body.items !== undefined || !existing) {
    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
      errors.push("A sale must contain between 1 and 100 items.");
    } else {
      const seen = new Set();
      const items = [];
      for (const [index, item] of body.items.entries()) {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          errors.push(`Item ${index + 1} is invalid.`);
          continue;
        }
        const { inventory_item_id: inventoryItemId, quantity, unit_price: unitPrice } = item;
        if (typeof inventoryItemId !== "string" || !inventoryItemId.trim()) {
          errors.push(`Item ${index + 1} must reference an inventory item.`);
        } else if (!await inventoryItemExists.get(inventoryItemId)) {
          errors.push(`Item ${index + 1} references an unknown inventory item.`);
        } else if (seen.has(inventoryItemId)) {
          errors.push("A sale can contain each inventory item only once.");
        } else {
          seen.add(inventoryItemId);
        }
        if (!Number.isSafeInteger(quantity) || quantity <= 0) {
          errors.push(`Item ${index + 1} quantity must be a positive integer.`);
        }
        if (typeof unitPrice !== "number" || !Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > MAX_AMOUNT) {
          errors.push(`Item ${index + 1} unit price must be a non-negative amount.`);
        }
        if (
          typeof unitPrice === "number" &&
          Number.isFinite(unitPrice) &&
          Math.abs(unitPrice * 100 - Math.round(unitPrice * 100)) > 1e-7
        ) {
          errors.push(`Item ${index + 1} unit price can have at most 2 decimal places.`);
        }
        if (
          typeof unitPrice === "number" &&
          Number.isFinite(unitPrice) &&
          Number.isSafeInteger(quantity) &&
          quantity > 0 &&
          !Number.isSafeInteger(Math.round(unitPrice * 100) * quantity)
        ) {
          errors.push(`Item ${index + 1} line total exceeds the supported amount.`);
        }
        if (
          typeof inventoryItemId === "string" &&
          inventoryItemId.trim() &&
          Number.isSafeInteger(quantity) &&
          quantity > 0 &&
          typeof unitPrice === "number" &&
          Number.isFinite(unitPrice) &&
          unitPrice >= 0
        ) {
          items.push({ inventory_item_id: inventoryItemId, quantity, unit_price: unitPrice });
        }
      }
      if (items.length === body.items.length) {
        const totalMinor = items.reduce((sum, item) => sum + Math.round(item.unit_price * 100) * item.quantity, 0);
        if (!Number.isSafeInteger(totalMinor)) errors.push("Sale total exceeds the supported amount.");
        else values.items = items;
      }
    }
  }
  return { errors, values };
}

function respondWithSaleError(error, res) {
  if (error.code === "SALE_FINALIZED" || error.code === "SALE_INVALID_TRANSITION" || error.code === "SALE_NOT_DELETABLE") {
    return res.status(409).json({ error: error.message });
  }
  if (error.code === "SALE_TOTAL_OVERFLOW" || error.code === "STOCK_NO_WAREHOUSE") {
    return res.status(400).json({ error: error.message });
  }
  if (
    error.code === "SALE_INSUFFICIENT_STOCK" ||
    error.code === "SALE_INVENTORY_OVERFLOW"
  ) {
    return res.status(409).json({ error: error.message });
  }
  if (isForeignKeyError(error)) {
    return res.status(409).json({ error: "The customer or inventory item is in use by a sale record." });
  }
  throw error;
}

router.get("/", async (req, res) => {
  res.json(await listSales());
});

router.post("/", async (req, res) => {
  const { errors, values } = await validate(req.body || {});
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.status(201).json(await createSale(values));
  } catch (error) {
    return respondWithSaleError(error, res);
  }
});

router.get("/:id", async (req, res) => {
  const sale = await getSale(req.params.id);
  if (!sale) return res.status(404).json({ error: "Sale not found." });
  res.json(sale);
});

router.patch("/:id/status", async (req, res) => {
  if (!SALE_STATUSES.includes(req.body?.status)) {
    return res.status(400).json({ error: `Status must be one of: ${SALE_STATUSES.join(", ")}.` });
  }
  try {
    const sale = await changeSaleStatus(req.params.id, req.body.status, { actorEmail: req.user.email });
    if (!sale) return res.status(404).json({ error: "Sale not found." });
    res.json(sale);
  } catch (error) {
    return respondWithSaleError(error, res);
  }
});

async function handleUpdate(req, res) {
  const existing = await getSale(req.params.id);
  if (!existing) return res.status(404).json({ error: "Sale not found." });
  const { errors, values } = await validate(req.body || {}, existing);
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.json(await updateSale(req.params.id, values));
  } catch (error) {
    return respondWithSaleError(error, res);
  }
}

router.put("/:id", handleUpdate);

router.delete("/:id", async (req, res) => {
  if (req.user?.role !== "Administrator") {
    return res.status(403).json({ error: "Only Administrators can delete sales." });
  }
  try {
    const sale = await deleteSale(req.params.id);
    if (!sale) return res.status(404).json({ error: "Sale not found." });
    res.json({ message: "Deleted.", sale });
  } catch (error) {
    return respondWithSaleError(error, res);
  }
});

module.exports = router;
