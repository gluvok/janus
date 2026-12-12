import type { FacetedFilterOption } from "@/components/data-table";
import { appIcons } from "@/lib/icons";
import type { Center } from "@/lib/schemas/centers";
import type { User } from "@/lib/schemas/users";

function formatEntityOptions<T extends { id: number; name: string }>(
  items: T[],
  title: string,
  icon: FacetedFilterOption["icon"],
): FacetedFilterOption[] {
  return [
    { label: `All ${title}`, value: "all", icon },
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

/**
 * A saved multi-select choice with the ids that are no longer listed removed: `"all"` when none
 * are left, or null when nothing needs to change. A list with no options never loaded, so it
 * removes nothing.
 */
export function prunedFilterValue(value: string, options: FacetedFilterOption[]): string | null {
  if (value === "all") return null;
  const listed = new Set(options.filter((o) => o.value !== "all").map((o) => o.value));
  if (listed.size === 0) return null;
  const ids = value.split(",").filter(Boolean);
  const kept = ids.filter((id) => listed.has(id));
  if (kept.length === ids.length) return null;
  return kept.length ? kept.join(",") : "all";
}
