import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  CircleMinusIcon,
  Edit01Icon,
  Unlink02Icon,
} from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import type { ChangeAction } from "@/lib/schemas/changes";
import type { EntryType } from "@/lib/schemas/entries";
import type { WeighmentType } from "@/lib/schemas/weighments";
import type { Direction } from "@/lib/schemas/weighments/sides";

/** The colour family a badge, filter or card takes for a value. */
export type Tone = "primary" | "terracotta" | "slate" | "muted" | "warning" | "secondary";

export interface TypeMeta {
  label: string;
  icon: AppIcon;
  tone: Tone;
}

/** How each value is named, pictured and coloured wherever it is shown or filtered by. */
export const DIRECTION_META: Record<Direction, TypeMeta> = {
  in: { label: "In", icon: ArrowDownRight01Icon, tone: "primary" },
  out: { label: "Out", icon: ArrowUpRight01Icon, tone: "terracotta" },
};

const VOID_META: TypeMeta = { label: "Void", icon: CircleMinusIcon, tone: "muted" };
const SPLIT_META: TypeMeta = { label: "Split", icon: Unlink02Icon, tone: "slate" };

export const ENTRY_TYPE_META: Record<EntryType, TypeMeta> = {
  ...DIRECTION_META,
  void: VOID_META,
};

export const WEIGHMENT_TYPE_META: Record<WeighmentType, TypeMeta> = {
  inbound: { ...DIRECTION_META.in, label: "Inbound" },
  outbound: { ...DIRECTION_META.out, label: "Outbound" },
  void: VOID_META,
  split: SPLIT_META,
};

export const CHANGE_ACTION_META: Record<ChangeAction, TypeMeta> = {
  void: VOID_META,
  plate_correction: { label: "Plate correction", icon: Edit01Icon, tone: "warning" },
  split: SPLIT_META,
};
