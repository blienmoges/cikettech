const path = require("path");
const { AsyncLocalStorage } = require("async_hooks");

/**
 * PostgreSQL access layer.
 *
 * - Production: set DATABASE_URL (e.g. a Neon or Supabase connection string)
 *   and the app connects with `pg`.
 * - Local development and tests: without DATABASE_URL the app runs an embedded
 *   Postgres (PGlite). DB_PATH picks its data directory, or ":memory:" for a
 *   throwaway database (tests).
 *
 * The API mirrors the better-sqlite3 one the code was written against, but is
 * asynchronous: `db.prepare(sql)` returns a statement whose get/all/run return
 * promises. SQL may use `?` positional or `@name` named parameters; they are
 * rewritten to Postgres `$n` placeholders once, at prepare time.
 *
 * `db.transaction(fn)` returns an async function that runs `fn` inside one
 * transaction. Statements executed anywhere inside `fn` (including in other
 * modules) automatically join it through AsyncLocalStorage, so code keeps the
 * same shape it had with SQLite. Write transactions also take a global advisory
 * lock, which serialises them the way SQLite's single writer did — the
 * read-check-write logic in the data layer (stock levels, status transitions)
 * relies on that.
 */

const TRANSACTION_LOCK_KEY = 7254001;
const context = new AsyncLocalStorage();

/* ---------- drivers ---------- */

function createPgDriver(connectionString) {
  const { Pool, types } = require("pg");
  // BIGINT and NUMERIC (COUNT, SUM) come back as strings by default; every
  // value this app stores fits safely in a JS number.
  types.setTypeParser(20, (value) => Number(value));
  types.setTypeParser(1700, (value) => Number(value));
  // When the URL names an sslmode (Neon's do), let pg verify the certificate.
  // pg already treats require/prefer/verify-ca as verify-full; spelling it out
  // avoids its deprecation warning on every start. URLs without sslmode (e.g.
  // some Supabase strings) still get encryption without certificate checks.
  const url = connectionString.replace(/sslmode=(prefer|require|verify-ca)\b/, "sslmode=verify-full");
  const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_SIZE || 5),
    ssl: /sslmode=/.test(url) || isLocal ? undefined : { rejectUnauthorized: false },
  });
  pool.on("error", (error) => console.error("[db] idle client error:", error.message));
  // Without parameters, pg uses the simple protocol, which allows several
  // statements in one call (migrations); with them, the extended protocol.
  const shape = (result) => {
    const last = Array.isArray(result) ? result[result.length - 1] || {} : result;
    return { rows: last.rows || [], rowCount: last.rowCount ?? 0 };
  };
  const args = (params) => (params && params.length ? params : undefined);
  return {
    name: "postgres",
    async query(sql, params) {
      return shape(await pool.query(sql, args(params)));
    },
    async connect() {
      const client = await pool.connect();
      return {
        async query(sql, params) {
          return shape(await client.query(sql, args(params)));
        },
        release: () => client.release(),
      };
    },
    close: () => pool.end(),
  };
}

function createPgliteDriver(location) {
  const { PGlite, types } = require("@electric-sql/pglite");
  const parsers = { [types.INT8]: (value) => Number(value), [types.NUMERIC]: (value) => Number(value) };
  const pglite = location === ":memory:" ? new PGlite({ parsers }) : new PGlite(location, { parsers });

  // PGlite is a single connection. A mutex makes a transaction's client
  // exclusive, so statements from concurrent requests cannot leak into it.
  let tail = Promise.resolve();
  function acquire() {
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    const ready = tail.then(() => release);
    tail = tail.then(() => held);
    return ready;
  }

  async function raw(sql, params) {
    if (params && params.length) {
      const result = await pglite.query(sql, params);
      return { rows: result.rows || [], rowCount: result.affectedRows ?? 0 };
    }
    const results = await pglite.exec(sql);
    const last = results[results.length - 1] || {};
    return { rows: last.rows || [], rowCount: last.affectedRows ?? 0 };
  }

  return {
    name: location === ":memory:" ? ":memory:" : "pglite",
    async query(sql, params) {
      const release = await acquire();
      try {
        return await raw(sql, params);
      } finally {
        release();
      }
    },
    async connect() {
      const release = await acquire();
      return { query: raw, release };
    },
    close: () => pglite.close(),
  };
}

function createDriver() {
  if (process.env.DATABASE_URL) return createPgDriver(process.env.DATABASE_URL);
  // In production an embedded database on the container's own disk would be
  // wiped on every redeploy — exactly the data loss Postgres is here to fix —
  // so require either DATABASE_URL or an explicit DB_PATH on a mounted volume.
  if (process.env.NODE_ENV === "production" && !process.env.DB_PATH) {
    throw new Error(
      "DATABASE_URL is not set. In production the backend needs a PostgreSQL connection string " +
        "(e.g. from Neon). Set DB_PATH only if you deliberately use the embedded database on a persistent volume."
    );
  }
  const location = process.env.DB_PATH || path.join(__dirname, "..", "..", "pgdata");
  return createPgliteDriver(location);
}

const driver = createDriver();

/* ---------- errors ---------- */

const PG_ERROR_CODES = {
  23505: "DB_UNIQUE",
  23503: "DB_FOREIGN_KEY",
  23001: "DB_FOREIGN_KEY", // ON DELETE RESTRICT violation
  23514: "DB_CHECK",
  23502: "DB_NOT_NULL",
};

/** Adds a stable `code` (DB_UNIQUE, DB_CHECK, ...) while keeping pg's details. */
function translateError(error) {
  if (error && PG_ERROR_CODES[error.code]) {
    error.pgCode = error.code;
    error.code = PG_ERROR_CODES[error.code];
  }
  return error;
}

/* ---------- SQL parameter rewriting ---------- */

/**
 * Rewrites `?` and `@name` placeholders to `$1, $2, ...`, skipping string
 * literals, quoted identifiers, and comments.
 *
 * Postgres cannot infer a parameter's type from `$1 IS NULL`, which the data
 * layer uses for optional filters (`@from_date IS NULL OR col >= @from_date`).
 * Every such filter compares text columns (dates, ids, statuses), so a
 * placeholder directly followed by IS [NOT] NULL is emitted as CAST($n AS TEXT).
 */
function compile(sql) {
  let text = "";
  let positional = 0;
  const names = [];
  const nameIndex = new Map();
  const placeholder = (n, rest) => (/^\s+IS\s+(NOT\s+)?NULL\b/i.test(rest) ? `CAST($${n} AS TEXT)` : `$${n}`);
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === ch) {
          if (sql[j + 1] === ch) { j += 2; continue; }
          break;
        }
        j += 1;
      }
      text += sql.slice(i, j + 1);
      i = j + 1;
    } else if (ch === "-" && sql[i + 1] === "-") {
      const end = sql.indexOf("\n", i);
      const stop = end === -1 ? sql.length : end;
      text += sql.slice(i, stop);
      i = stop;
    } else if (ch === "?") {
      positional += 1;
      text += placeholder(positional, sql.slice(i + 1, i + 20));
      i += 1;
    } else if (ch === "@" && /[A-Za-z_]/.test(sql[i + 1] || "")) {
      let j = i + 1;
      while (j < sql.length && /[A-Za-z0-9_]/.test(sql[j])) j += 1;
      const name = sql.slice(i + 1, j);
      if (!nameIndex.has(name)) {
        names.push(name);
        nameIndex.set(name, names.length);
      }
      text += placeholder(nameIndex.get(name), sql.slice(j, j + 20));
      i = j;
    } else {
      text += ch;
      i += 1;
    }
  }
  if (positional && names.length) throw new Error("SQL cannot mix ? and @name parameters.");
  return { text, names, positional };
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date) && !Buffer.isBuffer(value);
}

function normaliseValue(value) {
  if (value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  return value;
}

/* ---------- execution ---------- */

async function execute(sql, params) {
  const client = context.getStore();
  try {
    return client ? await client.query(sql, params) : await driver.query(sql, params);
  } catch (error) {
    throw translateError(error);
  }
}

class Statement {
  constructor(source) {
    this.source = source;
    const { text, names, positional } = compile(source);
    this.text = text;
    this.names = names;
    this.positional = positional;
  }

  bind(args) {
    if (this.names.length) {
      const values = args[0];
      if (!isPlainObject(values)) throw new TypeError(`Statement expects named parameters: ${this.source}`);
      return this.names.map((name) => {
        if (!(name in values)) throw new RangeError(`Missing named parameter "${name}"`);
        return normaliseValue(values[name]);
      });
    }
    const flat = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    if (flat.length !== this.positional) {
      throw new RangeError(`Expected ${this.positional} parameter(s), got ${flat.length}: ${this.source}`);
    }
    return flat.map(normaliseValue);
  }

  async all(...args) {
    return (await execute(this.text, this.bind(args))).rows;
  }

  async get(...args) {
    return (await execute(this.text, this.bind(args))).rows[0];
  }

  async run(...args) {
    const { rowCount } = await execute(this.text, this.bind(args));
    return { changes: rowCount };
  }
}

let savepointCounter = 0;

const db = {
  get name() {
    return driver.name;
  },

  prepare(sql) {
    return new Statement(sql);
  },

  /** Runs one or more statements with no parameters (DDL, scripts). */
  async exec(sql) {
    await execute(sql, []);
  },

  inTransaction() {
    return Boolean(context.getStore());
  },

  transaction(fn) {
    return async (...args) => {
      const current = context.getStore();
      if (current) {
        const savepoint = `sp_${++savepointCounter}`;
        await current.query(`SAVEPOINT ${savepoint}`);
        try {
          const result = await fn(...args);
          await current.query(`RELEASE SAVEPOINT ${savepoint}`);
          return result;
        } catch (error) {
          await current.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
          throw error;
        }
      }

      const client = await driver.connect();
      try {
        await client.query("BEGIN");
        await client.query(`SELECT pg_advisory_xact_lock(${TRANSACTION_LOCK_KEY})`);
        const result = await context.run(client, () => fn(...args));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // The connection is broken; releasing it below is all we can do.
        }
        throw translateError(error);
      } finally {
        client.release();
      }
    };
  },

  /**
   * Wraps a function so each call runs in its own transaction (or a savepoint
   * when already inside one). Data modules export their mutations through this
   * so a read-check-write sequence is never interleaved with another request,
   * matching the atomicity the synchronous SQLite driver gave for free.
   */
  atomic(fn) {
    const wrapped = (...args) => db.transaction(() => fn(...args))();
    Object.defineProperty(wrapped, "name", { value: fn.name });
    return wrapped;
  },

  close() {
    return driver.close();
  },
};

/* ---------- startup tasks ---------- */

const initTasks = [];
let readyPromise = null;

/**
 * Registers work that needs the database at startup (creating JSON
 * collections, seeding). Tasks run in registration order, after migrations.
 */
function onInit(task) {
  initTasks.push(task);
}

/**
 * Runs migrations and every registered startup task once. Starting is
 * deferred to the next turn of the event loop so every module required in
 * the same synchronous pass (routers loaded inline in app.js included) has
 * registered its tasks; tasks registered while startup is running are picked
 * up too, so the returned promise only settles once all of them are done.
 */
function initDatabase() {
  if (!readyPromise) {
    const { runMigrations } = require("./migrations");
    readyPromise = (async () => {
      await new Promise((resolve) => setImmediate(resolve));
      await runMigrations(db);
      while (initTasks.length) await initTasks.shift()();
    })();
  }
  return readyPromise;
}

/* ---------- JSON collections ---------- */

/**
 * Each "collection" is a table of (seq, id, data) rows, where `data` is a JSON
 * document. This keeps the flexible, per-resource schemas of the website
 * content as plain JS objects/arrays, with real persistence.
 */
async function ensureCollection(name) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS "${name}" (
      seq BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      id TEXT UNIQUE NOT NULL,
      data TEXT NOT NULL
    )
  `);
}

async function seedIfEmpty(name, seedItems = [], idKey = "id") {
  await ensureCollection(name);
  await db.transaction(async () => {
    const { n } = await db.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).get();
    if (n === 0 && Array.isArray(seedItems) && seedItems.length) {
      const insert = db.prepare(`INSERT INTO "${name}" (id, data) VALUES (?, ?)`);
      for (const row of seedItems) await insert.run(String(row[idKey]), JSON.stringify(row));
    }
  })();
}

module.exports = { db, onInit, initDatabase, ensureCollection, seedIfEmpty, compile };
