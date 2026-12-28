import type { OperationalMode } from "@/lib/rbac";
import type { Entry } from "@/lib/schemas/entries";
import type { Weighment } from "@/lib/schemas/weighments";
import {
  COLOR,
  escapeHtml,
  FONT,
  GOOGLE_FONTS_URL,
  MAX_EMAIL_PHOTOS,
  PHOTO_COLUMNS,
  capitalize,
  safeHttpUrl,
  type BannerSpec,
  type PhotoItem,
} from "./format";

export function renderPill(
  label: string,
  color: string,
  bg: string,
  border: string,
  gapLeft = true,
): string {
  const margin = gapLeft ? "margin-left:4px;" : "";
  return `<span style="display:inline-block;padding:3px 9px;border:1px solid ${border};border-radius:999px;background:${bg};color:${color};font-family:${FONT.sans};font-size:11px;font-weight:600;line-height:1.25;${margin}white-space:nowrap;">${escapeHtml(label)}</span>`;
}

export function renderModePill(mode: OperationalMode): string {
  return mode === "automatic"
    ? renderPill("Automatic", COLOR.matcha, COLOR.matchaBg, COLOR.matchaBorder)
    : renderPill("Manual", COLOR.ink, COLOR.chipBg, COLOR.border);
}

export function renderTypePill(type: Entry["type"] | Weighment["type"]): string {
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

export function renderBanner(banner: BannerSpec): string {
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

export function renderHeroStrip({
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

function renderPhotoCell(photo: PhotoItem | undefined, indexInRow: number): string {
  const padRight = indexInRow === 0 ? "8px" : "0";
  const padLeft = indexInRow === 1 ? "8px" : "0";
  if (!photo) {
    return `<td class="stack-col" width="50%" style="padding:0 ${padRight} 12px ${padLeft};"></td>`;
  }
  const escaped = escapeHtml(photo.url);
  return `<td class="stack-col photo-cell" width="50%" valign="top" style="padding:0 ${padRight} 12px ${padLeft};">
    <a href="${escaped}" target="_blank" rel="noopener noreferrer" style="display:block;text-decoration:none;border:1px solid ${COLOR.line};border-radius:8px;overflow:hidden;background:${COLOR.surface};">
      <img src="${escaped}" alt="${escapeHtml(photo.caption)}" width="260" style="display:block;width:100%;max-width:260px;height:auto;border:0;" />
      <div style="padding:6px 10px;font-family:${FONT.sans};font-size:11px;font-weight:500;color:${COLOR.muted};border-top:1px solid ${COLOR.line};background:${COLOR.card};">${escapeHtml(photo.caption)}</div>
    </a>
  </td>`;
}

export function renderPhotos(items: PhotoItem[], heading: string): string {
  const safeItems = items.flatMap((item) => {
    const url = safeHttpUrl(item.url);
    return url ? [{ url, caption: item.caption }] : [];
  });
  if (safeItems.length === 0) return "";

  const shown = safeItems.slice(0, MAX_EMAIL_PHOTOS);
  const remaining = safeItems.length - shown.length;
  const rows: string[] = [];

  for (let i = 0; i < shown.length; i += PHOTO_COLUMNS) {
    const cells = Array.from({ length: PHOTO_COLUMNS }, (_, j) => renderPhotoCell(shown[i + j], j));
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

export function renderShell({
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
