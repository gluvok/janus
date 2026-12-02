import { describe, it, expect } from "vitest";
import { Role, ProjectSlug, PermissionKey } from "@/lib/constants/enums";
import {
  getPermissions,
  hasPermission,
  hasPageAccess,
  hasCreateAccess,
  hasDeleteAccess,
  canDeleteUserRole,
  isColumnVisible,
  isFieldVisible,
} from "./access";

describe("RBAC Access Controls", () => {
  describe("getPermissions", () => {
    it("should return default denied permissions when role is null or undefined", () => {
      const defaultDenied = {
        read: false,
        write: false,
        delete: false,
        create: false,
        show: false,
        filter: false,
      };
      expect(getPermissions(null, ProjectSlug.WEIGHMENTS)).toEqual(defaultDenied);
      expect(getPermissions(undefined, ProjectSlug.WEIGHMENTS)).toEqual(defaultDenied);
    });

    it("should grant Admin access correct permissions", () => {
      const weighmentPerms = getPermissions(Role.ADMIN, ProjectSlug.WEIGHMENTS);
      expect(weighmentPerms).toMatchObject({
        read: true,
        write: false,
        delete: true,
        create: false,
        show: true,
        filter: true,
      });
    });

    it("should grant Manager correct permissions (can write/create users without delete, and write centers)", () => {
      const userPerms = getPermissions(Role.MANAGER, ProjectSlug.USERS);
      expect(userPerms).toMatchObject({
        read: true,
        write: true,
        delete: false,
        create: true,
        show: true,
        filter: true,
      });

      const centerPerms = getPermissions(Role.MANAGER, ProjectSlug.CENTERS);
      expect(centerPerms).toMatchObject({
        read: true,
        write: true,
        delete: false,
        create: false,
        show: true,
        filter: true,
      });
    });

    it("should grant Operator correct permissions (write centers, read-only weighments)", () => {
      const centerPerms = getPermissions(Role.OPERATOR, ProjectSlug.CENTERS);
      expect(centerPerms).toMatchObject({
        read: true,
        write: true,
        delete: false,
        create: false,
        show: true,
        filter: true,
      });

      const weighmentPerms = getPermissions(Role.OPERATOR, ProjectSlug.WEIGHMENTS);
      expect(weighmentPerms).toMatchObject({
        read: true,
        write: false,
        delete: false,
        create: false,
        show: true,
        filter: true,
      });
    });
  });

  describe("hasPageAccess", () => {
    it("should use show permission for page access", () => {
      expect(hasPageAccess(Role.OPERATOR, ProjectSlug.WEIGHMENTS)).toBe(true);
      expect(hasPageAccess(Role.OPERATOR, ProjectSlug.CENTERS)).toBe(true);
    });
  });

  describe("hasCreateAccess", () => {
    it("should return false for WEIGHMENTS, CENTERS and true for USERS, ENTRIES", () => {
      expect(hasCreateAccess(Role.OPERATOR, ProjectSlug.WEIGHMENTS)).toBe(false);
      expect(hasCreateAccess(Role.OPERATOR, ProjectSlug.CENTERS)).toBe(false);
      expect(hasCreateAccess(Role.OPERATOR, ProjectSlug.ENTRIES)).toBe(true);
      expect(hasCreateAccess(Role.ADMIN, ProjectSlug.ENTRIES)).toBe(true);
      expect(hasCreateAccess(Role.MANAGER, ProjectSlug.USERS)).toBe(true);
    });
  });

  describe("hasDeleteAccess", () => {
    it("should allow only ADMIN to delete WEIGHMENTS", () => {
      expect(hasDeleteAccess(Role.ADMIN, ProjectSlug.WEIGHMENTS)).toBe(true);
      expect(hasDeleteAccess(Role.MANAGER, ProjectSlug.WEIGHMENTS)).toBe(false);
      expect(hasDeleteAccess(Role.OPERATOR, ProjectSlug.WEIGHMENTS)).toBe(false);
    });

    it("should allow only ADMIN to delete ENTRIES", () => {
      expect(hasDeleteAccess(Role.ADMIN, ProjectSlug.ENTRIES)).toBe(true);
      expect(hasDeleteAccess(Role.MANAGER, ProjectSlug.ENTRIES)).toBe(false);
      expect(hasDeleteAccess(Role.OPERATOR, ProjectSlug.ENTRIES)).toBe(false);
    });

    it("disallows delete for CENTERS across all roles", () => {
      const roles = [Role.ADMIN, Role.MANAGER, Role.OPERATOR, Role.HARDWARE];
      for (const role of roles) {
        expect(hasDeleteAccess(role, ProjectSlug.CENTERS)).toBe(false);
      }
    });
  });

  describe("hasPermission", () => {
    it("allows only admins to edit weighment weight", () => {
      expect(
        hasPermission(Role.ADMIN, ProjectSlug.WEIGHMENTS, PermissionKey.EDIT_FIELD, "weight"),
      ).toBe(true);
      expect(
        hasPermission(Role.MANAGER, ProjectSlug.WEIGHMENTS, PermissionKey.EDIT_FIELD, "weight"),
      ).toBe(false);
      expect(
        hasPermission(Role.OPERATOR, ProjectSlug.WEIGHMENTS, PermissionKey.EDIT_FIELD, "weight"),
      ).toBe(false);
    });

    it("allows only admins to edit factory name and check_center_on_merge in settings", () => {
      expect(
        hasPermission(Role.ADMIN, ProjectSlug.SETTINGS, PermissionKey.EDIT_FIELD, "name"),
      ).toBe(true);
      expect(
        hasPermission(Role.MANAGER, ProjectSlug.SETTINGS, PermissionKey.EDIT_FIELD, "name"),
      ).toBe(false);
      expect(
        hasPermission(Role.OPERATOR, ProjectSlug.SETTINGS, PermissionKey.EDIT_FIELD, "name"),
      ).toBe(false);

      // Only Admin can toggle check_center_on_merge
      expect(
        hasPermission(
          Role.ADMIN,
          ProjectSlug.SETTINGS,
          PermissionKey.EDIT_FIELD,
          "check_center_on_merge",
        ),
      ).toBe(true);
      expect(
        hasPermission(
          Role.MANAGER,
          ProjectSlug.SETTINGS,
          PermissionKey.EDIT_FIELD,
          "check_center_on_merge",
        ),
      ).toBe(false);
    });
  });

  describe("Settings Access", () => {
    it("disallows create and delete for all roles", () => {
      const roles = [Role.ADMIN, Role.MANAGER, Role.OPERATOR];
      for (const role of roles) {
        expect(hasCreateAccess(role, ProjectSlug.SETTINGS)).toBe(false);
        expect(hasDeleteAccess(role, ProjectSlug.SETTINGS)).toBe(false);
      }
    });

    it("shows settings page to Admin, Manager, and Operator", () => {
      expect(hasPageAccess(Role.ADMIN, ProjectSlug.SETTINGS)).toBe(true);
      expect(hasPageAccess(Role.MANAGER, ProjectSlug.SETTINGS)).toBe(true);
      expect(hasPageAccess(Role.OPERATOR, ProjectSlug.SETTINGS)).toBe(true);
    });
  });

  describe("Tickets Access", () => {
    it("disallows ad-hoc create button on toolbar for all roles", () => {
      const roles = [Role.ADMIN, Role.MANAGER, Role.OPERATOR];
      for (const role of roles) {
        expect(hasCreateAccess(role, ProjectSlug.TICKETS)).toBe(false);
      }
    });

    it("grants ticket read and write permissions to Admin, Manager, and Operator", () => {
      expect(hasPermission(Role.ADMIN, ProjectSlug.TICKETS, PermissionKey.READ)).toBe(true);
      expect(hasPermission(Role.MANAGER, ProjectSlug.TICKETS, PermissionKey.READ)).toBe(true);
      expect(hasPermission(Role.OPERATOR, ProjectSlug.TICKETS, PermissionKey.READ)).toBe(true);

      expect(hasPermission(Role.OPERATOR, ProjectSlug.TICKETS, PermissionKey.CREATE)).toBe(true);
    });
  });

  describe("Centers Access", () => {
    it("disallows create and delete for all roles", () => {
      const roles = [Role.ADMIN, Role.MANAGER, Role.OPERATOR, Role.HARDWARE];
      for (const role of roles) {
        expect(hasCreateAccess(role, ProjectSlug.CENTERS)).toBe(false);
        expect(hasPermission(role, ProjectSlug.CENTERS, PermissionKey.CREATE)).toBe(false);
        expect(hasDeleteAccess(role, ProjectSlug.CENTERS)).toBe(false);
        expect(hasPermission(role, ProjectSlug.CENTERS, PermissionKey.DELETE)).toBe(false);
      }
    });
  });

  describe("isColumnVisible & isFieldVisible", () => {
    it("should hide factory_id and factory_name columns and fields across all roles", () => {
      const roles = [Role.ADMIN, Role.MANAGER, Role.OPERATOR];
      for (const role of roles) {
        expect(isColumnVisible(role, ProjectSlug.CENTERS, "factory_id")).toBe(false);
        expect(isColumnVisible(role, ProjectSlug.CENTERS, "factory_name")).toBe(false);
        expect(isFieldVisible(role, ProjectSlug.CENTERS, "factory_id")).toBe(false);

        expect(isColumnVisible(role, ProjectSlug.CENTERS, "name")).toBe(true);
        expect(isFieldVisible(role, ProjectSlug.CENTERS, "name")).toBe(true);
      }
    });
  });

  describe("canDeleteUserRole", () => {
    it("Admin can delete Operator but not Admin or Manager", () => {
      expect(canDeleteUserRole(Role.ADMIN, Role.OPERATOR)).toBe(true);
      expect(canDeleteUserRole(Role.ADMIN, Role.MANAGER)).toBe(false);
      expect(canDeleteUserRole(Role.ADMIN, Role.ADMIN)).toBe(false);
    });

    it("Manager can delete Operator but not Admin or Manager", () => {
      expect(canDeleteUserRole(Role.MANAGER, Role.OPERATOR)).toBe(true);
      expect(canDeleteUserRole(Role.MANAGER, Role.MANAGER)).toBe(false);
      expect(canDeleteUserRole(Role.MANAGER, Role.ADMIN)).toBe(false);
    });

    it("Operator cannot delete anyone", () => {
      expect(canDeleteUserRole(Role.OPERATOR, Role.OPERATOR)).toBe(false);
      expect(canDeleteUserRole(Role.OPERATOR, Role.MANAGER)).toBe(false);
      expect(canDeleteUserRole(Role.OPERATOR, Role.ADMIN)).toBe(false);
    });
  });
});
