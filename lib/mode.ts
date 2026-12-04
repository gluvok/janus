import type { OperationalMode } from "@/lib/rbac";

export type EntityMode = OperationalMode;
export type ModeEntity = "dashboard" | "entries" | "weighments" | "changelog";

/** The automatic/manual mode a page shows, from its `mode` query param. Automatic by default. */
export function readMode(params: { get(key: string): string | null }): EntityMode {
  return params.get("mode") === "manual" ? "manual" : "automatic";
}
