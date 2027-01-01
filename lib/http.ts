import axios from "axios";

let onUnauthorized: (() => void) | null = null;

/**
 * Registers what happens when the API answers 401 (an expired or revoked session).
 * The app shell sets this so it can redirect with the router.
 */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

/** Whether a request failed because the session expired or was revoked. The handler reports it. */
export const isUnauthorized = (error: unknown): boolean =>
  axios.isAxiosError(error) && error.response?.status === 401;

/** A failure whose message is written for users. Any other error's own text is never shown. */
export class UserFacingError extends Error {}

/** Whether a request was refused because of what is already recorded. */
export const isConflict = (error: unknown): boolean =>
  axios.isAxiosError(error) && error.response?.status === 409;

/** Whether what a request was about is no longer there. */
export const isNotFound = (error: unknown): boolean =>
  axios.isAxiosError(error) && error.response?.status === 404;

/** Whether a request got no answer at all. The server may still have done what it asked. */
export const isReplyLost = (error: unknown): boolean =>
  axios.isAxiosError(error) && !error.response;

/**
 * The API's `{ error }` text or a `UserFacingError`'s message, both written for users, and
 * otherwise the caller's own words. `noReply` is for a request that can't simply be sent again.
 */
export function getErrorMessage(
  err: unknown,
  fallback: string,
  noReply = "Couldn’t reach the server. Check your connection and try again.",
): string {
  if (err instanceof UserFacingError) return err.message;
  if (isReplyLost(err)) return noReply;
  if (!axios.isAxiosError<{ error?: unknown } | null>(err)) return fallback;
  const message = err.response?.data?.error;
  return typeof message === "string" && message ? message : fallback;
}

/**
 * The app's HTTP client for its own API. The 401 interceptor is attached here, at import
 * time, so it is in place before any component can send a request.
 */
export const http = axios.create();

http.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (isUnauthorized(error)) onUnauthorized?.();
    return Promise.reject(error);
  },
);
