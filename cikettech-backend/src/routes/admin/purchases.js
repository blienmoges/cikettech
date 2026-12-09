const express = require("express");
const { isForeignKeyError } = require("../../utils/dbErrors");
const { db } = require("../../db");
const {
  PURCHASE_STATUSES,
  listPurchases,
  getPurchase,
  createPurchase,
  updatePurchase,
  submitPurchaseForApproval,
  decidePurchaseApproval,
  deletePurchase,
} = require("../../data/admin/purchases");
const { can, canWrite } = require("../../utils/permissions");

const router = express.Router();
const MAX_AMOUNT = Number.MAX_SAFE_INTEGER / 100;
const supplierExists = db.prepare("SELECT 1 FROM suppliers WHERE id = ?");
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
  const supplierId = body.supplier_id === undefined && existing ? existing.supplier_id : body.supplier_id;
  if (typeof supplierId !== "string" || !supplierId.trim()) {
    errors.push("Supplier is required.");
  } else if (!await supplierExists.get(supplierId)) {
    errors.push("Select an existing supplier.");
  } else {
    values.supplier_id = supplierId;
  }

  const purchaseDate = body.purchase_date === undefined && existing ? existing.purchase_date : body.purchase_date;
  if (!isValidDate(purchaseDate)) {
    errors.push("Purchase date must be a valid date in YYYY-MM-DD format.");
  } else {
    values.purchase_date = purchaseDate;
  }

  const status = body.status === undefined && existing ? existing.status : body.status ?? "Draft";
  if (!PURCHASE_STATUSES.includes(status)) {
    errors.push(`Status must be one of: ${PURCHASE_STATUSES.join(", ")}.`);
  } else {
    values.status = status;
  }

  if (body.warehouse_id !== undefined && body.warehouse_id !== null && body.warehouse_id !== "") {
    if (typeof body.warehouse_id !== "string" || !await activeWarehouseExists.get(body.warehouse_id)) {
      errors.push("Receiving warehouse must be an active warehouse.");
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
      errors.push("A purchase must contain between 1 and 100 items.");
    } else {
      const seen = new Set();
      const items = [];
      for (const [index, item] of body.items.entries()) {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          errors.push(`Item ${index + 1} is invalid.`);
          continue;
        }
        const { inventory_item_id: inventoryItemId, quantity, unit_cost: unitCost } = item;
        if (typeof inventoryItemId !== "string" || !inventoryItemId.trim()) {
          errors.push(`Item ${index + 1} must reference an inventory item.`);
        } else if (!await inventoryItemExists.get(inventoryItemId)) {
          errors.push(`Item ${index + 1} references an unknown inventory item.`);
        } else if (seen.has(inventoryItemId)) {
          errors.push("A purchase can contain each inventory item only once.");
        } else {
          seen.add(inventoryItemId);
        }
        if (!Number.isSafeInteger(quantity) || quantity <= 0) {
          errors.push(`Item ${index + 1} quantity must be a positive integer.`);
        }
        if (typeof unitCost !== "number" || !Number.isFinite(unitCost) || unitCost < 0 || unitCost > MAX_AMOUNT) {
          errors.push(`Item ${index + 1} unit cost must be a non-negative amount.`);
        }
        if (
          typeof unitCost === "number" &&
          Number.isFinite(unitCost) &&
          Math.abs(unitCost * 100 - Math.round(unitCost * 100)) > 1e-7
        ) {
          errors.push(`Item ${index + 1} unit cost can have at most 2 decimal places.`);
        }
        if (
          typeof unitCost === "number" &&
          Number.isFinite(unitCost) &&
          Number.isSafeInteger(quantity) &&
          quantity > 0 &&
          !Number.isSafeInteger(Math.round(unitCost * 100) * quantity)
        ) {
          errors.push(`Item ${index + 1} line total exceeds the supported amount.`);
        }
        if (
          typeof inventoryItemId === "string" &&
          inventoryItemId.trim() &&
          Number.isSafeInteger(quantity) &&
          quantity > 0 &&
          typeof unitCost === "number" &&
          Number.isFinite(unitCost) &&
          unitCost >= 0
        ) {
          items.push({ inventory_item_id: inventoryItemId, quantity, unit_cost: unitCost });
        }
      }
      if (items.length === body.items.length) {
        const totalMinor = items.reduce((sum, item) => sum + Math.round(item.unit_cost * 100) * item.quantity, 0);
        if (!Number.isSafeInteger(totalMinor)) errors.push("Purchase total exceeds the supported amount.");
        else values.items = items;
      }
    }
  }

  return { errors, values };
}

function respondWithPurchaseError(error, res) {
  if (error.code === "PURCHASE_SELF_APPROVAL") return res.status(403).json({ error: error.message });
  if (error.code === "PURCHASE_NOTE_REQUIRED") return res.status(400).json({ error: error.message });
  if (error.code === "STOCK_NO_WAREHOUSE") return res.status(400).json({ error: error.message });
  if (["PURCHASE_FINALIZED", "PURCHASE_INVALID_TRANSITION", "PURCHASE_APPROVAL_REQUIRED"].includes(error.code)) {
    return res.status(409).json({ error: error.message });
  }
  if (error.code === "PURCHASE_TOTAL_OVERFLOW" || error.code === "INVENTORY_QUANTITY_OVERFLOW") {
    return res.status(400).json({ error: error.message });
  }
  if (isForeignKeyError(error) || error.code === "INVENTORY_ITEM_MISSING") {
    return res.status(400).json({ error: "The selected supplier or inventory item is no longer available." });
  }
  throw error;
}

router.get("/", async (req, res) => {
  res.json(await listPurchases());
});

router.post("/", async (req, res) => {
  const { errors, values } = await validate(req.body || {});
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.status(201).json(await createPurchase({ ...values, status: values.status ?? "Draft" }, { actorEmail: req.user.email }));
  } catch (error) {
    return respondWithPurchaseError(error, res);
  }
});

router.get("/:id", async (req, res) => {
  const purchase = await getPurchase(req.params.id);
  if (!purchase) return res.status(404).json({ error: "Purchase not found." });
  res.json(purchase);
});

router.put("/:id", handleUpdate);
router.patch("/:id", handleUpdate);

/**
 * Approval workflow. Body: { action: "submit" | "approve" | "reject", note? }.
 * Submitting needs purchase write access; deciding needs purchase_approve.
 */
router.patch("/:id/approval", async (req, res) => {
  const { action, note = "" } = req.body || {};
  if (typeof note !== "string" || note.length > 2000) {
    return res.status(400).json({ error: "Note must be text of 2000 characters or fewer." });
  }
  try {
    let purchase;
    if (action === "submit") {
      if (!canWrite(req.user.role, "purchases")) return res.status(403).json({ error: "You don't have permission to do that." });
      purchase = await submitPurchaseForApproval(req.params.id, { actorEmail: req.user.email });
      res.locals.auditAction = "SUBMIT_FOR_APPROVAL";
    } else if (action === "approve" || action === "reject") {
      if (!can(req.user.role, "purchase_approve")) {
        return res.status(403).json({ error: "Only Administrators and Accountants can approve purchases." });
      }
      purchase = await decidePurchaseApproval(req.params.id, action === "approve" ? "Approved" : "Rejected", {
        actorEmail: req.user.email,
        actorRole: req.user.role,
        note,
      });
      res.locals.auditAction = action === "approve" ? "APPROVE" : "REJECT";
    } else {
      return res.status(400).json({ error: "Action must be submit, approve, or reject." });
    }
    if (!purchase) return res.status(404).json({ error: "Purchase not found." });
    res.json(purchase);
  } catch (error) {
    return respondWithPurchaseError(error, res);
  }
});

async function handleUpdate(req, res) {
  const existing = await getPurchase(req.params.id);
  if (!existing) return res.status(404).json({ error: "Purchase not found." });
  const { errors, values } = await validate(req.body || {}, existing);
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  try {
    res.json(await updatePurchase(req.params.id, values, { actorEmail: req.user.email }));
  } catch (error) {
    return respondWithPurchaseError(error, res);
  }
}

router.delete("/:id", async (req, res) => {
  if (req.user?.role !== "Administrator") {
    return res.status(403).json({ error: "Only Administrators can delete purchases." });
  }
  try {
    const purchase = await deletePurchase(req.params.id);
    if (!purchase) return res.status(404).json({ error: "Purchase not found." });
    res.json({ message: "Deleted.", purchase });
  } catch (error) {
    if (error.code === "PURCHASE_NOT_DELETABLE") return res.status(409).json({ error: error.message });
    return respondWithPurchaseError(error, res);
  }
});

module.exports = router;
