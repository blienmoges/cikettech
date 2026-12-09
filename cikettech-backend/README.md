# CIKETTECH Backend

REST API powering the CIKETTECH marketing site and admin portal — built with
Node.js, Express, and PostgreSQL.

## Requirements

- Node.js >= 20.9.0

## Setup

```bash
npm install
cp .env.example .env   # then edit .env — see below
npm run dev            # starts on http://localhost:4000, auto-restarts on file changes
```

Run `npm start` instead of `npm run dev` for a plain, non-watching process (production-style).

Locally you don't need to install PostgreSQL: with `DATABASE_URL` empty, the
backend runs an embedded PostgreSQL (PGlite) and keeps its data in `pgdata/`.
Fill it with sample enterprise data with `npm run seed:demo`.

### Running with Docker

```bash
docker build -t cikettech-backend .
docker run -p 4000:4000 --env-file .env cikettech-backend   # .env must set DATABASE_URL
```

Or, to run both services together, use `docker-compose.yml` in the repo root
(one level up — see that file for the full setup, including volumes for the
the embedded database and uploads).

### Environment variables

| Variable          | Required | Default                 | Purpose                                                              |
| ------------------ | -------- | ------------------------ | --------------------------------------------------------------------- |
| `PORT`             | no       | `4000`                   | Port the server listens on.                                          |
| `JWT_SECRET`       | **yes**  | —                         | Signs admin session tokens. The server refuses to start without one. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. |
| `ALLOWED_ORIGINS`  | no       | `http://localhost:3000`  | Comma-separated list of origins allowed to call this API (CORS).     |
| `DATABASE_URL`     | in production | —                   | PostgreSQL connection string, e.g. from Neon (`postgresql://user:pass@host/db?sslmode=require`). In production the server refuses to start without it (or an explicit `DB_PATH`). |
| `DB_PATH`          | no       | `<repo>/pgdata`          | Data directory of the embedded PostgreSQL used when `DATABASE_URL` is empty. Tests set this to `:memory:`. |
| `DATABASE_POOL_SIZE` | no     | `5`                      | Maximum connections to `DATABASE_URL`.                               |
| `UPLOADS_DIR`      | no       | `<repo>/uploads`         | Where uploaded files are written/served from.                        |
| `GEMINI_API_KEY`   | no       | —                         | Enables the LLM-backed AI assistant (free tier — see `.env.example`). Without it, the assistant falls back to keyword search. |
| `GEMINI_MODEL`     | no       | `gemini-3.6-flash`       | Gemini model used by the assistant.                                   |

## Data & storage

- **Database**: PostgreSQL. Production connects to `DATABASE_URL` (a managed
  Postgres such as Neon) with `pg`; local development and tests use an
  embedded PostgreSQL (PGlite) in `pgdata/` or in memory. `src/db/index.js`
  wraps both behind one async API (`db.prepare(sql).get/all/run` with `?` or
  `@name` parameters, and `db.transaction(fn)`). Write transactions take a
  global advisory lock, so stock and status checks never race. Every admin-managed resource (products, news, projects,
  awards, images, downloads, customer inquiries, knowledge base, settings,
  users) persists here and survives restarts. Seed data loads once, the first
  time each table is empty — editing content afterward is safe. Versioned
  schema migrations are applied transactionally at startup and tracked in
  `schema_migrations`; existing tables are preserved. Enterprise customer,
  inventory, supplier, purchase, sale, business project, and employee records
  use migrated relational tables and authenticated admin APIs. Reports aggregate these records through
  authenticated admin APIs. Receiving a purchase updates
  inventory in the same transaction as the purchase status change. Confirming
  a sale deducts inventory and cancelling a confirmed sale restores it
  transactionally. Business projects are separate from public website projects.
  Enterprise mutations and user-management changes are recorded in an
  Administrator-only audit log without request payloads. Admin API requests
  resolve the current database role, so role changes revoke old token privileges
  immediately.
- **Uploaded files**: saved to `uploads/` on local disk and served from
  `/uploads/<filename>`. This is fine for local development, but **most
  cloud hosts wipe local disk on every redeploy** — before deploying, swap
  the storage layer in `src/routes/admin/uploads.js` for a real object-storage
  provider (S3, Cloudinary, Backblaze B2, etc.).
- **Backups**: handled by the Postgres provider (Neon keeps point-in-time
  history; on the free plan about a day). For your own copies, run
  `pg_dump "$DATABASE_URL" > backup.sql` from time to time. `uploads/` isn't
  backed up — use Cloudinary in production (see `.env.example`).

## Authentication

Admin login issues a JWT (`POST /api/admin/auth/login`), which the frontend
sends as `Authorization: Bearer <token>`. All `/api/admin/*` endpoints require
a valid token. The API resolves the user's current database role on every
request, so changing a role or deleting an account immediately revokes the
privileges in previously issued tokens.

Roles and what they can reach are defined in one place,
`src/utils/permissions.js` (the portal hides navigation using the same map,
returned by `GET /api/admin/auth/me`). Only Administrators delete records,
manage users, change enterprise settings, or read audit logs.

| Role | Read | Write / act |
|---|---|---|
| Administrator | everything | everything |
| Editor | website content, customers, inventory, warehouses, suppliers, purchases, sales, projects, employees, reports | the same (no deletion, finance, or payroll) |
| Sales | customers, sales, business projects, invoices, inventory | customers, sales, business projects |
| Warehouse | inventory, warehouses, suppliers, purchases, sales | inventory, warehouses/transfers, suppliers, purchases (submit for approval) |
| HR | employees, attendance, leave, payroll, settings | employees, attendance, leave (approve), payroll (prepare) |
| Accountant | invoices, payments, expenses, P&L, purchases, sales, payroll, employees, settings | invoices, payments, expenses; approve purchases; approve and pay payroll |

Manage accounts via `/api/admin/users` (list/create/PATCH role/delete);
there must always be at least one Administrator, and you can't delete your
own account while logged in as it.

Successful enterprise-record and user-management mutations are logged in
`admin_audit_logs`. Audit entries include the actor, action, entity type and ID,
and timestamp; request bodies and employee notes are not copied into the log.

Demo credentials (change the password after first login via Settings):

```
email:    admin@cikettech.com
password: CikettechAdmin!2024
```

## Enterprise management

All enterprise data lives in migrated relational tables (`src/db/migrations.js`,
version 1 is the full PostgreSQL baseline). Money is stored as integer minor units (cents) and returned as
decimal amounts.

- **Warehouses & stock ledger** — `inventory_stock` holds quantity per
  (item, warehouse); every change goes through `src/data/admin/stock.js`, which
  also keeps `inventory_items.quantity` equal to the total and writes a
  `stock_movements` row. Purchases receive into, and sales ship from, their
  chosen warehouse. `POST /api/admin/warehouses/transfers` moves stock;
  `POST /api/admin/inventory/:id/adjustments` corrects it (reason required).
  Migration 10 moved existing stock into a default "Main Warehouse".
- **Reorder points** — items at or below `minimum_quantity` appear in
  `GET /api/admin/inventory/alerts` with a suggested quantity (reorder
  quantity, minus what is already on open purchase orders).
  `POST /api/admin/inventory/reorder` creates one draft purchase per supplier.
- **Purchase approval** — purchases whose total is at or above
  `purchase_approval_threshold` (default 0 = all) must be submitted and
  approved (`PATCH /api/admin/purchases/:id/approval`) before they can be
  Ordered or Received. Requesters cannot approve their own purchase (except
  Administrators); editing the supplier or items resets approval.
- **Finance** — invoices (numbered `INV-YYYY-0001`, created manually or from a
  confirmed sale), payments (partial payments supported, overpayment blocked),
  expenses, and `GET /api/admin/enterprise/profit-loss` (a management P&L:
  invoiced revenue + uninvoiced confirmed sales − received purchases −
  expenses − paid payroll incl. employer pension).
- **HR** — daily attendance register (`PUT /api/admin/attendance/bulk`),
  leave requests counted in Monday–Friday working days and checked against
  each employee's annual entitlement, and monthly payroll runs
  (Draft → Approved → Paid). Income-tax brackets and pension rates are
  editable settings; the defaults follow common Ethiopian practice and should
  be confirmed with an accountant.
- **Dashboard & exports** — `GET /api/admin/enterprise/dashboard` returns only
  the sections the caller's role may read. `GET /api/admin/exports/:dataset`
  returns UTF-8 CSV (with BOM, opens in Excel; formula-like cells are escaped).
  Invoices, payslips, and the P&L have print-friendly pages ("Save as PDF").
- **Audit** — workflow steps are logged with explicit actions (APPROVE, PAY,
  ISSUE, VOID, STOCK_TRANSFER, ...).

## API overview

**Public marketing site** — `/api/home`, `/api/about`, `/api/products`,
`/api/technology`, `/api/innovation`, `/api/impact`, `/api/contact`,
`/api/assistant`, `/api/quote`, `/api/news`, `/api/projects`, `/api/awards`,
`/api/social-links`. All read-only except `/api/contact` and `/api/quote`
(POST), which create a customer inquiry.

**Admin portal** — everything under `/api/admin/*`: `auth`, `dashboard`,
`analytics`, `languages`, `settings`, `products`, `news`, `projects`,
`awards`, `images`, `downloads`, `inquiries`, `knowledge-base`, `uploads`,
`users`. Most content resources are generic CRUD routers built with the
factory in `src/utils/crud.js`, which also gates DELETE to specific roles
via its `deleteRoles` option (Administrator-only on every resource here).

The AI assistant (`/api/assistant/message`) is backed by Google's Gemini API
(free tier — see `GEMINI_API_KEY` in `.env.example`). Each request is grounded
with a system prompt built from the product catalog and the **published**
entries in the Knowledge Base, so editing an entry in `/admin/knowledge-base`
on the frontend changes the assistant's replies immediately, with no code
changes or redeploy needed. Without `GEMINI_API_KEY` set, it falls back to a
keyword search over the same published entries — same grounding guarantee,
lower quality answers — so the widget still works with zero configuration.

## Tests

```bash
npm test
```

Runs the Jest + Supertest suite. Each test file gets its own in-memory
PostgreSQL (`DB_PATH=:memory:`, set in `test/setupEnv.js`), so it never touches
your real data.

## Project structure

```
src/
  app.js              Express app: middleware, route mounting
  db/                 PostgreSQL access layer, migrations, seeding
  middleware/auth.js  JWT issuance/verification, requireAuth(ForMutations)
  data/               Business logic + seed data, one file per resource
  routes/             Thin Express routers, one file per resource
  utils/crud.js       Generic REST router factory used by most admin resources
uploads/              User-uploaded files (gitignored)
test/                 Jest + Supertest suite
```

## Security

- `helmet` sets standard security headers (CSP, HSTS, `X-Content-Type-Options`,
  etc.) on every response. `crossOriginResourcePolicy` is relaxed to
  `cross-origin` since the frontend (a different origin/port) legitimately
  loads `/uploads` images and documents from here.
- CORS is locked to `ALLOWED_ORIGINS`.
- JWT bearer auth (not cookies) for the admin API — CSRF doesn't meaningfully
  apply here since browsers don't auto-attach an `Authorization` header the
  way they do session cookies.
- Passwords are hashed with bcrypt; role-based access control (Administrator/
  Editor) on every mutating admin route.
- Data lives in managed PostgreSQL over TLS, not on the app server.

## Deployment (Render)

Deployed as a free Render web service (`render.yaml` in this folder) — see the
frontend's `cikettech-website/render.yaml` for the matching frontend setup.

1. On [render.com](https://render.com), New → Web Service → connect the
   `blienmoges/cikettech` GitHub repo.
2. Set **Root Directory** to `cikettech-backend`.
3. Render should pick up `render.yaml` automatically (Node runtime, free plan).
   If not, set Build Command to `npm install` and Start Command to
   `node server.js` manually.
4. Create a free PostgreSQL database on [neon.tech](https://neon.tech) and set
   its connection string as `DATABASE_URL` in the dashboard. On first start
   the backend creates all tables and the default admin account.
5. Set the `ALLOWED_ORIGINS` and `GEMINI_API_KEY` env vars in the dashboard
   (marked `sync: false` in `render.yaml`, so Render prompts for them rather
   than storing them in the repo). `ALLOWED_ORIGINS` should be your Vercel
   frontend's URL once you have it.
6. `JWT_SECRET` is auto-generated by Render (`generateValue: true`).

**Data persistence**: Render's free plan has no persistent disk, so the
database lives in PostgreSQL outside the container — redeploys and sleep/wake
cycles no longer touch it. Uploaded files are only safe when Cloudinary is
configured; without it they still reset on every redeploy.

## Known gaps

- No cloud object storage (see above) — `uploads/` is local disk only, and
  ephemeral in the current Render deployment (see Deployment above).
- No reverse-proxy / TLS config needed manually — Render terminates HTTPS for
  you automatically.
- CI (`.github/workflows/ci.yml`) runs tests and a Docker build check, but
  deployment itself happens via Render's own GitHub integration, not CI.
- Input validation is hand-rolled per-route rather than a schema library
  (joi/zod) — functional, but not centrally enforced.
