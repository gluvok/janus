/** A row's `id` when it has one, so selection follows the record across pages and refetches. */
export function getRowId(row: object, index: number): string {
  if ("id" in row && (typeof row.id === "string" || typeof row.id === "number")) {
    return String(row.id);
  }
  return String(index);
}
