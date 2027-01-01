"use client";

import type { ColumnHelper, Row, RowData, Table } from "@tanstack/react-table";
import type { DataTableFeatures } from "../features";
import {
  RowActionsMenu,
  RowDetailsButton,
  type RowActionsMenuProps,
  type RowDetailsButtonProps,
} from "../row-actions";

/** The eye button that opens the row's details, then a menu of copy and the row's own actions. */
export function createRowActionsColumn<TData extends RowData>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
  getActionProps: (props: {
    row: Row<DataTableFeatures, TData>;
    table: Table<DataTableFeatures, TData>;
  }) => Omit<RowActionsMenuProps, "title"> & { details: RowDetailsButtonProps },
) {
  return columnHelper.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: (context) => {
      const { details, ...menuProps } = getActionProps(context);
      return (
        <div className="flex items-center justify-end gap-0.5">
          <RowDetailsButton {...details} />
          <RowActionsMenu {...menuProps} title={details.title} />
        </div>
      );
    },
    enableSorting: false,
    enableHiding: false,
  });
}
