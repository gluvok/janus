import { z } from "zod";

export const SUPPORT_MESSAGE_MAX_LENGTH = 2000;

export const createSupportRequestSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(1, { error: "Please describe your issue." })
      .max(SUPPORT_MESSAGE_MAX_LENGTH, {
        error: `Message must not exceed ${SUPPORT_MESSAGE_MAX_LENGTH} characters.`,
      }),
  })
  .strict();

export type CreateSupportRequestInput = z.infer<typeof createSupportRequestSchema>;
