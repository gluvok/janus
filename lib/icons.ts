import type { ComponentProps } from "react";
import type { HugeiconsIcon } from "@hugeicons/react";
import {
  BookOpen01Icon,
  Building01Icon,
  ContainerTruck01Icon,
  CustomerSupportIcon,
  Home03Icon,
  Settings01Icon,
  TransactionHistoryIcon,
  UserIcon,
  WeightScale01Icon,
  WeightScaleIcon,
  Search01Icon,
} from "@hugeicons/core-free-icons";

/** An icon from the icon set, as HugeiconsIcon takes it. */
export type AppIcon = ComponentProps<typeof HugeiconsIcon>["icon"];

export const appIcons = {
  home: Home03Icon,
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
