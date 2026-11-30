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

export function formatCenterOptions(centers: Center[], title: string): FacetedFilterOption[] {
  return formatEntityOptions(centers, title, appIcons.centers);
}

export function formatUserOptions(users: User[], title: string): FacetedFilterOption[] {
  return formatEntityOptions(users, title, appIcons.users);
}

export async function fetchFilterOptions(mode: EntityMode) {
  const centersPromise = axios.get<{ data: Center[] }>("/api/centers?all=true&sort=name.asc");
  const usersPromise =
    mode === "manual"
      ? axios.get<{ data: User[] }>("/api/users?all=true&sort=name.asc")
      : Promise.resolve(null);

  const [centersRes, usersRes] = await Promise.all([centersPromise, usersPromise]);

  return {
    centers: centersRes.data.data ?? [],
    users: usersRes?.data.data ?? [],
  };
}
