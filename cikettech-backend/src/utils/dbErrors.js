/**
 * SQLite reports foreign-key violations with different extended codes
 * depending on the action (RESTRICT surfaces as SQLITE_CONSTRAINT_TRIGGER,
 * deferred checks as SQLITE_CONSTRAINT_FOREIGNKEY), so match on the message.
 */
function isForeignKeyError(error) {
  return Boolean(
    error &&
      typeof error.code === "string" &&
      error.code.startsWith("SQLITE_CONSTRAINT") &&
      /FOREIGN KEY constraint failed/i.test(error.message || "")
  );
}

module.exports = { isForeignKeyError };
