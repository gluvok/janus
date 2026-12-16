import type * as React from "react";
import type { AppIcon } from "@/lib/icons";

export interface GuidebookSection {
  id: string;
  title: string;
  icon: AppIcon;
  content: React.ReactNode;
}
