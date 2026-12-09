const { writeAuditLog } = require("../data/admin/auditLogs");

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
// First path segments that name a collection-level action rather than a record ID.
const COLLECTION_ACTIONS = new Set(["status", "bulk", "reorder", "transfers", "from-sale", "settings"]);

function auditAdminMutations(entityType) {
  return (req, res, next) => {
    if (!MUTATION_METHODS.has(req.method)) return next();

    const pathParts = req.path.split("/").filter(Boolean);
    const routeEntityId = pathParts[0] && !COLLECTION_ACTIONS.has(pathParts[0]) ? pathParts[0] : null;
    let responseEntityId = null;
    const sendJson = res.json.bind(res);
    res.json = (body) => {
      if (body && typeof body === "object" && !Array.isArray(body)) {
        responseEntityId = body.id || body.email || body.employee?.id || body.customer?.id ||
          body.item?.id || body.supplier?.id || body.purchase?.id || body.sale?.id ||
          body.project?.id || body.invoice?.id || body.payment?.id || body.expense?.id ||
          body.warehouse?.id || body.run?.id || body.leave?.id || null;
      }
      return sendJson(body);
    };

    res.once("finish", () => {
      if (res.statusCode < 200 || res.statusCode >= 300) return;
      // Routes can name workflow steps (APPROVE, PAY, ...) and the affected
      // record explicitly via res.locals when the URL alone is ambiguous.
      const action = res.locals.auditAction ? res.locals.auditAction : req.method === "POST"
        ? "CREATE"
        : req.method === "DELETE"
          ? "DELETE"
          : req.method === "PATCH" && typeof req.body?.status === "string"
            ? "STATUS_CHANGE"
            : "UPDATE";
      try {
        writeAuditLog({
          actorEmail: req.user.email,
          actorRole: req.user.role,
          action,
          entityType,
          entityId: res.locals.auditEntityId || routeEntityId || responseEntityId,
        });
      } catch (error) {
        console.error("[admin audit] Failed to record successful admin mutation.", {
          entityType,
          action,
          method: req.method,
          error,
        });
      }
    });

    next();
  };
}

module.exports = { auditAdminMutations };
