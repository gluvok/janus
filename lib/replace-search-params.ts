/**
 * Rewrites the page's query string in place: no history entry and no server request. Next
 * integrates history.replaceState with its router, so useSearchParams sees the change.
 */
export function replaceSearchParams(mutate: (params: URLSearchParams) => void): void {
  const params = new URLSearchParams(window.location.search);
  mutate(params);
  const query = params.toString();
  window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
}

/** Sets `key`, or removes it when there is no value, so default state keeps a clean URL. */
export function setOrDelete(params: URLSearchParams, key: string, value: string | undefined) {
  if (value) params.set(key, value);
  else params.delete(key);
}
