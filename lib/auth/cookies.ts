import "server-only";
import { env } from "@/env";
export const SESSION_COOKIE_NAME = "mesto_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export function getSessionCookieOptions(expiresAt: string) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    expires: new Date(expiresAt),
  };
}
