const express = require("express");
const { db } = require("../../db");

const router = express.Router();

async function rowsOf(collection) {
  return (await db
    .prepare(`SELECT data FROM "${collection}" ORDER BY seq ASC`)
    .all())
    .map((row) => JSON.parse(row.data));
}

function isDone(status) {
  return status === "Complete" || status === "Ready";
}

const sections = [
  { key: "products", label: "Products", href: "/admin/products", enField: "english", amField: "amharic" },
  { key: "news", label: "News", href: "/admin/news", enField: "en", amField: "am" },
  { key: "projects", label: "Projects", href: "/admin/projects", enField: "en", amField: "am" },
  { key: "awards", label: "Awards", href: "/admin/awards", enField: "en", amField: "am" },
];

router.get("/", async (req, res) => {
  const breakdown = await Promise.all(sections.map(async ({ key, label, href, enField, amField }) => {
    const items = await rowsOf(key);
    return {
      key,
      label,
      href,
      total: items.length,
      enComplete: items.filter((i) => isDone(i[enField])).length,
      amComplete: items.filter((i) => isDone(i[amField])).length,
    };
  }));

  const kb = await rowsOf("knowledgeBase");
  breakdown.push({
    key: "knowledgeBase",
    label: "Knowledge Base",
    href: "/admin/knowledge-base",
    total: kb.length,
    enComplete: kb.filter((e) => e.questionEn && e.answerEn).length,
    amComplete: kb.filter((e) => e.questionAm && e.answerAm).length,
  });

  const languages = [
    { code: "en", name: "English", status: "Active", description: "Default language. Required for all content." },
    { code: "am", name: "Amharic", status: "Active", description: "Secondary language — coverage tracked per item below." },
  ];

  res.json({ languages, breakdown });
});

module.exports = router;
