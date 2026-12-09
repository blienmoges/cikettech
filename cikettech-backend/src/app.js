const path = require("path");
const express = require("express");
// Must load before any router is built: lets async handlers reject into next().
require("./utils/asyncRoutes");
const cors = require("cors");
const helmet = require("helmet");

const { seedAll } = require("./db/seed");
const { db, onInit, initDatabase, ensureCollection } = require("./db");
// Startup database work (migrations, then the tasks queued here and by the
// modules required below) runs once; requests wait for it (see below).
seedAll();
onInit(() => ensureCollection("performanceMetrics"));
onInit(() => ensureCollection("analyticsEvents"));

const homeRoutes = require("./routes/home");
const aboutRoutes = require("./routes/about");
const productRoutes = require("./routes/products");
const technologyRoutes = require("./routes/technology");
const innovationRoutes = require("./routes/innovation");
const impactRoutes = require("./routes/impact");
const socialLinksRoutes = require("./routes/socialLinks");
const contactRoutes = require("./routes/contact");
const assistantRoutes = require("./routes/assistant");
const translationRoutes = require("./routes/translations");
const quoteRoutes = require("./routes/quote");
const newsRoutes = require("./routes/news");
const projectsRoutes = require("./routes/projects");
const awardsRoutes = require("./routes/awards");

const adminAuthRoutes = require("./routes/admin/auth");
const adminDashboardRoutes = require("./routes/admin/dashboard");
const adminLanguagesRoutes = require("./routes/admin/languages");
const adminAnalyticsRoutes = require("./routes/admin/analytics");
const adminSettingsRoutes = require("./routes/admin/settings");
const adminProductRoutes = require("./routes/admin/products");
const adminNewsRoutes = require("./routes/admin/news");
const adminProjectRoutes = require("./routes/admin/projects");
const adminAwardRoutes = require("./routes/admin/awards");
const adminImageRoutes = require("./routes/admin/images");
const adminDownloadRoutes = require("./routes/admin/downloads");
const adminInquiryRoutes = require("./routes/admin/inquiries");
const adminKnowledgeBaseRoutes = require("./routes/admin/knowledgeBase");
const adminUploadRoutes = require("./routes/admin/uploads");
const adminUserRoutes = require("./routes/admin/users");
const adminCustomerRoutes = require("./routes/admin/customers");
const adminInventoryRoutes = require("./routes/admin/inventory");
const adminSupplierRoutes = require("./routes/admin/suppliers");
const adminPurchaseRoutes = require("./routes/admin/purchases");
const adminSaleRoutes = require("./routes/admin/sales");
const adminBusinessProjectRoutes = require("./routes/admin/businessProjects");
const adminEmployeeRoutes = require("./routes/admin/employees");
const adminReportRoutes = require("./routes/admin/reports");
const adminAuditLogRoutes = require("./routes/admin/auditLogs");
const adminWarehouseRoutes = require("./routes/admin/warehouses");
const adminInvoiceRoutes = require("./routes/admin/invoices");
const adminPaymentRoutes = require("./routes/admin/payments");
const adminExpenseRoutes = require("./routes/admin/expenses");
const adminAttendanceRoutes = require("./routes/admin/attendance");
const adminLeaveRoutes = require("./routes/admin/leave");
const adminPayrollRoutes = require("./routes/admin/payroll");
const adminExportRoutes = require("./routes/admin/exports");
const adminEnterpriseRoutes = require("./routes/admin/enterprise");
const { auditAdminMutations } = require("./middleware/audit");
const { requireModule } = require("./utils/permissions");
const { requireAuthForMutations, requireAuth, requireRole } = require("./middleware/auth");

const app = express();

// Every request waits until migrations and seeding have finished. server.js
// also awaits this before listening, so in production it is already settled.
const ready = initDatabase();
ready.catch((error) => console.error("[db] startup failed:", error));
app.locals.ready = ready;
app.use((req, res, next) => {
  ready.then(() => next(), next);
});

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// crossOriginResourcePolicy is relaxed to "cross-origin" because the Next.js
// frontend (a different origin/port) legitimately loads uploaded images and
// documents from this API's /uploads route — helmet's default "same-origin"
// would silently block that.
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());
app.use((req, res, next) => {
  if (req.method === "GET" && !req.path.startsWith("/api/admin") && req.path !== "/api/health") {
    res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  }
  next();
});
const uploadsDir = process.env.UPLOADS_DIR || path.join(__dirname, "..", "uploads");
app.use("/uploads", express.static(uploadsDir));

app.get("/", (req, res) => {
  res.json({ name: "CIKETTECH API", status: "ok", health: "/api/health" });
});

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/metrics", async (req, res) => {
  const { metrics, path: pagePath } = req.body || {};
  if (!metrics || typeof metrics !== "object" || typeof pagePath !== "string" || pagePath.length > 200) {
    return res.status(400).json({ error: "Valid metrics and path are required." });
  }
  const safeMetrics = Object.fromEntries(
    ["lcp", "cls", "inp"].filter((key) => Number.isFinite(Number(metrics[key]))).map((key) => [key, Number(metrics[key])])
  );
  if (!Object.keys(safeMetrics).length) return res.status(400).json({ error: "At least one metric is required." });
  await db.prepare(`INSERT INTO "performanceMetrics" (id, data) VALUES (?, ?)`).run(
    `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    JSON.stringify({ path: pagePath, metrics: safeMetrics, createdAt: new Date().toISOString() })
  );
  res.status(204).end();
});

app.post("/api/analytics/events", async (req, res) => {
  const { type, path: pagePath, visitorId, locale, device } = req.body || {};
  if (type !== "pageview" || typeof pagePath !== "string" || pagePath.length > 200 || typeof visitorId !== "string") {
    return res.status(400).json({ error: "Invalid analytics event." });
  }
  await db.prepare(`INSERT INTO "analyticsEvents" (id, data) VALUES (?, ?)`).run(
    `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    JSON.stringify({ type, path: pagePath, visitorId: visitorId.slice(0, 100), locale: locale === "am" ? "am" : "en", device: ["Desktop", "Mobile", "Tablet"].includes(device) ? device : "Desktop", createdAt: new Date().toISOString() })
  );
  res.status(204).end();
});

app.use("/api/home", homeRoutes);
app.use("/api/about", aboutRoutes);
app.use("/api/products", productRoutes);
app.use("/api/technology", technologyRoutes);
app.use("/api/innovation", innovationRoutes);
app.use("/api/impact", impactRoutes);
app.use("/api/social-links", socialLinksRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/assistant", assistantRoutes);
app.use("/api/translations", translationRoutes);
app.use("/api/quote", quoteRoutes);
app.use("/api/news", newsRoutes);
app.use("/api/projects", projectsRoutes);
app.use("/api/awards", awardsRoutes);

app.use("/api/admin/auth", adminAuthRoutes);
// Website-content admin (Administrator + Editor). Settings stays readable by
// every signed-in role because the profile page loads it.
const website = requireModule("website");
app.use("/api/admin/dashboard", requireAuth, website, adminDashboardRoutes);
app.use("/api/admin/languages", requireAuth, website, adminLanguagesRoutes);
app.use("/api/admin/translations", requireAuth, website, require("./routes/admin/translations"));
app.use("/api/admin/analytics", requireAuth, website, adminAnalyticsRoutes);
app.use("/api/admin/settings", requireAuth, (req, res, next) => (req.method === "GET" ? next() : website(req, res, next)), adminSettingsRoutes);
app.use("/api/admin/products", requireAuth, website, adminProductRoutes);
app.use("/api/admin/news", requireAuth, website, adminNewsRoutes);
app.use("/api/admin/projects", requireAuth, website, adminProjectRoutes);
app.use("/api/admin/awards", requireAuth, website, adminAwardRoutes);
app.use("/api/admin/images", requireAuth, website, adminImageRoutes);
app.use("/api/admin/downloads", requireAuth, website, adminDownloadRoutes);
app.use("/api/admin/inquiries", requireAuth, website, adminInquiryRoutes);
app.use("/api/admin/knowledge-base", requireAuth, website, adminKnowledgeBaseRoutes);
app.use("/api/admin/uploads", requireAuth, website, adminUploadRoutes);
// Unlike other admin resources, user accounts (emails, roles) are sensitive —
// every method here requires a real Administrator session, not just mutations.
app.use("/api/admin/users", requireAuth, requireRole("Administrator"), auditAdminMutations("users"), adminUserRoutes);

// Enterprise management. requireModule() maps the role to read/write access
// (see src/utils/permissions.js); routes add finer checks such as approvals
// and Administrator-only deletion.
function enterprise(path, moduleName, routes, { audit = moduleName, guard } = {}) {
  const handlers = [requireAuth, guard || requireModule(moduleName)];
  if (audit) handlers.push(auditAdminMutations(audit));
  app.use(path, ...handlers, routes);
}

// Purchase approval is decided by Accountants, who only have read access to
// purchases; the approval route performs its own role checks.
function purchaseGuard(req, res, next) {
  if (req.method === "PATCH" && /^\/[^/]+\/approval\/?$/.test(req.path)) {
    return requireModule("purchases")({ ...req, method: "GET" }, res, next);
  }
  return requireModule("purchases")(req, res, next);
}

enterprise("/api/admin/enterprise", "overview", adminEnterpriseRoutes, {
  audit: "enterprise_settings",
  guard: (req, res, next) => next(),
});
enterprise("/api/admin/customers", "customers", adminCustomerRoutes);
enterprise("/api/admin/inventory", "inventory", adminInventoryRoutes);
enterprise("/api/admin/warehouses", "warehouses", adminWarehouseRoutes);
enterprise("/api/admin/suppliers", "suppliers", adminSupplierRoutes);
enterprise("/api/admin/purchases", "purchases", adminPurchaseRoutes, { guard: purchaseGuard });
enterprise("/api/admin/sales", "sales", adminSaleRoutes);
enterprise("/api/admin/business-projects", "business_projects", adminBusinessProjectRoutes, { audit: "business_projects" });
enterprise("/api/admin/employees", "employees", adminEmployeeRoutes);
enterprise("/api/admin/attendance", "attendance", adminAttendanceRoutes);
enterprise("/api/admin/leave", "leave", adminLeaveRoutes);
enterprise("/api/admin/payroll", "payroll", adminPayrollRoutes);
enterprise("/api/admin/invoices", "invoices", adminInvoiceRoutes);
enterprise("/api/admin/payments", "payments", adminPaymentRoutes);
enterprise("/api/admin/expenses", "expenses", adminExpenseRoutes);
enterprise("/api/admin/reports", "reports", adminReportRoutes, { audit: null });
enterprise("/api/admin/exports", "overview", adminExportRoutes, { audit: null, guard: (req, res, next) => next() });
app.use("/api/admin/audit-logs", requireAuth, requireRole("Administrator"), adminAuditLogRoutes);

app.use((req, res) => {
  res.status(404).json({ error: `No route for ${req.method} ${req.originalUrl}` });
});

// Last-resort JSON error handler (malformed JSON bodies, unexpected errors).
// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  if (error.type === "entity.parse.failed") return res.status(400).json({ error: "Request body must be valid JSON." });
  console.error("[api] Unhandled error", { method: req.method, path: req.originalUrl, error });
  res.status(500).json({ error: "Something went wrong. Please try again." });
});

module.exports = app;
