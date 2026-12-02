"use client";

/**
 * @file components/projects/filters/common.tsx
 * @description Shared filter helpers and reusable filter combobox components (Centers, Users).
 */

import * as React from "react";
import { type ReactTable, type RowData } from "@tanstack/react-table";
import { type ProjectTableFeatures } from "@/components/data-table/features";
import { ProjectSlug } from "@/lib/constants/enums";
import { useEntitiesStore } from "@/lib/store";
import { Building, UserCog } from "lucide-react";
import { BaseCombobox } from "@/components/combobox/base";

export interface FilterComponentProps<TData extends RowData> {
  table: ReactTable<ProjectTableFeatures, TData>;
}

export function setTableColumnFilter<TData extends RowData>(
  table: ReactTable<ProjectTableFeatures, TData>,
  id: string,
  value: unknown,
) {
  table.setColumnFilters((prev) => {
    const filtered = prev.filter((f) => f.id !== id);
    if (value !== undefined && value !== null && value !== "") {
      return [...filtered, { id, value }];
    }
    return filtered;
  });
}

export function CenterFilter<TData extends RowData>({ table }: FilterComponentProps<TData>) {
  const centers = useEntitiesStore((state) => state.centers);
  const fetchCenters = useEntitiesStore((state) => state.fetchCenters);
  const [loading, setLoading] = React.useState(false);
  const currentCenterId = table.state.columnFilters.find((f) => f.id === "center_id")?.value;

  React.useEffect(() => {
    if (currentCenterId && currentCenterId !== "all" && centers.length === 0) {
      fetchCenters();
    }
  }, [currentCenterId, centers.length, fetchCenters]);

  const handleOpen = React.useCallback(async () => {
    try {
      setLoading(true);
      await fetchCenters();
    } finally {
      setLoading(false);
    }
  }, [fetchCenters]);

  const centerOptions = React.useMemo(() => {
    return [
      { value: "all", label: "All Centers" },
      ...centers.map((c) => ({
        value: String(c.id),
        label: c.name,
      })),
    ];
  }, [centers]);

  return (
    <BaseCombobox
      type={ProjectSlug.CENTERS}
      value={currentCenterId ? String(currentCenterId) : "all"}
      onChange={(val) =>
        setTableColumnFilter(table, "center_id", val === "all" ? undefined : Number(val))
      }
      onOpen={handleOpen}
      isLoading={loading}
      data={centerOptions}
      placeholder="All Centers"
      searchPlaceholder="Search center..."
      icon={Building}
      className="w-auto"
      id="filter-center-combobox"
    />
  );
}

export function UserFilter<TData extends RowData>({ table }: FilterComponentProps<TData>) {
  const users = useEntitiesStore((state) => state.users);
  const fetchUsers = useEntitiesStore((state) => state.fetchUsers);
  const [loading, setLoading] = React.useState(false);
  const currentUserId = table.state.columnFilters.find((f) => f.id === "user_id")?.value;

  React.useEffect(() => {
    if (currentUserId && currentUserId !== "all" && users.length === 0) {
      fetchUsers();
    }
  }, [currentUserId, users.length, fetchUsers]);

  const handleOpen = React.useCallback(async () => {
    try {
      setLoading(true);
      await fetchUsers();
    } finally {
      setLoading(false);
    }
  }, [fetchUsers]);

  const userOptions = React.useMemo(() => {
    return [
      { value: "all", label: "All Users" },
      ...users.map((u) => ({
        value: String(u.id),
        label: u.name,
      })),
    ];
  }, [users]);

  return (
    <BaseCombobox
      type={ProjectSlug.USERS}
      value={currentUserId ? String(currentUserId) : "all"}
      onChange={(val) =>
        setTableColumnFilter(table, "user_id", val === "all" ? undefined : Number(val))
      }
      onOpen={handleOpen}
      isLoading={loading}
      data={userOptions}
      placeholder="All Users"
      searchPlaceholder="Search user..."
      icon={UserCog}
      className="w-auto"
      id="filter-user-combobox"
    />
  );
}
