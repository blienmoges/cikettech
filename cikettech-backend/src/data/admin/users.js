const bcrypt = require("bcryptjs");
const { db, onInit } = require("../../db");

const { ROLES } = require("../../utils/permissions");

const DEMO_PASSWORD = "CikettechAdmin!2024";
const SEED_EMAIL = "admin@cikettech.com";

// The users table comes from the schema migrations. A brand-new database gets
// one Administrator so someone can sign in; change its password right away.
onInit(async () => {
  const existing = await db.prepare(`SELECT email FROM users WHERE email = ?`).get(SEED_EMAIL);
  if (!existing) {
    await db.prepare(`INSERT INTO users (email, "passwordHash", name, role) VALUES (?, ?, ?, ?) ON CONFLICT (email) DO NOTHING`).run(
      SEED_EMAIL,
      bcrypt.hashSync(DEMO_PASSWORD, 10),
      "Admin User",
      "Administrator"
    );
  }
});

async function findUser(email) {
  return db.prepare(`SELECT * FROM users WHERE lower(email) = lower(?)`).get(String(email || ""));
}

function verifyPassword(user, password) {
  return bcrypt.compareSync(password || "", user.passwordHash);
}

async function updatePassword(email, newPassword) {
  const hash = bcrypt.hashSync(newPassword, 10);
  await db.prepare(`UPDATE users SET "passwordHash" = ? WHERE lower(email) = lower(?)`).run(hash, email);
}

async function listUsers() {
  return db.prepare(`SELECT email, name, role FROM users ORDER BY email ASC`).all();
}

async function countAdministrators() {
  return (await db.prepare(`SELECT COUNT(*) AS n FROM users WHERE role = 'Administrator'`).get()).n;
}

async function createUser({ email, password, name, role }) {
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanRole = ROLES.includes(role) ? role : "Editor";
  await db.prepare(`INSERT INTO users (email, "passwordHash", name, role) VALUES (?, ?, ?, ?)`).run(
    cleanEmail,
    bcrypt.hashSync(password, 10),
    String(name || "").trim() || cleanEmail,
    cleanRole
  );
  return { email: cleanEmail, name: name || cleanEmail, role: cleanRole };
}

async function updateUserRole(email, role) {
  if (!ROLES.includes(role)) throw new Error("Invalid role.");
  await db.prepare(`UPDATE users SET role = ? WHERE lower(email) = lower(?)`).run(role, email);
}

async function deleteUser(email) {
  await db.prepare(`DELETE FROM users WHERE lower(email) = lower(?)`).run(email);
}

module.exports = {
  ROLES,
  findUser,
  verifyPassword,
  updatePassword,
  listUsers,
  countAdministrators,
  createUser,
  updateUserRole,
  deleteUser,
  DEMO_PASSWORD,
};
