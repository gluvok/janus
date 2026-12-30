// A browser reads `//host` and `/\host` as another site, so allow one slash, then no slash or backslash.
const SAME_SITE_PATH = /^\/(?![/\\])/;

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
    /%5c/i.test(trimmed) ||
    /[\r\n\t\0]/.test(trimmed)
  ) {
    return "/";
  }

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return "/";
    }
    // Any form of the login page (trailing slash, sub-path, query or fragment) goes home instead.
    if (parsed.pathname === "/login" || parsed.pathname.startsWith("/login/")) {
      return "/";
    }
    // new URL() has collapsed dot-segments, so `/.//evil.com` is now `//evil.com`: check the result.
    const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    return SAME_SITE_PATH.test(path) ? path : "/";
  } catch {
    return "/";
  }
}
