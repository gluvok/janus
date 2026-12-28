import type { OperationalMode } from "@/lib/rbac";
import type { RecordChange } from "@/lib/schemas/changes/record-change";
import { entryCreator, type Entry } from "@/lib/schemas/entries";
import type { Weighment } from "@/lib/schemas/weighments";
import { partnerDirection, weighmentCreator, weighmentSide } from "@/lib/schemas/weighments/sides";
import { formatNumber } from "@/lib/utils";
import { renderHeroStrip, renderPhotos, renderPill, renderTypePill } from "./components";
import {
  COLOR,
  FONT,
  capitalize,
  escapeHtml,
  formatActor,
  formatIstDateTime,
  type PhotoItem,
} from "./format";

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
