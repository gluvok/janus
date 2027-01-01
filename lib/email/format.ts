import type { User } from "@/lib/schemas/users";

export const MAX_EMAIL_PHOTOS = 6;
export const PHOTO_COLUMNS = 2;

export const GOOGLE_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700;800&family=Manrope:wght@600;700;800&display=swap";

export const FONT = {
  heading:
    "'Manrope','Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
  sans: "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
  mono: "'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace",
} as const;

export const COLOR = {
  canvas: "#eceeea",
  card: "#ffffff",
  surface: "#f6f7f4",
  ink: "#2d312a",
  muted: "#5f6558",
  line: "#e0e3dc",
  border: "#d4d8ce",
  matcha: "#4a6741",
  matchaBg: "#eef3ec",
  matchaBorder: "#b6c8ae",
  terracotta: "#9c4a2d",
  terracottaBg: "#fceee9",
  terracottaBorder: "#d99b84",
  amber: "#92400e",
  amberAccent: "#b45309",
  amberBg: "#fef3c7",
  amberBorder: "#eab308",
  chipBg: "#eef0eb",
} as const;

export interface Tone {
  color: string;
  bg: string;
  border: string;
}

export const TONE = {
  matcha: { color: COLOR.matcha, bg: COLOR.matchaBg, border: COLOR.matchaBorder },
  terracotta: { color: COLOR.terracotta, bg: COLOR.terracottaBg, border: COLOR.terracottaBorder },
  amber: { color: COLOR.amber, bg: COLOR.amberBg, border: COLOR.amberBorder },
  neutral: { color: COLOR.muted, bg: COLOR.chipBg, border: COLOR.border },
} satisfies Record<string, Tone>;

const istDateTimeFormat = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export type EmailActor = Pick<User, "name" | "username" | "role">;

export interface BannerSpec {
  title: string;
  tone: "info" | "warning" | "danger";
  lines: string[];
}

export interface PhotoItem {
  url: string;
  caption: string;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function safeHttpUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function formatIstDateTime(iso: string): string {
  return `${istDateTimeFormat.format(new Date(iso))} IST`;
}

export function capitalize(value: string): string {
  return value.length > 0 ? `${value[0].toUpperCase()}${value.slice(1)}` : value;
}

export function formatActor(actor: EmailActor): string {
  return `${actor.name} (@${actor.username}, ${capitalize(actor.role)})`;
}
