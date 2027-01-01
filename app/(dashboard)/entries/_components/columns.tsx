"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  createTimestampColumn,
  DetailsCellButton,
  tableMetaOf,
  type DataTableFeatures,
} from "@/components/data-table";
import { columnLabel } from "@/components/data-table/columns/column-metadata";
import { EntryTypeBadge } from "@/components/badges/weighment-type-badge";
import { EntryDetails } from "@/components/records/details/entry-details";
import { WeighmentDetails } from "@/components/records/details/weighment-details";
import { KgCell } from "@/components/records/columns/cells";
import {
  createPhotosColumn,
  createRecordActionsColumn,
  createRecordIdColumn,
  type RecordDetailsConfig,
} from "@/components/records/columns/record-columns";
import {
  CENTER_KEYS,
  createCenterIdColumn,
  createCenterNameColumn,
  createPersonColumn,
  createUserIdColumn,
  createVehicleNumberColumn,
} from "@/components/records/columns/reference-columns";
import type { RecordTableMeta } from "@/components/records/table/types";
import { slipUnavailableReason } from "@/components/records/void/slip-unavailable-reason";
import { appIcons } from "@/lib/icons";
import { recordLabel } from "@/lib/record-kind";
import { entryCreator, isManualEntry, type Entry } from "@/lib/schemas/entries";
import type { Weighment } from "@/lib/schemas/weighments";
import { isAutomaticEntryEdited, type OperationalMode } from "@/lib/rbac";

export interface EntriesTableMeta extends RecordTableMeta<Entry> {
  onDownloadWeighment: (weighment: Weighment) => void;
  isDownloadingWeighment: (id: number) => boolean;
}

const helper = createColumnHelper<DataTableFeatures, Entry>();

const DETAILS: RecordDetailsConfig<Entry> = {
  kind: "entry",
  icon: appIcons.entries,
  renderDetails: (entry, downloadAction) => (
    <EntryDetails downloadAction={downloadAction} entry={entry} />
  ),
};

const LEADING_COLUMNS = helper.columns([
  createRecordIdColumn(helper, DETAILS),
  createVehicleNumberColumn(
    helper,
    (entry) => !isManualEntry(entry) && isAutomaticEntryEdited(entry),
  ),
  helper.accessor((row) => row.type, {
    ...columnLabel("type"),
    cell: ({ row }) => <EntryTypeBadge type={row.original.type} />,
  }),
  helper.accessor((row) => row.weight, {
    ...columnLabel("weight"),
    cell: ({ row }) => <KgCell value={row.original.weight} emphasis />,
  }),
  helper.accessor((row) => row.weighment_id, {
    ...columnLabel("weighment_id"),
    cell: ({ row, table }) => {
      const weighment = row.original.weighment;
      if (weighment === null) {
        return <span className="text-2xs text-muted-foreground">Unlinked</span>;
      }
      const title = recordLabel("weighment", weighment.id);
      const meta = tableMetaOf<EntriesTableMeta>(table);
      return (
        <DetailsCellButton
          variant="pill"
          title={title}
          icon={appIcons.weighments}
          renderDetails={(downloadAction) => (
            <WeighmentDetails downloadAction={downloadAction} weighment={weighment} />
          )}
          onDownload={() => meta.onDownloadWeighment(weighment)}
          isDownloading={meta.isDownloadingWeighment(weighment.id)}
          downloadUnavailableReason={slipUnavailableReason(title, weighment.type)}
        >
          #{weighment.id}
        </DetailsCellButton>
      );
    },
  }),
  createCenterNameColumn(helper, CENTER_KEYS),
  createCenterIdColumn(helper, CENTER_KEYS),
]);

const CREATOR_COLUMNS = helper.columns([
  createPersonColumn(helper, "creator_name", entryCreator),
  createUserIdColumn(helper, "creator_id", entryCreator),
]);

const PHOTOS_COLUMN = createPhotosColumn(helper, (entry) => ({
  recordId: entry.id,
  vehicleNumber: entry.vehicle_number,
  inCenter: { id: entry.center_id, name: entry.center_name },
  outCenter: null,
  images: entry.images.map((url) => ({ url })),
}));

const TRAILING_COLUMNS = helper.columns([
  createTimestampColumn(helper, "created_at"),
  createTimestampColumn(helper, "updated_at"),
  createRecordActionsColumn(helper, {
    ...DETAILS,
    isLinked: (entry) => entry.weighment_id !== null,
  }),
]);

export function getEntryColumns(mode: OperationalMode) {
  return helper.columns([
    ...LEADING_COLUMNS,
    ...(mode === "manual" ? CREATOR_COLUMNS : []),
    PHOTOS_COLUMN,
    ...TRAILING_COLUMNS,
  ]);
}
