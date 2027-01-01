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
import type { EmailActor } from "./format";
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

async function fetchFactory(factoryId: number): Promise<EmailFactory | null> {
  const { data, error } = await supabase
    .from("factories")
    .select("id, name, email")
    .eq("id", factoryId)
    .maybeSingle();
  if (error) throw error;
  return data;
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

export function scheduleEntryCreatedEmail(
  params: (
    | { factory: EmailFactory; factoryId?: never }
    | { factoryId: number; factory?: never }
  ) & {
    mode: OperationalMode;
    entryId: number;
  },
): void {
  if (params.factory && !params.factory.email) return;

  const context = `${params.mode} entry #${params.entryId}`;
  runInBackground(context, async () => {
    const target = params.factory ?? (await fetchFactory(params.factoryId));
    if (!target?.email) return;

    const entry = await fetchEntry(params.mode, params.entryId);
    if (!entry) return;

    const entryContent = renderEntrySlipEmail({
      factoryName: target.name,
      mode: params.mode,
      entry,
    });
    // One after the other, to stay under Resend's limit of 2 requests a second. The weighment slip
    // carries the net weight, so it goes out even when the entry slip can't.
    await sendEmail({ to: target.email, ...entryContent }).catch((err: unknown) =>
      logFailure(`${context} entry slip`, err),
    );

    if (entry.weighment !== null) {
      const weighmentContent = renderWeighmentSlipEmail({
        factoryName: target.name,
        mode: params.mode,
        weighment: entry.weighment,
        banner: {
          title: "Weighment linked",
          tone: "info",
          lines: [`Triggered by ${params.mode} entry #${entry.id}.`],
        },
      });
      await sendEmail({ to: target.email, ...weighmentContent });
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
  if (!factory.email) return;
  const recipient = factory.email;

  runInBackground(`manual weighment #${weighmentId}`, async () => {
    const weighment = await fetchWeighment("manual", weighmentId);
    if (!weighment) return;
    const content = renderWeighmentSlipEmail({
      factoryName: factory.name,
      mode: "manual",
      weighment,
    });
    await sendEmail({ to: recipient, ...content });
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
  if (!factory.email) return;
  const recipient = factory.email;

  runInBackground(`plate correction ${target} #${id}`, async () => {
    const [subject, linkedWeighments] = await Promise.all([
      fetchTarget(target, "automatic", id),
      fetchAutomaticWeighments(weighmentIds),
    ]);
    if (!subject) return;
    const latestCorrection = findLatestCorrection(subject.record.changes, newPlate);
    const content = renderPlateCorrectionEmail({
      ...subject,
      factoryName: factory.name,
      oldPlate: latestCorrection?.old_vehicle_number ?? null,
      newPlate,
      reason,
      actor,
      linkedWeighments,
    });
    await sendEmail({ to: recipient, ...content });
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
  if (!factory.email) return;
  const recipient = factory.email;

  runInBackground(`void ${mode} ${target} #${id}`, async () => {
    const subject = await fetchTarget(target, mode, id);
    if (!subject) return;
    const content = renderVoidSlipEmail({
      ...subject,
      factoryName: factory.name,
      mode,
      reason,
      actor,
    });
    await sendEmail({ to: recipient, ...content });
  });
}
