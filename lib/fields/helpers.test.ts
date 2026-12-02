import { describe, it, expect } from "vitest";
import {
  getStatusIcon,
  getSourceIcon,
  getAutoApproveIcon,
  getRoleIcon,
  getItemIcon,
  getItemColorClass,
} from "./helpers";
import {
  Activity,
  Clock,
  CheckCircle2,
  XCircle,
  Sliders,
  Cpu,
  User,
  ShieldCheck,
  Crown,
  Briefcase,
  HardHat,
  Shield,
} from "lucide-react";
import { EntrySource, EntryStatus, FieldType, ProjectSlug, Role } from "@/lib/constants/enums";

describe("Field Helpers & Icon Mapping", () => {
  describe("getStatusIcon", () => {
    it("returns Activity for all or undefined status (distinct from source Sliders)", () => {
      expect(getStatusIcon()).toBe(Activity);
      expect(getStatusIcon("all")).toBe(Activity);
    });

    it("returns specific icons for status values", () => {
      expect(getStatusIcon(EntryStatus.PENDING)).toBe(Clock);
      expect(getStatusIcon(EntryStatus.APPROVED)).toBe(CheckCircle2);
      expect(getStatusIcon(EntryStatus.REJECTED)).toBe(XCircle);
    });
  });

  describe("getSourceIcon", () => {
    it("returns Sliders for all or undefined source (distinct from status Activity)", () => {
      expect(getSourceIcon()).toBe(Sliders);
      expect(getSourceIcon("all")).toBe(Sliders);
    });

    it("returns specific icons for source values", () => {
      expect(getSourceIcon(EntrySource.DEVICE)).toBe(Cpu);
      expect(getSourceIcon(EntrySource.MANUAL)).toBe(User);
    });
  });

  describe("getAutoApproveIcon", () => {
    it("returns ShieldCheck for all or undefined verification", () => {
      expect(getAutoApproveIcon()).toBe(ShieldCheck);
      expect(getAutoApproveIcon("all")).toBe(ShieldCheck);
    });

    it("returns correct icons for verification states", () => {
      expect(getAutoApproveIcon("true")).toBe(CheckCircle2);
      expect(getAutoApproveIcon("system approved")).toBe(CheckCircle2);
      expect(getAutoApproveIcon("false")).toBe(XCircle);
      expect(getAutoApproveIcon("user review")).toBe(XCircle);
    });
  });

  describe("getRoleIcon", () => {
    it("returns distinct icons for roles without colliding with verification", () => {
      expect(getRoleIcon(Role.ADMIN)).toBe(Crown);
      expect(getRoleIcon(Role.MANAGER)).toBe(Briefcase);
      expect(getRoleIcon(Role.OPERATOR)).toBe(HardHat);
      expect(getRoleIcon()).toBe(Shield);
    });
  });

  describe("getItemIcon", () => {
    it("resolves source, status, and verification icons correctly", () => {
      expect(getItemIcon("source", "All Sources")).toBe(Sliders);
      expect(getItemIcon("source", "Device")).toBe(Cpu);
      expect(getItemIcon(FieldType.ENTRY_STATUS, "All Statuses")).toBe(Activity);
      expect(getItemIcon(FieldType.ENTRY_STATUS, "Pending")).toBe(Clock);
      expect(getItemIcon("verification", "All Verifications")).toBe(ShieldCheck);
    });
  });

  describe("getItemColorClass", () => {
    it("applies no color override for unmapped or default 'all' values", () => {
      expect(getItemColorClass("source", "all")).toBe("");
      expect(getItemColorClass(FieldType.ENTRY_STATUS, "all")).toBe("");
      expect(getItemColorClass("verification", "all")).toBe("");
      expect(getItemColorClass("role", "all")).toBe("");
      expect(getItemColorClass(ProjectSlug.CENTERS, "1")).toBe("");
    });

    it("resolves semantic colors for filter and combobox values", () => {
      expect(getItemColorClass("source", EntrySource.DEVICE)).toBe(
        "text-sky-700 dark:text-sky-300",
      );
      expect(getItemColorClass("source", EntrySource.MANUAL)).toBe(
        "text-indigo-700 dark:text-indigo-300",
      );
      expect(getItemColorClass(FieldType.ENTRY_STATUS, EntryStatus.APPROVED)).toBe(
        "text-emerald-700 dark:text-emerald-300",
      );
      expect(getItemColorClass("verification", "false")).toBe("text-amber-700 dark:text-amber-300");
      expect(getItemColorClass("auto_approve", "false")).toBe("text-red-700 dark:text-red-300");
      expect(getItemColorClass("role", Role.ADMIN)).toBe("text-purple-700 dark:text-purple-300");
    });
  });
});
