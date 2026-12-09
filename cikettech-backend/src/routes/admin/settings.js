const express = require("express");
const { getSettings, updateSettings } = require("../../data/admin/settings");

const router = express.Router();

router.get("/", async (req, res) => {
  res.json(await getSettings());
});

router.put("/", async (req, res) => {
  res.json(await updateSettings(req.body));
});

module.exports = router;
