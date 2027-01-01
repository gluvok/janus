/** The local calendar day as "yyyy-MM-dd". Without date-fns, as the first load of every page has it. */
export function formatLocalDay(day: Date): string {
  const month = String(day.getMonth() + 1).padStart(2, "0");
  return `${day.getFullYear()}-${month}-${String(day.getDate()).padStart(2, "0")}`;
}
