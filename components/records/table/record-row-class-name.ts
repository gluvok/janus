import { EDITED_ROW_CLASS, VOID_ROW_CLASS } from "@/components/data-table";

/** Greys out void rows and marks rows that were changed after capture. */
export function recordRowClassName(record: { type: string }, isChanged: boolean) {
  if (record.type === "void") return VOID_ROW_CLASS;
  return isChanged ? EDITED_ROW_CLASS : undefined;
}
