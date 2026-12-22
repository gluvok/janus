import { Layers01Icon } from "@hugeicons/core-free-icons";
import { appIcons, type AppIcon } from "@/lib/icons";
import type { Center } from "@/lib/schemas/centers";
import type { User } from "@/lib/schemas/users";

/** One choice of a filter or picker; `idPrefix` (e.g. "#12") is shown before the label. */
export interface FacetedFilterOption {
  label: string;
  value: string;
  icon?: AppIcon;
  idPrefix?: string;
}

/** The value of a filter with nothing picked, and of the option that stands for it. */
export const ALL_FILTER = "all";

/** The options that can actually be picked, without the "all" one. */
export function selectableOptions(options: FacetedFilterOption[]): FacetedFilterOption[] {
  return options.filter((option) => option.value !== ALL_FILTER);
}

/** The ids picked in a saved multi-select value, a comma-separated list or `"all"`. */
export function parseFilterIds(value: string | undefined): string[] {
  return value && value !== ALL_FILTER ? value.split(",").filter(Boolean) : [];
}

/** How a combobox names, keys and compares options, so typing "#12" or a name finds it. */
export const optionComboboxProps = {
  itemToStringLabel: (option: FacetedFilterOption | null) =>
    option ? (option.idPrefix ? `${option.idPrefix} ${option.label}` : option.label) : "",
  itemToStringValue: (option: FacetedFilterOption | null) => (option ? option.value : ""),
  isItemEqualToValue: (a: FacetedFilterOption | null, b: FacetedFilterOption | null) =>
    a?.value === b?.value,
};

function formatEntityOptions<T extends { id: number; name: string }>(
  items: T[],
  title: string,
  icon: FacetedFilterOption["icon"],
): FacetedFilterOption[] {
  return [
    { label: `All ${title}`, value: ALL_FILTER, icon },
    ...items.map((item) => ({
      idPrefix: `#${item.id}`,
      label: item.name,
      value: String(item.id),
    })),
  ];
}

export function formatCenterOptions(
  centers: Array<Pick<Center, "id" | "name">>,
  title: string,
): FacetedFilterOption[] {
  return formatEntityOptions(centers, title, appIcons.centers);
}

export function formatUserOptions(
  users: Array<Pick<User, "id" | "name">>,
  title: string,
): FacetedFilterOption[] {
  return formatEntityOptions(users, title, appIcons.users);
}

/** Options for an enum column, named and pictured as its badges are, after an "all" option. */
export function formatTypeOptions<K extends string>(
  meta: Record<K, { label: string; icon: AppIcon }>,
  values: readonly K[],
  allLabel: string,
): FacetedFilterOption[] {
  return [
    { label: allLabel, value: ALL_FILTER, icon: Layers01Icon },
    ...values.map((value) => ({ label: meta[value].label, value, icon: meta[value].icon })),
  ];
}

/**
 * A saved multi-select choice with the ids that are no longer listed removed: `"all"` when none
 * are left, or null when nothing needs to change. A list with no options never loaded, so it
 * removes nothing.
 */
export function prunedFilterValue(value: string, options: FacetedFilterOption[]): string | null {
  const ids = parseFilterIds(value);
  const listed = new Set(selectableOptions(options).map((o) => o.value));
  if (ids.length === 0 || listed.size === 0) return null;
  const kept = ids.filter((id) => listed.has(id));
  if (kept.length === ids.length) return null;
  return kept.length ? kept.join(",") : ALL_FILTER;
}
