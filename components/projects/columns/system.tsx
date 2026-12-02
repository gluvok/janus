/**
 * @file components/projects/columns/system.tsx
 * @description Column definitions and rendering helpers for the System entity table.
 */

import { type ColumnDef, type RowData } from "@tanstack/react-table";
import { type ProjectTableFeatures } from "@/components/data-table/features";
import {
  ShieldCheck,
  Hash,
  Calendar,
  CalendarClock,
  Fingerprint,
  Tag,
  type LucideIcon,
} from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import { createCustomColumn } from "./helpers";

interface PrimaryKeyConfig {
  label: string;
  icon: LucideIcon;
  renderCell: (val: string) => React.ReactNode;
}

const renderTextCell = (val: string) => (
  <div className="font-mono text-muted-foreground text-xs">{val}</div>
);

const PRIMARY_KEY_CONFIGS: Record<string, PrimaryKeyConfig> = {
  govt_id: {
    label: "Govt ID",
    icon: ShieldCheck,
    renderCell: (val) => renderTextCell(val),
  },
  aadhar_number: {
    label: "Aadhar Number",
    icon: Fingerprint,
    renderCell: (val) => renderTextCell(val),
  },
  name: {
    label: "Name",
    icon: Tag,
    renderCell: (val) => <div className="font-semibold text-foreground text-xs">{val}</div>,
  },
  id: {
    label: "ID",
    icon: Hash,
    renderCell: (val) => renderTextCell(val),
  },
};

export function getSystemColumns<T extends RowData>(
  primaryIdKey: string,
): ColumnDef<ProjectTableFeatures, T>[] {
  const config = PRIMARY_KEY_CONFIGS[primaryIdKey] || PRIMARY_KEY_CONFIGS.id;

  return [
    createCustomColumn<T>(primaryIdKey, config.label, config.icon, config.renderCell),
    {
      ...createCustomColumn<T>("created_at", "Created At", Calendar, (val) => (
        <span className="text-muted-foreground text-xs font-medium font-mono">
          {formatDateTime(val)}
        </span>
      )),
      enableGlobalFilter: false,
    },
    {
      ...createCustomColumn<T>("updated_at", "Updated At", CalendarClock, (val) => (
        <span className="text-muted-foreground text-xs font-medium font-mono">
          {formatDateTime(val)}
        </span>
      )),
      enableGlobalFilter: false,
    },
  ];
}
