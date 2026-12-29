# Email notifications

The app sends transactional emails about weighbridge records to one address per factory. There are no emails for accounts, passwords, API keys or support requests.

Files: `lib/email/index.ts` (sending), `lib/email/notifications.ts` (triggers and data), `lib/email/slip-template.ts` (whole messages), `lib/email/sections.ts` (record bodies and text), `lib/email/components.ts` (HTML pieces and page shell), `lib/email/format.ts` (constants and formatting).

## 1. Summary

| Email | Trigger | Sent when | Subject |
| --- | --- | --- | --- |
| Entry slip | `POST /api/entries/automatic` (201 only), `POST /api/entries/manual` | every new entry | `[Factory] Entry #101 · MH12AB1028 (7,210 kg)` |
| Weighment slip, "Weighment linked" | the same two | right after the entry slip, when the entry is in a weighment | `[Factory] Weighment #77 · MH12AB1028 (Net 11,240 kg)` |
| Weighment slip | `POST /api/weighments/manual` | every new manual weighment (one email, none per entry) | same as above |
| Plate correction | `PATCH /api/entries/automatic`, `PATCH /api/weighments/automatic` | every correction | `[Factory] Plate corrected · Entry #101 (MH12AB1000 → MH12AB1028)` or `… · Weighment Slip #77 (…)` |
| Void | the four `/void` routes | every void | `[Factory] Voided · Entry #101 (MH12AB1028)` or `… · Weighment Slip #77 (…)` |

Recipient of all: the single address in `factories.email`. When it is null or empty nothing is sent and nothing is logged. There is no per-user, per-center or per-event setting.

Not emailed: a device replay (200), a rejected request, support requests, dashboard figures.

## 2. Sending: `lib/email/index.ts`

`sendEmail({ to, subject, html, text, replyTo })` sends through Resend (`resend.emails.send`), with `from` = `RESEND_FROM_EMAIL`. No caller sets `replyTo`. The client is created on first use from `RESEND_API_KEY`. Both variables are declared in `env.ts`.

A provider error becomes `Error("Resend failed to send email: <provider message>")`. There are no retries, attachments, tags or idempotency keys.

PORT: uses the `resend` npm SDK (plain HTTPS underneath) and `server-only`.

## 3. Scheduling: `lib/email/notifications.ts`

`runInBackground(context, work)` runs the work after the response is sent and logs any failure as `[Email Notification] <context>`. A failed email never changes the API's answer, and nobody is told.

PORT: `after()` from `next/server` keeps the function alive past the response.

Records are re-read from the views after the write, so the email shows committed data, with `id` as the only filter. If the record isn't found, the email is skipped silently.

| Function | Factory comes from | Log context | Steps |
| --- | --- | --- | --- |
| `scheduleEntryCreatedEmail` | session (`factory`), or `factoryId` for the device route, which reads `id, name, email` first | `<mode> entry #<id>` | read entry, send entry slip, then if `entry.weighment` is set send the weighment slip |
| `scheduleManualWeighmentEmail` | session | `manual weighment #<id>` | read weighment, send |
| `schedulePlateCorrectionEmail` | session | `plate correction <entries\|weighments> #<id>` | read record; for entries also the weighments in `weighment_ids`, in parallel; send |
| `scheduleVoidEmail` | session | `void <mode> <entries\|weighments> #<id>` | read record, send |

- The entry's two emails go one after the other, to stay under Resend's free-tier rate (2 requests a second). If the first fails, the second isn't sent.
- The linked slip's banner: tone `info`, title `Weighment linked`, line `Triggered by <mode> entry #<id>.`
- The old plate in a correction email comes from the record's `changes`: the `plate_correction` with the highest id whose `new_vehicle_number` equals the new plate. If none matches, the plate line reads `Updated to <new plate>`.
- `actor` is the signed-in user; `reason` is the trimmed text from the request.

PORT: reads use the supabase-js PostgREST client against views with nested JSON (`changes`, `weighment`).

## 4. Formatting: `lib/email/format.ts`

| Helper | Output |
| --- | --- |
| `formatIstDateTime(iso)` | `Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })` plus ` IST`: `28 Dec 2026, 5:30 am IST` |
| `formatNumber` (from `lib/utils.ts`) | thousands separators in `en-US` style: `99,999,999.99` |
| `capitalize(v)` | first letter uppercased |
| `formatActor(a)` | `Jane Doe (@jane_op, Operator)` |
| `escapeHtml(v)` | escapes `& < > " '` |
| `safeHttpUrl(v)` | the parsed URL for `http:` and `https:`, else null |

`MAX_EMAIL_PHOTOS` = 6, `PHOTO_COLUMNS` = 2.

PORT: needs full ICU data for `en-IN` and `Asia/Kolkata`.

### Colours

| Token | Value | Used for |
| --- | --- | --- |
| `canvas` | `#eceeea` | page background |
| `card` | `#ffffff` | message card |
| `surface` | `#f6f7f4` | hero strip, footer, side cells |
| `ink` | `#2d312a` | main text |
| `muted` | `#5f6558` | labels |
| `line` | `#e0e3dc` | inner borders |
| `border` | `#d4d8ce` | card border |
| `matcha` / `matchaBg` / `matchaBorder` | `#4a6741` / `#eef3ec` / `#b6c8ae` | in, inbound, net, automatic, default accent |
| `terracotta` / `terracottaBg` / `terracottaBorder` | `#9c4a2d` / `#fceee9` / `#d99b84` | out, outbound, void |
| `amber` / `amberBg` / `amberBorder` | `#92400e` / `#fef3c7` / `#eab308` | plate correction |
| `amberAccent` | `#b45309` | plate-correction accent bar |
| `chipBg` | `#eef0eb` | neutral pills |

### Fonts

| Token | Stack |
| --- | --- |
| `heading` | `'Manrope','Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif` |
| `sans` | `'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif` |
| `mono` | `'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace` |

Google Fonts stylesheet: `https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700;800&family=Manrope:wght@600;700;800&display=swap`

## 5. Messages: `lib/email/slip-template.ts`

Every message has HTML and plain text. `docTitle` is `Entry slip` or `Weighment slip`; `docRef` is `#<id>`; the browser title is the two together.

| Email | Header time | Accent bar | Banner (tone, title, lines) | Body, in order | Preheader |
| --- | --- | --- | --- | --- | --- |
| Entry slip | `created_at` | matcha | none | entry body | `<plate> · <weight> kg at <center>` |
| Weighment slip | `created_at` | matcha | none, or `Weighment linked` | weighment body | `<plate> · Net <net> kg` |
| Plate correction | `updated_at` | amberAccent | warning, `Plate correction`; lines below | record body, each linked weighment's body, change history | `<label> plate corrected: <plate line>` |
| Void | `updated_at` | terracotta | danger, `Record marked as void`; `By: …`, `Reason: …` | record body, change history | `<label> (<plate>) was marked as void` |

`<label>` is `Entry #101` or `Weighment Slip #77`. Correction banner lines:

1. `Plate: <old> → <new>`, or `Plate: Updated to <new>`
2. `By: <actor>`
3. `Reason: <reason>`
4. Only with linked weighments: `Linked weighment after reconciliation: #88`, or `Linked weighments after reconciliation: #88, #89`

Change history appears only in correction and void emails.

## 6. Layout

A 600px card centred on the canvas, built from nested tables with inline styles. From top to bottom:

1. **Accent bar**, 4px.
2. **Header**: left, a 32px matcha square with a white `M`, the factory name, and `Mesto Automations` under it; right, title with reference, and the time under it.
3. **Content**: banner (if any), then the body.
4. **Footer**: `Automated notification from Mesto Automations for <factory>. Timestamps shown in IST (Asia/Kolkata).`

At 600px and below, columns stack, padding shrinks and right-aligned cells turn left.

### Entry body

1. **Hero strip**: `Vehicle plate`, the plate, `Entry #101`; right, the mode pill and type pill.
2. **Details**: `Scale center` with `#3 North Gate`; `Recorded at` with the time; for manual entries a full-width row `Recorded by #4 Jane Doe (@jane_op, Operator)`.
3. **Weight box**: `Recorded scale weight`, `7,210 kg`; right, `In entry`, `Out entry` or `Void entry`. Terracotta for `out`, matcha for everything else.
4. **Pairing** (only when paired), three cells: `Linked weighment` with `#77` and its type pill (30%); `Paired in entry #101` or `Paired out entry #102` with weight, center and time (38%); `Net weight` with `Gross … − Tare … kg` (32%).
5. **Photos**: heading `Scale capture evidence`, captions `Photo 1`, `Photo 2`, …

### Weighment body

1. **Hero strip**: reference `Entries #101 → #102`.
2. **Two sides**: `Scale in #101` (matcha) and `Scale out #102` (terracotta), each with weight, center, time, and for manual records `By Jane Doe (@jane_op)`.
3. **Totals**: `Gross weight` (32%), `Tare weight` (32%), `Net weight` (36%, matcha background).
4. **Photos**: heading `Transit evidence`, captions `In · Photo 1`, …, `Out · Photo 1`, …

### Pills

| Pill | Colours |
| --- | --- |
| `Automatic` | matcha |
| `Manual` | ink on chipBg |
| `In`, `Inbound` | matcha |
| `Out`, `Outbound` | terracotta |
| `Void`, `Split` (record type) | muted on chipBg |
| History `Void` | terracotta |
| History `Split` | muted on chipBg |
| History `Plate correction` | amber |

### Photos

Two per row, at most 6, each linking to the full image. The heading shows the total count. Beyond 6: `+1 more photo recorded.` or `+2 more photos recorded.` URLs that aren't http(s) are dropped; with none left the block is omitted. Images load from the public R2 URL; none are attached.

### Change history

Heading `Change history (N)`, in the order given by the view (newest first). Each row: action pill, `Entry #101`, time; `Plate: <old|None> → <new|None>` when either plate is set; `Weighment: #40 → #88` when the two differ (`Unlinked` for null); the reason; `By Jane Doe (@jane_op, Operator)`.

## 7. Plain-text versions

Entry slip:

```
Acme
Entry Slip #101

Entry #101 (Automatic, In)
Vehicle: MH12AB1028
Center: #3 North Gate
Weight: 18,450 kg
Time: 30 Nov 2026, 3:30 pm IST
Recorded by: Jane Doe (@jane_op, Operator)
Linked weighment: #77 (Inbound)
Paired out entry: #102 · #4 South Gate (7,210 kg, 30 Nov 2026, 4:10 pm IST)
Net: 11,240 kg (Gross 18,450 − Tare 7,210 kg)
```

`Recorded by` appears only for manual entries; the last three lines only when paired.

Weighment slip (the third line only with a banner):

```
Acme
Weighment Slip #77
Weighment linked: Triggered by automatic entry #102.

Weighment Slip #77 (Automatic, Inbound)
Vehicle: MH12AB1028
Entries: #101 -> #102
In: 30 Nov 2026, 3:30 pm IST · #3 North Gate (18,450 kg)
Out: 30 Nov 2026, 4:10 pm IST · #4 South Gate (7,210 kg)
Gross: 18,450 kg | Tare: 7,210 kg | Net: 11,240 kg
```

Plate correction:

```
Acme
Plate Corrected — Entry #101
Plate: MH12AB1000 → MH12AB1028
By: Jane Doe (@jane_op, Operator)
Reason: Camera misread the plate
Linked weighment after reconciliation: #88

<entry or weighment summary, as above>

Linked Weighment Slip #88 (Automatic, Inbound)
<rest of that weighment's summary>

Change history (1):
- Plate correction (Entry #101, 30 Nov 2026, 5:00 pm IST)
  Plate: MH12AB1000 → MH12AB1028
  Weighment: #40 → #88
  Reason: Camera misread the plate
  By: Jane Doe (@jane_op, Operator)
```

Void: `Acme`, `Voided — Weighment Slip #77`, `By: …`, `Reason: …`, a blank line, the summary, then the change history.

## 8. Exact HTML

Copied verbatim, because sizes, padding and class names define the layout. `COLOR` and `FONT` are the tokens in section 4.

### 8.1 Pieces and page shell: `lib/email/components.ts`

```ts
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

function renderModePill(mode: OperationalMode): string {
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
```

### 8.2 Record bodies, change history and text: `lib/email/sections.ts`

```ts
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

export function renderChangeHistory(changes: RecordChange[]): string {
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
              <td valign="middle">${renderPill(badge.label, badge.color, badge.bg, badge.border, false)} <span style="font-family:${FONT.mono};font-size:11px;color:${COLOR.muted};margin-left:6px;font-variant-numeric:tabular-nums;">Entry #${change.entry_id}</span></td>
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

export function renderEntrySlipBody(entry: Entry, mode: OperationalMode): string {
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

export function renderWeighmentSlipBody(weighment: Weighment, mode: OperationalMode): string {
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

export function entryTextSummary(entry: Entry, mode: OperationalMode): string {
  const creator = entryCreator(entry);
  const pairing: string[] = [];
  if (entry.weighment) {
    const pairedDirection = partnerDirection(entry.weighment, entry.id);
    const paired = weighmentSide(entry.weighment, pairedDirection);
    pairing.push(
      `Linked weighment: #${entry.weighment.id} (${capitalize(entry.weighment.type)})`,
      `Paired ${pairedDirection} entry: #${paired.entryId} · #${paired.center.id} ${paired.center.name} (${formatNumber(paired.weight)} kg, ${formatIstDateTime(paired.time)})`,
      `Net: ${formatNumber(entry.weighment.net)} kg (Gross ${formatNumber(entry.weighment.gross)} − Tare ${formatNumber(entry.weighment.tare)} kg)`,
    );
  }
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

export function changeHistoryTextSummary(changes: RecordChange[]): string {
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

export function weighmentTextSummary(weighment: Weighment, mode: OperationalMode): string {
  return [
    `Weighment Slip #${weighment.id} (${capitalize(mode)}, ${capitalize(weighment.type)})`,
    `Vehicle: ${weighment.vehicle_number}`,
    `Entries: #${weighment.in_entry_id} -> #${weighment.out_entry_id}`,
    `In: ${formatIstDateTime(weighment.in_time)} · #${weighment.in_center_id} ${weighment.in_center_name} (${formatNumber(weighment.in_weight)} kg)`,
    `Out: ${formatIstDateTime(weighment.out_time)} · #${weighment.out_center_id} ${weighment.out_center_name} (${formatNumber(weighment.out_weight)} kg)`,
    `Gross: ${formatNumber(weighment.gross)} kg | Tare: ${formatNumber(weighment.tare)} kg | Net: ${formatNumber(weighment.net)} kg`,
  ].join("\n");
}
```

`partnerDirection` returns `out` when the weighment's `in_entry_id` is this entry, else `in`. `weighmentSide` reads the `in_*` or `out_*` columns. `entryCreator` and `weighmentCreator` return null for automatic records.

## 9. Quirks and suspected bugs

- **A void pairing is announced as linked.** When two readings weigh the same, the weighment is stored as `void`, yet its slip says `Weighment linked`. The type pill is the only sign.
- **A failed first email suppresses the second**: the linked weighment's slip is never sent.
- **Failures are only logged.** No retry, no record in the database, nothing in the app.
- **`NO_PLATE_DETECTED` is shown raw** in subjects and bodies.
- **Correction emails repeat the weighment**: once as the pairing block, again as a full linked slip.
- **Linked weighments have no set order**: the query has no `ORDER BY`.
- **Void entries use matcha green** for the weight box, because only `out` is terracotta.
- **Bursts aren't throttled across requests.** Only the two emails of one entry are sequenced; several readings at once can still pass Resend's rate limit and lose emails.
- **Reading by id alone**: the background reads don't filter by factory. The id always comes from a write already checked for the factory.
- **The plain text says less than the HTML.** The weighment text leaves out who recorded each side of a manual weighment, and no text version mentions photos.
- **Mixed arrows**: the weighment text uses `->`, everything else `→`.

## Source files

| Path | What it does |
| --- | --- |
| `lib/email/components.ts` | Pills, banner, hero strip, photo grid, page shell |
| `lib/email/format.ts` | Colours, fonts, limits, escaping, dates, shared types |
| `lib/email/index.ts` | `sendEmail` through Resend |
| `lib/email/notifications.ts` | Schedules each email and reads its data |
| `lib/email/sections.ts` | Entry and weighment bodies, change history, text versions |
| `lib/email/slip-template.ts` | Subject, HTML and text of each email |
