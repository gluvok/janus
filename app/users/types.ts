import { z } from "zod";

export const USER_ROLES = ["admin", "manager", "operator", "base"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const userRoleEnum = z.enum(USER_ROLES);

// Reusable single-source field validation schemas
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, { error: "Username must be at least 3 characters" })
  .max(50, { error: "Username must not exceed 50 characters" })
  .regex(/^[a-z0-9_.-]+$/, {
    error: "Username must contain only lowercase letters, numbers, hyphens, or underscores",
  });

export const nameSchema = z
  .string()
  .trim()
  .min(1, { error: "Name is required" })
  .max(100, { error: "Name must not exceed 100 characters" });

export const passwordSchema = z
  .string()
  .trim()
  .min(6, { error: "Password must be at least 6 characters" })
  .max(128, { error: "Password must not exceed 128 characters" });

export const optionalPasswordSchema = passwordSchema.optional().or(z.literal(""));

export const currentPasswordSchema = z
  .string()
  .trim()
  .max(128, { error: "Password must not exceed 128 characters" })
  .optional()
  .or(z.literal(""));

export const loginSchema = z
  .object({
    username: usernameSchema,
    password: passwordSchema,
  })
  .strict();
export type LoginInput = z.infer<typeof loginSchema>;

export const userSchema = z
  .object({
    id: z.int().positive({ error: "User ID must be a positive integer" }),
    username: usernameSchema,
    name: nameSchema,
    role: userRoleEnum,
    factory_id: z.int().positive({ error: "Factory ID must be a positive integer" }),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .strict();

export type User = z.infer<typeof userSchema>;

/* -------------------------------------------------------------------------- */
/* Creation Schemas                                                           */
/* -------------------------------------------------------------------------- */

export const createUserSchema = z
  .object({
    name: nameSchema,
    role: userRoleEnum,
    username: usernameSchema,
    password: passwordSchema,
  })
  .strict();
export type CreateUserInput = z.infer<typeof createUserSchema>;

/* -------------------------------------------------------------------------- */
/* Update Schemas                                                             */
/* -------------------------------------------------------------------------- */

export const updateUserSchema = z
  .object({
    id: z.int().positive({ error: "Invalid user ID" }),
    name: nameSchema,
    role: userRoleEnum,
    username: usernameSchema,
    password: optionalPasswordSchema,
  })
  .strict();
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const updateMeSchema = z
  .object({
    name: nameSchema,
    username: usernameSchema,
    currentPassword: currentPasswordSchema,
    password: optionalPasswordSchema,
  })
  .strict();
export type UpdateMeInput = z.infer<typeof updateMeSchema>;

/* -------------------------------------------------------------------------- */
/* Deletion Schemas                                                           */
/* -------------------------------------------------------------------------- */

export const deleteUserSchema = z
  .object({
    ids: z.array(z.int().positive()).min(1, { error: "At least one user ID is required" }),
  })
  .strict();
export type DeleteUserInput = z.infer<typeof deleteUserSchema>;
