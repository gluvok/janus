"use client";

import type { ReactNode } from "react";
import type { ColumnHelper, Row, RowData, Table } from "@tanstack/react-table";
import type { DataTableFeatures } from "../features";
import {
  CopyRowAction,
  EditableRowActions,
  FullRowActions,
  RowDetailsButton,
  type CopyRowActionProps,
  type EditableRowActionsProps,
  type FullRowActionsProps,
  type RowDetailsButtonProps,
} from "../row-actions";

interface RowDetailsMeta {
  detailsTitle: string;
  detailsIcon?: RowDetailsButtonProps["icon"];
  detailsCompact?: boolean;
  renderDetails: (printAction?: ReactNode) => ReactNode;
}

type GetActionProps<TData extends RowData, TProps> = (props: {
  row: Row<DataTableFeatures, TData>;
  table: Table<DataTableFeatures, TData>;
}) => TProps & RowDetailsMeta;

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

/** Details, copy, and the record actions (print, changelog, edit, void) for entries and weighments. */
export function createCopyActionsColumn<TData extends RowData>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
  getActionProps: GetActionProps<TData, CopyRowActionProps>,
) {
  return actionsColumn(columnHelper, (context) => {
    const { renderDetails, detailsIcon, detailsCompact, ...copyProps } = getActionProps(context);
    return (
      <ActionsCell
        details={{
          title: copyProps.detailsTitle,
          icon: detailsIcon,
          compact: detailsCompact,
          renderDetails,
          onPrint: copyProps.onDownloadPdf,
          isPrinting: copyProps.isDownloadingPdf,
          printUnavailable: copyProps.disableDownloadPdf,
        }}
      >
        <CopyRowAction {...copyProps} />
      </ActionsCell>
    );
  });
}

export function createEditableActionsColumn<TData extends RowData>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
  getActionProps: GetActionProps<TData, EditableRowActionsProps>,
) {
  return actionsColumn(columnHelper, (context) => {
    const { detailsTitle, detailsIcon, detailsCompact, renderDetails, ...menuProps } =
      getActionProps(context);
    return (
      <ActionsCell
        details={{ title: detailsTitle, icon: detailsIcon, compact: detailsCompact, renderDetails }}
      >
        <EditableRowActions {...menuProps} />
      </ActionsCell>
    );
  });
}

export function createFullActionsColumn<TData extends RowData>(
  columnHelper: ColumnHelper<DataTableFeatures, TData>,
  getActionProps: GetActionProps<TData, FullRowActionsProps>,
) {
  return actionsColumn(columnHelper, (context) => {
    const { detailsTitle, detailsIcon, detailsCompact, renderDetails, ...menuProps } =
      getActionProps(context);
    return (
      <ActionsCell
        details={{ title: detailsTitle, icon: detailsIcon, compact: detailsCompact, renderDetails }}
      >
        <FullRowActions {...menuProps} />
      </ActionsCell>
    );
  });
}
