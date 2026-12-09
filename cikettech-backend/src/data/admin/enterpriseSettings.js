const { db } = require("../../db");

/**
 * Company-wide settings for the enterprise modules, stored as JSON values.
 *
 * Payroll defaults follow Ethiopian practice as commonly applied after the
 * 2025 income tax amendment (monthly employment income brackets, 7% employee
 * and 11% employer pension). They are defaults only — confirm them with your
 * accountant and adjust them in Settings, since tax law changes.
 */
const DEFAULTS = {
  currency: "ETB",
  company_name: "CIKETTECH",
  company_address: "",
  company_tax_id: "",
  purchase_approval_threshold: 0,
  default_invoice_tax_rate: 15,
  invoice_payment_terms_days: 30,
  employee_pension_rate: 7,
  employer_pension_rate: 11,
  income_tax_brackets: [
    { up_to: 2000, rate: 0, deduction: 0 },
    { up_to: 4000, rate: 15, deduction: 300 },
    { up_to: 7000, rate: 20, deduction: 500 },
    { up_to: 10000, rate: 25, deduction: 850 },
    { up_to: 14000, rate: 30, deduction: 1350 },
    { up_to: null, rate: 35, deduction: 2050 },
  ],
};

const getAllStatement = db.prepare("SELECT key, value FROM enterprise_settings");
const upsertStatement = db.prepare(`
  INSERT INTO enterprise_settings (key, value, updated_at) VALUES (?, ?, ?)
  ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
`);

async function getSettings() {
  const stored = Object.fromEntries((await getAllStatement.all()).map((row) => [row.key, JSON.parse(row.value)]));
  return { ...DEFAULTS, ...stored };
}

async function getSetting(key) {
  return (await getSettings())[key];
}

function validateSettings(body) {
  const errors = [];
  const values = {};
  const textFields = { currency: 10, company_name: 200, company_address: 1000, company_tax_id: 100 };
  for (const [field, max] of Object.entries(textFields)) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== "string" || body[field].trim().length > max) {
      errors.push(`${field.replace(/_/g, " ")} must be text of ${max} characters or fewer.`);
    } else if (field === "currency" && !body[field].trim()) {
      errors.push("Currency is required.");
    } else {
      values[field] = body[field].trim();
    }
  }
  const percentFields = ["default_invoice_tax_rate", "employee_pension_rate", "employer_pension_rate"];
  for (const field of percentFields) {
    if (body[field] === undefined) continue;
    const value = body[field];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) {
      errors.push(`${field.replace(/_/g, " ")} must be a percentage between 0 and 100.`);
    } else if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-7) {
      errors.push(`${field.replace(/_/g, " ")} can have at most 2 decimal places.`);
    } else {
      values[field] = value;
    }
  }
  if (body.purchase_approval_threshold !== undefined) {
    const value = body.purchase_approval_threshold;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER / 100) {
      errors.push("Purchase approval threshold must be a non-negative amount.");
    } else {
      values.purchase_approval_threshold = Math.round(value * 100) / 100;
    }
  }
  if (body.invoice_payment_terms_days !== undefined) {
    const value = body.invoice_payment_terms_days;
    if (!Number.isSafeInteger(value) || value < 0 || value > 365) {
      errors.push("Invoice payment terms must be between 0 and 365 days.");
    } else {
      values.invoice_payment_terms_days = value;
    }
  }
  if (body.income_tax_brackets !== undefined) {
    const brackets = body.income_tax_brackets;
    if (!Array.isArray(brackets) || brackets.length === 0 || brackets.length > 20) {
      errors.push("Income tax brackets must be a list of 1 to 20 brackets.");
    } else {
      let previous = 0;
      const cleaned = [];
      brackets.forEach((bracket, index) => {
        const last = index === brackets.length - 1;
        const upTo = bracket?.up_to;
        if (last ? upTo !== null : !(typeof upTo === "number" && Number.isFinite(upTo) && upTo > previous)) {
          errors.push(last
            ? "The last tax bracket must have no upper limit."
            : `Tax bracket ${index + 1} must have an upper limit above the previous bracket.`);
        }
        if (typeof bracket?.rate !== "number" || bracket.rate < 0 || bracket.rate > 100) {
          errors.push(`Tax bracket ${index + 1} rate must be between 0 and 100.`);
        }
        if (typeof bracket?.deduction !== "number" || bracket.deduction < 0) {
          errors.push(`Tax bracket ${index + 1} deduction must be a non-negative amount.`);
        }
        if (typeof upTo === "number") previous = upTo;
        cleaned.push({ up_to: last ? null : upTo, rate: bracket?.rate, deduction: bracket?.deduction });
      });
      values.income_tax_brackets = cleaned;
    }
  }
  return { errors, values };
}

async function updateSettings(values) {
  const now = new Date().toISOString();
  await db.transaction(async () => {
    for (const [key, value] of Object.entries(values)) await upsertStatement.run(key, JSON.stringify(value), now);
  })();
  return await getSettings();
}

/** Monthly income tax in minor units using the "rate minus deduction" bracket method. */
function incomeTaxMinor(grossMinor, brackets) {
  const gross = grossMinor / 100;
  const bracket = brackets.find((entry) => entry.up_to === null || gross <= entry.up_to);
  if (!bracket) return 0;
  const tax = gross * (bracket.rate / 100) - bracket.deduction;
  return Math.max(0, Math.round(tax * 100));
}

const nextSequenceStatement = db.prepare(`
  INSERT INTO document_sequences (name, value) VALUES (?, 1)
  ON CONFLICT(name) DO UPDATE SET value = document_sequences.value + 1
  RETURNING value
`);

/** Next number in a named sequence, e.g. nextSequence("invoice-2026") → 1, 2, 3 … */
async function nextSequence(name) {
  return (await nextSequenceStatement.get(name)).value;
}

// Mutations run atomically (see db.atomic).
module.exports = {
  DEFAULTS,
  getSettings,
  getSetting,
  validateSettings,
  updateSettings: db.atomic(updateSettings),
  incomeTaxMinor,
  nextSequence,
};
