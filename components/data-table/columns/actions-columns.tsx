"use client";

import type { ReactNode } from "react";
import type { ColumnHelper, Row, RowData, Table } from "@tanstack/react-table";
import type { DataTableFeatures } from "../features";
import {
  FullRowActions,
  RecordRowActions,
  RowDetailsButton,
  type FullRowActionsProps,
  type RecordRowActionsProps,
  type RowDetailsButtonProps,
} from "../row-actions";

type GetActionProps<TData extends RowData, TProps> = (props: {
  row: Row<DataTableFeatures, TData>;
  table: Table<DataTableFeatures, TData>;
}) => TProps & { details: RowDetailsButtonProps };

/** The eye button that opens the row's details, then the row's actions menu. */
function ActionsCell({
  details,
  children,
}: {
  details: RowDetailsButtonProps;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-end gap-0.5">
      <RowDetailsButton {...details} />
      {children}
    </div>
  );
}

function actionsColumn<TData extends RowData>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
  cell: (props: {
    row: Row<DataTableFeatures, TData>;
    table: Table<DataTableFeatures, TData>;
  }) => ReactNode,
) {
  return columnHelper.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell,
    enableSorting: false,
    enableHiding: false,
  });
}

/** Details, copy, and the record actions (download, changes, edit, void) for entries and weighments. */
export function createRecordRowActionsColumn<TData extends RowData>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
  // The download and the void note come from the row's details.
  getActionProps: GetActionProps<
    TData,
    Omit<
      RecordRowActionsProps,
      "detailsTitle" | "onDownloadPdf" | "isDownloadingPdf" | "disableDownloadPdf"
    >
  >,
) {
  return actionsColumn(columnHelper, (context) => {
    const { details, ...recordProps } = getActionProps(context);
    return (
      <ActionsCell details={details}>
        <RecordRowActions
          {...recordProps}
          detailsTitle={details.title}
          onDownloadPdf={details.onDownload}
          isDownloadingPdf={details.isDownloading}
          disableDownloadPdf={details.downloadUnavailable}
        />
      </ActionsCell>
    );
  });
}

/** Details, then the copy, edit and delete menu. */
export function createMenuActionsColumn<TData extends RowData>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
  getActionProps: GetActionProps<TData, Omit<FullRowActionsProps, "title">>,
) {
  return actionsColumn(columnHelper, (context) => {
    const { details, ...menuProps } = getActionProps(context);
    return (
      <ActionsCell details={details}>
        <FullRowActions {...menuProps} title={details.title} />
      </ActionsCell>
    );
  });
}
