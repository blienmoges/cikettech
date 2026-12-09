"use client";

import React, { useState } from "react";
import { API_BASE } from "../lib/api";

// Category values stay in English for the inquiry records; only labels are translated.
const categories = ["Customer Support", "Partnerships", "General"];

const text = {
  en: {
    categories: { "Customer Support": "Customer Support", Partnerships: "Partnerships", General: "General" } as Record<string, string>,
    tabs: "Contact categories",
    firstName: "First name",
    lastName: "Last name",
    email: "Professional email",
    company: "Organization / company (optional)",
    message: "Message",
    messagePlaceholder: "How can we help you?",
    sending: "Sending...",
    send: "Send request →",
    sent: "Thanks — your message has been received. Our team will follow up within 4 hours.",
    offline: "Could not reach the server. Please try again.",
    failed: "Something went wrong.",
    errors: {} as Record<string, string>,
  },
  am: {
    categories: { "Customer Support": "የደንበኞች ድጋፍ", Partnerships: "አጋርነት", General: "አጠቃላይ" } as Record<string, string>,
    tabs: "የመገናኛ ምድቦች",
    firstName: "ስም",
    lastName: "የአባት ስም",
    email: "የሥራ ኢሜይል",
    company: "ድርጅት / ኩባንያ (አማራጭ)",
    message: "መልዕክት",
    messagePlaceholder: "እንዴት ልንረዳዎ እንችላለን?",
    sending: "በመላክ ላይ...",
    send: "ጥያቄውን ላክ →",
    sent: "እናመሰግናለን — መልዕክትዎ ደርሶናል። ቡድናችን በ4 ሰዓት ውስጥ ያገኝዎታል።",
    offline: "ከሰርቨሩ ጋር መገናኘት አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
    failed: "የሆነ ስህተት ተፈጥሯል።",
    // The server validates in English; show its known messages in Amharic.
    errors: {
      "First name is required.": "ስም ያስፈልጋል።",
      "Last name is required.": "የአባት ስም ያስፈልጋል።",
      "A valid email address is required.": "ትክክለኛ የኢሜይል አድራሻ ያስፈልጋል።",
      "Message cannot be empty.": "መልዕክቱ ባዶ መሆን አይችልም።",
    } as Record<string, string>,
  },
};

export default function ContactForm({ locale = "en" }: { locale?: "en" | "am" }) {
  const t = text[locale];
  const [category, setCategory] = useState(categories[0]);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    company: "",
    message: "",
  });
  const [status, setStatus] = useState<"idle" | "submitting" | "sent" | "error">("idle");
  const [errors, setErrors] = useState<string[]>([]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { name, value } = e.target;
    setForm((s) => ({ ...s, [name]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("submitting");
    setErrors([]);
    try {
      const res = await fetch(`${API_BASE}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, category }),
      });
      const data = await res.json();
      if (!res.ok) {
        const messages: string[] = data.details && data.details.length ? data.details : [data.error || t.failed];
        setErrors(messages.map((message) => t.errors[message] ?? message));
        setStatus("error");
        return;
      }
      setStatus("sent");
      setForm({ firstName: "", lastName: "", email: "", company: "", message: "" });
    } catch {
      setErrors([t.offline]);
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div className="contact-form">
        <p>{t.sent}</p>
      </div>
    );
  }

  return (
    <>
      <nav className="contact-tabs" aria-label={t.tabs}>
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            className={c === category ? "tab active" : "tab"}
            onClick={() => setCategory(c)}
          >
            {t.categories[c].toUpperCase()}
          </button>
        ))}
      </nav>

      <form className="contact-form" onSubmit={handleSubmit}>
        <div className="field-row">
          <label>
            {t.firstName.toUpperCase()}
            <input name="firstName" value={form.firstName} onChange={handleChange} placeholder="Jane" />
          </label>
          <label>
            {t.lastName.toUpperCase()}
            <input name="lastName" value={form.lastName} onChange={handleChange} placeholder="Doe" />
          </label>
        </div>

        <label>
          {t.email.toUpperCase()}
          <input name="email" value={form.email} onChange={handleChange} placeholder="jane@company.com" />
        </label>

        <label>
          {t.company.toUpperCase()}
          <input name="company" value={form.company} onChange={handleChange} placeholder="Acme Corp" />
        </label>

        <label>
          {t.message.toUpperCase()}
          <textarea name="message" value={form.message} onChange={handleChange} placeholder={t.messagePlaceholder} />
        </label>

        {errors.length > 0 && (
          <ul className="contact-form-errors">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}

        <div className="form-actions">
          <button className="primary-button" type="submit" disabled={status === "submitting"}>
            {(status === "submitting" ? t.sending : t.send).toUpperCase()}
          </button>
        </div>
      </form>
    </>
  );
}
