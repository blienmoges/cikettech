const { randomUUID } = require("crypto");
const { db } = require("../../db");
const { applyStockChange, getItemStock, listMovements } = require("./stock");

const ITEM_TYPES = ["Product", "Component"];
const SELECT_ITEM = `
  SELECT i.*, s.supplier_name AS preferred_supplier_name
  FROM inventory_items i
  LEFT JOIN suppliers s ON s.id = i.preferred_supplier_id
`;
const listStatement = db.prepare(`${SELECT_ITEM} ORDER BY lower(i.item_name)`);
const getStatement = db.prepare(`${SELECT_ITEM} WHERE i.id = ?`);
const alertsStatement = db.prepare(`
  ${SELECT_ITEM}
  WHERE i.quantity <= i.minimum_quantity
  ORDER BY CASE WHEN i.quantity = 0 THEN 0 ELSE 1 END, (i.quantity - i.minimum_quantity), lower(i.item_name)
`);
const openOrderQuantityStatement = db.prepare(`
  SELECT pi.inventory_item_id, COALESCE(SUM(pi.quantity), 0) AS quantity
  FROM purchase_items pi
  JOIN purchases p ON p.id = pi.purchase_id
  WHERE p.status IN ('Draft', 'Ordered')
  GROUP BY pi.inventory_item_id
`);
const insertStatement = db.prepare(`
  INSERT INTO inventory_items
    (id, item_name, sku, item_type, quantity, minimum_quantity, reorder_quantity, unit_cost_minor,
     preferred_supplier_id, storage_location, created_at, updated_at)
  VALUES
    (@id, @item_name, @sku, @item_type, 0, @minimum_quantity, @reorder_quantity, @unit_cost_minor,
     @preferred_supplier_id, @storage_location, @created_at, @updated_at)
`);
const updateStatement = db.prepare(`
  UPDATE inventory_items
  SET item_name = @item_name, sku = @sku, item_type = @item_type,
      minimum_quantity = @minimum_quantity, reorder_quantity = @reorder_quantity,
      unit_cost_minor = @unit_cost_minor, preferred_supplier_id = @preferred_supplier_id,
      storage_location = @storage_location, updated_at = @updated_at
  WHERE id = @id
`);
const deleteStatement = db.prepare("DELETE FROM inventory_items WHERE id = ?");

function inventoryStatus(quantity, minimumQuantity) {
  if (quantity === 0) return "Out of Stock";
  if (quantity <= minimumQuantity) return "Low Stock";
  return "In Stock";
}

function decode(item) {
  if (!item) return null;
  const { unit_cost_minor: unitCostMinor, ...rest } = item;
  return {
    ...rest,
    unit_cost: (unitCostMinor || 0) / 100,
    preferred_supplier_name: item.preferred_supplier_name || null,
    status: inventoryStatus(item.quantity, item.minimum_quantity),
  };
}

async function listInventory() {
  return (await listStatement.all()).map(decode);
}

async function getInventoryItem(id) {
  return decode(await getStatement.get(id));
}

async function getInventoryItemDetails(id) {
  const item = await getInventoryItem(id);
  if (!item) return null;
  return {
    ...item,
    stock_by_warehouse: await getItemStock(id),
    recent_movements: await listMovements({ inventoryItemId: id, limit: 50 }),
  };
}

async function createInventoryItem(fields, { actorEmail = "", warehouseId = null } = {}) {
  const now = new Date().toISOString();
  const item = {
    id: randomUUID(),
    item_name: fields.item_name,
    sku: fields.sku,
    item_type: fields.item_type,
    minimum_quantity: fields.minimum_quantity,
    reorder_quantity: fields.reorder_quantity ?? 0,
    unit_cost_minor: fields.unit_cost_minor ?? 0,
    preferred_supplier_id: fields.preferred_supplier_id ?? null,
    storage_location: fields.storage_location,
    created_at: now,
    updated_at: now,
  };
  await db.transaction(async () => {
    await insertStatement.run(item);
    if (fields.quantity > 0) {
      await applyStockChange({
        inventoryItemId: item.id,
        warehouseId,
        change: fields.quantity,
        type: "Opening Balance",
        referenceType: "inventory_item",
        referenceId: item.id,
        actorEmail,
        now,
      });
    }
  })();
  return await getInventoryItem(item.id);
}

/**
 * Updates item details. If a different total `quantity` is supplied, the
 * difference is posted as an adjustment to the default warehouse (kept for
 * backwards compatibility with the single-location form); per-warehouse
 * corrections should use adjustStock().
 */
async function updateInventoryItem(id, fields, { actorEmail = "" } = {}) {
  const existing = await getStatement.get(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  const merged = {
    ...existing,
    ...fields,
    id,
    updated_at: now,
  };
  await db.transaction(async () => {
    await updateStatement.run(merged);
    if (fields.quantity !== undefined && fields.quantity !== existing.quantity) {
      await applyStockChange({
        inventoryItemId: id,
        warehouseId: null,
        change: fields.quantity - existing.quantity,
        type: "Adjustment",
        referenceType: "inventory_item",
        referenceId: id,
        note: "Total quantity edited on the item form (applied to the default warehouse).",
        actorEmail,
        now,
      });
    }
  })();
  return await getInventoryItem(id);
}

async function adjustStock(id, { warehouseId, change, note }, { actorEmail = "" } = {}) {
  await db.transaction(async () => {
    await applyStockChange({
      inventoryItemId: id,
      warehouseId,
      change,
      type: "Adjustment",
      referenceType: "inventory_item",
      referenceId: id,
      note,
      actorEmail,
    });
  })();
  return await getInventoryItemDetails(id);
}

async function deleteInventoryItem(id) {
  const item = await getInventoryItem(id);
  if (!item) return null;
  await deleteStatement.run(id);
  return item;
}

/** Items at or below their reorder point, with a suggested order quantity. */
async function listStockAlerts() {
  const openOrders = new Map((await openOrderQuantityStatement.all()).map((row) => [row.inventory_item_id, row.quantity]));
  return (await alertsStatement.all()).map((row) => {
    const item = decode(row);
    const onOrder = openOrders.get(item.id) || 0;
    const shortfall = Math.max(0, item.minimum_quantity - item.quantity);
    // Order the configured reorder quantity, or enough to climb above the
    // reorder point, minus whatever is already on open purchase orders.
    const base = item.reorder_quantity > 0 ? item.reorder_quantity : shortfall + 1;
    return {
      ...item,
      on_order_quantity: onOrder,
      shortfall,
      suggested_order_quantity: Math.max(0, base - onOrder),
    };
  });
}

// Mutations run atomically (see db.atomic).
module.exports = {
  ITEM_TYPES,
  inventoryStatus,
  listInventory,
  getInventoryItem,
  getInventoryItemDetails,
  createInventoryItem: db.atomic(createInventoryItem),
  updateInventoryItem: db.atomic(updateInventoryItem),
  adjustStock: db.atomic(adjustStock),
  deleteInventoryItem: db.atomic(deleteInventoryItem),
  listStockAlerts,
};
