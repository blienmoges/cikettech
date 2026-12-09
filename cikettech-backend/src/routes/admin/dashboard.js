const express = require("express");
const { getDashboard } = require("../../data/admin/dashboard");

const router = express.Router();

router.get("/", async (req, res) => {
  res.json(await getDashboard());
});

module.exports = router;
