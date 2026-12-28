import "server-only";
import { Resend } from "resend";
import { env } from "@/env";

let client: Resend | undefined;

function getResend(): Resend {
  client ??= new Resend(env.RESEND_API_KEY);
  return client;
}

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}

/** Sends a transactional email through Resend and throws if the provider rejects it. */
export async function sendEmail({ to, subject, html, text, replyTo }: SendEmailInput) {
  const { data, error } = await getResend().emails.send({
    from: env.RESEND_FROM_EMAIL,
    to,
    subject,
    html,
    text,
    replyTo,
  });
  if (error) {
    throw new Error(`Resend failed to send email: ${error.message}`);
  }
  return data;
}
