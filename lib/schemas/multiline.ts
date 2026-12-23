import * as z from "zod";

/** Free text that wraps in a PDF, with a line limit so that it always fits on one page. */
export const multilineSchema = (label: string, maxLength: number, maxLines: number) =>
  z
    .string()
    .trim()
    .max(maxLength, { error: `${label} must not exceed ${maxLength} characters` })
    .refine((text) => text.split("\n").length <= maxLines, {
      error: `${label} must not exceed ${maxLines} lines`,
    });
