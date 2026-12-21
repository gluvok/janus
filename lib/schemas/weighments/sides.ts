import { userReference, type UserReference } from "../users.ts";
import { isManualWeighment, type Weighment } from "./schemas.ts";

/** A weighment's in reading (the vehicle arriving) or out reading (leaving). */
export type Direction = "in" | "out";

/** One of a weighment's two readings, read from its `in_*` or `out_*` columns. */
export function weighmentSide(weighment: Weighment, direction: Direction) {
  return {
    entryId: weighment[`${direction}_entry_id`],
    weight: weighment[`${direction}_weight`],
    time: weighment[`${direction}_time`],
    center: {
      id: weighment[`${direction}_center_id`],
      name: weighment[`${direction}_center_name`],
    },
    images: weighment[`${direction}_images`],
    entryUpdatedAt: weighment[`${direction}_entry_updated_at`],
  };
}

export type WeighmentSide = ReturnType<typeof weighmentSide>;

/** Who typed one of a manual weighment's readings in; null for an automatic weighment. */
export function weighmentCreator(weighment: Weighment, direction: Direction): UserReference | null {
  return isManualWeighment(weighment) ? userReference(weighment, `${direction}_creator`) : null;
}

/** The side of the weighment that holds the other entry of the pair. */
export function partnerDirection(
  weighment: Pick<Weighment, "in_entry_id">,
  entryId: number,
): Direction {
  return weighment.in_entry_id === entryId ? "out" : "in";
}
