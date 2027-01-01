import * as z from "zod";

export const SUPPORT_MESSAGE_MAX_LENGTH = 2000;

export const createSupportRequestSchema = z.strictObject({
  message: z
    .string()
    .trim()
    .min(1, { error: "Please describe your issue." })
    .max(SUPPORT_MESSAGE_MAX_LENGTH, {
      error: `Message must not exceed ${SUPPORT_MESSAGE_MAX_LENGTH} characters.`,
    }),
});

export type CreateSupportRequestInput = z.infer<typeof createSupportRequestSchema>;

/** `before` is the id of the oldest message already read. */
export const supportListQuerySchema = z.strictObject({
  before: z.coerce.number().pipe(z.int32().positive()).optional(),
});

/** A support message as the onboarding panel lists it. */
export interface SupportRequest {
  id: number;
  message: string;
  created_at: string;
  sender: { name: string; username: string; factory: { name: string } };
}
