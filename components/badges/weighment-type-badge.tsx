import { ENTRY_TYPE_META, WEIGHMENT_TYPE_META } from "@/lib/record-types";
import type { EntryType } from "@/lib/schemas/entries";
import type { WeighmentType } from "@/lib/schemas/weighments";
import { ToneBadge } from "./tone-badge";

export function WeighmentTypeBadge({ type }: { type: WeighmentType }) {
  return <ToneBadge {...WEIGHMENT_TYPE_META[type]} />;
}

export function EntryTypeBadge({ type }: { type: EntryType }) {
  return <ToneBadge {...ENTRY_TYPE_META[type]} />;
}
