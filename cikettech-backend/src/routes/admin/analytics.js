const express = require("express");
const { getAnalytics } = require("../../data/admin/analytics");

const router = express.Router();

router.get("/", async (req, res) => {
  res.json(await getAnalytics(req.query.range));
});

module.exports = router;
