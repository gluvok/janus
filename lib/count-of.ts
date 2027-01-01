import { formatNumber } from "./utils.ts";

/** A formatted count with its unit, e.g. “1 month”, “1,200 days” or “2 entries”. */
export const countOf = (count: number, unit: string, plural = `${unit}s`) =>
  `${formatNumber(count)} ${count === 1 ? unit : plural}`;
