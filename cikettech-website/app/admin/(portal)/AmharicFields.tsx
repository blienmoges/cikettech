"use client";

import { GlobeIcon } from "../../components/admin-icons";

export type AmharicField = {
  key: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  rows?: number;
};

/**
 * Card for the Amharic version of website content. Visitors who choose
 * Amharic see these values; any field left empty falls back to English.
 */
export default function AmharicFields({ fields }: { fields: AmharicField[] }) {
  const filled = fields.filter((field) => field.value.trim()).length;
  return (
    <div className="admin-card">
      <h3>
        <GlobeIcon /> Amharic Version (አማርኛ)
      </h3>
      <div className="admin-card-divider" />
      <p className="admin-hint" style={{ marginTop: 0 }}>
        Shown to visitors who choose Amharic. Empty fields show the English text instead.{" "}
        <strong>{filled} of {fields.length} translated.</strong>
      </p>
      {fields.map((field) => (
        <label key={field.key} lang="am">
          {field.label}
          {field.multiline ? (
            <textarea rows={field.rows ?? 4} value={field.value} onChange={(event) => field.onChange(event.target.value)} />
          ) : (
            <input value={field.value} onChange={(event) => field.onChange(event.target.value)} />
          )}
        </label>
      ))}
    </div>
  );
}
