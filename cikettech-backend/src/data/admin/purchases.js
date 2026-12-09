const { randomUUID } = require("crypto");
const { db } = require("../../db");
const { applyStockChange, resolveWarehouseId } = require("./stock");
const { getSetting } = require("./enterpriseSettings");

const PURCHASE_STATUSES = ["Draft", "Ordered", "Received", "Cancelled"];
const APPROVAL_STATUSES = ["Not Submitted", "Pending", "Approved", "Rejected"];

const SELECT_PURCHASE = `
  SELECT p.*, s.supplier_name, w.name AS warehouse_name
  FROM purchases p
  JOIN suppliers s ON s.id = p.supplier_id
  LEFT JOIN warehouses w ON w.id = p.warehouse_id
`;
const getPurchaseStatement = db.prepare(`${SELECT_PURCHASE} WHERE p.id = ?`);
const listStatement = db.prepare(`${SELECT_PURCHASE} ORDER BY p.purchase_date DESC, p.created_at DESC`);
const getItemsStatement = db.prepare(`
  SELECT pi.id, pi.inventory_item_id, i.item_name, i.sku, pi.quantity,
         pi.unit_cost_minor, pi.line_total_minor
  FROM purchase_items pi
  JOIN inventory_items i ON i.id = pi.inventory_item_id
  WHERE pi.purchase_id = ?
  ORDER BY pi.seq
`);
const updateItemCostStatement = db.prepare(
  "UPDATE inventory_items SET unit_cost_minor = ? WHERE id = ?"
);
const insertPurchaseStatement = db.prepare(`
  INSERT INTO purchases (id, supplier_id, warehouse_id, purchase_date, status, total_amount_minor, notes,
                         approval_status, requested_by, requested_at, created_at, updated_at)
  VALUES (@id, @supplier_id, @warehouse_id, @purchase_date, @status, @total_amount_minor, @notes,
          'Not Submitted', NULL, NULL, @created_at, @updated_at)
`);
const insertItemStatement = db.prepare(`
  INSERT INTO purchase_items (id, purchase_id, inventory_item_id, quantity, unit_cost_minor, line_total_minor)
  VALUES (@id, @purchase_id, @inventory_item_id, @quantity, @unit_cost_minor, @line_total_minor)
`);
const updatePurchaseStatement = db.prepare(`
  UPDATE purchases
  SET supplier_id = @supplier_id, warehouse_id = @warehouse_id, purchase_date = @purchase_date, status = @status,
      total_amount_minor = @total_amount_minor, notes = @notes, approval_status = @approval_status,
      requested_by = @requested_by, requested_at = @requested_at, decided_by = @decided_by,
      decided_at = @decided_at, approval_note = @approval_note, updated_at = @updated_at
  WHERE id = @id
`);
const updateApprovalStatement = db.prepare(`
  UPDATE purchases
  SET approval_status = @approval_status, requested_by = @requested_by, requested_at = @requested_at,
      decided_by = @decided_by, decided_at = @decided_at, approval_note = @approval_note, updated_at = @updated_at
  WHERE id = @id AND approval_status = @expected_status AND status = 'Draft'
`);
const deleteItemsStatement = db.prepare("DELETE FROM purchase_items WHERE purchase_id = ?");
const deletePurchaseStatement = db.prepare("DELETE FROM purchases WHERE id = ?");

function purchaseError(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function toAmount(minorUnits) {
  return minorUnits / 100;
}

async function approvalThresholdMinor() {
  return Math.round(Number(await getSetting("purchase_approval_threshold") || 0) * 100);
}

async function approvalRequired(totalMinor) {
  return totalMinor >= await approvalThresholdMinor();
}

function decodeItem(item) {
  const { unit_cost_minor: unitCostMinor, line_total_minor: lineTotalMinor, ...record } = item;
  return { ...record, unit_cost: toAmount(unitCostMinor), line_total: toAmount(lineTotalMinor) };
}

async function decodeSummary(row) {
  return {
    id: row.id,
    supplier_id: row.supplier_id,
    supplier_name: row.supplier_name,
    warehouse_id: row.warehouse_id,
    warehouse_name: row.warehouse_name,
    purchase_date: row.purchase_date,
    status: row.status,
    total_amount: toAmount(row.total_amount_minor),
    notes: row.notes,
    approval_status: row.approval_status,
    approval_required: await approvalRequired(row.total_amount_minor),
    requested_by: row.requested_by,
    requested_at: row.requested_at,
    decided_by: row.decided_by,
    decided_at: row.decided_at,
    approval_note: row.approval_note,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

async function decodePurchase(row) {
  if (!row) return null;
  return { ...(await decodeSummary(row)), items: (await getItemsStatement.all(row.id)).map(decodeItem) };
}

async function getPurchase(id) {
  return await decodePurchase(await getPurchaseStatement.get(id));
}

async function listPurchases() {
  return Promise.all((await listStatement.all()).map(decodeSummary));
}

function normalizeItems(items) {
  return items.map((item) => {
    const unitCostMinor = Math.round(item.unit_cost * 100);
    return {
      id: randomUUID(),
      inventory_item_id: item.inventory_item_id,
      quantity: item.quantity,
      unit_cost_minor: unitCostMinor,
      line_total_minor: unitCostMinor * item.quantity,
    };
  });
}

function totalFor(items) {
  return items.reduce((total, item) => total + item.line_total_minor, 0);
}

function itemsSignature(items) {
  return items
    .map((item) => `${item.inventory_item_id}:${item.quantity}:${item.unit_cost_minor}`)
    .sort()
    .join("|");
}

async function receiveStock(purchaseId, warehouseId, items, { actorEmail, now }) {
  for (const item of items) {
    await applyStockChange({
      inventoryItemId: item.inventory_item_id,
      warehouseId,
      change: item.quantity,
      type: "Purchase Receipt",
      referenceType: "purchase",
      referenceId: purchaseId,
      actorEmail,
      now,
    });
    // Remember the latest cost so reorders and valuations use a current price.
    await updateItemCostStatement.run(item.unit_cost_minor, item.inventory_item_id);
  }
}

async function assertApprovedFor(status, approvalStatus, totalMinor) {
  if ((status === "Ordered" || status === "Received") && await approvalRequired(totalMinor) && approvalStatus !== "Approved") {
    throw purchaseError(
      "This purchase must be approved before it can be ordered or received. Submit it for approval first.",
      "PURCHASE_APPROVAL_REQUIRED"
    );
  }
}

async function createPurchase(fields, { actorEmail = "" } = {}) {
  const items = normalizeItems(fields.items);
  const totalAmountMinor = totalFor(items);
  if (!Number.isSafeInteger(totalAmountMinor)) {
    throw purchaseError("Purchase total exceeds the supported amount.", "PURCHASE_TOTAL_OVERFLOW");
  }
  await assertApprovedFor(fields.status, "Not Submitted", totalAmountMinor);
  const now = new Date().toISOString();
  const purchase = {
    id: randomUUID(),
    supplier_id: fields.supplier_id,
    warehouse_id: await resolveWarehouseId(fields.warehouse_id),
    purchase_date: fields.purchase_date,
    status: fields.status,
    total_amount_minor: totalAmountMinor,
    notes: fields.notes,
    created_at: now,
    updated_at: now,
  };

  await db.transaction(async () => {
    await insertPurchaseStatement.run(purchase);
    for (const item of items) await insertItemStatement.run({ ...item, purchase_id: purchase.id });
    if (purchase.status === "Received") await receiveStock(purchase.id, purchase.warehouse_id, items, { actorEmail, now });
  })();

  return await getPurchase(purchase.id);
}

async function updatePurchase(id, fields, { actorEmail = "" } = {}) {
  const currentRow = await getPurchaseStatement.get(id);
  if (!currentRow) return null;
  if (currentRow.status === "Received" || currentRow.status === "Cancelled") {
    throw purchaseError("Received or cancelled purchases cannot be changed.", "PURCHASE_FINALIZED");
  }

  const existingItems = (await getItemsStatement.all(id)).map((item) => ({
    inventory_item_id: item.inventory_item_id,
    quantity: item.quantity,
    unit_cost_minor: item.unit_cost_minor,
    line_total_minor: item.line_total_minor,
  }));
  const items = fields.items === undefined ? existingItems : normalizeItems(fields.items);
  const totalAmountMinor = totalFor(items);
  if (!Number.isSafeInteger(totalAmountMinor)) {
    throw purchaseError("Purchase total exceeds the supported amount.", "PURCHASE_TOTAL_OVERFLOW");
  }
  const nextStatus = fields.status ?? currentRow.status;
  if (currentRow.status === "Ordered" && nextStatus === "Draft") {
    throw purchaseError("An ordered purchase cannot be returned to Draft.", "PURCHASE_INVALID_TRANSITION");
  }
  const supplierId = fields.supplier_id ?? currentRow.supplier_id;
  const warehouseId = fields.warehouse_id === undefined ? currentRow.warehouse_id : await resolveWarehouseId(fields.warehouse_id);

  // Changing what is being bought (or from whom) invalidates any approval.
  const contentChanged = supplierId !== currentRow.supplier_id ||
    itemsSignature(items) !== itemsSignature(existingItems);
  const approval = contentChanged && currentRow.approval_status !== "Not Submitted"
    ? { approval_status: "Not Submitted", requested_by: null, requested_at: null, decided_by: null, decided_at: null, approval_note: "" }
    : {
      approval_status: currentRow.approval_status,
      requested_by: currentRow.requested_by,
      requested_at: currentRow.requested_at,
      decided_by: currentRow.decided_by,
      decided_at: currentRow.decided_at,
      approval_note: currentRow.approval_note,
    };
  if (nextStatus !== "Cancelled") await assertApprovedFor(nextStatus, approval.approval_status, totalAmountMinor);

  const now = new Date().toISOString();
  const purchase = {
    id,
    supplier_id: supplierId,
    warehouse_id: warehouseId,
    purchase_date: fields.purchase_date ?? currentRow.purchase_date,
    status: nextStatus,
    total_amount_minor: totalAmountMinor,
    notes: fields.notes ?? currentRow.notes,
    ...approval,
    updated_at: now,
  };

  await db.transaction(async () => {
    if (fields.items !== undefined) {
      await deleteItemsStatement.run(id);
      for (const item of items) await insertItemStatement.run({ ...item, id: randomUUID(), purchase_id: id });
    }
    await updatePurchaseStatement.run(purchase);
    if (currentRow.status !== "Received" && nextStatus === "Received") {
      await receiveStock(id, warehouseId, items, { actorEmail, now });
    }
  })();

  return await getPurchase(id);
}

/** Draft → Pending approval. */
async function submitPurchaseForApproval(id, { actorEmail }) {
  const row = await getPurchaseStatement.get(id);
  if (!row) return null;
  if (row.status !== "Draft") throw purchaseError("Only draft purchases can be submitted for approval.", "PURCHASE_INVALID_TRANSITION");
  if (!["Not Submitted", "Rejected"].includes(row.approval_status)) {
    throw purchaseError(`This purchase is already ${row.approval_status.toLowerCase()}.`, "PURCHASE_INVALID_TRANSITION");
  }
  const now = new Date().toISOString();
  const result = await updateApprovalStatement.run({
    id,
    expected_status: row.approval_status,
    approval_status: "Pending",
    requested_by: actorEmail,
    requested_at: now,
    decided_by: null,
    decided_at: null,
    approval_note: "",
    updated_at: now,
  });
  if (result.changes !== 1) throw purchaseError("The purchase changed. Reload and try again.", "PURCHASE_INVALID_TRANSITION");
  return await getPurchase(id);
}

/** Pending → Approved / Rejected. Requesters cannot approve their own request (except Administrators). */
async function decidePurchaseApproval(id, decision, { actorEmail, actorRole, note = "" }) {
  const row = await getPurchaseStatement.get(id);
  if (!row) return null;
  if (row.status !== "Draft" || row.approval_status !== "Pending") {
    throw purchaseError("Only purchases awaiting approval can be approved or rejected.", "PURCHASE_INVALID_TRANSITION");
  }
  if (actorRole !== "Administrator" && row.requested_by && row.requested_by.toLowerCase() === actorEmail.toLowerCase()) {
    throw purchaseError("You can't approve or reject a purchase you submitted.", "PURCHASE_SELF_APPROVAL");
  }
  if (decision === "Rejected" && !note.trim()) {
    throw purchaseError("Give a reason when rejecting a purchase.", "PURCHASE_NOTE_REQUIRED");
  }
  const now = new Date().toISOString();
  const result = await updateApprovalStatement.run({
    id,
    expected_status: "Pending",
    approval_status: decision,
    requested_by: row.requested_by,
    requested_at: row.requested_at,
    decided_by: actorEmail,
    decided_at: now,
    approval_note: note.trim(),
    updated_at: now,
  });
  if (result.changes !== 1) throw purchaseError("The purchase changed. Reload and try again.", "PURCHASE_INVALID_TRANSITION");
  return await getPurchase(id);
}

async function deletePurchase(id) {
  const purchase = await getPurchase(id);
  if (!purchase) return null;
  if (["Received", "Ordered"].includes(purchase.status)) {
    throw purchaseError("Ordered or received purchases cannot be deleted.", "PURCHASE_NOT_DELETABLE");
  }
  await db.transaction(async () => {
    await deleteItemsStatement.run(id);
    await deletePurchaseStatement.run(id);
  })();
  return purchase;
}

// Mutations run atomically (see db.atomic).
module.exports = {
  PURCHASE_STATUSES,
  APPROVAL_STATUSES,
  approvalRequired,
  listPurchases,
  getPurchase,
  createPurchase: db.atomic(createPurchase),
  updatePurchase: db.atomic(updatePurchase),
  submitPurchaseForApproval: db.atomic(submitPurchaseForApproval),
  decidePurchaseApproval: db.atomic(decidePurchaseApproval),
  deletePurchase: db.atomic(deletePurchase),
};
