/**
 * @file lib/store/rbac-matrix.ts
 * @description Role-based access control (RBAC) permission matrix definition for all system roles and entities.
 */

import { Role, ProjectSlug } from "@/lib/constants/enums";

export interface Permission {
  read: boolean;
  write: boolean;
  delete: boolean;
  create: boolean;
  show: boolean;
  filter: boolean;
  hiddenColumns?: string[];
  hiddenFields?: string[];
  editableFields?: string[];
  /** Roles that this actor may delete (only meaningful for ProjectSlug.USERS). */
  deletableRoles?: Role[];
}

export type RoleAccessMatrix = {
  [K in ProjectSlug]: Permission;
};

export type RbacMatrix = {
  [key in Role]: RoleAccessMatrix;
};

export const RBAC_MATRIX: RbacMatrix = {
  [Role.ADMIN]: {
    [ProjectSlug.USERS]: {
      read: true,
      write: true,
      delete: true,
      create: true,
      show: true,
      filter: true,
      deletableRoles: [Role.OPERATOR],
    },
    [ProjectSlug.CENTERS]: {
      read: true,
      write: true,
      delete: false,
      create: false,
      show: true,
      filter: true,
    },
    [ProjectSlug.ENTRIES]: {
      read: true,
      write: true,
      delete: true,
      create: true,
      show: true,
      filter: true,
    },
    [ProjectSlug.WEIGHMENTS]: {
      read: true,
      write: false,
      delete: true,
      create: false,
      show: true,
      filter: true,
      editableFields: ["weight"],
    },
    [ProjectSlug.SETTINGS]: {
      read: true,
      write: true,
      delete: false,
      create: false,
      show: true,
      filter: false,
      editableFields: ["name", "check_center_on_merge"],
    },
    [ProjectSlug.TICKETS]: {
      read: true,
      write: true,
      delete: true,
      create: true,
      show: true,
      filter: true,
    },
  },
  [Role.MANAGER]: {
    [ProjectSlug.USERS]: {
      read: true,
      write: true,
      delete: false,
      create: true,
      show: true,
      filter: true,
      deletableRoles: [Role.OPERATOR],
    },
    [ProjectSlug.CENTERS]: {
      read: true,
      write: true,
      delete: false,
      create: false,
      show: true,
      filter: true,
    },
    [ProjectSlug.ENTRIES]: {
      read: true,
      write: true,
      delete: false,
      create: true,
      show: true,
      filter: true,
    },
    [ProjectSlug.WEIGHMENTS]: {
      read: true,
      write: false,
      delete: false,
      create: false,
      show: true,
      filter: true,
    },
    [ProjectSlug.SETTINGS]: {
      read: true,
      write: false,
      delete: false,
      create: false,
      show: true,
      filter: false,
      editableFields: [],
    },
    [ProjectSlug.TICKETS]: {
      read: true,
      write: true,
      delete: true,
      create: true,
      show: true,
      filter: true,
    },
  },
  [Role.OPERATOR]: {
    [ProjectSlug.USERS]: {
      read: true,
      write: true,
      delete: false,
      create: false,
      show: true,
      filter: true,
      deletableRoles: [],
    },
    [ProjectSlug.CENTERS]: {
      read: true,
      write: true,
      delete: false,
      create: false,
      show: true,
      filter: true,
    },
    [ProjectSlug.ENTRIES]: {
      read: true,
      write: true,
      delete: false,
      create: true,
      show: true,
      filter: true,
    },
    [ProjectSlug.WEIGHMENTS]: {
      read: true,
      write: false,
      delete: false,
      create: false,
      show: true,
      filter: true,
    },
    [ProjectSlug.SETTINGS]: {
      read: true,
      write: false,
      delete: false,
      create: false,
      show: true,
      filter: false,
      editableFields: [],
    },
    [ProjectSlug.TICKETS]: {
      read: true,
      write: true,
      delete: true,
      create: true,
      show: true,
      filter: true,
    },
  },
  [Role.HARDWARE]: {
    [ProjectSlug.USERS]: {
      read: false,
      write: false,
      delete: false,
      create: false,
      show: false,
      filter: false,
    },
    [ProjectSlug.CENTERS]: {
      read: false,
      write: false,
      delete: false,
      create: false,
      show: false,
      filter: false,
    },
    [ProjectSlug.ENTRIES]: {
      read: false,
      write: false,
      delete: false,
      create: true,
      show: false,
      filter: false,
    },
    [ProjectSlug.WEIGHMENTS]: {
      read: false,
      write: false,
      delete: false,
      create: false,
      show: false,
      filter: false,
    },
    [ProjectSlug.SETTINGS]: {
      read: false,
      write: false,
      delete: false,
      create: false,
      show: false,
      filter: false,
    },
    [ProjectSlug.TICKETS]: {
      read: false,
      write: false,
      delete: false,
      create: false,
      show: false,
      filter: false,
    },
  },
};
