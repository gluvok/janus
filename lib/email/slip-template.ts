import type { OperationalMode } from "@/lib/rbac";
import { entryCreator, type Entry } from "@/lib/schemas/entries";
import type { User } from "@/lib/schemas/users";
import type { Weighment } from "@/lib/schemas/weighments";
import { weighmentCreator, weighmentSide } from "@/lib/schemas/weighments/sides";
import { formatNumber } from "@/lib/utils";

const MAX_EMAIL_PHOTOS = 6;
const PHOTO_COLUMNS = 3;

const COLOR = {
  bg: "#eceeea",
  paper: "#f3f4f0",
  ink: "#2d312a",
  muted: "#5f6558",
  line: "#d6d9d1",
  edge: "#c3c8bc",
  matcha: "#4a6741",
  matchaBg: "#eef3ec",
  matchaBorder: "#b6c8ae",
  terracotta: "#9c4a2d",
  terracottaBg: "#fceee9",
  terracottaBorder: "#d99b84",
  amber: "#92400e",
  amberBg: "#fef3c7",
  amberBorder: "#f59e0b",
  chipBg: "#e6e8e2",
} as const;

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

type EmailActor = Pick<User, "name" | "username" | "role">;

interface BannerSpec {
  title: string;
  tone: "info" | "warning" | "danger";
  lines: string[];
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeHttpUrl(raw: string): string | null {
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

function capitalize(value: string): string {
  return value.length > 0 ? `${value[0].toUpperCase()}${value.slice(1)}` : value;
}

function formatActor(actor: EmailActor): string {
  return `${actor.name} (@${actor.username}, ${capitalize(actor.role)})`;
}

function renderPill(label: string, color: string, bg: string, border: string): string {
  return `<span style="display:inline-block;padding:2px 8px;border:1px solid ${border};border-radius:4px;background:${bg};color:${color};font-size:11px;font-weight:600;line-height:1.4;margin-left:4px;">${escapeHtml(label)}</span>`;
}

function renderModePill(mode: OperationalMode): string {
  return mode === "automatic"
    ? renderPill("Automatic", COLOR.matcha, COLOR.matchaBg, COLOR.matchaBorder)
    : renderPill("Manual", COLOR.ink, COLOR.chipBg, COLOR.line);
}

function renderTypePill(type: Entry["type"] | Weighment["type"]): string {
  if (type === "in" || type === "inbound") {
    return renderPill(capitalize(type), COLOR.matcha, COLOR.matchaBg, COLOR.matchaBorder);
  }
  if (type === "out" || type === "outbound") {
    return renderPill(
      capitalize(type),
      COLOR.terracotta,
      COLOR.terracottaBg,
      COLOR.terracottaBorder,
    );
  }
  return renderPill(capitalize(type), COLOR.muted, COLOR.chipBg, COLOR.line);
}

function renderBanner(banner: BannerSpec): string {
  const palette =
    banner.tone === "danger"
      ? { color: COLOR.terracotta, bg: COLOR.terracottaBg, border: COLOR.terracottaBorder }
      : banner.tone === "warning"
        ? { color: COLOR.amber, bg: COLOR.amberBg, border: COLOR.amberBorder }
        : { color: COLOR.matcha, bg: COLOR.matchaBg, border: COLOR.matchaBorder };

  const lines = banner.lines
    .map(
      (line) =>
        `<div style="margin-top:3px;font-size:12px;line-height:1.45;color:${COLOR.ink};">${escapeHtml(line)}</div>`,
    )
    .join("");

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;border:1px solid ${palette.border};border-radius:6px;background:${palette.bg};">
    <tr>
      <td style="padding:10px 12px;">
        <div style="font-size:11px;font-weight:700;color:${palette.color};">${escapeHtml(banner.title)}</div>
        ${lines}
      </td>
    </tr>
  </table>`;
}

function renderPhotos(rawUrls: string[], heading: string): string {
  const urls = rawUrls.map(safeHttpUrl).filter((url): url is string => url !== null);
  if (urls.length === 0) return "";

  const shown = urls.slice(0, MAX_EMAIL_PHOTOS);
  const remaining = urls.length - shown.length;
  const rows: string[] = [];

  for (let i = 0; i < shown.length; i += PHOTO_COLUMNS) {
    const cells: string[] = [];
    for (let j = 0; j < PHOTO_COLUMNS; j += 1) {
      const url = shown[i + j];
      const idx = i + j + 1;
      if (url) {
        const escaped = escapeHtml(url);
        cells.push(
          `<td width="33.33%" valign="top" style="padding:0 6px 8px 0;">
            <a href="${escaped}" target="_blank" rel="noopener noreferrer" style="display:block;text-decoration:none;border:1px solid ${COLOR.line};border-radius:4px;overflow:hidden;background:#ffffff;">
              <img src="${escaped}" alt="Capture photo ${idx}" width="160" style="display:block;width:100%;max-width:160px;height:auto;border:0;" />
            </a>
          </td>`,
        );
      } else {
        cells.push(`<td width="33.33%" style="padding:0 6px 8px 0;"></td>`);
      }
    }
    rows.push(`<tr>${cells.join("")}</tr>`);
  }

  const extraNote =
    remaining > 0
      ? `<div style="font-size:11px;color:${COLOR.muted};margin-top:2px;">+${remaining} more photo${remaining === 1 ? "" : "s"} recorded.</div>`
      : "";

  return `<div style="margin-top:14px;padding-top:12px;border-top:1px solid ${COLOR.line};">
    <div style="font-size:11px;font-weight:700;color:${COLOR.muted};margin-bottom:8px;">${escapeHtml(heading)} (${urls.length})</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join("")}</table>
    ${extraNote}
  </div>`;
}

function renderEntrySlipBody(entry: Entry, mode: OperationalMode): string {
  const creator = entryCreator(entry);
  const weightColor = entry.type === "out" ? COLOR.terracotta : COLOR.matcha;
  const creatorRow = creator
    ? `<tr>
        <td colspan="3" style="padding:8px 0 0 0;border-top:1px solid ${COLOR.line};font-size:11px;color:${COLOR.muted};">
          Recorded by <strong style="color:${COLOR.ink};">#${creator.id} ${escapeHtml(creator.name)}</strong> (@${escapeHtml(creator.username)}, ${escapeHtml(capitalize(creator.role))})
        </td>
      </tr>`
    : "";

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${COLOR.edge};border-bottom:1px solid ${COLOR.edge};">
    <tr>
      <td width="34%" valign="top" style="padding:10px 10px 10px 0;border-right:1px solid ${COLOR.line};">
        <div style="font-size:10px;font-weight:600;color:${COLOR.muted};">Vehicle Plate</div>
        <div style="margin-top:2px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:15px;font-weight:700;color:${COLOR.ink};">${escapeHtml(entry.vehicle_number)}</div>
        <div style="margin-top:3px;font-size:11px;color:${COLOR.muted};">${escapeHtml(formatIstDateTime(entry.created_at))}</div>
      </td>
      <td width="33%" valign="top" style="padding:10px;border-right:1px solid ${COLOR.line};">
        <div style="font-size:10px;font-weight:600;color:${COLOR.muted};">Scale Center</div>
        <div style="margin-top:2px;font-size:12px;font-weight:600;color:${COLOR.ink};">#${entry.center_id} ${escapeHtml(entry.center_name)}</div>
        <div style="margin-top:4px;">${renderModePill(mode)}${renderTypePill(entry.type)}</div>
      </td>
      <td width="33%" valign="top" style="padding:10px 0 10px 10px;">
        <div style="font-size:10px;font-weight:700;color:${weightColor};">Recorded Scale Weight</div>
        <div style="margin-top:2px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:18px;font-weight:800;color:${weightColor};">${formatNumber(entry.weight)} <span style="font-size:11px;font-weight:700;">kg</span></div>
      </td>
    </tr>
    ${creatorRow}
  </table>
  ${renderPhotos(entry.images, "Scale Capture Evidence")}`;
}

function renderWeighmentSideCell(
  weighment: Weighment,
  direction: "in" | "out",
  style: string,
): string {
  const side = weighmentSide(weighment, direction);
  const creator = weighmentCreator(weighment, direction);
  const accent = direction === "in" ? COLOR.matcha : COLOR.terracotta;
  const label = direction === "in" ? "Scale In" : "Scale Out";
  const creatorLine = creator
    ? `<div style="margin-top:3px;font-size:10px;color:${COLOR.muted};">By ${escapeHtml(creator.name)} (@${escapeHtml(creator.username)})</div>`
    : "";

  return `<td width="33%" valign="top" style="${style}">
    <div style="font-size:10px;font-weight:600;color:${accent};">${label} · #${side.entryId}</div>
    <div style="margin-top:2px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;color:${COLOR.ink};">${escapeHtml(formatIstDateTime(side.time))}</div>
    <div style="margin-top:2px;font-size:11px;color:${COLOR.muted};">#${side.center.id} ${escapeHtml(side.center.name)}</div>
    <div style="margin-top:2px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:600;color:${COLOR.ink};">${formatNumber(side.weight)} kg</div>
    ${creatorLine}
  </td>`;
}

function renderWeighmentSlipBody(weighment: Weighment, mode: OperationalMode): string {
  const photos = [...weighment.in_images, ...weighment.out_images];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${COLOR.edge};border-bottom:1px solid ${COLOR.edge};">
    <tr>
      <td width="34%" valign="top" style="padding:10px 10px 10px 0;border-right:1px solid ${COLOR.line};">
        <div style="font-size:10px;font-weight:600;color:${COLOR.muted};">Vehicle Plate</div>
        <div style="margin-top:2px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:15px;font-weight:700;color:${COLOR.ink};">${escapeHtml(weighment.vehicle_number)}</div>
        <div style="margin-top:3px;font-size:11px;color:${COLOR.muted};">Entries #${weighment.in_entry_id} &rarr; #${weighment.out_entry_id}</div>
        <div style="margin-top:4px;">${renderModePill(mode)}${renderTypePill(weighment.type)}</div>
      </td>
      ${renderWeighmentSideCell(weighment, "in", `padding:10px;border-right:1px solid ${COLOR.line};`)}
      ${renderWeighmentSideCell(weighment, "out", "padding:10px 0 10px 10px;")}
    </tr>
    <tr>
      <td width="34%" valign="top" style="padding:10px 10px 10px 0;border-top:1px solid ${COLOR.line};border-right:1px solid ${COLOR.line};">
        <div style="font-size:10px;font-weight:600;color:${COLOR.muted};">Gross Weight</div>
        <div style="margin-top:2px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:16px;font-weight:700;color:${COLOR.ink};">${formatNumber(weighment.gross)} <span style="font-size:11px;font-weight:600;color:${COLOR.muted};">kg</span></div>
      </td>
      <td width="33%" valign="top" style="padding:10px;border-top:1px solid ${COLOR.line};border-right:1px solid ${COLOR.line};">
        <div style="font-size:10px;font-weight:600;color:${COLOR.muted};">Tare Weight</div>
        <div style="margin-top:2px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:16px;font-weight:700;color:${COLOR.ink};">${formatNumber(weighment.tare)} <span style="font-size:11px;font-weight:600;color:${COLOR.muted};">kg</span></div>
      </td>
      <td width="33%" valign="top" style="padding:10px 0 10px 10px;border-top:1px solid ${COLOR.line};">
        <div style="font-size:10px;font-weight:700;color:${COLOR.matcha};">Net Weight</div>
        <div style="margin-top:2px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:20px;font-weight:800;color:${COLOR.matcha};">${formatNumber(weighment.net)} <span style="font-size:11px;font-weight:700;">kg</span></div>
      </td>
    </tr>
  </table>
  ${renderPhotos(photos, "Transit Evidence")}`;
}

function renderShell({
  title,
  subtitle,
  factoryName,
  banner,
  bodyHtml,
  preheader,
}: {
  title: string;
  subtitle: string;
  factoryName: string;
  banner?: BannerSpec;
  bodyHtml: string;
  preheader: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background:${COLOR.bg};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${COLOR.ink};">
    <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.bg};padding:20px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${COLOR.paper};border:1px solid ${COLOR.edge};border-radius:10px;">
            <tr>
              <td style="padding:16px 20px 12px 20px;border-bottom:1px solid ${COLOR.line};">
                <div style="font-size:12px;font-weight:700;color:${COLOR.matcha};">${escapeHtml(factoryName)}</div>
                <div style="margin-top:3px;font-size:18px;font-weight:800;color:${COLOR.ink};">${escapeHtml(title)}</div>
                <div style="margin-top:2px;font-size:12px;color:${COLOR.muted};">${escapeHtml(subtitle)}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 20px;">
                ${banner ? renderBanner(banner) : ""}
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:10px 20px 14px 20px;border-top:1px solid ${COLOR.line};font-size:11px;color:${COLOR.muted};">
                Sent by Mesto · Automated facility notification
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function entryTextSummary(entry: Entry, mode: OperationalMode): string {
  const creator = entryCreator(entry);
  return [
    `Entry #${entry.id} (${capitalize(mode)}, ${capitalize(entry.type)})`,
    `Vehicle: ${entry.vehicle_number}`,
    `Center: #${entry.center_id} ${entry.center_name}`,
    `Weight: ${formatNumber(entry.weight)} kg`,
    `Time: ${formatIstDateTime(entry.created_at)}`,
    ...(creator ? [`Recorded by: ${formatActor(creator)}`] : []),
  ].join("\n");
}

function weighmentTextSummary(weighment: Weighment, mode: OperationalMode): string {
  return [
    `Weighment Slip #${weighment.id} (${capitalize(mode)}, ${capitalize(weighment.type)})`,
    `Vehicle: ${weighment.vehicle_number}`,
    `Entries: #${weighment.in_entry_id} -> #${weighment.out_entry_id}`,
    `In: ${formatIstDateTime(weighment.in_time)} · #${weighment.in_center_id} ${weighment.in_center_name} (${formatNumber(weighment.in_weight)} kg)`,
    `Out: ${formatIstDateTime(weighment.out_time)} · #${weighment.out_center_id} ${weighment.out_center_name} (${formatNumber(weighment.out_weight)} kg)`,
    `Gross: ${formatNumber(weighment.gross)} kg | Tare: ${formatNumber(weighment.tare)} kg | Net: ${formatNumber(weighment.net)} kg`,
  ].join("\n");
}

export function renderEntrySlipEmail({
  factoryName,
  mode,
  entry,
}: {
  factoryName: string;
  mode: OperationalMode;
  entry: Entry;
}): EmailContent {
  const title = `Entry Slip #${entry.id}`;
  const subject = `[${factoryName}] Entry #${entry.id} · ${entry.vehicle_number} (${formatNumber(entry.weight)} kg)`;
  return {
    subject,
    html: renderShell({
      title,
      subtitle: `${capitalize(mode)} ${capitalize(entry.type)} Entry · ${formatIstDateTime(entry.created_at)}`,
      factoryName,
      bodyHtml: renderEntrySlipBody(entry, mode),
      preheader: `${entry.vehicle_number} · ${formatNumber(entry.weight)} kg at ${entry.center_name}`,
    }),
    text: `${factoryName}\n${title}\n\n${entryTextSummary(entry, mode)}`,
  };
}

export function renderWeighmentSlipEmail({
  factoryName,
  mode,
  weighment,
  banner,
}: {
  factoryName: string;
  mode: OperationalMode;
  weighment: Weighment;
  banner?: BannerSpec;
}): EmailContent {
  const title = `Weighment Slip #${weighment.id}`;
  const subject = `[${factoryName}] Weighment #${weighment.id} · ${weighment.vehicle_number} (Net ${formatNumber(weighment.net)} kg)`;
  return {
    subject,
    html: renderShell({
      title,
      subtitle: `${capitalize(mode)} ${capitalize(weighment.type)} Weighment · ${formatIstDateTime(weighment.created_at)}`,
      factoryName,
      banner,
      bodyHtml: renderWeighmentSlipBody(weighment, mode),
      preheader: `${weighment.vehicle_number} · Net ${formatNumber(weighment.net)} kg`,
    }),
    text: [
      factoryName,
      title,
      ...(banner ? [`${banner.title}: ${banner.lines.join(" ")}`] : []),
      "",
      weighmentTextSummary(weighment, mode),
    ].join("\n"),
  };
}

export function renderPlateCorrectionEmail({
  factoryName,
  target,
  record,
  oldPlate,
  newPlate,
  reason,
  actor,
  linkedWeighments = [],
}: {
  factoryName: string;
  target: "entries" | "weighments";
  record: Entry | Weighment;
  oldPlate: string | null;
  newPlate: string;
  reason: string;
  actor: EmailActor;
  linkedWeighments?: Weighment[];
}): EmailContent {
  const label = target === "entries" ? `Entry #${record.id}` : `Weighment Slip #${record.id}`;
  const plateLine = oldPlate ? `${oldPlate} → ${newPlate}` : `Updated to ${newPlate}`;
  const bannerLines = [
    `Plate: ${plateLine}`,
    `By: ${formatActor(actor)}`,
    `Reason: ${reason}`,
    ...(linkedWeighments.length > 0
      ? [
          `Linked weighment${linkedWeighments.length === 1 ? "" : "s"} after reconciliation: ${linkedWeighments.map((w) => `#${w.id}`).join(", ")}`,
        ]
      : []),
  ];

  const primaryHtml =
    target === "entries"
      ? renderEntrySlipBody(record as Entry, "automatic")
      : renderWeighmentSlipBody(record as Weighment, "automatic");

  const linkedHtml = linkedWeighments
    .map(
      (
        weighment,
      ) => `<div style="margin-top:16px;padding-top:14px;border-top:2px solid ${COLOR.edge};">
        <div style="font-size:12px;font-weight:700;color:${COLOR.matcha};margin-bottom:8px;">Linked Weighment Slip #${weighment.id}</div>
        ${renderWeighmentSlipBody(weighment, "automatic")}
      </div>`,
    )
    .join("");

  return {
    subject: `[${factoryName}] Plate corrected · ${label} (${plateLine})`,
    html: renderShell({
      title: `Plate Corrected — ${label}`,
      subtitle: `Automatic ${target === "entries" ? "Entry" : "Weighment"} · Updated ${formatIstDateTime(record.updated_at)}`,
      factoryName,
      banner: {
        title: "Plate correction",
        tone: "warning",
        lines: bannerLines,
      },
      bodyHtml: `${primaryHtml}${linkedHtml}`,
      preheader: `${label} plate corrected: ${plateLine}`,
    }),
    text: [
      factoryName,
      `Plate Corrected — ${label}`,
      ...bannerLines,
      "",
      target === "entries"
        ? entryTextSummary(record as Entry, "automatic")
        : weighmentTextSummary(record as Weighment, "automatic"),
      ...linkedWeighments.map((w) => `\nLinked ${weighmentTextSummary(w, "automatic")}`),
    ].join("\n"),
  };
}

export function renderVoidSlipEmail({
  factoryName,
  target,
  mode,
  record,
  reason,
  actor,
}: {
  factoryName: string;
  target: "entries" | "weighments";
  mode: OperationalMode;
  record: Entry | Weighment;
  reason: string;
  actor: EmailActor;
}): EmailContent {
  const label = target === "entries" ? `Entry #${record.id}` : `Weighment Slip #${record.id}`;
  const bannerLines = [`By: ${formatActor(actor)}`, `Reason: ${reason}`];
  const bodyHtml =
    target === "entries"
      ? renderEntrySlipBody(record as Entry, mode)
      : renderWeighmentSlipBody(record as Weighment, mode);

  return {
    subject: `[${factoryName}] Voided · ${label} (${record.vehicle_number})`,
    html: renderShell({
      title: `Voided — ${label}`,
      subtitle: `${capitalize(mode)} ${target === "entries" ? "Entry" : "Weighment"} · ${formatIstDateTime(record.updated_at)}`,
      factoryName,
      banner: {
        title: "Record marked as void",
        tone: "danger",
        lines: bannerLines,
      },
      bodyHtml,
      preheader: `${label} (${record.vehicle_number}) was marked as void`,
    }),
    text: [
      factoryName,
      `Voided — ${label}`,
      ...bannerLines,
      "",
      target === "entries"
        ? entryTextSummary(record as Entry, mode)
        : weighmentTextSummary(record as Weighment, mode),
    ].join("\n"),
  };
}
