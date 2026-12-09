const { randomUUID } = require("crypto");
const { db } = require("../../db");

const BUSINESS_PROJECT_STATUSES = ["Planned", "In Progress", "On Hold", "Completed", "Cancelled"];
const selectFields = `
  p.*,
  c.full_name AS customer_name,
  c.organization AS customer_organization
`;
const listStatement = db.prepare(`
  SELECT ${selectFields}
  FROM business_projects p
  LEFT JOIN customers c ON c.id = p.customer_id
  ORDER BY
    CASE p.status WHEN 'In Progress' THEN 0 WHEN 'Planned' THEN 1 WHEN 'On Hold' THEN 2 ELSE 3 END,
    p.target_date IS NULL,
    p.target_date,
    p.created_at DESC
`);
const getStatement = db.prepare(`
  SELECT ${selectFields}
  FROM business_projects p
  LEFT JOIN customers c ON c.id = p.customer_id
  WHERE p.id = ?
`);
const insertStatement = db.prepare(`
  INSERT INTO business_projects (
    id, project_name, customer_id, description, status, start_date, target_date,
    budget_minor, created_at, updated_at
  ) VALUES (
    @id, @project_name, @customer_id, @description, @status, @start_date, @target_date,
    @budget_minor, @created_at, @updated_at
  )
`);
const updateStatement = db.prepare(`
  UPDATE business_projects
  SET project_name = @project_name, customer_id = @customer_id, description = @description,
      status = @status, start_date = @start_date, target_date = @target_date,
      budget_minor = @budget_minor, updated_at = @updated_at
  WHERE id = @id
`);
const deleteStatement = db.prepare("DELETE FROM business_projects WHERE id = ?");

function decodeProject(row) {
  if (!row) return null;
  const { budget_minor: budgetMinor, ...project } = row;
  return {
    ...project,
    budget: budgetMinor === null ? null : budgetMinor / 100,
  };
}

async function listBusinessProjects() {
  return (await listStatement.all()).map(decodeProject);
}

async function getBusinessProject(id) {
  return decodeProject(await getStatement.get(id));
}

async function createBusinessProject(fields) {
  const now = new Date().toISOString();
  const project = {
    id: randomUUID(),
    ...fields,
    budget_minor: fields.budget === null ? null : Math.round(fields.budget * 100),
    created_at: now,
    updated_at: now,
  };
  delete project.budget;
  await insertStatement.run(project);
  return await getBusinessProject(project.id);
}

async function updateBusinessProject(id, fields) {
  if (!await getBusinessProject(id)) return null;
  const project = {
    id,
    ...fields,
    budget_minor: fields.budget === null ? null : Math.round(fields.budget * 100),
    updated_at: new Date().toISOString(),
  };
  delete project.budget;
  await updateStatement.run(project);
  return await getBusinessProject(id);
}

async function deleteBusinessProject(id) {
  const project = await getBusinessProject(id);
  if (!project) return null;
  await deleteStatement.run(id);
  return project;
}

// Mutations run atomically (see db.atomic).
module.exports = {
  BUSINESS_PROJECT_STATUSES,
  listBusinessProjects,
  getBusinessProject,
  createBusinessProject: db.atomic(createBusinessProject),
  updateBusinessProject: db.atomic(updateBusinessProject),
  deleteBusinessProject: db.atomic(deleteBusinessProject),
};
