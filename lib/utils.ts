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

/**
 * Standardizes ISO date-time string formatting across tables, cards, and audit logs.
 */
export function formatDateTime(isoString: string | null): string {
  if (!isoString) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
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
