import {
  EDITED_ROW_CLASS,
  SPLIT_ROW_CLASS,
  VOID_ROW_CLASS,
} from "@/components/data-table/row-classes";

/** Tints rows that differ from what was captured: grey for void, blue for split, amber for edited. */
export function recordRowClassName(record: { type: string }, isChanged: boolean) {
  if (record.type === "void") return VOID_ROW_CLASS;
  if (record.type === "split") return SPLIT_ROW_CLASS;
  return isChanged ? EDITED_ROW_CLASS : undefined;
}
