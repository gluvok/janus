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
