/**
 * Shared validation helpers for the enterprise modules. Each helper pushes a
 * readable message into `errors` and returns the cleaned value (or undefined).
 * Money is accepted as a decimal amount with at most 2 places and returned in
 * integer minor units (cents) so arithmetic stays exact.
 */

const MAX_AMOUNT = Number.MAX_SAFE_INTEGER / 100;

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isValidMonth(value) {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

function isValidTime(value) {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date, days) {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** Pick the incoming value, falling back to the existing record on partial updates. */
function pick(body, existing, field, fallback) {
  if (body[field] !== undefined) return body[field];
  if (existing && existing[field] !== undefined) return existing[field];
  return fallback;
}

function text(errors, value, label, { required = false, max = 200 } = {}) {
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") {
    errors.push(`${label} must be text.`);
    return undefined;
  }
  const trimmed = value.trim();
  if (required && !trimmed) {
    errors.push(`${label} is required.`);
    return undefined;
  }
  if (trimmed.length > max) {
    errors.push(`${label} must be ${max} characters or fewer.`);
    return undefined;
  }
  return trimmed;
}

function oneOf(errors, value, label, options) {
  if (!options.includes(value)) {
    errors.push(`${label} must be one of: ${options.join(", ")}.`);
    return undefined;
  }
  return value;
}

function date(errors, value, label, { required = true } = {}) {
  if ((value === undefined || value === null || value === "") && !required) return null;
  if (!isValidDate(value)) {
    errors.push(`${label} must be a valid date in YYYY-MM-DD format.`);
    return undefined;
  }
  return value;
}

function integer(errors, value, label, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    errors.push(`${label} must be a whole number${min > 0 ? ` of at least ${min}` : min === 0 ? " (0 or more)" : ""}.`);
    return undefined;
  }
  return value;
}

/** Validates a decimal money amount and returns integer minor units. */
function money(errors, value, label, { positive = false } = {}) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > MAX_AMOUNT) {
    errors.push(`${label} must be a non-negative amount.`);
    return undefined;
  }
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-7) {
    errors.push(`${label} can have at most 2 decimal places.`);
    return undefined;
  }
  const minor = Math.round(value * 100);
  if (positive && minor <= 0) {
    errors.push(`${label} must be greater than zero.`);
    return undefined;
  }
  return minor;
}

function toAmount(minor) {
  return (minor || 0) / 100;
}

/** Error with an HTTP status that routes can translate directly. */
class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function validationError(errors) {
  return new HttpError(400, "Validation failed.", errors);
}

module.exports = {
  MAX_AMOUNT,
  isValidDate,
  isValidMonth,
  isValidTime,
  today,
  addDays,
  pick,
  text,
  oneOf,
  date,
  integer,
  money,
  toAmount,
  HttpError,
  validationError,
};
