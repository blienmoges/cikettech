/**
 * Versioned PostgreSQL schema migrations, applied in order at startup and
 * recorded in schema_migrations. Each migration runs in its own transaction.
 *
 * Version 1 is the full baseline schema. It is the Postgres equivalent of the
 * thirteen SQLite migrations this project used before moving to Postgres
 * (customers through payroll), collapsed into one step because every Postgres
 * database starts empty. Add new changes as version 2, 3, ... — never edit a
 * migration that has already run in production.
 *
 * Conventions:
 * - Money is stored as BIGINT minor units (cents). Quantities and other
 *   whole numbers are BIGINT too, matching SQLite's 64-bit INTEGER, because
 *   the API accepts values up to Number.MAX_SAFE_INTEGER.
 * - Dates and timestamps are ISO-8601 TEXT, as the API exchanges them.
 * - Case-insensitive uniqueness (SKU, employee number, ...) uses unique
 *   indexes on lower(column).
 * - Line tables carry a `seq` identity column to keep insertion order.
 * - Flags stay 0/1 integers so the data layer is unchanged.
 */
const { randomUUID } = require("crypto");

const migrations = [
  {
    version: 1,
    async up(db) {
      await db.exec(`
        CREATE TABLE users (
          email TEXT PRIMARY KEY,
          "passwordHash" TEXT NOT NULL,
          name TEXT,
          role TEXT
        );

        CREATE TABLE password_resets (
          token TEXT PRIMARY KEY,
          email TEXT NOT NULL,
          "expiresAt" BIGINT NOT NULL
        );

        CREATE TABLE settings (
          id TEXT PRIMARY KEY,
          data TEXT NOT NULL
        );

        CREATE TABLE customers (
          id TEXT PRIMARY KEY,
          full_name TEXT NOT NULL,
          organization TEXT NOT NULL DEFAULT '',
          email TEXT NOT NULL DEFAULT '',
          phone TEXT NOT NULL DEFAULT '',
          address TEXT NOT NULL DEFAULT '',
          customer_type TEXT NOT NULL DEFAULT 'Business',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX customers_name_idx ON customers(full_name);
        CREATE INDEX customers_email_idx ON customers(email);

        CREATE TABLE suppliers (
          id TEXT PRIMARY KEY,
          supplier_name TEXT NOT NULL,
          contact_person TEXT NOT NULL DEFAULT '',
          email TEXT NOT NULL DEFAULT '',
          phone TEXT NOT NULL DEFAULT '',
          address TEXT NOT NULL DEFAULT '',
          products_supplied TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX suppliers_name_idx ON suppliers(supplier_name);
        CREATE INDEX suppliers_email_idx ON suppliers(email);

        CREATE TABLE inventory_items (
          id TEXT PRIMARY KEY,
          item_name TEXT NOT NULL,
          sku TEXT NOT NULL,
          item_type TEXT NOT NULL CHECK (item_type IN ('Product', 'Component')),
          quantity BIGINT NOT NULL CHECK (quantity >= 0),
          minimum_quantity BIGINT NOT NULL CHECK (minimum_quantity >= 0),
          storage_location TEXT NOT NULL DEFAULT '',
          reorder_quantity BIGINT NOT NULL DEFAULT 0 CHECK (reorder_quantity >= 0),
          unit_cost_minor BIGINT NOT NULL DEFAULT 0 CHECK (unit_cost_minor >= 0),
          preferred_supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE UNIQUE INDEX inventory_items_sku_key ON inventory_items(lower(sku));
        CREATE INDEX inventory_items_name_idx ON inventory_items(item_name);
        CREATE INDEX inventory_items_type_idx ON inventory_items(item_type);

        CREATE TABLE warehouses (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          code TEXT NOT NULL,
          location TEXT NOT NULL DEFAULT '',
          is_default BIGINT NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
          is_active BIGINT NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE UNIQUE INDEX warehouses_name_key ON warehouses(lower(name));
        CREATE UNIQUE INDEX warehouses_code_key ON warehouses(lower(code));
        CREATE UNIQUE INDEX warehouses_single_default_idx ON warehouses(is_default) WHERE is_default = 1;

        CREATE TABLE purchases (
          id TEXT PRIMARY KEY,
          supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
          purchase_date TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('Draft', 'Ordered', 'Received', 'Cancelled')),
          total_amount_minor BIGINT NOT NULL CHECK (total_amount_minor >= 0),
          notes TEXT NOT NULL DEFAULT '',
          warehouse_id TEXT REFERENCES warehouses(id),
          approval_status TEXT NOT NULL DEFAULT 'Not Submitted'
            CHECK (approval_status IN ('Not Submitted', 'Pending', 'Approved', 'Rejected')),
          requested_by TEXT,
          requested_at TEXT,
          decided_by TEXT,
          decided_at TEXT,
          approval_note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX purchases_supplier_id_idx ON purchases(supplier_id);
        CREATE INDEX purchases_status_idx ON purchases(status);
        CREATE INDEX purchases_date_idx ON purchases(purchase_date);
        CREATE INDEX purchases_approval_status_idx ON purchases(approval_status);

        CREATE TABLE purchase_items (
          id TEXT PRIMARY KEY,
          seq BIGINT GENERATED BY DEFAULT AS IDENTITY,
          purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
          inventory_item_id TEXT NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT,
          quantity BIGINT NOT NULL CHECK (quantity > 0),
          unit_cost_minor BIGINT NOT NULL CHECK (unit_cost_minor >= 0),
          line_total_minor BIGINT NOT NULL CHECK (line_total_minor >= 0),
          UNIQUE (purchase_id, inventory_item_id)
        );
        CREATE INDEX purchase_items_inventory_item_id_idx ON purchase_items(inventory_item_id);

        CREATE TABLE sales (
          id TEXT PRIMARY KEY,
          customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
          sale_date TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('Draft', 'Confirmed', 'Cancelled')),
          total_amount_minor BIGINT NOT NULL CHECK (total_amount_minor >= 0),
          notes TEXT NOT NULL DEFAULT '',
          warehouse_id TEXT REFERENCES warehouses(id),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX sales_customer_id_idx ON sales(customer_id);
        CREATE INDEX sales_status_idx ON sales(status);
        CREATE INDEX sales_date_idx ON sales(sale_date);

        CREATE TABLE sale_items (
          id TEXT PRIMARY KEY,
          seq BIGINT GENERATED BY DEFAULT AS IDENTITY,
          sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
          inventory_item_id TEXT NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT,
          quantity BIGINT NOT NULL CHECK (quantity > 0),
          unit_price_minor BIGINT NOT NULL CHECK (unit_price_minor >= 0),
          line_total_minor BIGINT NOT NULL CHECK (line_total_minor >= 0),
          UNIQUE (sale_id, inventory_item_id)
        );
        CREATE INDEX sale_items_inventory_item_id_idx ON sale_items(inventory_item_id);

        CREATE TABLE business_projects (
          id TEXT PRIMARY KEY,
          project_name TEXT NOT NULL,
          customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
          description TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL CHECK (status IN ('Planned', 'In Progress', 'On Hold', 'Completed', 'Cancelled')),
          start_date TEXT,
          target_date TEXT,
          budget_minor BIGINT CHECK (budget_minor IS NULL OR budget_minor >= 0),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CONSTRAINT business_projects_dates_check
            CHECK (start_date IS NULL OR target_date IS NULL OR target_date >= start_date)
        );
        CREATE INDEX business_projects_name_idx ON business_projects(project_name);
        CREATE INDEX business_projects_customer_id_idx ON business_projects(customer_id);
        CREATE INDEX business_projects_status_idx ON business_projects(status);
        CREATE INDEX business_projects_target_date_idx ON business_projects(target_date);

        CREATE TABLE employees (
          id TEXT PRIMARY KEY,
          employee_number TEXT NOT NULL,
          full_name TEXT NOT NULL,
          email TEXT NOT NULL DEFAULT '',
          phone TEXT NOT NULL DEFAULT '',
          job_title TEXT NOT NULL DEFAULT '',
          department TEXT NOT NULL DEFAULT '',
          hire_date TEXT,
          status TEXT NOT NULL CHECK (status IN ('Active', 'On Leave', 'Inactive')),
          notes TEXT NOT NULL DEFAULT '',
          base_salary_minor BIGINT NOT NULL DEFAULT 0 CHECK (base_salary_minor >= 0),
          annual_leave_days BIGINT NOT NULL DEFAULT 16 CHECK (annual_leave_days BETWEEN 0 AND 365),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE UNIQUE INDEX employees_employee_number_key ON employees(lower(employee_number));
        CREATE INDEX employees_name_idx ON employees(full_name);
        CREATE INDEX employees_department_idx ON employees(department);
        CREATE INDEX employees_status_idx ON employees(status);
        CREATE INDEX employees_hire_date_idx ON employees(hire_date);

        CREATE TABLE admin_audit_logs (
          id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
          actor_email TEXT NOT NULL,
          actor_role TEXT NOT NULL,
          action TEXT NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id TEXT,
          created_at TEXT NOT NULL
        );
        CREATE INDEX admin_audit_logs_created_at_idx ON admin_audit_logs(created_at DESC);
        CREATE INDEX admin_audit_logs_actor_email_idx ON admin_audit_logs(actor_email);
        CREATE INDEX admin_audit_logs_entity_idx ON admin_audit_logs(entity_type, entity_id);

        CREATE TABLE enterprise_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE document_sequences (
          name TEXT PRIMARY KEY,
          value BIGINT NOT NULL
        );

        CREATE TABLE inventory_stock (
          inventory_item_id TEXT NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
          warehouse_id TEXT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
          quantity BIGINT NOT NULL CHECK (quantity >= 0),
          updated_at TEXT NOT NULL,
          PRIMARY KEY (inventory_item_id, warehouse_id)
        );
        CREATE INDEX inventory_stock_warehouse_idx ON inventory_stock(warehouse_id);

        CREATE TABLE stock_movements (
          id TEXT PRIMARY KEY,
          seq BIGINT GENERATED BY DEFAULT AS IDENTITY,
          inventory_item_id TEXT NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
          warehouse_id TEXT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
          quantity_change BIGINT NOT NULL CHECK (quantity_change <> 0),
          movement_type TEXT NOT NULL,
          reference_type TEXT,
          reference_id TEXT,
          note TEXT NOT NULL DEFAULT '',
          actor_email TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE INDEX stock_movements_item_idx ON stock_movements(inventory_item_id, created_at DESC);
        CREATE INDEX stock_movements_warehouse_idx ON stock_movements(warehouse_id, created_at DESC);
        CREATE INDEX stock_movements_reference_idx ON stock_movements(reference_type, reference_id);

        CREATE TABLE stock_transfers (
          id TEXT PRIMARY KEY,
          seq BIGINT GENERATED BY DEFAULT AS IDENTITY,
          inventory_item_id TEXT NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
          from_warehouse_id TEXT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
          to_warehouse_id TEXT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
          quantity BIGINT NOT NULL CHECK (quantity > 0),
          note TEXT NOT NULL DEFAULT '',
          actor_email TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          CHECK (from_warehouse_id <> to_warehouse_id)
        );
        CREATE INDEX stock_transfers_created_idx ON stock_transfers(created_at DESC);

        CREATE TABLE invoices (
          id TEXT PRIMARY KEY,
          invoice_number TEXT NOT NULL,
          customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
          sale_id TEXT REFERENCES sales(id) ON DELETE RESTRICT,
          issue_date TEXT NOT NULL,
          due_date TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('Draft', 'Issued', 'Partially Paid', 'Paid', 'Void')),
          subtotal_minor BIGINT NOT NULL CHECK (subtotal_minor >= 0),
          tax_rate_bp BIGINT NOT NULL DEFAULT 0 CHECK (tax_rate_bp BETWEEN 0 AND 10000),
          tax_minor BIGINT NOT NULL CHECK (tax_minor >= 0),
          total_minor BIGINT NOT NULL CHECK (total_minor >= 0),
          amount_paid_minor BIGINT NOT NULL DEFAULT 0 CHECK (amount_paid_minor >= 0),
          notes TEXT NOT NULL DEFAULT '',
          created_by TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK (due_date >= issue_date),
          CHECK (amount_paid_minor <= total_minor)
        );
        CREATE UNIQUE INDEX invoices_invoice_number_key ON invoices(lower(invoice_number));
        CREATE INDEX invoices_customer_idx ON invoices(customer_id);
        CREATE INDEX invoices_status_idx ON invoices(status);
        CREATE INDEX invoices_issue_date_idx ON invoices(issue_date);
        CREATE INDEX invoices_due_date_idx ON invoices(due_date);
        CREATE UNIQUE INDEX invoices_active_sale_idx ON invoices(sale_id) WHERE sale_id IS NOT NULL AND status <> 'Void';

        CREATE TABLE invoice_items (
          id TEXT PRIMARY KEY,
          seq BIGINT GENERATED BY DEFAULT AS IDENTITY,
          invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
          description TEXT NOT NULL,
          quantity BIGINT NOT NULL CHECK (quantity > 0),
          unit_price_minor BIGINT NOT NULL CHECK (unit_price_minor >= 0),
          line_total_minor BIGINT NOT NULL CHECK (line_total_minor >= 0)
        );
        CREATE INDEX invoice_items_invoice_idx ON invoice_items(invoice_id);

        CREATE TABLE payments (
          id TEXT PRIMARY KEY,
          invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
          payment_date TEXT NOT NULL,
          amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
          method TEXT NOT NULL,
          reference TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          recorded_by TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE INDEX payments_invoice_idx ON payments(invoice_id);
        CREATE INDEX payments_date_idx ON payments(payment_date);

        CREATE TABLE expenses (
          id TEXT PRIMARY KEY,
          expense_date TEXT NOT NULL,
          category TEXT NOT NULL,
          description TEXT NOT NULL,
          amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
          supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
          payment_method TEXT NOT NULL,
          reference TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'Recorded' CHECK (status IN ('Recorded', 'Void')),
          recorded_by TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE INDEX expenses_date_idx ON expenses(expense_date);
        CREATE INDEX expenses_category_idx ON expenses(category);

        CREATE TABLE attendance_records (
          id TEXT PRIMARY KEY,
          employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
          attendance_date TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('Present', 'Late', 'Half Day', 'Remote', 'Absent', 'On Leave')),
          check_in TEXT,
          check_out TEXT,
          notes TEXT NOT NULL DEFAULT '',
          recorded_by TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (employee_id, attendance_date),
          CHECK (check_in IS NULL OR check_out IS NULL OR check_out >= check_in)
        );
        CREATE INDEX attendance_date_idx ON attendance_records(attendance_date);

        CREATE TABLE leave_requests (
          id TEXT PRIMARY KEY,
          employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
          leave_type TEXT NOT NULL,
          start_date TEXT NOT NULL,
          end_date TEXT NOT NULL,
          days BIGINT NOT NULL CHECK (days > 0),
          reason TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
          requested_by TEXT NOT NULL DEFAULT '',
          decided_by TEXT,
          decided_at TEXT,
          decision_note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK (end_date >= start_date)
        );
        CREATE INDEX leave_requests_employee_idx ON leave_requests(employee_id, start_date);
        CREATE INDEX leave_requests_status_idx ON leave_requests(status);

        CREATE TABLE payroll_runs (
          id TEXT PRIMARY KEY,
          period TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('Draft', 'Approved', 'Paid', 'Cancelled')),
          pay_date TEXT,
          notes TEXT NOT NULL DEFAULT '',
          created_by TEXT NOT NULL DEFAULT '',
          approved_by TEXT,
          approved_at TEXT,
          paid_by TEXT,
          paid_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE UNIQUE INDEX payroll_runs_active_period_idx ON payroll_runs(period) WHERE status <> 'Cancelled';

        CREATE TABLE payroll_lines (
          id TEXT PRIMARY KEY,
          payroll_run_id TEXT NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
          employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
          base_salary_minor BIGINT NOT NULL CHECK (base_salary_minor >= 0),
          allowances_minor BIGINT NOT NULL DEFAULT 0 CHECK (allowances_minor >= 0),
          overtime_minor BIGINT NOT NULL DEFAULT 0 CHECK (overtime_minor >= 0),
          gross_minor BIGINT NOT NULL CHECK (gross_minor >= 0),
          income_tax_minor BIGINT NOT NULL CHECK (income_tax_minor >= 0),
          employee_pension_minor BIGINT NOT NULL CHECK (employee_pension_minor >= 0),
          other_deductions_minor BIGINT NOT NULL DEFAULT 0 CHECK (other_deductions_minor >= 0),
          net_minor BIGINT NOT NULL,
          employer_pension_minor BIGINT NOT NULL CHECK (employer_pension_minor >= 0),
          UNIQUE (payroll_run_id, employee_id)
        );
        CREATE INDEX payroll_lines_employee_idx ON payroll_lines(employee_id);
      `);
      // Stock always needs a default warehouse to receive into.
      const now = new Date().toISOString();
      await db.prepare(`
        INSERT INTO warehouses (id, name, code, location, is_default, is_active, created_at, updated_at)
        VALUES (?, 'Main Warehouse', 'MAIN', '', 1, 1, ?, ?)
      `).run(randomUUID(), now, now);
    },
  },
];

async function runMigrations(db, list = migrations) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `);
  for (const migration of list) {
    // The transaction's advisory lock means two instances starting at once
    // apply each migration exactly once.
    await db.transaction(async () => {
      const applied = await db.prepare("SELECT 1 FROM schema_migrations WHERE version = ?").get(migration.version);
      if (applied) return;
      await migration.up(db);
      await db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)")
        .run(migration.version, new Date().toISOString());
    })();
  }
}

module.exports = { runMigrations, migrations };
