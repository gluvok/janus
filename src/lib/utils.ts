export { cn } from "cn";

/** The text of an error body shaped `{ error: string }`, or null. */
function bodyError(data: unknown): string | null {
  if (typeof data !== "object" || data === null || !("error" in data)) return null;
  return typeof data.error === "string" && data.error ? data.error : null;
}

/**
 * Extracts a user-facing error message from an unknown error: the server's `data.error` text
 * from a FetchError (or anything shaped like one), then the Error message, then `fallback`.
 */
export function getErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const fromBody = "data" in err ? bodyError(err.data) : null;
  return fromBody || err.message || fallback;
}

// A fixed locale, so the server and the browser format the same way. Times stay in the viewer's
// own time zone on purpose: call formatDateTime only from UI that renders in the browser.
const dateTimeFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
});
const numberFormat = new Intl.NumberFormat("en-US");

/** One date-time format for tables, cards and audit logs, in the viewer's time zone. */
export function formatDateTime(isoString: string): string {
  return dateTimeFormat.format(new Date(isoString));
}

/** A count or quantity with thousands separators. */
export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** Up to two initials for an avatar: one from each of the first two words of a name. */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}
