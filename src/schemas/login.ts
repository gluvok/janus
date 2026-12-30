import { z } from "zod";

/** Login form and POST /api/login body: the client and the server validate with the same rules. */
export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, { error: "Enter your username" })
    .max(64, { error: "Username is too long" }),
  password: z
    .string()
    .min(1, { error: "Enter your password" })
    .max(128, { error: "Password is too long" }),
});

export type LoginInput = z.input<typeof loginSchema>;
