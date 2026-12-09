const jwt = require("jsonwebtoken");
const { findUser } = require("../data/admin/users");
const { isRole } = require("../utils/permissions");

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error(
    "JWT_SECRET environment variable is required. Copy .env.example to .env and set a real secret."
  );
}
const TOKEN_TTL = "8h";

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: TOKEN_TTL });
}

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

/** Requires a valid bearer token on every request (any HTTP method). */
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Authentication required." });
  let claims;
  try {
    claims = verifyToken(token);
  } catch {
    return res.status(401).json({ error: "Invalid or expired session. Please log in again." });
  }
  let user;
  try {
    user = await findUser(claims.email);
  } catch (error) {
    return next(error);
  }
  if (!user || !isRole(user.role)) {
    return res.status(401).json({ error: "Invalid or expired session. Please log in again." });
  }
  req.user = { email: user.email, name: user.name, role: user.role };
  next();
}

/** Requires a valid bearer token only for methods that change data; GET stays public. */
function requireAuthForMutations(req, res, next) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  return requireAuth(req, res, next);
}

/** Requires an already-authenticated request (req.user set by requireAuth) whose
 * role is one of `roles`. Mount after requireAuth/requireAuthForMutations. */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: "Authentication required." });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "You don't have permission to do that." });
    }
    next();
  };
}

module.exports = { signToken, verifyToken, requireAuth, requireAuthForMutations, requireRole };
