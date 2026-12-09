process.env.JWT_SECRET = "test-secret-not-for-production";
process.env.DB_PATH = ":memory:";
process.env.ALLOWED_ORIGINS = "http://localhost:3000";
// Never let tests touch a real database, even if DATABASE_URL is set in the shell.
delete process.env.DATABASE_URL;
