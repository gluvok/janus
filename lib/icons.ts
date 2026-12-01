import {
  Briefcase01Icon,
  Building01Icon,
  ContainerTruck01Icon,
  CustomerSupportIcon,
  Factory01Icon,
  ImagesIcon,
  Layers01Icon,
  Settings01Icon,
  TransactionHistoryIcon,
  UserIcon,
  WeightScale01Icon,
  WeightScaleIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";

export const appIcons = {
  centers: Building01Icon,
  factory: Factory01Icon,
  receiptImages: ImagesIcon,
  weighments: ContainerTruck01Icon,
  entries: WeightScale01Icon,
  changelog: TransactionHistoryIcon,
  gross: WeightScaleIcon,
  users: UserIcon,
  settings: Settings01Icon,
  support: CustomerSupportIcon,
  services: Briefcase01Icon,
  allFilter: Layers01Icon,
  search: Search01Icon,
} as const;

export type AppIconKey = keyof typeof appIcons;
