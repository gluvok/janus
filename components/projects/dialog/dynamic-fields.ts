/**
 * @file components/projects/dialog/dynamic-fields.ts
 * @description Pure calculation of active form fields for entities based on lock matrix rules.
 */

import { type EntityRecord } from "@/types";
import { type FieldConfig, PROJECT_FIELDS } from "@/lib/fields";
import { ProjectSlug, FieldSpan, EntryStatus, EntrySource } from "@/lib/constants/enums";
import { getField } from "@/lib/store";

/**
 * resolveDynamicFields
 * Returns the relevant field configuration list based on entity type and record state:
 * - Entries: Restricts editing based on approval status, auto-approval, and manual vs device source.
 */
export function resolveDynamicFields(
  projectSlug: string,
  isEdit: boolean,
  item?: EntityRecord | null,
): FieldConfig[] {
  const baseFields = PROJECT_FIELDS[projectSlug] || [];

  if (isEdit && projectSlug === ProjectSlug.ENTRIES && item) {
    const status = getField(item, "status");
    if (status === EntryStatus.REJECTED) {
      return [];
    }

    const isAutoApproved = Boolean(getField(item, "auto_approved"));
    const detectedVehicle = getField(item, "detected_vehicle_number");
    const vehicleNumber = getField(item, "vehicle_number");
    const isEdited = Boolean(detectedVehicle && vehicleNumber && detectedVehicle !== vehicleNumber);
    const source = getField(item, "source");
    const isApproved = status === EntryStatus.APPROVED || isAutoApproved;

    if (isApproved) {
      if (isAutoApproved && !isEdited) {
        return baseFields
          .filter((f) => f.key === "vehicle_number")
          .map((f) => ({ ...f, span: FieldSpan.FULL }));
      }
      return [];
    }

    if (status === EntryStatus.PENDING) {
      if (source === EntrySource.MANUAL) {
        return baseFields.filter((f) =>
          ["vehicle_number", "weight", "images", "center_id"].includes(f.key),
        );
      }
      return baseFields
        .filter((f) => f.key === "vehicle_number")
        .map((f) => ({ ...f, span: FieldSpan.FULL }));
    }
  }

  return baseFields;
}
