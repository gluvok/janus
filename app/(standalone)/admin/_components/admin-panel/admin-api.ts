import { ADMIN_PANEL_PATH } from "@/lib/auth/admin-panel-path";
import { http } from "@/lib/http";

// The panel's API checks this header on every request (lib/api/admin-route-handler.ts).
function adminConfig(password: string, signal?: AbortSignal) {
  return { headers: { "x-admin-password": password }, signal };
}

export function adminGet<T>(path: string, password: string, signal?: AbortSignal) {
  return http.get<T>(`/api${ADMIN_PANEL_PATH}${path}`, adminConfig(password, signal));
}

export function adminPost<T>(path: string, body: unknown, password: string) {
  return http.post<T>(`/api${ADMIN_PANEL_PATH}${path}`, body, adminConfig(password));
}
