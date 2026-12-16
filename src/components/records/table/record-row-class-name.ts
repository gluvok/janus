import { EDITED_ROW_CLASS, VOID_ROW_CLASS } from "@/components/data-table";

/** Greys out void rows and marks rows whose plate was corrected (`plate_edited`). */
export function recordRowClassName(record: { type: string; plate_edited?: boolean }) {
  if (record.type === "void") return VOID_ROW_CLASS;
  return record.plate_edited ? EDITED_ROW_CLASS : undefined;
}
