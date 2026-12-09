"use client";

import React, { useState } from "react";
import { API_BASE } from "../../lib/api";

// Option values stay in English for the inquiry records; labels are translated.
const TERMINALS = [
  { value: "1-10 (Small Facility)", am: "1-10 (አነስተኛ ተቋም)" },
  { value: "11-50 (Mid-Size Facility)", am: "11-50 (መካከለኛ ተቋም)" },
  { value: "51-200 (Large Facility)", am: "51-200 (ትልቅ ተቋም)" },
  { value: "200+ (Enterprise Campus)", am: "ከ200 በላይ (ትልቅ ድርጅት/ግቢ)" },
];
const text = {
  en: {
    company: "Company Name", email: "Work Email", phone: "Phone Number", terminals: "Estimated Terminals Needed",
    details: "Deployment Details", detailsPlaceholder: "Briefly describe your environment and integration needs...",
    thanks: "Thanks! Your deployment quote request has been submitted.", submitting: "Submitting...", submit: "Submit Request", failed: "Could not submit your request. Please try again.",
  },
  am: {
    company: "የኩባንያው ስም", email: "የሥራ ኢሜይል", phone: "ስልክ ቁጥር", terminals: "የሚያስፈልጉ መሣሪያዎች ግምታዊ ብዛት",
    details: "የትግበራ ዝርዝር", detailsPlaceholder: "የሥራ ቦታዎን እና የሚያስፈልጉትን የማገናኘት ፍላጎቶች በአጭሩ ይግለጹ...",
    thanks: "እናመሰግናለን! የትግበራ ዋጋ ጥያቄዎ ተልኳል።", submitting: "በመላክ ላይ...", submit: "ጥያቄውን ላክ", failed: "ጥያቄዎን መላክ አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
  },
};

export default function DeploymentQuoteForm({ locale = "en" }: { locale?: "en" | "am" }) {
  const t = text[locale];
  const [values, setValues] = useState({
    company: "",
    email: "",
    phone: "",
    terminals: "1-10 (Small Facility)",
    details: "",
  });
  const [submitting, setSubmitting] = useState(false);

  function onChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: value }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.company,
          email: values.email,
          phone: values.phone,
          org: values.company,
          product: "Biometric Attendance System",
          message: `Estimated terminals: ${values.terminals}. ${values.details}`.trim(),
        }),
      });
      if (!res.ok) throw new Error("Request failed");
      alert(t.thanks);
      setValues((v) => ({ ...v, company: "", email: "", phone: "", details: "" }));
    } catch {
      alert(t.failed);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="quote-form" onSubmit={onSubmit}>
      <div className="field-row">
        <label>
          {t.company}
          <input name="company" value={values.company} onChange={onChange} placeholder="Acme Corp" />
        </label>
        <label>
          {t.email}
          <input name="email" type="email" value={values.email} onChange={onChange} placeholder="admin@acme.com" />
        </label>
        <label>
          {t.phone}
          <input name="phone" type="tel" required value={values.phone} onChange={onChange} placeholder="+251 9XX XXX XXX" />
        </label>
      </div>

      <label>
        {t.terminals}
        <select name="terminals" value={values.terminals} onChange={onChange}>
          {TERMINALS.map((option) => <option key={option.value} value={option.value}>{locale === "am" ? option.am : option.value}</option>)}
        </select>
      </label>

      <label>
        {t.details}
        <textarea
          name="details"
          value={values.details}
          onChange={onChange}
          placeholder={t.detailsPlaceholder}
        />
      </label>

      <div className="form-actions">
        <button className="primary-button" type="submit" disabled={submitting}>
          {submitting ? t.submitting : t.submit}
        </button>
      </div>
    </form>
  );
}
