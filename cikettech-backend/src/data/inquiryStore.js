const { db, onInit, seedIfEmpty } = require("../db");
const seedInquiries = require("./admin/inquiries");

onInit(() => seedIfEmpty("inquiries", seedInquiries));

async function nextId() {
  const rows = await db.prepare(`SELECT id FROM inquiries`).all();
  const nums = rows.map((r) => Number(r.id)).filter((n) => Number.isFinite(n));
  return String((nums.length ? Math.max(...nums) : 0) + 1);
}

function initialsOf(name) {
  const parts = String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase());
  return parts.join("") || "??";
}

/** Writes a public form submission (contact or quote request) into the same
 * `inquiries` collection the admin Customer Inquiries page reads from. */
/** Picking the next id and inserting run in one serialised transaction. */
const createInquiry = (fields) => db.transaction(() => insertInquiry(fields))();

async function insertInquiry({ name, org, type, product, email, phone, subject, message }) {
  const now = new Date();
  const id = await nextId();
  const record = {
    id,
    name,
    initials: initialsOf(name),
    org: org || "N/A",
    type: type || "General",
    product: product || "N/A",
    date: now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    time: now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
    createdAt: now.toISOString(),
    status: "New",
    email,
    phone: phone || "N/A",
    subject,
    message,
  };
  await db.prepare(`INSERT INTO inquiries (id, data) VALUES (?, ?)`).run(id, JSON.stringify(record));
  return record;
}

module.exports = { createInquiry };
