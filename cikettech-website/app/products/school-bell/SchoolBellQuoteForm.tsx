"use client";

import React, { useState } from "react";
import { API_BASE } from "../../lib/api";

// Option values stay in English for the inquiry records; labels are translated.
const ZONES = [
  { value: "1 - 5 Zones", am: "1 - 5 ዞኖች" },
  { value: "6 - 15 Zones", am: "6 - 15 ዞኖች" },
  { value: "16 - 40 Zones", am: "16 - 40 ዞኖች" },
  { value: "40+ Zones", am: "ከ40 በላይ ዞኖች" },
];
const CAMPUSES = [
  { value: "Single Building", am: "አንድ ሕንፃ" },
  { value: "Multi-Building Campus", am: "ብዙ ሕንፃዎች ያሉት ግቢ" },
  { value: "District-Wide", am: "በወረዳ/ክፍለ ከተማ ደረጃ" },
];
const text = {
  en: {
    organization: "Organization Name", email: "Contact Email", phone: "Phone Number", zones: "Number of Zones",
    campus: "Campus Type", details: "Project Details", thanks: "Thanks! Your quote request has been submitted.", submitting: "Submitting...", submit: "Submit Request", failed: "Could not submit your request. Please try again.",
  },
  am: {
    organization: "የድርጅቱ ስም", email: "የመገናኛ ኢሜይል", phone: "ስልክ ቁጥር", zones: "የዞኖች ብዛት",
    campus: "የግቢ ዓይነት", details: "የፕሮጀክቱ ዝርዝር", thanks: "እናመሰግናለን! የዋጋ ጥያቄዎ ተልኳል።", submitting: "በመላክ ላይ...", submit: "ጥያቄውን ላክ", failed: "ጥያቄዎን መላክ አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
  },
};

export default function SchoolBellQuoteForm({ locale = "en" }: { locale?: "en" | "am" }) {
  const t = text[locale];
  const [values, setValues] = useState({
    organization: "",
    email: "",
    phone: "",
    zones: "1 - 5 Zones",
    campus: "Single Building",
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
          name: values.organization,
          email: values.email,
          phone: values.phone,
          org: values.organization,
          product: "Smart School Bell System",
          message: `Zones: ${values.zones}. Campus type: ${values.campus}. ${values.details}`.trim(),
        }),
      });
      if (!res.ok) throw new Error("Request failed");
      alert(t.thanks);
      setValues((v) => ({ ...v, organization: "", email: "", phone: "", details: "" }));
    } catch {
      alert(t.failed);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="quote-form uc" onSubmit={onSubmit}>
      <div className="field-row">
        <label>
          {t.organization}
          <input name="organization" value={values.organization} onChange={onChange} />
        </label>
        <label>
          {t.email}
          <input name="email" type="email" value={values.email} onChange={onChange} />
        </label>
        <label>
          {t.phone}
          <input name="phone" type="tel" required value={values.phone} onChange={onChange} placeholder="+251 9XX XXX XXX" />
        </label>
      </div>

      <div className="field-row">
        <label>
          {t.zones}
          <select name="zones" value={values.zones} onChange={onChange}>
            {ZONES.map((option) => <option key={option.value} value={option.value}>{locale === "am" ? option.am : option.value}</option>)}
          </select>
        </label>
        <label>
          {t.campus}
          <select name="campus" value={values.campus} onChange={onChange}>
            {CAMPUSES.map((option) => <option key={option.value} value={option.value}>{locale === "am" ? option.am : option.value}</option>)}
          </select>
        </label>
      </div>

      <label>
        {t.details}
        <textarea name="details" value={values.details} onChange={onChange} />
      </label>

      <div className="form-actions">
        <button className="primary-button" type="submit" disabled={submitting}>
          {submitting ? t.submitting : t.submit}
        </button>
      </div>
    </form>
  );
}
