const { randomUUID } = require("crypto");
const { db } = require("../../db");
const { applyStockChange, getWarehouseStock, listMovements } = require("./stock");

const listStatement = db.prepare(`
  SELECT w.*,
         COALESCE((SELECT SUM(quantity) FROM inventory_stock s WHERE s.warehouse_id = w.id), 0) AS total_units,
         COALESCE((SELECT COUNT(*) FROM inventory_stock s WHERE s.warehouse_id = w.id AND s.quantity > 0), 0) AS item_count
  FROM warehouses w
  ORDER BY w.is_default DESC, w.is_active DESC, lower(w.name)
`);
const getStatement = db.prepare(`
  SELECT w.*,
         COALESCE((SELECT SUM(quantity) FROM inventory_stock s WHERE s.warehouse_id = w.id), 0) AS total_units,
         COALESCE((SELECT COUNT(*) FROM inventory_stock s WHERE s.warehouse_id = w.id AND s.quantity > 0), 0) AS item_count
  FROM warehouses w WHERE w.id = ?
`);
const insertStatement = db.prepare(`
  INSERT INTO warehouses (id, name, code, location, is_default, is_active, created_at, updated_at)
  VALUES (@id, @name, @code, @location, 0, @is_active, @created_at, @updated_at)
`);
const updateStatement = db.prepare(`
  UPDATE warehouses SET name = @name, code = @code, location = @location, is_active = @is_active, updated_at = @updated_at
  WHERE id = @id
`);
const clearDefaultStatement = db.prepare("UPDATE warehouses SET is_default = 0 WHERE is_default = 1");
const setDefaultStatement = db.prepare("UPDATE warehouses SET is_default = 1, is_active = 1, updated_at = ? WHERE id = ?");
const deleteEmptyStockStatement = db.prepare("DELETE FROM inventory_stock WHERE warehouse_id = ? AND quantity = 0");
const deleteStatement = db.prepare("DELETE FROM warehouses WHERE id = ?");
const usageStatement = db.prepare(`
  SELECT
    (SELECT COUNT(*) FROM stock_movements WHERE warehouse_id = @id) +
    (SELECT COUNT(*) FROM purchases WHERE warehouse_id = @id) +
    (SELECT COUNT(*) FROM sales WHERE warehouse_id = @id) AS uses
`);
const insertTransferStatement = db.prepare(`
  INSERT INTO stock_transfers (id, inventory_item_id, from_warehouse_id, to_warehouse_id, quantity, note, actor_email, created_at)
  VALUES (@id, @inventory_item_id, @from_warehouse_id, @to_warehouse_id, @quantity, @note, @actor_email, @created_at)
`);
const listTransfersStatement = db.prepare(`
  SELECT t.*, i.item_name, i.sku, f.name AS from_warehouse_name, d.name AS to_warehouse_name
  FROM stock_transfers t
  JOIN inventory_items i ON i.id = t.inventory_item_id
  JOIN warehouses f ON f.id = t.from_warehouse_id
  JOIN warehouses d ON d.id = t.to_warehouse_id
  WHERE (@warehouse IS NULL OR t.from_warehouse_id = @warehouse OR t.to_warehouse_id = @warehouse)
  ORDER BY t.created_at DESC, t.seq DESC
  LIMIT @limit
`);

const getTransferStatement = db.prepare(`
  SELECT t.*, i.item_name, i.sku, f.name AS from_warehouse_name, d.name AS to_warehouse_name
  FROM stock_transfers t
  JOIN inventory_items i ON i.id = t.inventory_item_id
  JOIN warehouses f ON f.id = t.from_warehouse_id
  JOIN warehouses d ON d.id = t.to_warehouse_id
  WHERE t.id = ?
`);

function warehouseError(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function decode(row) {
  if (!row) return null;
  return { ...row, is_default: Boolean(row.is_default), is_active: Boolean(row.is_active) };
}

async function listWarehouses() {
  return (await listStatement.all()).map(decode);
}

async function getWarehouse(id) {
  return decode(await getStatement.get(id));
}

async function getWarehouseDetails(id) {
  const warehouse = await getWarehouse(id);
  if (!warehouse) return null;
  return {
    ...warehouse,
    stock: await getWarehouseStock(id),
    recent_movements: await listMovements({ warehouseId: id, limit: 50 }),
  };
}

async function createWarehouse(fields) {
  const now = new Date().toISOString();
  const warehouse = {
    id: randomUUID(),
    name: fields.name,
    code: fields.code,
    location: fields.location,
    is_active: fields.is_active === false ? 0 : 1,
    created_at: now,
    updated_at: now,
  };
  await db.transaction(async () => {
    await insertStatement.run(warehouse);
    if (fields.is_default) {
      await clearDefaultStatement.run();
      await setDefaultStatement.run(now, warehouse.id);
    }
  })();
  return await getWarehouse(warehouse.id);
}

async function updateWarehouse(id, fields) {
  const existing = await getWarehouse(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  const isActive = fields.is_active === undefined ? existing.is_active : fields.is_active;
  if (existing.is_default && !isActive) {
    throw warehouseError("The default warehouse cannot be deactivated. Make another warehouse the default first.", "WAREHOUSE_DEFAULT");
  }
  if (!isActive && existing.total_units > 0) {
    throw warehouseError("Move or adjust all stock out of this warehouse before deactivating it.", "WAREHOUSE_HAS_STOCK");
  }
  await db.transaction(async () => {
    await updateStatement.run({
      id,
      name: fields.name ?? existing.name,
      code: fields.code ?? existing.code,
      location: fields.location ?? existing.location,
      is_active: isActive ? 1 : 0,
      updated_at: now,
    });
    if (fields.is_default && !existing.is_default) {
      await clearDefaultStatement.run();
      await setDefaultStatement.run(now, id);
    }
  })();
  return await getWarehouse(id);
}

async function deleteWarehouse(id) {
  const warehouse = await getWarehouse(id);
  if (!warehouse) return null;
  if (warehouse.is_default) throw warehouseError("The default warehouse cannot be deleted.", "WAREHOUSE_DEFAULT");
  if (warehouse.total_units > 0 || (await usageStatement.get({ id })).uses > 0) {
    throw warehouseError("Warehouses with stock history cannot be deleted. Deactivate it instead.", "WAREHOUSE_IN_USE");
  }
  await db.transaction(async () => {
    await deleteEmptyStockStatement.run(id);
    await deleteStatement.run(id);
  })();
  return warehouse;
}

async function transferStock({ inventoryItemId, fromWarehouseId, toWarehouseId, quantity, note }, { actorEmail = "" } = {}) {
  const now = new Date().toISOString();
  const transfer = {
    id: randomUUID(),
    inventory_item_id: inventoryItemId,
    from_warehouse_id: fromWarehouseId,
    to_warehouse_id: toWarehouseId,
    quantity,
    note,
    actor_email: actorEmail,
    created_at: now,
  };
  await db.transaction(async () => {
    await insertTransferStatement.run(transfer);
    const shared = { inventoryItemId, referenceType: "stock_transfer", referenceId: transfer.id, note, actorEmail, now };
    await applyStockChange({ ...shared, warehouseId: fromWarehouseId, change: -quantity, type: "Transfer Out" });
    await applyStockChange({ ...shared, warehouseId: toWarehouseId, change: quantity, type: "Transfer In" });
  })();
  return await getTransferStatement.get(transfer.id);
}

async function listTransfers({ warehouseId = null, limit = 200 } = {}) {
  return await listTransfersStatement.all({ warehouse: warehouseId, limit });
}

// Mutations run atomically (see db.atomic).
module.exports = {
  listWarehouses,
  getWarehouse,
  getWarehouseDetails,
  createWarehouse: db.atomic(createWarehouse),
  updateWarehouse: db.atomic(updateWarehouse),
  deleteWarehouse: db.atomic(deleteWarehouse),
  transferStock: db.atomic(transferStock),
  listTransfers,
};
