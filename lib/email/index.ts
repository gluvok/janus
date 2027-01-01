import "server-only";
import crypto from "node:crypto";
import { Resend } from "resend";
import { env } from "@/env";
import type { EmailContent } from "./format";

let client: Resend | undefined;

function getResend(): Resend {
  client ??= new Resend(env.RESEND_API_KEY);
  return client;
}

/** Waits before the second and third tries. Short, as emails are sent within the route's time limit. */
const RETRY_DELAYS_MS = [1000, 2000];

/**
 * Sends a transactional email through Resend and throws if the provider rejects it. A refusal
 * that passes on its own (over Resend's rate limit, or a fault on its side) and a dropped
 * connection are tried again.
 */
export async function sendEmail({
  to,
  subject,
  html,
  text,
}: { to: string } & EmailContent): Promise<void> {
  // Shared by every try, so one that did arrive is not sent again.
  const idempotencyKey = crypto.randomUUID();
  for (let attempt = 0; ; attempt++) {
    const { error } = await getResend().emails.send(
      { from: env.RESEND_FROM_EMAIL, to, subject, html, text },
      { idempotencyKey },
    );
    if (!error) return;
    const { statusCode } = error;
    // null when no answer came back at all.
    const isTemporary = statusCode === null || statusCode === 429 || statusCode >= 500;
    if (!isTemporary || attempt === RETRY_DELAYS_MS.length) {
      throw new Error(`Resend failed to send email: ${error.message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
  }
}
