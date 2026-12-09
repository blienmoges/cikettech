"use client";

import React, { useState } from "react";
import { API_BASE } from "../lib/api";

type QuoteFormProps = {
  defaultProduct?: string;
  locale?: "en" | "am";
};

// Values are stored in English on the inquiry; labels follow the visitor's language.
const PRODUCTS = [
  { value: "Smart Day Counter", am: "ብልህ የቀናት ቆጣሪ" },
  { value: "Smart School Bell System", am: "ብልህ የትምህርት ቤት ደወል ስርዓት" },
  { value: "AI Smart Parking Gate System", am: "የ AI ብልህ የመኪና ማቆሚያ በር ስርዓት" },
  { value: "Precision Biometric Attendance System", am: "የባዮሜትሪክ ክትትል ስርዓት" },
];

const text = {
  en: {
    first: "First Name", last: "Last Name", email: "Email", phone: "Phone", company: "Company",
    product: "Product", choose: "Select a product", quantity: "Quantity", requirements: "Requirements",
    submitting: "Submitting...", submit: "Submit Request",
    thanks: (product: string) => `Thanks! Your quote request for ${product || "this product"} has been submitted.`,
    failed: "Could not submit your request. Please try again.",
  },
  am: {
    first: "ስም", last: "የአባት ስም", email: "ኢሜይል", phone: "ስልክ", company: "ድርጅት",
    product: "ምርት", choose: "ምርት ይምረጡ", quantity: "ብዛት", requirements: "ፍላጎቶች / ተጨማሪ መረጃ",
    submitting: "በመላክ ላይ...", submit: "ጥያቄውን ላክ",
    thanks: (product: string) => `እናመሰግናለን! ለ${product || "ይህ ምርት"} ያቀረቡት የዋጋ ጥያቄ ተልኳል።`,
    failed: "ጥያቄዎን መላክ አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
  },
};

export default function QuoteForm({ defaultProduct, locale = "en" }: QuoteFormProps) {
  const t = text[locale];
  // A product page passes its (possibly Amharic) name; map it to the shared option.
  const knownDefault = PRODUCTS.find((option) => option.value === defaultProduct || option.am === defaultProduct);
  const initialProduct = knownDefault ? knownDefault.value : defaultProduct || "";
  const [values, setValues] = useState({
    first: "",
    last: "",
    email: "",
    phone: "",
    company: "",
    product: initialProduct,
    quantity: "1",
    req: "",
  });
  const [submitting, setSubmitting] = useState(false);

  function onChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    const { name, value } = e.target as HTMLInputElement;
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
          name: `${values.first} ${values.last}`.trim(),
          email: values.email,
          phone: values.phone,
          org: values.company,
          product: values.product,
          message: `Quantity requested: ${values.quantity}. ${values.req}`.trim(),
        }),
      });
      if (!res.ok) throw new Error("Request failed");
      const chosen = PRODUCTS.find((option) => option.value === values.product);
      alert(t.thanks(locale === "am" && chosen ? chosen.am : values.product));
      setValues((v) => ({ ...v, first: "", last: "", email: "", phone: "", company: "", req: "" }));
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
          {t.first}
          <input name="first" value={values.first} onChange={onChange} />
        </label>
        <label>
          {t.last}
          <input name="last" value={values.last} onChange={onChange} />
        </label>
      </div>

      <div className="field-row">
        <label>
          {t.email}
          <input name="email" value={values.email} onChange={onChange} />
        </label>
        <label>
          {t.phone}
          <input name="phone" type="tel" required value={values.phone} onChange={onChange} placeholder="+251 9XX XXX XXX" />
        </label>
      </div>

      <label>
        {t.company}
        <input name="company" value={values.company} onChange={onChange} />
      </label>

      <div className="field-row">
        <label>
          {t.product}
          <select name="product" value={values.product} onChange={onChange}>
            {!initialProduct && <option value="">{t.choose}</option>}
            {initialProduct && !knownDefault && <option value={initialProduct}>{initialProduct}</option>}
            {PRODUCTS.map((option) => (
              <option key={option.value} value={option.value}>{locale === "am" ? option.am : option.value}</option>
            ))}
          </select>
        </label>

        <label>
          {t.quantity}
          <select name="quantity" value={values.quantity} onChange={onChange}>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="5">5</option>
            <option value="10">10+</option>
          </select>
        </label>
      </div>

      <label>
        {t.requirements}
        <textarea name="req" value={values.req} onChange={onChange} />
      </label>

      <div className="form-actions">
        <button className="primary-button" type="submit" disabled={submitting}>
          {submitting ? t.submitting : t.submit}
        </button>
      </div>
    </form>
  );
}
