"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { adminFetch } from "../../../lib/api";
import { ArrowLeftIcon, DownloadIcon, DocIcon } from "../../../components/admin-icons";

/* ---------- formatting ---------- */

export function money(amount: number | null | undefined) {
  return (amount ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatDate(value?: string | null) {
  if (!value) return "—";
  return new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString();
}

export function formatDateTime(value?: string | null) {
  return value ? new Date(value).toLocaleString() : "—";
}

export function formatMonth(value: string) {
  return new Date(`${value}-01T00:00:00`).toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

export function todayIso() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function shortId(id: string) {
  return id.slice(0, 8);
}

/* ---------- status pills ---------- */

export type Tone = "neutral" | "info" | "good" | "warn" | "bad";

const STATUS_TONES: Record<string, Tone> = {
  Draft: "neutral",
  "Not Submitted": "neutral",
  Pending: "warn",
  "Pending Approval": "warn",
  Approved: "info",
  Issued: "info",
  Ordered: "info",
  "Partially Paid": "warn",
  Paid: "good",
  Received: "good",
  Confirmed: "good",
  Recorded: "good",
  Present: "good",
  Remote: "info",
  Late: "warn",
  "Half Day": "warn",
  "On Leave": "info",
  Absent: "bad",
  Rejected: "bad",
  Cancelled: "bad",
  Void: "bad",
  Overdue: "bad",
  "In Stock": "good",
  "Low Stock": "warn",
  "Out of Stock": "bad",
  Active: "good",
  Inactive: "neutral",
};

export function Pill({ children, tone }: { children: React.ReactNode; tone?: Tone }) {
  const resolved = tone ?? (typeof children === "string" ? STATUS_TONES[children] : undefined) ?? "neutral";
  return <span className={`ent-pill ent-pill-${resolved}`}>{children}</span>;
}

/* ---------- layout ---------- */

export function PageHead({
  title,
  description,
  back,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  back?: { href: string; label: string };
  actions?: React.ReactNode;
}) {
  return (
    <>
      {back && <Link className="admin-back-link no-print" href={back.href}><ArrowLeftIcon /> {back.label}</Link>}
      <div className="admin-page-head">
        <div>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {actions && <div className="admin-form-actions ent-head-actions no-print">{actions}</div>}
      </div>
    </>
  );
}

export function ErrorNote({ message }: { message: string }) {
  if (!message) return null;
  return <p className="admin-login-error" role="alert">{message}</p>;
}

export function SuccessNote({ message }: { message: string }) {
  if (!message) return null;
  return <p className="admin-customer-success" role="status">{message}</p>;
}

export function StatCard({
  label,
  value,
  hint,
  tone,
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: Tone;
  href?: string;
}) {
  const body = (
    <>
      <span className="ent-stat-label">{label}</span>
      <strong className="ent-stat-value">{value}</strong>
      {hint && <span className="ent-stat-hint">{hint}</span>}
    </>
  );
  const className = `admin-card ent-stat${tone ? ` ent-stat-${tone}` : ""}`;
  return href ? <Link className={className} href={href}>{body}</Link> : <div className={className}>{body}</div>;
}

/* ---------- API helpers ---------- */

export class ApiError extends Error {}

/** JSON request against the admin API; throws ApiError with the server's message. */
export async function apiSend<T = unknown>(path: string, method: string, body?: unknown): Promise<T> {
  const response = await adminFetch(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(data.details?.join(" ") || data.error || `Request failed (${response.status}).`);
  }
  return data as T;
}

/**
 * Wraps an async action with busy/error state. `run` returns the result, or
 * undefined if it failed (the message is in `error`). Refreshes server data
 * on success unless told not to.
 */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = useCallback(async <T,>(action: () => Promise<T>, { refresh = true } = {}): Promise<T | undefined> => {
    setBusy(true);
    setError("");
    try {
      const result = await action();
      if (refresh) router.refresh();
      return result;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong.");
      return undefined;
    } finally {
      setBusy(false);
    }
  }, [router]);
  return { busy, error, setError, run, router };
}

/* ---------- export & print ---------- */

export function ExportButton({ dataset, query = "", label = "Export to Excel" }: { dataset: string; query?: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setBusy(true);
    setError("");
    try {
      const response = await adminFetch(`/api/admin/exports/${dataset}${query ? `?${query}` : ""}`);
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Export failed.");
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") || "";
      const filename = /filename="([^"]+)"/.exec(disposition)?.[1] || `${dataset.replace(/\//g, "-")}.csv`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Export failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className="admin-outline-btn compact" onClick={download} disabled={busy} title="Download a CSV file that opens in Excel">
        <DownloadIcon /> {busy ? "Exporting..." : label}
      </button>
      {error && <span className="ent-inline-error" role="alert">{error}</span>}
    </>
  );
}

export function PrintButton({ label = "Print / Save PDF" }: { label?: string }) {
  return (
    <button type="button" className="admin-outline-btn compact" onClick={() => window.print()}>
      <DocIcon /> {label}
    </button>
  );
}

/* ---------- small form helpers ---------- */

export function Field({
  label,
  children,
  wide,
  hint,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
  hint?: React.ReactNode;
}) {
  return (
    <label className={wide ? "ent-field ent-field-wide" : "ent-field"}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function toNumber(value: string) {
  if (value.trim() === "") return 0;
  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
}
