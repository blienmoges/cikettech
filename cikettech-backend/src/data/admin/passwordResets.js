const crypto = require("crypto");
const { db } = require("../../db");

const TOKEN_TTL_MS = 30 * 60 * 1000;

async function createResetToken(email) {
  const token = crypto.randomBytes(24).toString("hex");
  await db.prepare(`INSERT INTO password_resets (token, email, "expiresAt") VALUES (?, ?, ?)`).run(
    token,
    email.toLowerCase(),
    Date.now() + TOKEN_TTL_MS
  );
  return token;
}

async function consumeResetToken(token) {
  // DELETE ... RETURNING makes each token single-use even under concurrency.
  const row = await db.prepare(`DELETE FROM password_resets WHERE token = ? RETURNING email, "expiresAt"`).get(token);
  if (!row) return null;
  if (row.expiresAt < Date.now()) return null;
  return row.email;
}

module.exports = { createResetToken, consumeResetToken };
