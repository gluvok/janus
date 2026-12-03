import {
  BookOpen01Icon,
  Building01Icon,
  ContainerTruck01Icon,
  CustomerSupportIcon,
  Settings01Icon,
  TransactionHistoryIcon,
  UserIcon,
  WeightScale01Icon,
  WeightScaleIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";

export const appIcons = {
  centers: Building01Icon,
  weighments: ContainerTruck01Icon,
  entries: WeightScale01Icon,
  changelog: TransactionHistoryIcon,
  gross: WeightScaleIcon,
  users: UserIcon,
  settings: Settings01Icon,
  support: CustomerSupportIcon,
  guidebook: BookOpen01Icon,
  search: Search01Icon,
} as const;
