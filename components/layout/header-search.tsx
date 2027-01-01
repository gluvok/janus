"use client";

import { useMemo } from "react";
import { usePathname } from "next/navigation";
import { DataTableSearchInput } from "@/components/data-table/toolbar/search-input";
import { CommandMenuTrigger } from "@/components/layout/command-menu-trigger";
import { tableActions } from "@/hooks/data-table/table-actions";
import { hasTable, modeEntityForPath } from "@/lib/navigation";
import { getDefaultTableState, isTableId, type TableId } from "@/lib/table/defaults";
import { useDataTableStore } from "@/stores/data-table";
import { useModeStore } from "@/stores/use-mode-store";

/**
 * The search at the header's right. It works from the path and the saved mode alone, not from the
 * page, so it is there as soon as the title is instead of waiting for the table to load.
 */
export function HeaderSearch() {
  const pathname = usePathname();
  const entity = modeEntityForPath(pathname);
  const mode = useModeStore((state) => (entity ? state.modes[entity] : null));

  // Home has no table to search, so its search opens the command menu.
  if (pathname === "/") return <CommandMenuTrigger />;
  if (!hasTable(pathname)) return null;

  const name = pathname.slice(1);
  const tableId = mode ? `${mode}_${name}` : name;
  if (!isTableId(tableId)) return null;
  return <TableSearch tableId={tableId} placeholder={`Search ${mode ? `${mode} ` : ""}${name}…`} />;
}

function TableSearch({ tableId, placeholder }: { tableId: TableId; placeholder: string }) {
  const search = useDataTableStore(
    (state) => (state.tables[tableId] ?? getDefaultTableState(tableId)).search,
  );
  const actions = useMemo(() => tableActions(tableId), [tableId]);
  return (
    <DataTableSearchInput
      id="header-search-input"
      placeholder={placeholder}
      value={search}
      onChange={actions.setSearch}
    />
  );
}
