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
    // Parsing drops dot segments, so "/.//evil.com" only becomes another host's "//evil.com" here.
    if (safePath.startsWith("//") || safePath === "/login" || safePath.startsWith("/login?")) {
      return "/";
    }
    return safePath;
  } catch {
    return "/";
  }
}
