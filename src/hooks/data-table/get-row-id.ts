/** A row's `id` when it has one, so selection follows the record across pages and refetches. */
export function getRowId(row: object, index: number): string {
  if ("id" in row) {
    const id = (row as { id?: unknown }).id;
    if (typeof id === "string" || typeof id === "number") {
      return String(id);
    }
  }
  return String(index);
}
