const { randomUUID } = require("crypto");
const { db } = require("../../db");

const CUSTOMER_TYPES = ["Individual", "Business", "Government", "Nonprofit", "Other"];
const listStatement = db.prepare("SELECT * FROM customers ORDER BY created_at DESC");
const getStatement = db.prepare("SELECT * FROM customers WHERE id = ?");
const insertStatement = db.prepare(`
  INSERT INTO customers (id, full_name, organization, email, phone, address, customer_type, created_at, updated_at)
  VALUES (@id, @full_name, @organization, @email, @phone, @address, @customer_type, @created_at, @updated_at)
`);
const updateStatement = db.prepare(`
  UPDATE customers
  SET full_name = @full_name, organization = @organization, email = @email,
      phone = @phone, address = @address, customer_type = @customer_type, updated_at = @updated_at
  WHERE id = @id
`);
const deleteStatement = db.prepare("DELETE FROM customers WHERE id = ?");

function listCustomers() {
  return listStatement.all();
}

function getCustomer(id) {
  return getStatement.get(id) || null;
}

function createCustomer(fields) {
  const now = new Date().toISOString();
  const customer = {
    id: randomUUID(),
    ...fields,
    created_at: now,
    updated_at: now,
  };
  insertStatement.run(customer);
  return customer;
}

function updateCustomer(id, fields) {
  const existing = getCustomer(id);
  if (!existing) return null;
  const customer = { ...existing, ...fields, updated_at: new Date().toISOString() };
  updateStatement.run(customer);
  return customer;
}

function deleteCustomer(id) {
  const existing = getCustomer(id);
  if (!existing) return null;
  deleteStatement.run(id);
  return existing;
}

module.exports = { CUSTOMER_TYPES, listCustomers, getCustomer, createCustomer, updateCustomer, deleteCustomer };
