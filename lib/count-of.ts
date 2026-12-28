import { formatNumber } from "./utils.ts";

/** A formatted count with its unit, e.g. “1 month” or “1,200 days”. */
export const countOf = (count: number, unit: string) =>
  `${formatNumber(count)} ${unit}${count === 1 ? "" : "s"}`;
