"use client";

import { type ColumnDef } from "@tanstack/react-table";
import {
  DEFAULT_COLUMN_METADATA,
  DataTableColumnHeader,
  createTimestampColumn,
  createSelectColumn,
  type DataTableFeatures,
} from "@/components/data-table";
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
  createUserIdColumn,
  createVehicleNumberColumn,
} from "@/components/records/columns/reference-columns";
import type { RecordTableMeta } from "@/components/records/table/types";
import {
  Building02Icon,
  Building03Icon,
  ClockArrowDownIcon,
  ClockArrowUpIcon,
  Layers01Icon,
  PackageOpenIcon,
  ScaleIcon,
  UserArrowLeftRightIcon,
  UserCheck01Icon,
} from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { isManualWeighment, type Weighment } from "@/lib/schemas/weighments";
import type { EntityMode } from "@/stores/use-mode-store";
import {
  createCreatorRoleColumn,
  createCreatorUsernameColumn,
  createEntryIdColumn,
  createTimeColumn,
  createWeightColumn,
  helper,
} from "./weighment-columns";

export type WeighmentsTableMeta = RecordTableMeta<Weighment>;

const DETAILS: RecordDetailsConfig<Weighment> = {
  label: "Weighment",
  icon: appIcons.weighments,
  renderDetails: (weighment, printAction) => (
    <WeighmentDetails
      printAction={printAction}
      weighment={weighment}
      mode={isManualWeighment(weighment) ? "manual" : "automatic"}
    />
  ),
};

const IN_CENTER = { name: "in_center_name", id: "in_center_id" } as const;
const OUT_CENTER = { name: "out_center_name", id: "out_center_id" } as const;

function creatorOf(direction: "in" | "out") {
  return (weighment: Weighment) => {
    if (!isManualWeighment(weighment)) return null;
    return {
      id: weighment[`${direction}_creator_id`],
      name: weighment[`${direction}_creator_name`],
      username: weighment[`${direction}_creator_username`],
      role: weighment[`${direction}_creator_role`],
    };
  };
}

const LEADING_COLUMNS: ColumnDef<DataTableFeatures, Weighment, any>[] = [
  createSelectColumn(helper),
  createRecordIdColumn(helper, DETAILS),
  createVehicleNumberColumn(helper),
  helper.accessor((row) => row.type, {
    id: "type",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Type" icon={Layers01Icon} />
    ),
    cell: ({ row }) => <WeighmentTypeBadge type={row.original.type} />,
    meta: { title: "Type", icon: Layers01Icon },
  }),
  createWeightColumn("net", "Net", ScaleIcon, true),
  createWeightColumn("gross", "Gross", appIcons.gross),
  createWeightColumn("tare", "Tare", PackageOpenIcon),
  createCenterNameColumn(helper, IN_CENTER, "In Center", Building02Icon),
  createCenterNameColumn(helper, OUT_CENTER, "Out Center", Building03Icon),
  createTimeColumn("in_time", "in_entry_id", "In Time", ClockArrowDownIcon),
  createTimeColumn("out_time", "out_entry_id", "Out Time", ClockArrowUpIcon),
];

const PHOTOS_COLUMN = createPhotosColumn(helper, (weighment) => ({
  recordId: weighment.id,
  vehicleNumber: weighment.vehicle_number,
  inCenter: { id: weighment.in_center_id, name: weighment.in_center_name },
  outCenter: { id: weighment.out_center_id, name: weighment.out_center_name },
  images: [
    ...weighment.in_images.map((url) => ({ url, direction: "in" as const })),
    ...weighment.out_images.map((url) => ({ url, direction: "out" as const })),
  ],
}));

const MANUAL_VISIBLE_COLUMNS: ColumnDef<DataTableFeatures, Weighment, any>[] = [
  createPersonColumn(
    helper,
    {
      id: "in_creator_name",
      title: DEFAULT_COLUMN_METADATA.in_creator_name.label,
      icon: UserCheck01Icon,
    },
    creatorOf("in"),
  ),
  createPersonColumn(
    helper,
    {
      id: "out_creator_name",
      title: DEFAULT_COLUMN_METADATA.out_creator_name.label,
      icon: UserArrowLeftRightIcon,
    },
    creatorOf("out"),
  ),
];

const HIDDEN_COLUMNS: ColumnDef<DataTableFeatures, Weighment, any>[] = [
  createEntryIdColumn("in", "In Entry ID"),
  createEntryIdColumn("out", "Out Entry ID"),
  createCenterIdColumn(helper, IN_CENTER, "In Center ID", Building02Icon),
  createCenterIdColumn(helper, OUT_CENTER, "Out Center ID", Building03Icon),
];

const MANUAL_HIDDEN_COLUMNS: ColumnDef<DataTableFeatures, Weighment, any>[] = [
  createUserIdColumn(
    helper,
    {
      id: "in_creator_id",
      title: DEFAULT_COLUMN_METADATA.in_creator_id.label,
      icon: UserCheck01Icon,
    },
    creatorOf("in"),
  ),
  createCreatorUsernameColumn(
    "in_creator_username",
    DEFAULT_COLUMN_METADATA.in_creator_username.label,
  ),
  createCreatorRoleColumn("in_creator_role", DEFAULT_COLUMN_METADATA.in_creator_role.label),
  createUserIdColumn(
    helper,
    {
      id: "out_creator_id",
      title: DEFAULT_COLUMN_METADATA.out_creator_id.label,
      icon: UserArrowLeftRightIcon,
    },
    creatorOf("out"),
  ),
  createCreatorUsernameColumn(
    "out_creator_username",
    DEFAULT_COLUMN_METADATA.out_creator_username.label,
  ),
  createCreatorRoleColumn("out_creator_role", DEFAULT_COLUMN_METADATA.out_creator_role.label),
];

const TRAILING_COLUMNS: ColumnDef<DataTableFeatures, Weighment, any>[] = [
  createTimestampColumn(helper, "created_at"),
  createTimestampColumn(helper, "updated_at"),
  createRecordActionsColumn(helper, DETAILS),
];

export function getWeighmentColumns(
  mode: EntityMode,
): ColumnDef<DataTableFeatures, Weighment, any>[] {
  return [
    ...LEADING_COLUMNS,
    PHOTOS_COLUMN,
    ...(mode === "manual" ? MANUAL_VISIBLE_COLUMNS : []),
    ...HIDDEN_COLUMNS,
    ...(mode === "manual" ? MANUAL_HIDDEN_COLUMNS : []),
    ...TRAILING_COLUMNS,
  ];
}
