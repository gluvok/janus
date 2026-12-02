import axios from "axios";
export { cn } from "cn";

/**
 * Extracts a user-facing error message from an unknown error, prioritizing
 * Axios response error payloads and Error message properties with a fallback.
 */
export function getErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    return err.response?.data?.error || err.message || fallback;
  }
  if (err instanceof Error) {
    return err.message || fallback;
  }
  return fallback;
}

/** One date-time format for tables, cards and audit logs. */
export function formatDateTime(isoString: string | null): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  // format() throws on an invalid date; show the raw value instead.
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

/** A weight in kilograms with thousands separators; the unit is shown separately. */
export function formatKg(value: number): string {
  return Number(value).toLocaleString();
}

/** Up to two initials for an avatar: one from each of the first two words of a name. */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "OP";
}

/**
 * Validates and normalizes an internal redirect target ("next" param) to prevent open redirects.
 */
export function sanitizeRedirectPath(nextPath: string | null | undefined): string {
  if (!nextPath) return "/";
  const trimmed = nextPath.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\r\n\t\0]/.test(trimmed)
  ) {
    return "/";
  }

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return "/";
    }
    const safePath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (safePath === "/login" || safePath.startsWith("/login?")) {
      return "/";
    }
    return safePath;
  } catch {
    return "/";
  }
}
