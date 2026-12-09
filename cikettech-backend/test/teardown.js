// Closes this test file's database (an in-memory Postgres) so Jest can exit.
afterAll(async () => {
  const { db } = require("../src/db");
  await db.close();
});
