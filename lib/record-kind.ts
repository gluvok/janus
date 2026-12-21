/** How each kind of record is named in titles and messages, and where its API lives. */
export const RECORD_KIND_META = {
  entry: { label: "Entry", path: "entries" },
  weighment: { label: "Weighment", path: "weighments" },
} as const;

export type RecordKind = keyof typeof RECORD_KIND_META;

export type RecordLabel = (typeof RECORD_KIND_META)[RecordKind]["label"];

/** e.g. "Entry #12". */
export const recordLabel = (kind: RecordKind, id: number | string) =>
  `${RECORD_KIND_META[kind].label} #${id}`;
