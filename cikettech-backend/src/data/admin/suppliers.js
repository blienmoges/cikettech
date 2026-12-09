const { randomUUID } = require("crypto");
const { db } = require("../../db");

const listStatement = db.prepare("SELECT * FROM suppliers ORDER BY supplier_name COLLATE NOCASE");
const getStatement = db.prepare("SELECT * FROM suppliers WHERE id = ?");
const insertStatement = db.prepare(`
  INSERT INTO suppliers
    (id, supplier_name, contact_person, email, phone, address, products_supplied, created_at, updated_at)
  VALUES
    (@id, @supplier_name, @contact_person, @email, @phone, @address, @products_supplied, @created_at, @updated_at)
`);
const updateStatement = db.prepare(`
  UPDATE suppliers
  SET supplier_name = @supplier_name, contact_person = @contact_person, email = @email,
      phone = @phone, address = @address, products_supplied = @products_supplied, updated_at = @updated_at
  WHERE id = @id
`);
const deleteStatement = db.prepare("DELETE FROM suppliers WHERE id = ?");

function decodeSupplier(row) {
  if (!row) return null;
  return { ...row, products_supplied: JSON.parse(row.products_supplied) };
}

function listSuppliers() {
  return listStatement.all().map(decodeSupplier);
}

function getSupplier(id) {
  return decodeSupplier(getStatement.get(id));
}

function createSupplier(fields) {
  const now = new Date().toISOString();
  const supplier = {
    id: randomUUID(),
    ...fields,
    products_supplied: JSON.stringify(fields.products_supplied),
    created_at: now,
    updated_at: now,
  };
  insertStatement.run(supplier);
  return decodeSupplier(supplier);
}

function updateSupplier(id, fields) {
  const existing = getStatement.get(id);
  if (!existing) return null;
  const supplier = {
    ...existing,
    ...fields,
    products_supplied: JSON.stringify(fields.products_supplied),
    updated_at: new Date().toISOString(),
  };
  updateStatement.run(supplier);
  return decodeSupplier(supplier);
}

function deleteSupplier(id) {
  const supplier = getSupplier(id);
  if (!supplier) return null;
  deleteStatement.run(id);
  return supplier;
}

module.exports = { listSuppliers, getSupplier, createSupplier, updateSupplier, deleteSupplier };
