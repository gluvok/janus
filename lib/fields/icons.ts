/**
 * @file lib/fields/icons.ts
 * @description Lucide icon maps, badge color variants, and display resolvers for table entity attributes.
 */

import { ProjectSlug, Role, EntrySource, EntryStatus, FieldType } from "@/lib/constants/enums";
import {
  Crown,
  ShieldCheck,
  Briefcase,
  HardHat,
  User,
  Shield,
  CheckCircle2,
  XCircle,
  Clock,
  Sliders,
  Cpu,
  Pencil,
  Activity,
  type LucideIcon,
} from "lucide-react";

export function getRoleIcon(role?: string): LucideIcon {
  switch (role) {
    case Role.ADMIN:
      return Crown;
    case Role.MANAGER:
      return Briefcase;
    case Role.OPERATOR:
      return HardHat;
    default:
      return Shield;
  }
}

export function getRoleColorClass(role?: string): string {
  switch (role?.toLowerCase().trim()) {
    case Role.ADMIN:
      return "text-purple-700 dark:text-purple-300";
    case Role.MANAGER:
      return "text-blue-700 dark:text-blue-300";
    case Role.OPERATOR:
      return "text-amber-700 dark:text-amber-300";
    default:
      return "";
  }
}

export function getSourceIcon(sourceVal?: string): LucideIcon {
  if (!sourceVal || sourceVal === "all") return Sliders;
  const normalized = sourceVal.toLowerCase().trim();
  switch (normalized) {
    case EntrySource.DEVICE:
    case "device":
      return Cpu;
    case EntrySource.MANUAL:
    case "manual":
      return User;
    default:
      return Sliders;
  }
}

export function getSourceColorClass(sourceVal?: string): string {
  switch (sourceVal?.toLowerCase().trim()) {
    case EntrySource.DEVICE:
      return "text-sky-700 dark:text-sky-300";
    case EntrySource.MANUAL:
      return "text-indigo-700 dark:text-indigo-300";
    default:
      return "";
  }
}

export function getStatusIcon(statusVal?: string): LucideIcon {
  if (!statusVal || statusVal === "all") return Activity;
  const normalized = statusVal.toLowerCase().trim();
  switch (normalized) {
    case EntryStatus.PENDING:
    case "pending":
      return Clock;
    case EntryStatus.APPROVED:
    case "approved":
      return CheckCircle2;
    case EntryStatus.REJECTED:
    case "rejected":
      return XCircle;
    default:
      return Activity;
  }
}

export function getStatusColorClass(statusVal?: string): string {
  switch (statusVal?.toLowerCase().trim()) {
    case EntryStatus.PENDING:
      return "text-amber-700 dark:text-amber-300";
    case EntryStatus.APPROVED:
      return "text-emerald-700 dark:text-emerald-300";
    case EntryStatus.REJECTED:
      return "text-red-700 dark:text-red-300";
    default:
      return "";
  }
}

export function getAutoApproveIcon(val?: string): LucideIcon {
  if (!val || val === "all") return ShieldCheck;
  const normalized = val.toLowerCase().trim();
  if (
    normalized === "true" ||
    normalized === "system approved" ||
    normalized === "auto approved" ||
    normalized === "enabled"
  ) {
    return CheckCircle2;
  }
  if (
    normalized === "false" ||
    normalized === "user review" ||
    normalized === "manual" ||
    normalized === "disabled"
  ) {
    return XCircle;
  }
  return ShieldCheck;
}

export function getAutoApproveColorClass(val?: string): string {
  const normalized = val?.toLowerCase().trim();
  if (
    normalized === "true" ||
    normalized === "system approved" ||
    normalized === "auto approved" ||
    normalized === "enabled"
  ) {
    return "text-emerald-700 dark:text-emerald-300";
  }
  if (
    normalized === "false" ||
    normalized === "user review" ||
    normalized === "manual" ||
    normalized === "disabled"
  ) {
    return "text-red-700 dark:text-red-300";
  }
  return "";
}

export function getVerificationColorClass(val?: string): string {
  const normalized = val?.toLowerCase().trim();
  if (
    normalized === "true" ||
    normalized === "system approved" ||
    normalized === "auto approved" ||
    normalized === "enabled"
  ) {
    return "text-emerald-700 dark:text-emerald-300";
  }
  if (
    normalized === "false" ||
    normalized === "user review" ||
    normalized === "manual" ||
    normalized === "disabled"
  ) {
    return "text-amber-700 dark:text-amber-300";
  }
  return "";
}

export function getEditedIcon(val?: string): LucideIcon {
  if (!val || val === "all") return Pencil;
  const normalized = val.toLowerCase().trim();
  if (normalized === "true" || normalized === "edited") {
    return CheckCircle2;
  }
  if (normalized === "false" || normalized === "original") {
    return XCircle;
  }
  return Pencil;
}

export function getItemIcon(type: string | ProjectSlug, label: string): LucideIcon | null {
  switch (type) {
    case "role":
    case "roles":
      return getRoleIcon(label);
    case "source":
    case "sources":
      return getSourceIcon(label);
    case "status":
    case "statuses":
    case "entry_status":
    case FieldType.ENTRY_STATUS:
      return getStatusIcon(label);
    case "auto_approved":
    case "auto_approve":
    case "verification":
      return getAutoApproveIcon(label);
    case "edited":
      return getEditedIcon(label);
    default:
      return null;
  }
}

export function getItemColorClass(type: string | ProjectSlug, value?: string): string {
  switch (type) {
    case "role":
    case "roles":
      return getRoleColorClass(value);
    case "source":
    case "sources":
      return getSourceColorClass(value);
    case "status":
    case "statuses":
    case "entry_status":
    case FieldType.ENTRY_STATUS:
      return getStatusColorClass(value);
    case "auto_approve":
      return getAutoApproveColorClass(value);
    case "auto_approved":
    case "verification":
      return getVerificationColorClass(value);
    default:
      return "";
  }
}
