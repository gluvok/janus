import { selectColumns } from "../select-columns.ts";
import { automaticWeighmentSchema, manualWeighmentSchema } from "./schemas.ts";

export const AUTOMATIC_WEIGHMENT_SELECT_PROJECTION = selectColumns(automaticWeighmentSchema);
export const MANUAL_WEIGHMENT_SELECT_PROJECTION = selectColumns(manualWeighmentSchema);
