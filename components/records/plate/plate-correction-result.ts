/** What PATCH /api/entries/automatic and /api/weighments/automatic return. */
export interface PlateCorrectionResult {
  weighment_ids: number[];
  split_weighment_ids: number[];
}

const weighmentList = (ids: number[]) =>
  `${ids.length === 1 ? "Weighment" : "Weighments"} ${ids.map((id) => `#${id}`).join(", ")}`;

/**
 * Names the weighments the re-match split and formed. They may pair other readings of either
 * plate, so it doesn't say which entry is in which. Empty when nothing was re-paired.
 */
export function describeRematch({
  weighment_ids: createdIds,
  split_weighment_ids: splitIds,
}: PlateCorrectionResult): string {
  const split =
    splitIds.length > 0
      ? ` ${weighmentList(splitIds)} ${splitIds.length === 1 ? "was" : "were"} split.`
      : "";
  const created = createdIds.length > 0 ? ` Re-matching created ${weighmentList(createdIds)}.` : "";
  return split + created;
}
