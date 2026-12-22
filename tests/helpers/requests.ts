let lastIp = 0;

/** A new address per call, so per-IP limiters never trip across requests or tests. */
export const freshIp = (prefix = "198.51.100") => `${prefix}.${++lastIp}`;

export const ADMIN_PASSWORD = "correct horse";

/** A JSON request from the app's own pages, which passes the same-origin check. */
export function sameOriginRequest(
  path: string,
  {
    method = "POST",
    headers = {},
    body,
  }: { method?: string; headers?: Record<string, string>; body?: unknown } = {},
) {
  return new Request(`http://mesto.example${path}`, {
    method,
    headers: {
      host: "mesto.example",
      origin: "http://mesto.example",
      "content-type": "application/json",
      "x-forwarded-for": freshIp(),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** A request from the admin panel, signed with its password. */
export const adminPanelRequest = (
  method: string,
  path: string,
  body?: unknown,
  password = ADMIN_PASSWORD,
) =>
  sameOriginRequest(`/api/quiet-harbor-gate/${path}`, {
    method,
    body,
    headers: { "x-admin-password": password },
  });
