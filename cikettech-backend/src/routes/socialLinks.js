const express = require("express");
const { getSettings } = require("../data/admin/settings");

const router = express.Router();

router.get("/", async (req, res) => {
  res.json((await getSettings()).socialLinks);
});

module.exports = router;
