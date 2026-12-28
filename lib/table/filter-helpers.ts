import type { AppIcon } from "@/lib/icons";

/** One choice of a filter or picker; `idPrefix` (e.g. "#12") is shown before the label. */
export interface FacetedFilterOption {
  label: string;
  value: string;
  icon?: AppIcon;
  idPrefix?: string;
}

/** The value of a filter with nothing picked. */
export const ALL_FILTER = "all";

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

/** Options for centers or users: the record's name, with its id shown before it. */
export function formatEntityOptions(
  items: Array<{ id: number; name: string }>,
): FacetedFilterOption[] {
  return items.map((item) => ({
    idPrefix: `#${item.id}`,
    label: item.name,
    value: String(item.id),
  }));
}

/** Options for an enum column, named and pictured as its badges are. */
export function formatTypeOptions<K extends string>(
  meta: Record<K, { label: string; icon: AppIcon }>,
  values: readonly K[],
): FacetedFilterOption[] {
  return values.map((value) => ({ label: meta[value].label, value, icon: meta[value].icon }));
}

/**
 * A saved multi-select choice with the ids that are no longer listed removed: `"all"` when none
 * are left, or null when nothing needs to change. A list with no options never loaded, so it
 * removes nothing.
 */
export function prunedFilterValue(value: string, options: FacetedFilterOption[]): string | null {
  const ids = parseFilterIds(value);
  if (ids.length === 0 || options.length === 0) return null;
  const listed = new Set(options.map((o) => o.value));
  const kept = ids.filter((id) => listed.has(id));
  if (kept.length === ids.length) return null;
  return kept.length ? kept.join(",") : ALL_FILTER;
}
