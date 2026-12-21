import { appIcons, type AppIcon } from "@/lib/icons";
import {
  AtIcon,
  Building02Icon,
  Building03Icon,
  Calendar01Icon,
  Clock01Icon,
  ClockArrowDownIcon,
  ClockArrowUpIcon,
  HashtagIcon,
  Image01Icon,
  Layers01Icon,
  NoteIcon,
  PackageOpenIcon,
  ScaleIcon,
  SecurityCheckIcon,
  TextFontIcon,
  TruckIcon,
  UserArrowLeftRightIcon,
  UserCheck01Icon,
  UserEdit01Icon,
  WeightScale01Icon,
} from "@hugeicons/core-free-icons";

/**
 * Each column's title and icon, keyed by column id. The header, the Columns menu and the sort
 * chips all read them from the column's meta, so they never disagree.
 */
export const COLUMN_META = {
  id: { title: "ID", icon: HashtagIcon },
  name: { title: "Name", icon: TextFontIcon },
  created_at: { title: "Created At", icon: Calendar01Icon },
  updated_at: { title: "Updated At", icon: Clock01Icon },
  vehicle_number: { title: "Vehicle No.", icon: TruckIcon },
  weight: { title: "Weight", icon: ScaleIcon },
  photos: { title: "Photos", icon: Image01Icon },
  center_id: { title: "Center ID", icon: Building02Icon },
  center_name: { title: "Center", icon: Building02Icon },
  creator_id: { title: "Creator ID", icon: UserEdit01Icon },
  creator_name: { title: "Created By", icon: UserEdit01Icon },
  in_entry_id: { title: "In Entry ID", icon: WeightScale01Icon },
  out_entry_id: { title: "Out Entry ID", icon: WeightScale01Icon },
  username: { title: "Username", icon: AtIcon },
  role: { title: "Role", icon: SecurityCheckIcon },
  type: { title: "Type", icon: Layers01Icon },
  net: { title: "Net", icon: ScaleIcon },
  gross: { title: "Gross", icon: appIcons.gross },
  tare: { title: "Tare", icon: PackageOpenIcon },
  in_center_id: { title: "In Center ID", icon: Building02Icon },
  in_center_name: { title: "In Center", icon: Building02Icon },
  out_center_id: { title: "Out Center ID", icon: Building03Icon },
  out_center_name: { title: "Out Center", icon: Building03Icon },
  in_creator_id: { title: "In Creator ID", icon: UserCheck01Icon },
  in_creator_name: { title: "In Creator", icon: UserCheck01Icon },
  in_creator_username: { title: "In Username", icon: AtIcon },
  in_creator_role: { title: "In Creator Role", icon: SecurityCheckIcon },
  out_creator_id: { title: "Out Creator ID", icon: UserArrowLeftRightIcon },
  out_creator_name: { title: "Out Creator", icon: UserArrowLeftRightIcon },
  out_creator_username: { title: "Out Username", icon: AtIcon },
  out_creator_role: { title: "Out Creator Role", icon: SecurityCheckIcon },
  old_vehicle_number: { title: "Old Vehicle No.", icon: TruckIcon },
  new_vehicle_number: { title: "New Vehicle No.", icon: TruckIcon },
  action: { title: "Action", icon: appIcons.changes },
  entry_id: { title: "Entry", icon: appIcons.entries },
  weighment_id: { title: "Weighment", icon: appIcons.weighments },
  new_weighment_id: { title: "New Weighment", icon: appIcons.weighments },
  entry_type: { title: "Entry Type", icon: Layers01Icon },
  reason: { title: "Reason", icon: NoteIcon },
  actor_name: { title: "Changed By", icon: UserEdit01Icon },
  actor_id: { title: "Changed By ID", icon: UserEdit01Icon },
  actor_role: { title: "Changed By Role", icon: SecurityCheckIcon },
  in_time: { title: "In Time", icon: ClockArrowDownIcon },
  out_time: { title: "Out Time", icon: ClockArrowUpIcon },
} satisfies Record<string, { title: string; icon: AppIcon }>;

export type ColumnMetaKey = keyof typeof COLUMN_META;

/** A column's id with its title and icon, to spread into a column definition. */
export function columnLabel<K extends ColumnMetaKey>(id: K) {
  return { id, meta: COLUMN_META[id] };
}
