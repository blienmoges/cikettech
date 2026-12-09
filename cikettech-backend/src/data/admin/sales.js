const { randomUUID } = require("crypto");
const { db } = require("../../db");
const { applyStockChange, resolveWarehouseId } = require("./stock");

const SALE_STATUSES = ["Draft", "Confirmed", "Cancelled"];
const getSaleStatement = db.prepare(`
  SELECT s.*, c.full_name AS customer_name, c.organization AS customer_organization,
         w.name AS warehouse_name,
         (SELECT inv.id FROM invoices inv WHERE inv.sale_id = s.id AND inv.status <> 'Void') AS invoice_id
  FROM sales s
  JOIN customers c ON c.id = s.customer_id
  LEFT JOIN warehouses w ON w.id = s.warehouse_id
  WHERE s.id = ?
`);
const getItemsStatement = db.prepare(`
  SELECT si.id, si.inventory_item_id, i.item_name, i.sku, si.quantity,
         si.unit_price_minor, si.line_total_minor
  FROM sale_items si
  JOIN inventory_items i ON i.id = si.inventory_item_id
  WHERE si.sale_id = ?
  ORDER BY si.seq
`);
const listStatement = db.prepare(`
  SELECT s.*, c.full_name AS customer_name, c.organization AS customer_organization,
         w.name AS warehouse_name,
         (SELECT inv.id FROM invoices inv WHERE inv.sale_id = s.id AND inv.status <> 'Void') AS invoice_id
  FROM sales s
  JOIN customers c ON c.id = s.customer_id
  LEFT JOIN warehouses w ON w.id = s.warehouse_id
  ORDER BY s.sale_date DESC, s.created_at DESC
`);
const insertSaleStatement = db.prepare(`
  INSERT INTO sales (id, customer_id, warehouse_id, sale_date, status, total_amount_minor, notes, created_at, updated_at)
  VALUES (@id, @customer_id, @warehouse_id, @sale_date, @status, @total_amount_minor, @notes, @created_at, @updated_at)
`);
const insertItemStatement = db.prepare(`
  INSERT INTO sale_items (id, sale_id, inventory_item_id, quantity, unit_price_minor, line_total_minor)
  VALUES (@id, @sale_id, @inventory_item_id, @quantity, @unit_price_minor, @line_total_minor)
`);
const updateSaleStatement = db.prepare(`
  UPDATE sales
  SET customer_id = @customer_id, warehouse_id = @warehouse_id, sale_date = @sale_date, total_amount_minor = @total_amount_minor,
      notes = @notes, updated_at = @updated_at
  WHERE id = @id AND status = 'Draft'
`);
const updateStatusStatement = db.prepare(`
  UPDATE sales SET status = ?, updated_at = ? WHERE id = ? AND status = ?
`);
const deleteItemsStatement = db.prepare("DELETE FROM sale_items WHERE sale_id = ?");
const deleteSaleStatement = db.prepare("DELETE FROM sales WHERE id = ? AND status = 'Draft'");

function toAmount(minorUnits) {
  return minorUnits / 100;
}

function decodeItem(item) {
  const { unit_price_minor: unitPriceMinor, line_total_minor: lineTotalMinor, ...record } = item;
  return {
    ...record,
    unit_price: toAmount(unitPriceMinor),
    line_total: toAmount(lineTotalMinor),
  };
}

async function decodeSale(row) {
  if (!row) return null;
  return {
    id: row.id,
    customer_id: row.customer_id,
    customer_name: row.customer_name,
    customer_organization: row.customer_organization,
    warehouse_id: row.warehouse_id,
    warehouse_name: row.warehouse_name,
    invoice_id: row.invoice_id || null,
    sale_date: row.sale_date,
    status: row.status,
    total_amount: toAmount(row.total_amount_minor),
    notes: row.notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
    items: (await getItemsStatement.all(row.id)).map(decodeItem),
  };
}

async function getSale(id) {
  return await decodeSale(await getSaleStatement.get(id));
}

async function listSales() {
  return (await listStatement.all()).map((row) => ({
    id: row.id,
    customer_id: row.customer_id,
    customer_name: row.customer_name,
    customer_organization: row.customer_organization,
    warehouse_id: row.warehouse_id,
    warehouse_name: row.warehouse_name,
    invoice_id: row.invoice_id || null,
    sale_date: row.sale_date,
    status: row.status,
    total_amount: toAmount(row.total_amount_minor),
    notes: row.notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));
}

function normalizeItems(items) {
  return items.map((item) => {
    const unitPriceMinor = Math.round(item.unit_price * 100);
    return {
      id: randomUUID(),
      inventory_item_id: item.inventory_item_id,
      quantity: item.quantity,
      unit_price_minor: unitPriceMinor,
      line_total_minor: unitPriceMinor * item.quantity,
    };
  });
}

function totalFor(items) {
  return items.reduce((total, item) => total + item.line_total_minor, 0);
}

async function createSale(fields) {
  const items = normalizeItems(fields.items);
  const totalAmountMinor = totalFor(items);
  if (!Number.isSafeInteger(totalAmountMinor)) {
    const error = new Error("Sale total exceeds the supported amount.");
    error.code = "SALE_TOTAL_OVERFLOW";
    throw error;
  }
  const now = new Date().toISOString();
  const sale = {
    id: randomUUID(),
    customer_id: fields.customer_id,
    warehouse_id: await resolveWarehouseId(fields.warehouse_id),
    sale_date: fields.sale_date,
    status: "Draft",
    total_amount_minor: totalAmountMinor,
    notes: fields.notes,
    created_at: now,
    updated_at: now,
  };

  await db.transaction(async () => {
    await insertSaleStatement.run(sale);
    for (const item of items) {
      await insertItemStatement.run({ ...item, sale_id: sale.id });
    }
  })();

  return await getSale(sale.id);
}

async function updateSale(id, fields) {
  const currentRow = await getSaleStatement.get(id);
  if (!currentRow) return null;
  if (currentRow.status !== "Draft") {
    const error = new Error("Only draft sales can be edited.");
    error.code = "SALE_FINALIZED";
    throw error;
  }

  const items = fields.items === undefined ? null : normalizeItems(fields.items);
  const totalAmountMinor = items === null ? currentRow.total_amount_minor : totalFor(items);
  if (!Number.isSafeInteger(totalAmountMinor)) {
    const error = new Error("Sale total exceeds the supported amount.");
    error.code = "SALE_TOTAL_OVERFLOW";
    throw error;
  }
  const now = new Date().toISOString();
  const sale = {
    id,
    customer_id: fields.customer_id,
    warehouse_id: fields.warehouse_id === undefined ? currentRow.warehouse_id : await resolveWarehouseId(fields.warehouse_id),
    sale_date: fields.sale_date,
    total_amount_minor: totalAmountMinor,
    notes: fields.notes,
    updated_at: now,
  };

  await db.transaction(async () => {
    if (items !== null) {
      await deleteItemsStatement.run(id);
      for (const item of items) {
        await insertItemStatement.run({ ...item, sale_id: id });
      }
    }
    const result = await updateSaleStatement.run(sale);
    if (result.changes !== 1) {
      const error = new Error("The sale is no longer a draft.");
      error.code = "SALE_FINALIZED";
      throw error;
    }
  })();

  return await getSale(id);
}

async function changeSaleStatus(id, nextStatus, { actorEmail = "" } = {}) {
  const currentRow = await getSaleStatement.get(id);
  if (!currentRow) return null;
  const currentStatus = currentRow.status;
  const allowed = currentStatus === "Draft"
    ? ["Confirmed", "Cancelled"]
    : currentStatus === "Confirmed"
      ? ["Cancelled"]
      : [];
  if (!allowed.includes(nextStatus)) {
    const error = new Error(`A sale cannot transition from ${currentStatus} to ${nextStatus}.`);
    error.code = "SALE_INVALID_TRANSITION";
    throw error;
  }

  if (currentStatus === "Confirmed" && nextStatus === "Cancelled" && currentRow.invoice_id) {
    const error = new Error("This sale has an invoice. Void the invoice before cancelling the sale.");
    error.code = "SALE_INVALID_TRANSITION";
    throw error;
  }

  const items = await getItemsStatement.all(id);
  const now = new Date().toISOString();
  await db.transaction(async () => {
    const warehouseId = currentRow.warehouse_id;
    if (nextStatus === "Confirmed") {
      for (const item of items) {
        try {
          await applyStockChange({
            inventoryItemId: item.inventory_item_id,
            warehouseId,
            change: -item.quantity,
            type: "Sale",
            referenceType: "sale",
            referenceId: id,
            actorEmail,
            now,
          });
        } catch (stockFailure) {
          if (stockFailure.code === "STOCK_INSUFFICIENT") stockFailure.code = "SALE_INSUFFICIENT_STOCK";
          if (stockFailure.code === "INVENTORY_QUANTITY_OVERFLOW") stockFailure.code = "SALE_INVENTORY_OVERFLOW";
          throw stockFailure;
        }
      }
    } else if (currentStatus === "Confirmed") {
      for (const item of items) {
        try {
          await applyStockChange({
            inventoryItemId: item.inventory_item_id,
            warehouseId,
            change: item.quantity,
            type: "Sale Cancellation",
            referenceType: "sale",
            referenceId: id,
            actorEmail,
            now,
          });
        } catch (stockFailure) {
          if (stockFailure.code === "INVENTORY_QUANTITY_OVERFLOW") {
            stockFailure.code = "SALE_INVENTORY_OVERFLOW";
            stockFailure.message = "Cancelling this sale would exceed the supported inventory quantity.";
          }
          throw stockFailure;
        }
      }
    }

    const result = await updateStatusStatement.run(nextStatus, now, id, currentStatus);
    if (result.changes !== 1) {
      const error = new Error("The sale status has changed. Reload and try again.");
      error.code = "SALE_INVALID_TRANSITION";
      throw error;
    }
  })();

  return await getSale(id);
}

async function deleteSale(id) {
  const sale = await getSale(id);
  if (!sale) return null;
  if (sale.status !== "Draft") {
    const error = new Error("Only draft sales can be deleted. Cancelled sales are retained for records.");
    error.code = "SALE_NOT_DELETABLE";
    throw error;
  }
  await db.transaction(async () => {
    await deleteItemsStatement.run(id);
    const result = await deleteSaleStatement.run(id);
    if (result.changes !== 1) {
      const error = new Error("Only draft sales can be deleted.");
      error.code = "SALE_NOT_DELETABLE";
      throw error;
    }
  })();
  return sale;
}

// Mutations run atomically (see db.atomic).
module.exports = {
  SALE_STATUSES,
  listSales,
  getSale,
  createSale: db.atomic(createSale),
  updateSale: db.atomic(updateSale),
  changeSaleStatus: db.atomic(changeSaleStatus),
  deleteSale: db.atomic(deleteSale),
};
