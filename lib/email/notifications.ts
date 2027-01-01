import "server-only";
import { after } from "next/server";
import type { OperationalMode } from "@/lib/rbac";
import {
  AUTOMATIC_ENTRY_SELECT_PROJECTION,
  MANUAL_ENTRY_SELECT_PROJECTION,
  type Entry,
} from "@/lib/schemas/entries";
import type { Factory } from "@/lib/schemas/factory";
import {
  AUTOMATIC_WEIGHMENT_SELECT_PROJECTION,
  MANUAL_WEIGHMENT_SELECT_PROJECTION,
  type Weighment,
} from "@/lib/schemas/weighments";
import { supabase } from "@/lib/supabase";
import type { EmailActor, EmailContent } from "./format";
import { sendEmail } from "./index";
import {
  renderEntrySlipEmail,
  renderPlateCorrectionEmail,
  renderVoidSlipEmail,
  renderWeighmentSlipEmail,
  type RecordEmailTarget,
} from "./slip-template";

type EmailFactory = Pick<Factory, "id" | "name" | "email">;

const ENTRY_SOURCES = {
  automatic: { view: "automatic_entries_view", select: AUTOMATIC_ENTRY_SELECT_PROJECTION },
  manual: { view: "manual_entries_view", select: MANUAL_ENTRY_SELECT_PROJECTION },
} as const;

const WEIGHMENT_SOURCES = {
  automatic: { view: "automatic_weighments_view", select: AUTOMATIC_WEIGHMENT_SELECT_PROJECTION },
  manual: { view: "manual_weighments_view", select: MANUAL_WEIGHMENT_SELECT_PROJECTION },
} as const;

function logFailure(context: string, err: unknown): void {
  console.error(`[Email Notification] ${context}`, err);
}

function runInBackground(context: string, work: () => Promise<void>): void {
  after(async () => {
    try {
      await work();
    } catch (err) {
      logFailure(context, err);
    }
  });
}

/** Sends the factory what `render` returns. No address, or no record to write about, means no email. */
function emailFactory(
  factory: EmailFactory,
  context: string,
  render: () => Promise<EmailContent | null>,
): void {
  const to = factory.email;
  if (!to) return;
  runInBackground(context, async () => {
    const content = await render();
    if (content) await sendEmail({ to, ...content });
  });
}

async function fetchRow<T>(
  source: { view: string; select: string },
  id: number,
): Promise<T | null> {
  const { data, error } = await supabase
    .from(source.view)
    .select(source.select)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data as unknown as T | null;
}

const fetchEntry = (mode: OperationalMode, id: number) => fetchRow<Entry>(ENTRY_SOURCES[mode], id);

const fetchWeighment = (mode: OperationalMode, id: number) =>
  fetchRow<Weighment>(WEIGHMENT_SOURCES[mode], id);

/** The record an email is about, tagged with its kind as the templates take it. */
async function fetchTarget(
  target: RecordEmailTarget["target"],
  mode: OperationalMode,
  id: number,
): Promise<RecordEmailTarget | null> {
  if (target === "entries") {
    const record = await fetchEntry(mode, id);
    return record && { target, record };
  }
  const record = await fetchWeighment(mode, id);
  return record && { target, record };
}

async function fetchAutomaticWeighments(ids: number[]): Promise<Weighment[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from(WEIGHMENT_SOURCES.automatic.view)
    .select(WEIGHMENT_SOURCES.automatic.select)
    .in("id", ids);
  if (error) throw error;
  return data as unknown as Weighment[];
}

function findLatestCorrection(changes: (Entry | Weighment)["changes"], newPlate: string) {
  let latest: (typeof changes)[number] | undefined;
  for (const change of changes) {
    if (
      change.action === "plate_correction" &&
      change.new_vehicle_number === newPlate &&
      (!latest || change.id > latest.id)
    ) {
      latest = change;
    }
  }
  return latest;
}

export function scheduleEntryCreatedEmail({
  factory,
  mode,
  entryId,
}: {
  factory: EmailFactory;
  mode: OperationalMode;
  entryId: number;
}): void {
  const to = factory.email;
  if (!to) return;

  const context = `${mode} entry #${entryId}`;
  runInBackground(context, async () => {
    const entry = await fetchEntry(mode, entryId);
    if (!entry) return;

    const entryContent = renderEntrySlipEmail({ factoryName: factory.name, mode, entry });
    // One after the other, to stay under Resend's limit of 2 requests a second. The weighment slip
    // carries the net weight, so it goes out even when the entry slip can't.
    await sendEmail({ to, ...entryContent }).catch((err: unknown) =>
      logFailure(`${context} entry slip`, err),
    );

    if (entry.weighment !== null) {
      const weighmentContent = renderWeighmentSlipEmail({
        factoryName: factory.name,
        mode,
        weighment: entry.weighment,
        banner: {
          title: "Weighment linked",
          tone: "info",
          lines: [`Triggered by ${mode} entry #${entry.id}.`],
        },
      });
      await sendEmail({ to, ...weighmentContent });
    }
  });
}

export function scheduleManualWeighmentEmail({
  factory,
  weighmentId,
}: {
  factory: EmailFactory;
  weighmentId: number;
}): void {
  emailFactory(factory, `manual weighment #${weighmentId}`, async () => {
    const weighment = await fetchWeighment("manual", weighmentId);
    return (
      weighment &&
      renderWeighmentSlipEmail({ factoryName: factory.name, mode: "manual", weighment })
    );
  });
}

export function schedulePlateCorrectionEmail({
  factory,
  target,
  id,
  newPlate,
  reason,
  actor,
  weighmentIds = [],
}: {
  factory: EmailFactory;
  target: RecordEmailTarget["target"];
  id: number;
  newPlate: string;
  reason: string;
  actor: EmailActor;
  weighmentIds?: number[];
}): void {
  emailFactory(factory, `plate correction ${target} #${id}`, async () => {
    const [subject, linkedWeighments] = await Promise.all([
      fetchTarget(target, "automatic", id),
      fetchAutomaticWeighments(weighmentIds),
    ]);
    if (!subject) return null;
    const latestCorrection = findLatestCorrection(subject.record.changes, newPlate);
    return renderPlateCorrectionEmail({
      ...subject,
      factoryName: factory.name,
      oldPlate: latestCorrection?.old_vehicle_number ?? null,
      newPlate,
      reason,
      actor,
      linkedWeighments,
    });
  });
}

export function scheduleVoidEmail({
  factory,
  target,
  mode,
  id,
  reason,
  actor,
}: {
  factory: EmailFactory;
  target: RecordEmailTarget["target"];
  mode: OperationalMode;
  id: number;
  reason: string;
  actor: EmailActor;
}): void {
  emailFactory(factory, `void ${mode} ${target} #${id}`, async () => {
    const subject = await fetchTarget(target, mode, id);
    return (
      subject && renderVoidSlipEmail({ ...subject, factoryName: factory.name, mode, reason, actor })
    );
  });
}
