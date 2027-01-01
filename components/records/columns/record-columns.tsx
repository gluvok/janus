import type { ReactNode } from "react";
import type { ColumnHelper, RowData } from "@tanstack/react-table";
import {
  CircleMinusIcon,
  Download01Icon,
  Edit01Icon,
  TransactionHistoryIcon,
} from "@hugeicons/core-free-icons";
import {
  createRowActionsColumn,
  createIdColumn,
  tableMetaOf,
  type DataTableFeatures,
  type RowDetailsButtonProps,
} from "@/components/data-table";
import type { PhotosPayload } from "@/components/photos/types";
import { columnLabel } from "@/components/data-table/columns/column-metadata";
import { slipUnavailableReason } from "@/components/records/void/slip-unavailable-reason";
import type { AppIcon } from "@/lib/icons";
import { recordLabel, type RecordKind } from "@/lib/record-kind";
import { isRetiredRecordType } from "@/lib/schemas/weighments";
import type { RecordBase, RecordTableMeta } from "../table/types";
import { PhotoCountCell } from "./cells";

type Helper<TRecord extends RowData> = ColumnHelper<DataTableFeatures, TRecord>;

export interface RecordDetailsConfig<TRecord> {
  /** Names the record in titles, e.g. "Entry #12". */
  kind: RecordKind;
  icon: AppIcon;
  renderDetails: (record: TRecord, downloadAction?: ReactNode) => ReactNode;
}

/** The record's details dialog, shared by its ID cell and its eye button. */
function recordDetailsProps<TRecord extends RecordBase>(
  record: TRecord,
  meta: RecordTableMeta<TRecord>,
  { kind, icon, renderDetails }: RecordDetailsConfig<TRecord>,
): RowDetailsButtonProps {
  const title = recordLabel(kind, record.id);
  return {
    title,
    icon,
    renderDetails: (downloadAction?: ReactNode) => renderDetails(record, downloadAction),
    onDownload: () => meta.onDownloadPdf(record),
    isDownloading: meta.isDownloadingPdf(record.id),
    downloadUnavailableReason: slipUnavailableReason(title, record.type),
  };
}

/** The record's ID, opening its details like the eye button does. */
export function createRecordIdColumn<TRecord extends RecordBase>(
  helper: Helper<TRecord>,
  config: RecordDetailsConfig<TRecord>,
) {
  return createIdColumn(helper, ({ row, table }) =>
    recordDetailsProps(row.original, tableMetaOf(table), config),
  );
}

export function createPhotosColumn<TRecord extends RowData>(
  helper: Helper<TRecord>,
  toPayload: (record: TRecord) => PhotosPayload,
) {
  return helper.display({
    ...columnLabel("photos"),
    cell: ({ row, table }) => {
      const payload = toPayload(row.original);
      return (
        <PhotoCountCell
          count={payload.images.length}
          onOpen={() => tableMetaOf<RecordTableMeta<TRecord>>(table).onViewPhotos(payload)}
        />
      );
    },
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
  return createRowActionsColumn<TRecord>(helper, ({ row, table }) => {
    const meta = tableMetaOf<RecordTableMeta<TRecord>>(table);
    const record = row.original;
    const { correctPlate } = meta;
    const details = recordDetailsProps(record, meta, config);
    const { downloadUnavailableReason } = details;
    const canVoid = meta.canVoid && !isRetiredRecordType(record.type) && !config.isLinked?.(record);

    return {
      details,
      copyText: record.vehicle_number,
      copyLabel: "Vehicle No.",
      contentClassName: "w-48",
      unavailableDialog: downloadUnavailableReason
        ? {
            icon: Download01Icon,
            title: "Download Unavailable",
            description: downloadUnavailableReason,
          }
        : undefined,
      actions: [
        {
          key: "download",
          icon: Download01Icon,
          label: "Download PDF",
          onClick: downloadUnavailableReason ? undefined : details.onDownload,
          tone: downloadUnavailableReason ? "unavailable" : "primary",
          busy: details.isDownloading,
        },
        record.changes.length > 0 && {
          key: "changes",
          icon: TransactionHistoryIcon,
          label: "View Changes",
          onClick: () => meta.onViewChanges(record),
        },
        correctPlate && {
          key: "edit",
          icon: Edit01Icon,
          label: "Correct Plate",
          onClick: () => correctPlate.open(record),
          tone: correctPlate.isAllowed(record) ? "default" : "unavailable",
        },
        {
          key: "void",
          icon: CircleMinusIcon,
          label: "Mark as Void",
          onClick: () => meta.onVoid(record),
          tone: canVoid ? "destructive" : "unavailable",
        },
      ],
    };
  });
}
