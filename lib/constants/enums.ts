/**
 * @file lib/constants/enums.ts
 * @description Core system enums for domain models, database types, layout, and permissions.
 */

export enum Role {
  ADMIN = "admin",
  MANAGER = "manager",
  OPERATOR = "operator",
  HARDWARE = "hardware",
}

export enum EntryStatus {
  PENDING = "pending",
  APPROVED = "approved",
  REJECTED = "rejected",
}

export enum TicketStatus {
  PENDING = "pending",
  APPROVED = "approved",
  REJECTED = "rejected",
}

export enum EntrySource {
  DEVICE = "device",
  MANUAL = "manual",
}

export enum ProjectSlug {
  CENTERS = "centers",
  ENTRIES = "entries",
  WEIGHMENTS = "weighments",
  USERS = "users",
  SETTINGS = "settings",
  TICKETS = "tickets",
}

export enum PermissionKey {
  READ = "read",
  WRITE = "write",
  EDIT_FIELD = "edit_field",
  DELETE = "delete",
  CREATE = "create",
  SHOW = "show",
  FILTER = "filter",
}

export enum FieldType {
  TEXT = "text",
  NUMBER = "number",
  PASSWORD = "password",
  IMAGES = "images",
  ROLE = "role",
  CHECKBOX = "checkbox",
  SWITCH = "switch",
  ENTRY_STATUS = "entry_status",
  TEXTAREA = "textarea",
}

export enum FieldSpan {
  FULL = "full",
  HALF = "half",
  THIRD = "third",
}

export enum DialogMode {
  CREATE = "create",
  EDIT = "edit",
  VIEW = "view",
}

export enum DatePreset {
  TODAY = "today",
  YESTERDAY = "yesterday",
  LAST_2_DAYS = "2days",
  LAST_7_DAYS = "7days",
  THIS_MONTH = "thisMonth",
}
