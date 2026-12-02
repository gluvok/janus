/**
 * @file lib/fields/config.ts
 * @description Field configuration definitions for dialog form fields across project entities.
 */

import { ProjectSlug, FieldType, FieldSpan, Role } from "@/lib/constants/enums";
import { getSelectPlaceholder } from "./helpers";
import { type FieldConfig } from "./types";
import {
  Tag,
  Building,
  Weight,
  Truck,
  AtSign,
  KeyRound,
  ShieldCheck,
  Image,
  CircleAlert,
} from "lucide-react";

export const PROJECT_FIELDS: Record<string, FieldConfig[]> = {
  [ProjectSlug.CENTERS]: [
    {
      key: "name",
      label: "Name",
      placeholder: "e.g. Center F",
      type: FieldType.TEXT,
      required: true,
      icon: Tag,
      span: FieldSpan.FULL,
    },
    {
      key: "auto_approve",
      label: "Auto Approve",
      placeholder: "",
      type: FieldType.SWITCH,
      icon: ShieldCheck,
      span: FieldSpan.FULL,
    },
  ],
  [ProjectSlug.ENTRIES]: [
    {
      key: "vehicle_number",
      label: "Vehicle Number",
      placeholder: "e.g. MH12AB1234",
      type: FieldType.TEXT,
      required: true,
      className: "uppercase",
      transformOnChange: (v: string) => v.replace(/-/g, "").toUpperCase(),
      icon: Truck,
      span: FieldSpan.HALF,
    },
    {
      key: "weight",
      label: "Weight",
      placeholder: "e.g. 15000",
      type: FieldType.TEXT,
      inputMode: "decimal",
      required: true,
      icon: Weight,
      span: FieldSpan.HALF,
    },
    {
      key: "center_id",
      label: "Center",
      placeholder: getSelectPlaceholder("Center"),
      type: FieldType.TEXT,
      required: true,
      icon: Building,
      span: FieldSpan.HALF,
    },
    {
      key: "images",
      label: "Images",
      placeholder: "Upload entry images...",
      type: FieldType.IMAGES,
      required: false,
      icon: Image,
      span: FieldSpan.FULL,
    },
  ],
  [ProjectSlug.USERS]: [
    {
      key: "name",
      label: "Name",
      placeholder: "e.g. Amit Sharma",
      type: FieldType.TEXT,
      required: true,
      icon: Tag,
      span: FieldSpan.HALF,
    },
    {
      key: "username",
      label: "Username",
      placeholder: "e.g. amits123",
      type: FieldType.TEXT,
      required: true,
      icon: AtSign,
      span: FieldSpan.HALF,
    },
    {
      key: "role",
      label: "Role",
      placeholder: "Select role...",
      type: FieldType.ROLE,
      required: true,
      icon: ShieldCheck,
      span: FieldSpan.HALF,
    },
    {
      key: "password",
      label: "Password",
      placeholder: "Account password",
      type: FieldType.PASSWORD,
      required: true,
      icon: KeyRound,
      span: FieldSpan.HALF,
      newRow: true,
    },
    {
      key: "confirmPassword",
      label: "Confirm Password",
      placeholder: "Repeat password",
      type: FieldType.PASSWORD,
      required: true,
      icon: KeyRound,
      span: FieldSpan.HALF,
    },
  ],
  [ProjectSlug.SETTINGS]: [
    {
      key: "name",
      label: "Factory Name",
      placeholder: "e.g. Acme Processing Plant",
      type: FieldType.TEXT,
      required: true,
      icon: Building,
      span: FieldSpan.FULL,
      editableRoles: [Role.ADMIN],
    },
    {
      key: "check_center_on_merge",
      label: "Check Center On Merge",
      placeholder: "",
      type: FieldType.SWITCH,
      icon: ShieldCheck,
      span: FieldSpan.FULL,
      editableRoles: [Role.ADMIN],
    },
  ],
  [ProjectSlug.TICKETS]: [
    {
      key: "concern",
      label: "Concern",
      placeholder: "Describe the issue or discrepancy in detail...",
      type: FieldType.TEXTAREA,
      required: true,
      icon: CircleAlert,
      span: FieldSpan.FULL,
    },
  ],
};

export const REQUIRED_CREATE_FIELDS: Record<string, string[]> = {
  [ProjectSlug.CENTERS]: ["name"],
  [ProjectSlug.ENTRIES]: ["vehicle_number", "weight", "center_id"],
  [ProjectSlug.USERS]: ["name", "username", "role", "password", "confirmPassword"],
  [ProjectSlug.TICKETS]: ["concern"],
};
