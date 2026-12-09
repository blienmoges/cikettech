const express = require("express");
const { listAuditLogs } = require("../../data/admin/auditLogs");

const router = express.Router();
const ENTITY_TYPES = new Set([
  "users",
  "customers",
  "inventory",
  "suppliers",
  "purchases",
  "sales",
  "business_projects",
  "employees",
  "warehouses",
  "invoices",
  "payments",
  "expenses",
  "attendance",
  "leave",
  "payroll",
  "enterprise_settings",
]);

function parseInteger(value, defaultValue, maximum) {
  if (value === undefined) return defaultValue;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number <= maximum ? number : null;
}

router.get("/", async (req, res) => {
  const limit = parseInteger(req.query.limit, 50, 200);
  const offset = parseInteger(req.query.offset, 0, Number.MAX_SAFE_INTEGER);
  const entityType = req.query.entity_type || null;
  if (limit === null || limit < 1) {
    return res.status(400).json({ error: "Limit must be an integer between 1 and 200." });
  }
  if (offset === null) return res.status(400).json({ error: "Offset must be a non-negative integer." });
  if (entityType !== null && (typeof entityType !== "string" || !ENTITY_TYPES.has(entityType))) {
    return res.status(400).json({ error: "Entity type is invalid." });
  }
  res.json(await listAuditLogs({ entityType, limit, offset }));
});

module.exports = router;
