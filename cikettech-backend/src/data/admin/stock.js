const { randomUUID } = require("crypto");
const { db } = require("../../db");

/**
 * Per-warehouse stock ledger. Every quantity change goes through
 * applyStockChange(), which (inside the caller's transaction):
 *   1. updates inventory_stock for the (item, warehouse) pair,
 *   2. keeps inventory_items.quantity equal to the sum across warehouses,
 *   3. records a stock_movements row.
 */

const MOVEMENT_TYPES = [
  "Opening Balance",
  "Adjustment",
  "Purchase Receipt",
  "Sale",
  "Sale Cancellation",
  "Transfer In",
  "Transfer Out",
];

const defaultWarehouseStatement = db.prepare("SELECT * FROM warehouses WHERE is_default = 1");
const warehouseStatement = db.prepare("SELECT * FROM warehouses WHERE id = ?");
const stockRowStatement = db.prepare(
  "SELECT quantity FROM inventory_stock WHERE inventory_item_id = ? AND warehouse_id = ?"
);
const upsertStockStatement = db.prepare(`
  INSERT INTO inventory_stock (inventory_item_id, warehouse_id, quantity, updated_at)
  VALUES (@item, @warehouse, @quantity, @now)
  ON CONFLICT(inventory_item_id, warehouse_id) DO UPDATE SET quantity = excluded.quantity, updated_at = excluded.updated_at
`);
const itemStatement = db.prepare("SELECT id, item_name, sku, quantity FROM inventory_items WHERE id = ?");
const updateItemTotalStatement = db.prepare(
  "UPDATE inventory_items SET quantity = quantity + ?, updated_at = ? WHERE id = ?"
);
const insertMovementStatement = db.prepare(`
  INSERT INTO stock_movements
    (id, inventory_item_id, warehouse_id, quantity_change, movement_type, reference_type, reference_id, note, actor_email, created_at)
  VALUES
    (@id, @inventory_item_id, @warehouse_id, @quantity_change, @movement_type, @reference_type, @reference_id, @note, @actor_email, @created_at)
`);
const stockByItemStatement = db.prepare(`
  SELECT w.id AS warehouse_id, w.name AS warehouse_name, w.code AS warehouse_code,
         w.is_default, w.is_active, COALESCE(s.quantity, 0) AS quantity
  FROM warehouses w
  LEFT JOIN inventory_stock s ON s.warehouse_id = w.id AND s.inventory_item_id = ?
  WHERE w.is_active = 1 OR COALESCE(s.quantity, 0) > 0
  ORDER BY w.is_default DESC, lower(w.name)
`);
const stockByWarehouseStatement = db.prepare(`
  SELECT i.id AS inventory_item_id, i.item_name, i.sku, i.item_type, i.minimum_quantity, s.quantity
  FROM inventory_stock s
  JOIN inventory_items i ON i.id = s.inventory_item_id
  WHERE s.warehouse_id = ? AND s.quantity > 0
  ORDER BY lower(i.item_name)
`);
const movementsStatement = db.prepare(`
  SELECT m.*, w.name AS warehouse_name, i.item_name, i.sku
  FROM stock_movements m
  JOIN warehouses w ON w.id = m.warehouse_id
  JOIN inventory_items i ON i.id = m.inventory_item_id
  WHERE (@item IS NULL OR m.inventory_item_id = @item)
    AND (@warehouse IS NULL OR m.warehouse_id = @warehouse)
  ORDER BY m.created_at DESC, m.seq DESC
  LIMIT @limit
`);

function stockError(message, code = "STOCK_INSUFFICIENT") {
  const error = new Error(message);
  error.code = code;
  return error;
}

async function getDefaultWarehouse() {
  return await defaultWarehouseStatement.get() || null;
}

async function resolveWarehouseId(warehouseId) {
  if (warehouseId) return warehouseId;
  const warehouse = await getDefaultWarehouse();
  if (!warehouse) throw stockError("No default warehouse is configured.", "STOCK_NO_WAREHOUSE");
  return warehouse.id;
}

/**
 * Apply a signed quantity change. Must be called inside a db.transaction so a
 * failure part-way through a multi-line document rolls everything back.
 */
async function applyStockChange({
  inventoryItemId,
  warehouseId,
  change,
  type,
  referenceType = null,
  referenceId = null,
  note = "",
  actorEmail = "",
  now = new Date().toISOString(),
}) {
  if (!Number.isSafeInteger(change) || change === 0) throw stockError("Stock change must be a non-zero whole number.", "STOCK_INVALID");
  const resolvedWarehouseId = await resolveWarehouseId(warehouseId);
  const warehouse = await warehouseStatement.get(resolvedWarehouseId);
  if (!warehouse) throw stockError("Warehouse not found.", "STOCK_NO_WAREHOUSE");
  const item = await itemStatement.get(inventoryItemId);
  if (!item) throw stockError("An inventory item no longer exists.", "INVENTORY_ITEM_MISSING");

  const current = (await stockRowStatement.get(inventoryItemId, resolvedWarehouseId))?.quantity ?? 0;
  const next = current + change;
  if (next < 0) {
    throw stockError(
      `Not enough stock for ${item.item_name} (${item.sku}) in ${warehouse.name}: ${current} available, ${-change} needed.`
    );
  }
  if (!Number.isSafeInteger(next) || !Number.isSafeInteger(item.quantity + change)) {
    throw stockError("This change would exceed the supported inventory quantity.", "INVENTORY_QUANTITY_OVERFLOW");
  }

  await upsertStockStatement.run({ item: inventoryItemId, warehouse: resolvedWarehouseId, quantity: next, now });
  await updateItemTotalStatement.run(change, now, inventoryItemId);
  await insertMovementStatement.run({
    id: randomUUID(),
    inventory_item_id: inventoryItemId,
    warehouse_id: resolvedWarehouseId,
    quantity_change: change,
    movement_type: type,
    reference_type: referenceType,
    reference_id: referenceId,
    note: String(note || "").slice(0, 1000),
    actor_email: actorEmail || "",
    created_at: now,
  });
  return next;
}

async function getItemStock(inventoryItemId) {
  return (await stockByItemStatement.all(inventoryItemId)).map((row) => ({
    ...row,
    is_default: Boolean(row.is_default),
    is_active: Boolean(row.is_active),
  }));
}

async function getWarehouseStock(warehouseId) {
  return await stockByWarehouseStatement.all(warehouseId);
}

async function listMovements({ inventoryItemId = null, warehouseId = null, limit = 100 } = {}) {
  return await movementsStatement.all({ item: inventoryItemId, warehouse: warehouseId, limit });
}

module.exports = {
  MOVEMENT_TYPES,
  getDefaultWarehouse,
  resolveWarehouseId,
  applyStockChange,
  getItemStock,
  getWarehouseStock,
  listMovements,
};
