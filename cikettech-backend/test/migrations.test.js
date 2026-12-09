const Database = require("better-sqlite3");
const { runMigrations, migrations } = require("../src/db/migrations");

describe("schema migrations", () => {
  test("upgrading an existing v8 database keeps stock, purchases, and audit history", () => {
    const db = new Database(":memory:");
    db.pragma("foreign_keys = ON");
    runMigrations(db, migrations.filter((migration) => migration.version <= 8));

    const now = "2026-01-01T00:00:00.000Z";
    db.prepare("INSERT INTO suppliers (id, supplier_name, created_at, updated_at) VALUES ('s1', 'Supplier', ?, ?)").run(now, now);
    db.prepare(`INSERT INTO inventory_items (id, item_name, sku, item_type, quantity, minimum_quantity, created_at, updated_at)
      VALUES ('i1', 'Board', 'B-1', 'Component', 12, 2, ?, ?), ('i2', 'Empty', 'E-1', 'Product', 0, 0, ?, ?)`).run(now, now, now, now);
    db.prepare(`INSERT INTO purchases (id, supplier_id, purchase_date, status, total_amount_minor, created_at, updated_at)
      VALUES ('p1', 's1', '2026-01-01', 'Received', 500, ?, ?), ('p2', 's1', '2026-01-02', 'Draft', 100, ?, ?)`).run(now, now, now, now);
    db.prepare(`INSERT INTO purchase_items (id, purchase_id, inventory_item_id, quantity, unit_cost_minor, line_total_minor)
      VALUES ('pi1', 'p1', 'i1', 5, 100, 500), ('pi2', 'p2', 'i1', 1, 100, 100)`).run();
    db.prepare(`INSERT INTO admin_audit_logs (actor_email, actor_role, action, entity_type, entity_id, created_at)
      VALUES ('a@b.c', 'Administrator', 'CREATE', 'purchases', 'p1', ?)`).run(now);

    runMigrations(db);

    expect(db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get().v).toBe(migrations.at(-1).version);
    const main = db.prepare("SELECT * FROM warehouses WHERE is_default = 1").get();
    expect(main.code).toBe("MAIN");
    expect(db.prepare("SELECT quantity FROM inventory_stock WHERE inventory_item_id = 'i1'").get().quantity).toBe(12);
    expect(db.prepare("SELECT COUNT(*) AS n FROM inventory_stock WHERE inventory_item_id = 'i2'").get().n).toBe(0);
    expect(db.prepare("SELECT COUNT(*) AS n FROM purchase_items").get().n).toBe(2);
    expect(db.prepare("SELECT approval_status FROM purchases WHERE id = 'p1'").get().approval_status).toBe("Approved");
    expect(db.prepare("SELECT approval_status FROM purchases WHERE id = 'p2'").get().approval_status).toBe("Not Submitted");
    expect(db.prepare("SELECT warehouse_id FROM purchases WHERE id = 'p1'").get().warehouse_id).toBe(main.id);
    expect(db.prepare("SELECT unit_cost_minor FROM inventory_items WHERE id = 'i1'").get().unit_cost_minor).toBe(100);
    expect(db.prepare("SELECT COUNT(*) AS n FROM admin_audit_logs").get().n).toBe(1);
    expect(db.pragma("foreign_key_check")).toEqual([]);

    // Running again is a no-op.
    expect(() => runMigrations(db)).not.toThrow();
  });
});
