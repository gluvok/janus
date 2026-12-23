"use client";

import { createTimestampColumn, createSelectColumn } from "@/components/data-table";
import { columnLabel } from "@/components/data-table/columns/column-metadata";
import { WeighmentTypeBadge } from "@/components/badges/weighment-type-badge";
import { WeighmentDetails } from "@/components/records/details/weighment-details";
import {
  createPhotosColumn,
  createRecordActionsColumn,
  createRecordIdColumn,
  type RecordDetailsConfig,
} from "@/components/records/columns/record-columns";
import {
  createCenterIdColumn,
  createCenterNameColumn,
  createPersonColumn,
  createRoleColumn,
  createUserIdColumn,
  createUsernameColumn,
  createVehicleNumberColumn,
} from "@/components/records/columns/reference-columns";
import type { RecordTableMeta } from "@/components/records/table/types";
import { weighmentPhotos } from "@/components/photos/types";
import { appIcons } from "@/lib/icons";
import { isManualWeighment, type Weighment } from "@/lib/schemas/weighments";
import { weighmentCreator, type Direction } from "@/lib/schemas/weighments/sides";
import { isAutomaticWeighmentEdited, type OperationalMode } from "@/lib/rbac";
import {
  createEntryIdColumn,
  createTimeColumn,
  createWeightColumn,
  helper,
} from "./weighment-columns";

export type WeighmentsTableMeta = RecordTableMeta<Weighment>;

const DETAILS: RecordDetailsConfig<Weighment> = {
  kind: "weighment",
  icon: appIcons.weighments,
  renderDetails: (weighment, downloadAction) => (
    <WeighmentDetails downloadAction={downloadAction} weighment={weighment} />
  ),
};

const IN_CENTER = { name: "in_center_name", id: "in_center_id" } as const;
const OUT_CENTER = { name: "out_center_name", id: "out_center_id" } as const;

/** The columns for the user who created the weighment's in or out entry. */
function creatorColumns(direction: Direction) {
  const creatorOf = (weighment: Weighment) => weighmentCreator(weighment, direction);
  return {
    visible: [createPersonColumn(helper, `${direction}_creator_name`, creatorOf)],
    hidden: [
      createUserIdColumn(helper, `${direction}_creator_id`, creatorOf),
      createUsernameColumn(helper, `${direction}_creator_username`, creatorOf),
      createRoleColumn(helper, `${direction}_creator_role`, creatorOf),
    ],
  };
}

const IN_CREATOR = creatorColumns("in");
const OUT_CREATOR = creatorColumns("out");

const LEADING_COLUMNS = helper.columns([
  createSelectColumn(helper),
  createRecordIdColumn(helper, DETAILS),
  createVehicleNumberColumn(
    helper,
    (weighment) => !isManualWeighment(weighment) && isAutomaticWeighmentEdited(weighment),
  ),
  helper.accessor((row) => row.type, {
    ...columnLabel("type"),
    cell: ({ row }) => <WeighmentTypeBadge type={row.original.type} />,
  }),
  createWeightColumn("net", true),
  createWeightColumn("gross"),
  createWeightColumn("tare"),
  createCenterNameColumn(helper, IN_CENTER),
  createCenterNameColumn(helper, OUT_CENTER),
  createTimeColumn("in"),
  createTimeColumn("out"),
]);

const PHOTOS_COLUMN = createPhotosColumn(helper, (weighment) => ({
  recordId: weighment.id,
  vehicleNumber: weighment.vehicle_number,
  inCenter: { id: weighment.in_center_id, name: weighment.in_center_name },
  outCenter: { id: weighment.out_center_id, name: weighment.out_center_name },
  images: weighmentPhotos(weighment),
}));

const MANUAL_VISIBLE_COLUMNS = helper.columns([...IN_CREATOR.visible, ...OUT_CREATOR.visible]);

const HIDDEN_COLUMNS = helper.columns([
  createEntryIdColumn("in"),
  createEntryIdColumn("out"),
  createCenterIdColumn(helper, IN_CENTER),
  createCenterIdColumn(helper, OUT_CENTER),
]);

const MANUAL_HIDDEN_COLUMNS = helper.columns([...IN_CREATOR.hidden, ...OUT_CREATOR.hidden]);

const TRAILING_COLUMNS = helper.columns([
  createTimestampColumn(helper, "created_at"),
  createTimestampColumn(helper, "updated_at"),
  createRecordActionsColumn(helper, DETAILS),
]);

export function getWeighmentColumns(mode: OperationalMode) {
  return helper.columns([
    ...LEADING_COLUMNS,
    PHOTOS_COLUMN,
    ...(mode === "manual" ? MANUAL_VISIBLE_COLUMNS : []),
    ...HIDDEN_COLUMNS,
    ...(mode === "manual" ? MANUAL_HIDDEN_COLUMNS : []),
    ...TRAILING_COLUMNS,
  ]);
}
