import axios from "axios";
import type { FacetedFilterOption } from "@/components/data-table";
import { appIcons } from "@/lib/icons";
import type { Center } from "@/app/centers/types";
import type { User } from "@/app/users/types";
import type { EntityMode } from "@/stores/use-mode-store";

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

export async function fetchFilterOptions(mode: EntityMode): Promise<{
  centers: Array<Pick<Center, "id" | "name">>;
  users: Array<Pick<User, "id" | "name">>;
}> {
  const centersPromise = axios.get<{ data: Array<Pick<Center, "id" | "name">> }>(
    "/api/centers?all=true&sort=name.asc",
  );
  const usersPromise =
    mode === "manual"
      ? axios.get<{ data: Array<Pick<User, "id" | "name">> }>("/api/users?all=true&sort=name.asc")
      : Promise.resolve(null);

  const [centersResult, usersResult] = await Promise.allSettled([centersPromise, usersPromise]);

  return {
    centers: centersResult.status === "fulfilled" ? (centersResult.value.data.data ?? []) : [],
    users:
      usersResult.status === "fulfilled" && usersResult.value
        ? (usersResult.value.data.data ?? [])
        : [],
  };
}
