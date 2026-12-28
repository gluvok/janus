import "server-only";
import { after } from "next/server";
import type { OperationalMode } from "@/lib/rbac";
import {
  AUTOMATIC_ENTRY_SELECT_PROJECTION,
  MANUAL_ENTRY_SELECT_PROJECTION,
  type Entry,
} from "@/lib/schemas/entries";
import type { Factory } from "@/lib/schemas/factory";
import type { User } from "@/lib/schemas/users";
import {
  AUTOMATIC_WEIGHMENT_SELECT_PROJECTION,
  MANUAL_WEIGHMENT_SELECT_PROJECTION,
  type Weighment,
} from "@/lib/schemas/weighments";
import { supabase } from "@/lib/supabase";
import { sendEmail } from "./index";
import {
  renderEntrySlipEmail,
  renderPlateCorrectionEmail,
  renderVoidSlipEmail,
  renderWeighmentSlipEmail,
} from "./slip-template";

type EmailFactory = Pick<Factory, "id" | "name" | "email">;
type EmailActor = Pick<User, "name" | "username" | "role">;

function runInBackground(context: string, work: () => Promise<void>): void {
  after(async () => {
    try {
      await work();
    } catch (err) {
      console.error(`[Email Notification] ${context}`, err);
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

async function fetchEntry(mode: OperationalMode, id: number): Promise<Entry | null> {
  if (mode === "automatic") {
    const { data, error } = await supabase
      .from("automatic_entries_view")
      .select(AUTOMATIC_ENTRY_SELECT_PROJECTION)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as Entry | null;
  }
  const { data, error } = await supabase
    .from("manual_entries_view")
    .select(MANUAL_ENTRY_SELECT_PROJECTION)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data as unknown as Entry | null;
}

async function fetchWeighment(mode: OperationalMode, id: number): Promise<Weighment | null> {
  if (mode === "automatic") {
    const { data, error } = await supabase
      .from("automatic_weighments_view")
      .select(AUTOMATIC_WEIGHMENT_SELECT_PROJECTION)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as Weighment | null;
  }
  const { data, error } = await supabase
    .from("manual_weighments_view")
    .select(MANUAL_WEIGHMENT_SELECT_PROJECTION)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data as unknown as Weighment | null;
}

async function fetchAutomaticWeighments(ids: number[]): Promise<Weighment[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from("automatic_weighments_view")
    .select(AUTOMATIC_WEIGHMENT_SELECT_PROJECTION)
    .in("id", ids);
  if (error) throw error;
  return data as unknown as Weighment[];
}

export function scheduleEntryCreatedEmail(
  params: (
    | { factory: EmailFactory; factoryId?: never }
    | { factoryId: number; factory?: never }
  ) & {
    mode: OperationalMode;
    entryId: number;
    weighmentId: number | null;
  },
): void {
  if (params.factory && !params.factory.email) return;

  runInBackground(`${params.mode} entry #${params.entryId}`, async () => {
    const target = params.factory ?? (await fetchFactory(params.factoryId));
    if (!target?.email) return;

    if (params.weighmentId !== null) {
      const weighment = await fetchWeighment(params.mode, params.weighmentId);
      if (!weighment) return;
      const content = renderWeighmentSlipEmail({
        factoryName: target.name,
        mode: params.mode,
        weighment,
        banner: {
          title: "Weighment linked",
          tone: "info",
          lines: [`Triggered by ${params.mode} entry #${params.entryId}.`],
        },
      });
      await sendEmail({ to: target.email, ...content });
      return;
    }

    const entry = await fetchEntry(params.mode, params.entryId);
    if (!entry) return;
    const content = renderEntrySlipEmail({ factoryName: target.name, mode: params.mode, entry });
    await sendEmail({ to: target.email, ...content });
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
  target: "entries" | "weighments";
  id: number;
  newPlate: string;
  reason: string;
  actor: EmailActor;
  weighmentIds?: number[];
}): void {
  if (!factory.email) return;
  const recipient = factory.email;

  runInBackground(`plate correction ${target} #${id}`, async () => {
    const record =
      target === "entries"
        ? await fetchEntry("automatic", id)
        : await fetchWeighment("automatic", id);
    if (!record) return;

    const latestCorrection = [...record.changes]
      .sort((a, b) => b.id - a.id)
      .find((c) => c.action === "plate_correction" && c.new_vehicle_number === newPlate);
    const linkedWeighments =
      target === "entries" ? await fetchAutomaticWeighments(weighmentIds) : [];

    const content = renderPlateCorrectionEmail({
      factoryName: factory.name,
      target,
      record,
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
  target: "entries" | "weighments";
  mode: OperationalMode;
  id: number;
  reason: string;
  actor: EmailActor;
}): void {
  if (!factory.email) return;
  const recipient = factory.email;

  runInBackground(`void ${mode} ${target} #${id}`, async () => {
    const record =
      target === "entries" ? await fetchEntry(mode, id) : await fetchWeighment(mode, id);
    if (!record) return;

    const content = renderVoidSlipEmail({
      factoryName: factory.name,
      target,
      mode,
      record,
      reason,
      actor,
    });
    await sendEmail({ to: recipient, ...content });
  });
}
