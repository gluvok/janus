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

/** Prefers the API's `{ error }` text, which is written for users, over Axios' generic message. */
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
