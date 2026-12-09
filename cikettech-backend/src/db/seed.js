const { onInit, seedIfEmpty } = require("./index");

const products = require("../data/admin/products");
const news = require("../data/admin/news");
const projects = require("../data/admin/projects");
const awards = require("../data/admin/awards");
const downloads = require("../data/admin/downloads");
const inquiries = require("../data/admin/inquiries");
const knowledgeBase = require("../data/admin/knowledgeBase");
const images = require("../data/admin/images");

/** Queues the website-content seed data; it runs at database startup. */
function seedAll() {
  onInit(async () => {
    await seedIfEmpty("products", products);
    await seedIfEmpty("news", news);
    await seedIfEmpty("projects", projects);
    await seedIfEmpty("awards", awards);
    await seedIfEmpty("downloads", downloads);
    await seedIfEmpty("inquiries", inquiries);
    await seedIfEmpty("knowledgeBase", knowledgeBase);
    await seedIfEmpty("images", images);
  });
}

module.exports = { seedAll };
