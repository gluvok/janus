import type { ReactNode } from "react";
import type { ColumnHelper, RowData, Table } from "@tanstack/react-table";
import {
  DataTableColumnHeader,
  createCopyActionsColumn,
  createIdColumn,
  type DataTableFeatures,
  type RowDetailsButtonProps,
} from "@/components/data-table";
import type { PhotosPayload } from "@/components/photos/types";
import { Image01Icon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { isRetiredRecordType } from "@/lib/schemas/weighments";
import type { RecordBase, RecordTableMeta } from "../table/types";
import { PhotoCountCell } from "./cells";

type Helper<TRecord extends RowData> = ColumnHelper<DataTableFeatures, TRecord>;

export interface RecordDetailsConfig<TRecord> {
  /** Names the record in titles, e.g. "Entry #12". */
  label: "Entry" | "Weighment";
  icon: AppIcon;
  renderDetails: (record: TRecord, downloadAction?: ReactNode) => ReactNode;
}

function metaOf<TRecord extends RowData>(table: Table<DataTableFeatures, TRecord>) {
  return table.options.meta as RecordTableMeta<TRecord>;
}

/** The record's details dialog, shared by its ID cell and its eye button. */
function recordDetailsProps<TRecord extends RecordBase>(
  record: TRecord,
  meta: RecordTableMeta<TRecord>,
  { label, icon, renderDetails }: RecordDetailsConfig<TRecord>,
): RowDetailsButtonProps {
  return {
    title: `${label} #${record.id}`,
    icon,
    renderDetails: (downloadAction?: ReactNode) => renderDetails(record, downloadAction),
    onDownload: () => meta.onDownloadPdf(record),
    isDownloading: meta.isDownloadingPdf(record.id),
    downloadUnavailable: isRetiredRecordType(record.type),
  };
}

/** The record's ID, opening its details like the eye button does. */
export function createRecordIdColumn<TRecord extends RecordBase>(
  helper: Helper<TRecord>,
  config: RecordDetailsConfig<TRecord>,
) {
  return createIdColumn(helper, ({ row, table }) =>
    recordDetailsProps(row.original, metaOf(table), config),
  );
}

export function createPhotosColumn<TRecord extends RowData>(
  helper: Helper<TRecord>,
  toPayload: (record: TRecord) => PhotosPayload,
) {
  return helper.display({
    id: "photos",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Photos" icon={Image01Icon} />
    ),
    cell: ({ row, table }) => {
      const payload = toPayload(row.original);
      return (
        <PhotoCountCell
          count={payload.images.length}
          onOpen={() => metaOf(table).onViewPhotos(payload)}
        />
      );
    },
    meta: { title: "Photos", icon: Image01Icon },
    enableSorting: false,
  });
}

/** Details, copy, download, changes, plate correction and void for an entry or weighment. */
export function createRecordActionsColumn<TRecord extends RecordBase>(
  helper: Helper<TRecord>,
  config: RecordDetailsConfig<TRecord> & {
    /** A record voided only through another one, e.g. an entry paired into a weighment. */
    isLinked?: (record: TRecord) => boolean;
  },
) {
  return createCopyActionsColumn<TRecord>(helper, ({ row, table }) => {
    const meta = metaOf(table);
    const record = row.original;
    const { onCorrectPlate } = meta;
    const isRetired = isRetiredRecordType(record.type);
    const details = recordDetailsProps(record, meta, config);

    return {
      detailsTitle: details.title,
      detailsIcon: details.icon,
      renderDetails: details.renderDetails,
      copyText: record.vehicle_number,
      copyLabel: "Copy Vehicle No.",
      onDownloadPdf: details.onDownload,
      isDownloadingPdf: details.isDownloading,
      disableDownloadPdf: details.downloadUnavailable,
      onEdit: onCorrectPlate && (() => onCorrectPlate(record)),
      editLabel: "Correct Plate",
      disableEdit: meta.canCorrectPlate ? !meta.canCorrectPlate(record) : false,
      onVoid: () => meta.onVoid(record),
      voidLabel: "Mark as Void",
      voidDisabled: !meta.canVoid || isRetired || (config.isLinked?.(record) ?? false),
      onViewChanges: record.changes.length > 0 ? () => meta.onViewChanges(record) : undefined,
    };
  });
}
