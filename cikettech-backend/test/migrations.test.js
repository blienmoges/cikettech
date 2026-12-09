const { db, initDatabase, compile } = require("../src/db");
const { runMigrations, migrations } = require("../src/db/migrations");

beforeAll(() => initDatabase());

describe("schema migrations", () => {
  test("the baseline creates every table and a default warehouse", async () => {
    const { v } = await db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get();
    expect(v).toBe(migrations.at(-1).version);
    const main = await db.prepare("SELECT * FROM warehouses WHERE is_default = 1").get();
    expect(main.code).toBe("MAIN");
    const tables = (await db.prepare(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"
    ).all()).map((row) => row.table_name);
    for (const table of ["users", "customers", "inventory_items", "inventory_stock", "purchases", "sales", "invoices", "payroll_runs", "admin_audit_logs"]) {
      expect(tables).toContain(table);
    }
  });

  test("running migrations again is a no-op", async () => {
    await runMigrations(db);
    const { n } = await db.prepare("SELECT COUNT(*) AS n FROM warehouses WHERE is_default = 1").get();
    expect(n).toBe(1);
  });

  test("constraint violations surface as DB_* codes with the constraint name", async () => {
    const now = new Date().toISOString();
    const insert = db.prepare(`INSERT INTO inventory_items (id, item_name, sku, item_type, quantity, minimum_quantity, created_at, updated_at)
      VALUES (?, 'Board', ?, 'Component', 1, 0, ?, ?)`);
    await insert.run("m1", "SKU-CASE", now, now);
    // SKUs are unique regardless of letter case, as they were in SQLite (COLLATE NOCASE).
    await expect(insert.run("m2", "sku-case", now, now)).rejects.toMatchObject({ code: "DB_UNIQUE", constraint: "inventory_items_sku_key" });
    await expect(db.prepare("UPDATE inventory_items SET quantity = -1 WHERE id = 'm1'").run()).rejects.toMatchObject({ code: "DB_CHECK" });
  });

  test("a failed transaction rolls back every statement in it", async () => {
    const now = new Date().toISOString();
    const insert = db.prepare("INSERT INTO customers (id, full_name, created_at, updated_at) VALUES (?, ?, ?, ?)");
    await expect(db.transaction(async () => {
      await insert.run("rollback-1", "First", now, now);
      await insert.run("rollback-1", "Duplicate", now, now);
    })()).rejects.toMatchObject({ code: "DB_UNIQUE" });
    expect(await db.prepare("SELECT 1 FROM customers WHERE id = 'rollback-1'").get()).toBeUndefined();
  });
});

describe("SQL placeholder rewriting", () => {
  test("rewrites ? and @name, but not inside strings or comments", () => {
    expect(compile("SELECT '?', \"@x\" FROM t WHERE a = ? AND b = ? -- ? @c").text)
      .toBe("SELECT '?', \"@x\" FROM t WHERE a = $1 AND b = $2 -- ? @c");
    const named = compile("UPDATE t SET a = @a WHERE id = @id AND a <> @a");
    expect(named.text).toBe("UPDATE t SET a = $1 WHERE id = $2 AND a <> $1");
    expect(named.names).toEqual(["a", "id"]);
  });

  test("casts optional-filter parameters so Postgres can type them", () => {
    expect(compile("WHERE (@from IS NULL OR d >= @from)").text).toBe("WHERE (CAST($1 AS TEXT) IS NULL OR d >= $1)");
  });
});
