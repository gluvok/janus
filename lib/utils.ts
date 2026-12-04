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

/** A weight in kilograms with thousands separators; the unit is shown separately. */
export function formatKg(value: number): string {
  return formatNumber(value);
}

/** Up to two initials for an avatar: one from each of the first two words of a name. */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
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
