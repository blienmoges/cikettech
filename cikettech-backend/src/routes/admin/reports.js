const express = require("express");
const { getReport } = require("../../data/admin/reports");

const router = express.Router();

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

router.get("/", async (req, res) => {
  const fromDate = req.query.from || null;
  const toDate = req.query.to || null;
  if (fromDate && !isValidDate(fromDate)) {
    return res.status(400).json({ error: "From date must be a valid date in YYYY-MM-DD format." });
  }
  if (toDate && !isValidDate(toDate)) {
    return res.status(400).json({ error: "To date must be a valid date in YYYY-MM-DD format." });
  }
  if (fromDate && toDate && fromDate > toDate) {
    return res.status(400).json({ error: "From date cannot be after to date." });
  }
  res.json(await getReport({ fromDate, toDate }));
});

module.exports = router;
