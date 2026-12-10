import { selectColumns } from "../select-columns.ts";
import { automaticEntrySchema, manualEntrySchema } from "./schemas.ts";

export const AUTOMATIC_ENTRY_SELECT_PROJECTION = selectColumns(automaticEntrySchema);
export const MANUAL_ENTRY_SELECT_PROJECTION = selectColumns(manualEntrySchema);
