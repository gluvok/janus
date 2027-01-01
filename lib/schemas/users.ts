import * as z from "zod";
import { boundedNameSchema } from "../validation/helpers.ts";

export const USER_ROLES = ["admin", "manager", "operator"] as const;
export type UserRole = (typeof USER_ROLES)[number];
export const ADMIN_ROLE = "admin" satisfies UserRole;

export const userRoleEnum = z.enum(USER_ROLES);

export const usernameSchema = boundedNameSchema("Username")
  .toLowerCase()
  .regex(/^[a-z0-9_.-]+$/, {
    error: "Username must contain only lowercase letters, numbers, dots, hyphens, or underscores",
  });

export const nameSchema = boundedNameSchema("Name");

export const passwordSchema = z
  .string()
  .min(6, { error: "Enter at least 6 characters for your password." })
  .max(128, { error: "Shorten your password to 128 characters or fewer." });

export const newPasswordSchema = passwordSchema.refine((p) => p.trim().length > 0, {
  error: "Password cannot be only spaces. Include at least one visible character.",
});

const loginPasswordSchema = z
  .string()
  .min(1, { error: "Enter your password." })
  .max(128, { error: "Shorten your password to 128 characters or fewer." });

const optionalPasswordSchema = newPasswordSchema.optional().or(z.literal(""));

const currentPasswordSchema = z
  .string()
  .max(128, { error: "Shorten your current password to 128 characters or fewer." })
  .optional()
  .or(z.literal(""));

export const loginSchema = z.strictObject({
  username: usernameSchema,
  password: loginPasswordSchema,
});
export type LoginInput = z.infer<typeof loginSchema>;

export const userSchema = z.strictObject({
  id: z.int32().positive({ error: "User ID must be a positive integer" }),
  username: usernameSchema,
  name: nameSchema,
  role: userRoleEnum,
  factory_id: z.int32().positive({ error: "Factory ID must be a positive integer" }),
  created_at: z.string(),
  updated_at: z.string(),
});

export type User = z.infer<typeof userSchema>;

/** A user as another record names them, e.g. the creator of a manual entry. */
export type UserReference = Pick<User, "id" | "name" | "username" | "role">;

/** The user a row names through its `{prefix}_id`, `_name`, `_username` and `_role` fields. */
export function userReference<P extends string>(
  row: Record<`${P}_id`, number> &
    Record<`${P}_name` | `${P}_username`, string> &
    Record<`${P}_role`, UserRole>,
  prefix: P,
): UserReference {
  // TypeScript can't index the intersection by a generic key, so each part is read on its own.
  const id: Record<`${P}_id`, number> = row;
  const text: Record<`${P}_name` | `${P}_username`, string> = row;
  const role: Record<`${P}_role`, UserRole> = row;
  return {
    id: id[`${prefix}_id`],
    name: text[`${prefix}_name`],
    username: text[`${prefix}_username`],
    role: role[`${prefix}_role`],
  };
}

// Literal string so Supabase's PostgREST parser infers the selected row shape.
export const USER_SELECT_PROJECTION =
  "id, username, name, role, factory_id, created_at, updated_at";

/** A row of the users table: true `is_linked` means other records reference the account. */
export type UserRow = User & { is_linked: boolean };

export const createUserSchema = z.strictObject({
  name: nameSchema,
  role: userRoleEnum,
  username: usernameSchema,
  password: newPasswordSchema,
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

/** Only the fields that changed are sent, so an old page can't undo another admin's edit. */
export const updateUserSchema = z
  .strictObject({
    id: z.int32().positive({ error: "Invalid user ID" }),
    name: nameSchema.optional(),
    role: userRoleEnum.optional(),
    username: usernameSchema.optional(),
    password: optionalPasswordSchema,
  })
  .refine(({ name, role, username, password }) => name || role || username || password, {
    error: "Change at least one field.",
  });
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const updateMeSchema = z.strictObject({
  name: nameSchema,
  username: usernameSchema,
  currentPassword: currentPasswordSchema,
  password: optionalPasswordSchema,
});
export type UpdateMeInput = z.infer<typeof updateMeSchema>;

/**
 * Account self-update rules, which depend on the user's current username:
 * - a new password, or a changed username, needs the current password;
 * - a current password on its own (nothing to confirm) is rejected.
 */
export function createUpdateMeSchema(currentUsername: string) {
  return updateMeSchema.superRefine((value, ctx) => {
    const hasNewPassword = Boolean(value.password);
    const hasCurrentInput = Boolean(value.currentPassword);
    const hasCurrentPassword = Boolean(
      value.currentPassword && value.currentPassword.trim().length > 0,
    );
    const usernameChanged = value.username !== currentUsername;

    if ((hasNewPassword || usernameChanged) && !hasCurrentPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["currentPassword"],
        message: hasNewPassword
          ? "Enter your current password to set a new one."
          : "Enter your current password to change your username.",
      });
    }

    if (hasCurrentInput && !hasCurrentPassword && !hasNewPassword && !usernameChanged) {
      ctx.addIssue({
        code: "custom",
        path: ["currentPassword"],
        message: "Enter your current password, or clear the field.",
      });
    }

    if (hasCurrentPassword && !hasNewPassword && !usernameChanged) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: "Enter a new password, or clear the current password.",
      });
    }
  });
}

export const deleteUserSchema = z.strictObject({
  ids: z.array(z.int32().positive()).min(1, { error: "At least one user ID is required" }),
});
