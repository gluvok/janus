/** A count with its unit, e.g. "1 month" or "30 days". */
export const countOf = (count: number, unit: string) => `${count} ${unit}${count === 1 ? "" : "s"}`;
