import type { OperationalMode } from "@/lib/rbac";
import type { Entry } from "@/lib/schemas/entries";
import type { Weighment } from "@/lib/schemas/weighments";
import { formatNumber } from "@/lib/utils";
import { renderShell } from "./components";
import {
  COLOR,
  FONT,
  formatActor,
  formatIstDateTime,
  type BannerSpec,
  type EmailActor,
  type EmailContent,
} from "./format";
import {
  changeHistoryTextSummary,
  entryTextSummary,
  renderChangeHistory,
  renderEntrySlipBody,
  renderWeighmentSlipBody,
  weighmentTextSummary,
} from "./sections";

export { formatIstDateTime } from "./format";

type RecordEmailTarget =
  | { target: "entries"; record: Entry }
  | { target: "weighments"; record: Weighment };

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
  oldPlate,
  newPlate,
  reason,
  actor,
  linkedWeighments = [],
  ...subjectTarget
}: RecordEmailTarget & {
  factoryName: string;
  oldPlate: string | null;
  newPlate: string;
  reason: string;
  actor: EmailActor;
  linkedWeighments?: Weighment[];
}): EmailContent {
  const { record, target } = subjectTarget;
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
    subjectTarget.target === "entries"
      ? renderEntrySlipBody(subjectTarget.record, "automatic")
      : renderWeighmentSlipBody(subjectTarget.record, "automatic");

  const primaryText =
    subjectTarget.target === "entries"
      ? entryTextSummary(subjectTarget.record, "automatic")
      : weighmentTextSummary(subjectTarget.record, "automatic");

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
        primaryText,
        ...linkedWeighments.map((w) => `\nLinked ${weighmentTextSummary(w, "automatic")}`),
      ].join("\n") + changeHistoryTextSummary(record.changes),
  };
}

export function renderVoidSlipEmail({
  factoryName,
  mode,
  reason,
  actor,
  ...subjectTarget
}: RecordEmailTarget & {
  factoryName: string;
  mode: OperationalMode;
  reason: string;
  actor: EmailActor;
}): EmailContent {
  const { record, target } = subjectTarget;
  const label = target === "entries" ? `Entry #${record.id}` : `Weighment Slip #${record.id}`;
  const bannerLines = [`By: ${formatActor(actor)}`, `Reason: ${reason}`];
  const bodyHtml =
    subjectTarget.target === "entries"
      ? renderEntrySlipBody(subjectTarget.record, mode)
      : renderWeighmentSlipBody(subjectTarget.record, mode);
  const bodyText =
    subjectTarget.target === "entries"
      ? entryTextSummary(subjectTarget.record, mode)
      : weighmentTextSummary(subjectTarget.record, mode);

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
      [factoryName, `Voided — ${label}`, ...bannerLines, "", bodyText].join("\n") +
      changeHistoryTextSummary(record.changes),
  };
}
