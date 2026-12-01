import axios from "axios";

let onUnauthorized: (() => void) | null = null;

/**
 * Registers what happens when the API answers 401 (an expired or revoked session).
 * The app shell sets this so it can redirect with the router.
 */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

/**
 * The app's HTTP client for its own API. The 401 interceptor is attached here, at import
 * time, so it is in place before any component can send a request.
 */
export const http = axios.create();

http.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      onUnauthorized?.();
    }
    return Promise.reject(error);
  },
);
