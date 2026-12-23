import { format } from "date-fns";

/** Documents aren't stored, so the number is the local time to the second: Q-20261222-104831. */
export function documentNumber(prefix: string, at: Date): string {
  return `${prefix}-${format(at, "yyyyMMdd-HHmmss")}`;
}
