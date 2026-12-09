/**
 * Admin-entered content (news, projects, awards) stores Amharic text next to
 * the English in "<field>_am" properties. For Amharic visitors each listed
 * field is replaced by its Amharic version when one has been written; empty
 * Amharic fields fall back to English so pages never show blanks.
 */
function langOf(req) {
  return req.query.lang === "am" ? "am" : "en";
}

function localizeRecord(record, lang, fields) {
  if (lang !== "am" || !record) return record;
  const localized = { ...record };
  for (const field of fields) {
    const amharic = record[`${field}_am`];
    if (typeof amharic === "string" && amharic.trim()) localized[field] = amharic;
  }
  return localized;
}

module.exports = { langOf, localizeRecord };
