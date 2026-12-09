const { db } = require("../../db");

const insertStatement = db.prepare(`
  INSERT INTO admin_audit_logs (actor_email, actor_role, action, entity_type, entity_id, created_at)
  VALUES (@actor_email, @actor_role, @action, @entity_type, @entity_id, @created_at)
`);
const listStatement = db.prepare(`
  SELECT id, actor_email, actor_role, action, entity_type, entity_id, created_at
  FROM admin_audit_logs
  WHERE (@entity_type IS NULL OR entity_type = @entity_type)
  ORDER BY id DESC
  LIMIT @limit OFFSET @offset
`);
const countStatement = db.prepare(`
  SELECT COUNT(*) AS total
  FROM admin_audit_logs
  WHERE (@entity_type IS NULL OR entity_type = @entity_type)
`);

async function writeAuditLog({ actorEmail, actorRole, action, entityType, entityId }) {
  await insertStatement.run({
    actor_email: actorEmail,
    actor_role: actorRole,
    action,
    entity_type: entityType,
    entity_id: entityId ? String(entityId).slice(0, 200) : null,
    created_at: new Date().toISOString(),
  });
}

async function listAuditLogs({ entityType = null, limit = 50, offset = 0 } = {}) {
  const filters = { entity_type: entityType, limit, offset };
  return {
    items: await listStatement.all(filters),
    total: (await countStatement.get(filters)).total,
    limit,
    offset,
  };
}

module.exports = { writeAuditLog, listAuditLogs };
