const express = require("express");
const { canRead, ROLES, ROLE_DESCRIPTIONS } = require("../../utils/permissions");
const { requireRole } = require("../../middleware/auth");
const { getEnterpriseDashboard } = require("../../data/admin/enterpriseDashboard");
const { getProfitAndLoss } = require("../../data/admin/finance");
const { getSettings, validateSettings, updateSettings } = require("../../data/admin/enterpriseSettings");
const { isValidDate } = require("../../utils/validation");

/**
 * Cross-module enterprise endpoints: the live overview, the profit & loss
 * report, company/payroll settings, and the role catalogue.
 */
const router = express.Router();

function forbid(res) {
  return res.status(403).json({ error: "You don't have permission to do that." });
}

router.get("/dashboard", async (req, res) => {
  res.json(await getEnterpriseDashboard(req.user.role));
});

router.get("/profit-loss", async (req, res) => {
  if (!canRead(req.user.role, "finance_reports")) return forbid(res);
  const fromDate = req.query.from || null;
  const toDate = req.query.to || null;
  if ((fromDate && !isValidDate(fromDate)) || (toDate && !isValidDate(toDate))) {
    return res.status(400).json({ error: "Dates must be valid dates in YYYY-MM-DD format." });
  }
  if (fromDate && toDate && fromDate > toDate) return res.status(400).json({ error: "From date cannot be after to date." });
  res.json(await getProfitAndLoss({ fromDate, toDate }));
});

router.get("/roles", async (req, res) => {
  res.json(ROLES.map((role) => ({ role, description: ROLE_DESCRIPTIONS[role] })));
});

router.get("/settings", async (req, res) => {
  if (!canRead(req.user.role, "enterprise_settings")) return forbid(res);
  res.json(await getSettings());
});

router.put("/settings", requireRole("Administrator"), async (req, res) => {
  const { errors, values } = validateSettings(req.body || {});
  if (errors.length) return res.status(400).json({ error: "Validation failed.", details: errors });
  res.locals.auditEntityId = Object.keys(values).join(",").slice(0, 200) || "settings";
  res.json(await updateSettings(values));
});

module.exports = router;
