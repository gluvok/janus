import * as z from "zod";

export const MAX_WEIGHT = 99_999_999.99;

/** A weight typed into a manual form; `requiredError` is shown when the field is left empty. */
export function manualWeightSchema(requiredError: string) {
  // The database keeps two decimals; more would be rounded after the checks here ran.
  return z
    .number({ error: requiredError })
    .positive({ error: "Weight must be greater than 0." })
    .max(MAX_WEIGHT, { error: "Weight must not exceed 99,999,999.99." })
    .refine((weight) => Number(weight.toFixed(2)) === weight, {
      error: "Weight can have at most 2 decimal places.",
    });
}
