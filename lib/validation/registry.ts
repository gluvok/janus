/**
 * @file lib/validation/registry.ts
 * @description Zod schema and validation rules for Registry entities.
 */

import { ProjectSlug } from "@/lib/constants/enums";
import { editCenterSchema } from "./centers";
import { addEntrySchema, editEntrySchema } from "./entries";
import { addUserSchema, editUserSchema } from "./users";
import { editSettingsSchema } from "./settings";

export type CreatableProjectSlug = Exclude<
  ProjectSlug,
  ProjectSlug.WEIGHMENTS | ProjectSlug.SETTINGS | ProjectSlug.CENTERS
>;

export type EditableProjectSlug = Exclude<ProjectSlug, ProjectSlug.WEIGHMENTS>;

export type EntityAddSchema = typeof addEntrySchema | typeof addUserSchema;

export type EntityEditSchema =
  | typeof editCenterSchema
  | typeof editEntrySchema
  | typeof editUserSchema
  | typeof editSettingsSchema;

export const ENTITY_ADD_SCHEMAS: Record<CreatableProjectSlug, EntityAddSchema> = {
  [ProjectSlug.ENTRIES]: addEntrySchema,
  [ProjectSlug.USERS]: addUserSchema,
};

export const ENTITY_EDIT_SCHEMAS: Record<EditableProjectSlug, EntityEditSchema> = {
  [ProjectSlug.CENTERS]: editCenterSchema,
  [ProjectSlug.ENTRIES]: editEntrySchema,
  [ProjectSlug.USERS]: editUserSchema,
  [ProjectSlug.SETTINGS]: editSettingsSchema,
};
