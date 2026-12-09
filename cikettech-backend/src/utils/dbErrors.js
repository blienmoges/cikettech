/**
 * Database constraint errors, as translated by src/db (Postgres SQLSTATE
 * 23505/23503/23514 become DB_UNIQUE/DB_FOREIGN_KEY/DB_CHECK). `constraint`
 * holds the violated constraint or index name from the schema migrations.
 */
function isForeignKeyError(error) {
  return Boolean(error && error.code === "DB_FOREIGN_KEY");
}

function isUniqueError(error, constraint) {
  return Boolean(error && error.code === "DB_UNIQUE" && (!constraint || error.constraint === constraint));
}

function isCheckError(error, constraint) {
  return Boolean(error && error.code === "DB_CHECK" && (!constraint || error.constraint === constraint));
}

module.exports = { isForeignKeyError, isUniqueError, isCheckError };
