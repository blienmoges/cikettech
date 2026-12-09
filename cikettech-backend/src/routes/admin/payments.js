const express = require("express");
const { listPayments, deletePayment } = require("../../data/admin/invoices");
const { isValidDate } = require("../../utils/validation");

const router = express.Router();

router.get("/", async (req, res) => {
  const fromDate = isValidDate(req.query.from) ? req.query.from : null;
  const toDate = isValidDate(req.query.to) ? req.query.to : null;
  res.json(await listPayments({ fromDate, toDate }));
});

router.delete("/:id", async (req, res) => {
  if (req.user?.role !== "Administrator") {
    return res.status(403).json({ error: "Only Administrators can delete payments." });
  }
  try {
    const result = await deletePayment(req.params.id);
    if (!result) return res.status(404).json({ error: "Payment not found." });
    res.json({ message: "Deleted.", ...result });
  } catch (error) {
    if (error.code === "INVOICE_FINALIZED") return res.status(409).json({ error: error.message });
    throw error;
  }
});

module.exports = router;
