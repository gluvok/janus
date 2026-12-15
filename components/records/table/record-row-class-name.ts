import { EDITED_ROW_CLASS, VOID_ROW_CLASS } from "@/components/data-table";
import { isRetiredRecordType } from "@/lib/schemas/weighments";

/** Greys out void and split rows and marks rows that were changed after capture. */
export function recordRowClassName(record: { type: string }, isChanged: boolean) {
  if (isRetiredRecordType(record.type)) return VOID_ROW_CLASS;
  return isChanged ? EDITED_ROW_CLASS : undefined;
}
