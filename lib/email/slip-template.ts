import type { OperationalMode } from "@/lib/rbac";
import type { RecordChange } from "@/lib/schemas/changes/record-change";
import { entryCreator, type Entry } from "@/lib/schemas/entries";
import type { User } from "@/lib/schemas/users";
import type { Weighment } from "@/lib/schemas/weighments";
import { partnerDirection, weighmentCreator, weighmentSide } from "@/lib/schemas/weighments/sides";
import { formatNumber } from "@/lib/utils";

const MAX_EMAIL_PHOTOS = 6;
const PHOTO_COLUMNS = 2;

const GOOGLE_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700;800&family=Manrope:wght@600;700;800&display=swap";

const FONT = {
  heading:
    "'Manrope','Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
  sans: "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
  mono: "'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace",
} as const;

const COLOR = {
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

interface PhotoItem {
  url: string;
  caption: string;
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
  return `<span style="display:inline-block;padding:3px 9px;border:1px solid ${border};border-radius:999px;background:${bg};color:${color};font-family:${FONT.sans};font-size:11px;font-weight:600;line-height:1.25;margin-left:4px;white-space:nowrap;">${escapeHtml(label)}</span>`;
}

function renderModePill(mode: OperationalMode): string {
  return mode === "automatic"
    ? renderPill("Automatic", COLOR.matcha, COLOR.matchaBg, COLOR.matchaBorder)
    : renderPill("Manual", COLOR.ink, COLOR.chipBg, COLOR.border);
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
  return renderPill(capitalize(type), COLOR.muted, COLOR.chipBg, COLOR.border);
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
        `<div style="margin-top:4px;font-family:${FONT.sans};font-size:13px;line-height:1.45;color:${COLOR.ink};">${escapeHtml(line)}</div>`,
    )
    .join("");

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px 0;border:1px solid ${palette.border};border-radius:8px;background:${palette.bg};">
    <tr>
      <td style="padding:12px 14px;">
        <div style="font-family:${FONT.heading};font-size:12px;font-weight:700;color:${palette.color};">${escapeHtml(banner.title)}</div>
        ${lines}
      </td>
    </tr>
  </table>`;
}

function renderHeroStrip({
  vehicleNumber,
  reference,
  mode,
  type,
}: {
  vehicleNumber: string;
  reference: string;
  mode: OperationalMode;
  type: Entry["type"] | Weighment["type"];
}): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.surface};border:1px solid ${COLOR.line};border-radius:8px;margin:0 0 16px 0;">
    <tr>
      <td class="stack-col" valign="middle" style="padding:14px 16px;">
        <div style="font-family:${FONT.sans};font-size:11px;font-weight:500;color:${COLOR.muted};">Vehicle plate</div>
        <div style="margin-top:2px;font-family:${FONT.mono};font-size:22px;font-weight:800;letter-spacing:0.04em;line-height:1.2;color:${COLOR.ink};font-variant-numeric:tabular-nums;">${escapeHtml(vehicleNumber)}</div>
        <div style="margin-top:4px;font-family:${FONT.sans};font-size:12px;color:${COLOR.muted};">${escapeHtml(reference)}</div>
      </td>
      <td class="stack-col stack-align-left" align="right" valign="middle" style="padding:14px 16px;white-space:nowrap;">
        ${renderModePill(mode)}${renderTypePill(type)}
      </td>
    </tr>
  </table>`;
}

function renderPhotos(items: PhotoItem[], heading: string): string {
  const safeItems = items
    .map((item) => {
      const url = safeHttpUrl(item.url);
      return url ? { url, caption: item.caption } : null;
    })
    .filter((item): item is PhotoItem => item !== null);
  if (safeItems.length === 0) return "";

  const shown = safeItems.slice(0, MAX_EMAIL_PHOTOS);
  const remaining = safeItems.length - shown.length;
  const rows: string[] = [];

  for (let i = 0; i < shown.length; i += PHOTO_COLUMNS) {
    const cells: string[] = [];
    for (let j = 0; j < PHOTO_COLUMNS; j += 1) {
      const photo = shown[i + j];
      const padRight = j === 0 ? "8px" : "0";
      const padLeft = j === 1 ? "8px" : "0";
      if (photo) {
        const escaped = escapeHtml(photo.url);
        cells.push(
          `<td class="stack-col photo-cell" width="50%" valign="top" style="padding:0 ${padRight} 12px ${padLeft};">
            <a href="${escaped}" target="_blank" rel="noopener noreferrer" style="display:block;text-decoration:none;border:1px solid ${COLOR.line};border-radius:8px;overflow:hidden;background:${COLOR.surface};">
              <img src="${escaped}" alt="${escapeHtml(photo.caption)}" width="260" style="display:block;width:100%;max-width:260px;height:auto;border:0;" />
              <div style="padding:6px 10px;font-family:${FONT.sans};font-size:11px;font-weight:500;color:${COLOR.muted};border-top:1px solid ${COLOR.line};background:${COLOR.card};">${escapeHtml(photo.caption)}</div>
            </a>
          </td>`,
        );
      } else {
        cells.push(
          `<td class="stack-col" width="50%" style="padding:0 ${padRight} 12px ${padLeft};"></td>`,
        );
      }
    }
    rows.push(`<tr>${cells.join("")}</tr>`);
  }

  const extraNote =
    remaining > 0
      ? `<div style="font-family:${FONT.sans};font-size:12px;color:${COLOR.muted};margin-top:2px;">+${remaining} more photo${remaining === 1 ? "" : "s"} recorded.</div>`
      : "";

  return `<div style="margin-top:18px;padding-top:16px;border-top:1px solid ${COLOR.line};">
    <div style="font-family:${FONT.heading};font-size:13px;font-weight:700;color:${COLOR.ink};margin-bottom:10px;">${escapeHtml(heading)} <span style="font-weight:500;color:${COLOR.muted};">(${safeItems.length})</span></div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join("")}</table>
    ${extraNote}
  </div>`;
}

function renderEntryPairing(entry: Entry): string {
  const { weighment } = entry;
  if (weighment === null) return "";

  const pairedDirection = partnerDirection(weighment, entry.id);
  const paired = weighmentSide(weighment, pairedDirection);
  const pairedAccent = pairedDirection === "in" ? COLOR.matcha : COLOR.terracotta;
  const pairedLabel = pairedDirection === "in" ? "Paired in entry" : "Paired out entry";

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;border:1px solid ${COLOR.line};border-radius:8px;overflow:hidden;">
    <tr>
      <td class="stack-col" width="30%" valign="top" style="padding:12px 14px;border-right:1px solid ${COLOR.line};background:${COLOR.surface};">
        <div style="font-family:${FONT.sans};font-size:11px;font-weight:500;color:${COLOR.muted};">Linked weighment</div>
        <div style="margin-top:3px;font-family:${FONT.mono};font-size:16px;font-weight:700;color:${COLOR.ink};font-variant-numeric:tabular-nums;">#${weighment.id}</div>
        <div style="margin-top:4px;">${renderTypePill(weighment.type)}</div>
      </td>
      <td class="stack-col stack-divider-top" width="38%" valign="top" style="padding:12px 14px;border-right:1px solid ${COLOR.line};background:${COLOR.card};">
        <div style="font-family:${FONT.heading};font-size:11px;font-weight:700;color:${pairedAccent};">${pairedLabel} <span style="font-family:${FONT.mono};font-weight:600;color:${COLOR.muted};">#${paired.entryId}</span></div>
        <div style="margin-top:3px;font-family:${FONT.mono};font-size:13px;font-weight:700;color:${COLOR.ink};font-variant-numeric:tabular-nums;">${formatNumber(paired.weight)} kg</div>
        <div style="margin-top:2px;font-family:${FONT.sans};font-size:12px;color:${COLOR.ink};">#${paired.center.id} ${escapeHtml(paired.center.name)}</div>
        <div style="margin-top:2px;font-family:${FONT.mono};font-size:11px;color:${COLOR.muted};font-variant-numeric:tabular-nums;">${escapeHtml(formatIstDateTime(paired.time))}</div>
      </td>
      <td class="stack-col stack-divider-top" width="32%" valign="top" style="padding:12px 14px;background:${COLOR.matchaBg};">
        <div style="font-family:${FONT.heading};font-size:11px;font-weight:700;color:${COLOR.matcha};">Net weight</div>
        <div style="margin-top:2px;font-family:${FONT.mono};font-size:18px;font-weight:800;color:${COLOR.matcha};font-variant-numeric:tabular-nums;">${formatNumber(weighment.net)} <span style="font-size:11px;font-weight:700;">kg</span></div>
        <div style="margin-top:2px;font-family:${FONT.mono};font-size:10px;color:${COLOR.muted};font-variant-numeric:tabular-nums;">Gross ${formatNumber(weighment.gross)} − Tare ${formatNumber(weighment.tare)} kg</div>
      </td>
    </tr>
  </table>`;
}

function formatChangeAction(action: RecordChange["action"]): {
  label: string;
  color: string;
  bg: string;
  border: string;
} {
  if (action === "void") {
    return {
      label: "Void",
      color: COLOR.terracotta,
      bg: COLOR.terracottaBg,
      border: COLOR.terracottaBorder,
    };
  }
  if (action === "split") {
    return {
      label: "Split",
      color: COLOR.muted,
      bg: COLOR.chipBg,
      border: COLOR.border,
    };
  }
  return {
    label: "Plate correction",
    color: COLOR.amber,
    bg: COLOR.amberBg,
    border: COLOR.amberBorder,
  };
}

function changeDetailText(change: RecordChange): string[] {
  const details: string[] = [];
  if (change.old_vehicle_number || change.new_vehicle_number) {
    details.push(
      `Plate: ${change.old_vehicle_number ?? "None"} → ${change.new_vehicle_number ?? "None"}`,
    );
  }
  if (change.weighment_id !== change.new_weighment_id) {
    const from = change.weighment_id ? `#${change.weighment_id}` : "Unlinked";
    const to = change.new_weighment_id ? `#${change.new_weighment_id}` : "Unlinked";
    details.push(`Weighment: ${from} → ${to}`);
  }
  return details;
}

function renderChangeHistory(changes: RecordChange[]): string {
  if (changes.length === 0) return "";

  const rows = changes
    .map((change, index) => {
      const badge = formatChangeAction(change.action);
      const borderTop = index > 0 ? `border-top:1px solid ${COLOR.line};` : "";
      const details = changeDetailText(change)
        .map(
          (line) =>
            `<div style="margin-top:3px;font-family:${FONT.mono};font-size:11px;font-weight:600;color:${COLOR.ink};font-variant-numeric:tabular-nums;">${escapeHtml(line)}</div>`,
        )
        .join("");

      return `<tr>
        <td style="padding:10px 14px;${borderTop}background:${COLOR.card};">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td valign="middle">${renderPill(badge.label, badge.color, badge.bg, badge.border).replace("margin-left:4px;", "")} <span style="font-family:${FONT.mono};font-size:11px;color:${COLOR.muted};margin-left:6px;font-variant-numeric:tabular-nums;">Entry #${change.entry_id}</span></td>
              <td align="right" valign="middle" style="font-family:${FONT.mono};font-size:11px;color:${COLOR.muted};white-space:nowrap;font-variant-numeric:tabular-nums;">${escapeHtml(formatIstDateTime(change.created_at))}</td>
            </tr>
          </table>
          ${details}
          <div style="margin-top:4px;font-family:${FONT.sans};font-size:12px;line-height:1.45;color:${COLOR.ink};">${escapeHtml(change.reason)}</div>
          <div style="margin-top:3px;font-family:${FONT.sans};font-size:11px;color:${COLOR.muted};">By ${escapeHtml(change.actor_name)} (@${escapeHtml(change.actor_username)}, ${escapeHtml(capitalize(change.actor_role))})</div>
        </td>
      </tr>`;
    })
    .join("");

  return `<div style="margin-top:18px;padding-top:16px;border-top:1px solid ${COLOR.line};">
    <div style="font-family:${FONT.heading};font-size:13px;font-weight:700;color:${COLOR.ink};margin-bottom:10px;">Change history <span style="font-weight:500;color:${COLOR.muted};">(${changes.length})</span></div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${COLOR.line};border-radius:8px;overflow:hidden;">${rows}</table>
  </div>`;
}

function renderEntrySlipBody(entry: Entry, mode: OperationalMode): string {
  const creator = entryCreator(entry);
  const weightColor = entry.type === "out" ? COLOR.terracotta : COLOR.matcha;
  const weightBg = entry.type === "out" ? COLOR.terracottaBg : COLOR.matchaBg;
  const weightBorder = entry.type === "out" ? COLOR.terracottaBorder : COLOR.matchaBorder;
  const creatorRow = creator
    ? `<tr>
        <td colspan="2" style="padding:10px 14px;border-top:1px solid ${COLOR.line};font-family:${FONT.sans};font-size:12px;color:${COLOR.muted};background:${COLOR.surface};">
          Recorded by <strong style="color:${COLOR.ink};">#${creator.id} ${escapeHtml(creator.name)}</strong> (@${escapeHtml(creator.username)}, ${escapeHtml(capitalize(creator.role))})
        </td>
      </tr>`
    : "";

  return `${renderHeroStrip({
    vehicleNumber: entry.vehicle_number,
    reference: `Entry #${entry.id}`,
    mode,
    type: entry.type,
  })}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${COLOR.line};border-radius:8px;overflow:hidden;margin:0 0 16px 0;">
    <tr>
      <td class="stack-col" width="50%" valign="top" style="padding:12px 14px;border-right:1px solid ${COLOR.line};">
        <div style="font-family:${FONT.sans};font-size:11px;font-weight:500;color:${COLOR.muted};">Scale center</div>
        <div style="margin-top:3px;font-family:${FONT.sans};font-size:14px;font-weight:600;color:${COLOR.ink};">#${entry.center_id} ${escapeHtml(entry.center_name)}</div>
      </td>
      <td class="stack-col stack-divider-top" width="50%" valign="top" style="padding:12px 14px;">
        <div style="font-family:${FONT.sans};font-size:11px;font-weight:500;color:${COLOR.muted};">Recorded at</div>
        <div style="margin-top:3px;font-family:${FONT.mono};font-size:13px;font-weight:600;color:${COLOR.ink};font-variant-numeric:tabular-nums;">${escapeHtml(formatIstDateTime(entry.created_at))}</div>
      </td>
    </tr>
    ${creatorRow}
  </table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${weightBg};border:1px solid ${weightBorder};border-radius:8px;">
    <tr>
      <td style="padding:14px 16px;">
        <div style="font-family:${FONT.heading};font-size:12px;font-weight:700;color:${weightColor};">Recorded scale weight</div>
        <div style="margin-top:2px;font-family:${FONT.mono};font-size:28px;font-weight:800;line-height:1.15;color:${weightColor};font-variant-numeric:tabular-nums;">${formatNumber(entry.weight)} <span style="font-size:13px;font-weight:700;">kg</span></div>
      </td>
      <td align="right" valign="middle" style="padding:14px 16px;font-family:${FONT.sans};font-size:12px;font-weight:600;color:${weightColor};white-space:nowrap;">
        ${escapeHtml(capitalize(entry.type))} entry
      </td>
    </tr>
  </table>
  ${renderEntryPairing(entry)}
  ${renderPhotos(
    entry.images.map((url, idx) => ({ url, caption: `Photo ${idx + 1}` })),
    "Scale capture evidence",
  )}`;
}

function renderWeighmentSideCell(
  weighment: Weighment,
  direction: "in" | "out",
  className: string,
  cellStyle: string,
): string {
  const side = weighmentSide(weighment, direction);
  const creator = weighmentCreator(weighment, direction);
  const accent = direction === "in" ? COLOR.matcha : COLOR.terracotta;
  const label = direction === "in" ? "Scale in" : "Scale out";
  const creatorLine = creator
    ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid ${COLOR.line};font-family:${FONT.sans};font-size:11px;color:${COLOR.muted};">By ${escapeHtml(creator.name)} (@${escapeHtml(creator.username)})</div>`
    : "";

  return `<td class="${className}" width="50%" valign="top" style="${cellStyle}">
    <div style="font-family:${FONT.heading};font-size:12px;font-weight:700;color:${accent};">${label} <span style="font-family:${FONT.mono};font-weight:600;color:${COLOR.muted};">#${side.entryId}</span></div>
    <div style="margin-top:6px;font-family:${FONT.mono};font-size:13px;font-weight:700;color:${COLOR.ink};font-variant-numeric:tabular-nums;">${formatNumber(side.weight)} kg</div>
    <div style="margin-top:3px;font-family:${FONT.sans};font-size:13px;font-weight:500;color:${COLOR.ink};">#${side.center.id} ${escapeHtml(side.center.name)}</div>
    <div style="margin-top:2px;font-family:${FONT.mono};font-size:11px;color:${COLOR.muted};font-variant-numeric:tabular-nums;">${escapeHtml(formatIstDateTime(side.time))}</div>
    ${creatorLine}
  </td>`;
}

function renderWeighmentSlipBody(weighment: Weighment, mode: OperationalMode): string {
  const photos: PhotoItem[] = [
    ...weighment.in_images.map((url, idx) => ({ url, caption: `In · Photo ${idx + 1}` })),
    ...weighment.out_images.map((url, idx) => ({ url, caption: `Out · Photo ${idx + 1}` })),
  ];

  return `${renderHeroStrip({
    vehicleNumber: weighment.vehicle_number,
    reference: `Entries #${weighment.in_entry_id} → #${weighment.out_entry_id}`,
    mode,
    type: weighment.type,
  })}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${COLOR.line};border-radius:8px;overflow:hidden;margin:0 0 16px 0;">
    <tr>
      ${renderWeighmentSideCell(
        weighment,
        "in",
        "stack-col",
        `padding:14px 16px;border-right:1px solid ${COLOR.line};background:${COLOR.card};`,
      )}
      ${renderWeighmentSideCell(
        weighment,
        "out",
        "stack-col stack-divider-top",
        `padding:14px 16px;background:${COLOR.card};`,
      )}
    </tr>
  </table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${COLOR.border};border-radius:8px;overflow:hidden;">
    <tr>
      <td class="stack-col" width="32%" valign="top" style="padding:14px 16px;border-right:1px solid ${COLOR.line};background:${COLOR.surface};">
        <div style="font-family:${FONT.sans};font-size:11px;font-weight:500;color:${COLOR.muted};">Gross weight</div>
        <div style="margin-top:3px;font-family:${FONT.mono};font-size:18px;font-weight:700;color:${COLOR.ink};font-variant-numeric:tabular-nums;">${formatNumber(weighment.gross)} <span style="font-size:11px;font-weight:600;color:${COLOR.muted};">kg</span></div>
      </td>
      <td class="stack-col stack-divider-top" width="32%" valign="top" style="padding:14px 16px;border-right:1px solid ${COLOR.line};background:${COLOR.surface};">
        <div style="font-family:${FONT.sans};font-size:11px;font-weight:500;color:${COLOR.muted};">Tare weight</div>
        <div style="margin-top:3px;font-family:${FONT.mono};font-size:18px;font-weight:700;color:${COLOR.ink};font-variant-numeric:tabular-nums;">${formatNumber(weighment.tare)} <span style="font-size:11px;font-weight:600;color:${COLOR.muted};">kg</span></div>
      </td>
      <td class="stack-col stack-divider-top" width="36%" valign="top" style="padding:14px 16px;background:${COLOR.matchaBg};">
        <div style="font-family:${FONT.heading};font-size:11px;font-weight:700;color:${COLOR.matcha};">Net weight</div>
        <div style="margin-top:2px;font-family:${FONT.mono};font-size:24px;font-weight:800;line-height:1.15;color:${COLOR.matcha};font-variant-numeric:tabular-nums;">${formatNumber(weighment.net)} <span style="font-size:12px;font-weight:700;">kg</span></div>
      </td>
    </tr>
  </table>
  ${renderPhotos(photos, "Transit evidence")}`;
}

function renderShell({
  docTitle,
  docRef,
  timestamp,
  factoryName,
  accentColor = COLOR.matcha,
  banner,
  bodyHtml,
  preheader,
}: {
  docTitle: string;
  docRef: string;
  timestamp: string;
  factoryName: string;
  accentColor?: string;
  banner?: BannerSpec;
  bodyHtml: string;
  preheader: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(`${docTitle} ${docRef}`)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="${GOOGLE_FONTS_URL}" rel="stylesheet" />
    <style>
      @media only screen and (max-width: 600px) {
        .email-wrap { padding: 12px 8px !important; }
        .email-pad { padding: 16px !important; }
        .stack-col { display: block !important; width: 100% !important; box-sizing: border-box !important; border-right: 0 !important; }
        .stack-divider-top { border-top: 1px solid ${COLOR.line} !important; }
        .stack-align-left { text-align: left !important; padding-top: 0 !important; }
        .photo-cell { padding-left: 0 !important; padding-right: 0 !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:${COLOR.canvas};font-family:${FONT.sans};color:${COLOR.ink};-webkit-font-smoothing:antialiased;">
    <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="email-wrap" style="background:${COLOR.canvas};padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${COLOR.card};border:1px solid ${COLOR.border};border-radius:12px;overflow:hidden;">
            <tr>
              <td height="4" style="height:4px;line-height:4px;font-size:0;background:${accentColor};">&nbsp;</td>
            </tr>
            <tr>
              <td class="email-pad" style="padding:18px 24px 14px 24px;border-bottom:1px solid ${COLOR.line};">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td class="stack-col" valign="middle" style="padding-right:12px;">
                      <table role="presentation" cellpadding="0" cellspacing="0">
                        <tr>
                          <td width="32" height="32" align="center" valign="middle" style="width:32px;height:32px;border-radius:7px;background:${COLOR.matcha};color:#ffffff;font-family:${FONT.heading};font-size:16px;font-weight:800;line-height:32px;">M</td>
                          <td valign="middle" style="padding-left:10px;">
                            <div style="font-family:${FONT.heading};font-size:16px;font-weight:800;line-height:1.2;color:${COLOR.ink};">${escapeHtml(factoryName)}</div>
                            <div style="font-family:${FONT.sans};font-size:11px;font-weight:500;line-height:1.3;color:${COLOR.muted};">Mesto Automations</div>
                          </td>
                        </tr>
                      </table>
                    </td>
                    <td class="stack-col stack-align-left" align="right" valign="middle" style="white-space:nowrap;">
                      <div style="font-family:${FONT.heading};font-size:14px;font-weight:700;line-height:1.25;color:${COLOR.ink};">${escapeHtml(docTitle)} <span style="font-family:${FONT.mono};color:${accentColor};font-variant-numeric:tabular-nums;">${escapeHtml(docRef)}</span></div>
                      <div style="margin-top:2px;font-family:${FONT.mono};font-size:11px;color:${COLOR.muted};font-variant-numeric:tabular-nums;">${escapeHtml(timestamp)}</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td class="email-pad" style="padding:20px 24px;">
                ${banner ? renderBanner(banner) : ""}
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:12px 24px;border-top:1px solid ${COLOR.line};background:${COLOR.surface};font-family:${FONT.sans};font-size:11px;line-height:1.45;color:${COLOR.muted};">
                Automated notification from Mesto Automations for ${escapeHtml(factoryName)}. Timestamps shown in IST (Asia/Kolkata).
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
  const pairing = entry.weighment
    ? (() => {
        const pairedDirection = partnerDirection(entry.weighment, entry.id);
        const paired = weighmentSide(entry.weighment, pairedDirection);
        return [
          `Linked weighment: #${entry.weighment.id} (${capitalize(entry.weighment.type)})`,
          `Paired ${pairedDirection} entry: #${paired.entryId} · #${paired.center.id} ${paired.center.name} (${formatNumber(paired.weight)} kg, ${formatIstDateTime(paired.time)})`,
          `Net: ${formatNumber(entry.weighment.net)} kg (Gross ${formatNumber(entry.weighment.gross)} - Tare ${formatNumber(entry.weighment.tare)} kg)`,
        ];
      })()
    : [];
  return [
    `Entry #${entry.id} (${capitalize(mode)}, ${capitalize(entry.type)})`,
    `Vehicle: ${entry.vehicle_number}`,
    `Center: #${entry.center_id} ${entry.center_name}`,
    `Weight: ${formatNumber(entry.weight)} kg`,
    `Time: ${formatIstDateTime(entry.created_at)}`,
    ...(creator ? [`Recorded by: ${formatActor(creator)}`] : []),
    ...pairing,
  ].join("\n");
}

function changeHistoryTextSummary(changes: RecordChange[]): string {
  if (changes.length === 0) return "";
  const lines = changes.map((change) => {
    const badge = formatChangeAction(change.action);
    const details = changeDetailText(change);
    return [
      `- ${badge.label} (Entry #${change.entry_id}, ${formatIstDateTime(change.created_at)})`,
      ...details.map((line) => `  ${line}`),
      `  Reason: ${change.reason}`,
      `  By: ${change.actor_name} (@${change.actor_username}, ${capitalize(change.actor_role)})`,
    ].join("\n");
  });
  return `\n\nChange history (${changes.length}):\n${lines.join("\n")}`;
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
  const subject = `[${factoryName}] Entry #${entry.id} · ${entry.vehicle_number} (${formatNumber(entry.weight)} kg)`;
  return {
    subject,
    html: renderShell({
      docTitle: "Entry slip",
      docRef: `#${entry.id}`,
      timestamp: formatIstDateTime(entry.created_at),
      factoryName,
      bodyHtml: renderEntrySlipBody(entry, mode),
      preheader: `${entry.vehicle_number} · ${formatNumber(entry.weight)} kg at ${entry.center_name}`,
    }),
    text: `${factoryName}\nEntry Slip #${entry.id}\n\n${entryTextSummary(entry, mode)}`,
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
  const subject = `[${factoryName}] Weighment #${weighment.id} · ${weighment.vehicle_number} (Net ${formatNumber(weighment.net)} kg)`;
  return {
    subject,
    html: renderShell({
      docTitle: "Weighment slip",
      docRef: `#${weighment.id}`,
      timestamp: formatIstDateTime(weighment.created_at),
      factoryName,
      banner,
      bodyHtml: renderWeighmentSlipBody(weighment, mode),
      preheader: `${weighment.vehicle_number} · Net ${formatNumber(weighment.net)} kg`,
    }),
    text: [
      factoryName,
      `Weighment Slip #${weighment.id}`,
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
      (weighment) =>
        `<div style="margin-top:20px;padding-top:16px;border-top:1px solid ${COLOR.border};">
          <div style="font-family:${FONT.heading};font-size:14px;font-weight:700;color:${COLOR.matcha};margin-bottom:10px;">Linked Weighment Slip #${weighment.id}</div>
          ${renderWeighmentSlipBody(weighment, "automatic")}
        </div>`,
    )
    .join("");

  return {
    subject: `[${factoryName}] Plate corrected · ${label} (${plateLine})`,
    html: renderShell({
      docTitle: target === "entries" ? "Entry slip" : "Weighment slip",
      docRef: `#${record.id}`,
      timestamp: formatIstDateTime(record.updated_at),
      factoryName,
      accentColor: COLOR.amberAccent,
      banner: {
        title: "Plate correction",
        tone: "warning",
        lines: bannerLines,
      },
      bodyHtml: `${primaryHtml}${linkedHtml}${renderChangeHistory(record.changes)}`,
      preheader: `${label} plate corrected: ${plateLine}`,
    }),
    text:
      [
        factoryName,
        `Plate Corrected — ${label}`,
        ...bannerLines,
        "",
        target === "entries"
          ? entryTextSummary(record as Entry, "automatic")
          : weighmentTextSummary(record as Weighment, "automatic"),
        ...linkedWeighments.map((w) => `\nLinked ${weighmentTextSummary(w, "automatic")}`),
      ].join("\n") + changeHistoryTextSummary(record.changes),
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
      docTitle: target === "entries" ? "Entry slip" : "Weighment slip",
      docRef: `#${record.id}`,
      timestamp: formatIstDateTime(record.updated_at),
      factoryName,
      accentColor: COLOR.terracotta,
      banner: {
        title: "Record marked as void",
        tone: "danger",
        lines: bannerLines,
      },
      bodyHtml: `${bodyHtml}${renderChangeHistory(record.changes)}`,
      preheader: `${label} (${record.vehicle_number}) was marked as void`,
    }),
    text:
      [
        factoryName,
        `Voided — ${label}`,
        ...bannerLines,
        "",
        target === "entries"
          ? entryTextSummary(record as Entry, mode)
          : weighmentTextSummary(record as Weighment, mode),
      ].join("\n") + changeHistoryTextSummary(record.changes),
  };
}
