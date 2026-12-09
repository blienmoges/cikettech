require("dotenv").config();

const app = require("./src/app");
const { db } = require("./src/db");

const PORT = process.env.PORT || 4000;

// Apply migrations and seed data before accepting traffic, so a broken
// database connection fails the deploy instead of serving errors.
app.locals.ready
  .then(() => {
    const server = app.listen(PORT, "0.0.0.0", () => {
      console.log(`CIKETTECH backend listening on port ${PORT} (database: ${db.name})`);
    });

    const shutdown = () => {
      server.close(() => {
        db.close().finally(() => process.exit(0));
      });
    };
    process.on("SIGTERM", shutdown);
    process.on("SIGINT", shutdown);
  })
  .catch((error) => {
    console.error("Could not start: database initialisation failed.", error);
    process.exit(1);
  });
