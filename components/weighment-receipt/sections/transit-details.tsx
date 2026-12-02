import type * as React from "react";
import { cn, formatDateTime } from "@/lib/utils";
import type { UserRole } from "@/app/users/types";
import type { WeighmentReceiptData, EntryReceiptData } from "../types";
import { ReceiptRolePill } from "./role-pill";
import { ReceiptSection } from "./section";

interface CreatorMeta {
  id?: number;
  name?: string;
  username?: string;
  role?: UserRole;
}

function CreatorAttribution({
  creator,
  withDivider = false,
}: {
  creator?: CreatorMeta;
  withDivider?: boolean;
}) {
  if (!creator || (creator.id === undefined && !creator.name && !creator.username)) {
    return null;
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 min-w-0",
        withDivider && "mt-1.5 pt-1.5 border-t border-[#dfddd2]/80",
      )}
    >
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <div className="flex items-baseline gap-1 min-w-0">
          {creator.id !== undefined && (
            <span className="font-mono text-2xs text-[#5f6558] shrink-0">#{creator.id}</span>
          )}
          {creator.name && (
            <span
              className={cn(
                "font-semibold text-[#1f241d] truncate",
                withDivider ? "text-2xs" : "text-xs",
              )}
            >
              {creator.name}
            </span>
          )}
        </div>
        {creator.role && <ReceiptRolePill role={creator.role} />}
      </div>
      {creator.username && (
        <span className="font-mono text-2xs text-[#5f6558] truncate">@{creator.username}</span>
      )}
    </div>
  );
}

function ReceiptDetailsFrame({
  title,
  vehicleNumber,
  referenceLabel,
  children,
}: {
  title: string;
  vehicleNumber: string;
  referenceLabel: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <ReceiptSection title={title}>
      <div className="grid grid-cols-12 divide-x divide-[#dfddd2] items-start">
        <div className="col-span-4 pr-4 flex flex-col gap-1 min-w-0">
          <span className="font-heading text-2xs text-[#5f6558] font-semibold">Vehicle No.</span>
          <span className="font-mono text-lg font-bold text-[#1f241d] tracking-wider truncate">
            {vehicleNumber}
          </span>
          <span className="font-mono text-2xs text-[#5f6558] tabular-nums">{referenceLabel}</span>
        </div>
        {children}
      </div>
    </ReceiptSection>
  );
}

function ScaleLocationColumn({
  label,
  accentClassName,
  labelClassName,
  time,
  centerId,
  centerName,
  creator,
  isLast = false,
}: {
  label: string;
  accentClassName: string;
  labelClassName: string;
  time: string;
  centerId: number;
  centerName: string;
  creator?: CreatorMeta;
  isLast?: boolean;
}) {
  return (
    <div className={cn("col-span-4 flex flex-col gap-1 min-w-0", isLast ? "pl-4" : "px-4")}>
      <div className="flex items-center gap-1.5">
        <span className={cn("size-1.5 rounded-full shrink-0", accentClassName)} />
        <span className={cn("font-heading text-2xs font-semibold", labelClassName)}>{label}</span>
      </div>
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="font-mono text-xs font-bold text-[#1f241d] tabular-nums">
          {formatDateTime(time)}
        </span>
        <span className="text-2xs text-[#5f6558] truncate">
          #{centerId} {centerName}
        </span>
      </div>
      <CreatorAttribution creator={creator} withDivider />
    </div>
  );
}

export function ReceiptTransitDetails({ weighment }: { weighment: WeighmentReceiptData }) {
  const isManual = "in_creator_id" in weighment;

  const inCreator: CreatorMeta | undefined = isManual
    ? {
        id: weighment.in_creator_id,
        name: weighment.in_creator_name,
        username: weighment.in_creator_username,
        role: weighment.in_creator_role,
      }
    : undefined;

  const outCreator: CreatorMeta | undefined = isManual
    ? {
        id: weighment.out_creator_id,
        name: weighment.out_creator_name,
        username: weighment.out_creator_username,
        role: weighment.out_creator_role,
      }
    : undefined;

  return (
    <ReceiptDetailsFrame
      title="Vehicle and Transit"
      vehicleNumber={weighment.vehicle_number}
      referenceLabel={
        <>
          Entries #{weighment.in_entry_id} &rarr; #{weighment.out_entry_id}
        </>
      }
    >
      <ScaleLocationColumn
        label="Scale In"
        accentClassName="bg-[#4a6741]"
        labelClassName="text-[#4a6741]"
        time={weighment.in_time}
        centerId={weighment.in_center_id}
        centerName={weighment.in_center_name}
        creator={inCreator}
      />

      <ScaleLocationColumn
        label="Scale Out"
        accentClassName="bg-[#9c4a2d]"
        labelClassName="text-[#9c4a2d]"
        time={weighment.out_time}
        centerId={weighment.out_center_id}
        centerName={weighment.out_center_name}
        creator={outCreator}
        isLast
      />
    </ReceiptDetailsFrame>
  );
}

export function EntryReceiptDetails({ entry }: { entry: EntryReceiptData }) {
  const isManual = "creator_id" in entry;
  const creator: CreatorMeta | undefined = isManual
    ? {
        id: entry.creator_id,
        name: entry.creator_name,
        username: entry.creator_username,
        role: entry.creator_role,
      }
    : undefined;

  return (
    <ReceiptDetailsFrame
      title="Vehicle and Capture"
      vehicleNumber={entry.vehicle_number}
      referenceLabel={`Entry #${entry.id}`}
    >
      <div className="col-span-4 px-4 flex flex-col gap-1 min-w-0">
        <span className="font-heading text-2xs text-[#5f6558] font-semibold">Scale Center</span>
        <span className="text-xs font-semibold text-[#1f241d] truncate">
          <span className="font-mono text-[#5f6558]">#{entry.center_id}</span> {entry.center_name}
        </span>
        <span className="font-mono text-2xs text-[#5f6558] tabular-nums">
          {formatDateTime(entry.created_at)}
        </span>
      </div>

      <div className="col-span-4 pl-4 flex flex-col gap-1 min-w-0">
        <span className="font-heading text-2xs text-[#5f6558] font-semibold">
          {isManual ? "Recorded By" : "Capture Mode"}
        </span>
        {isManual && creator ? (
          <CreatorAttribution creator={creator} />
        ) : (
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-semibold text-[#4a6741]">Automatic Scale Read</span>
            <span className="text-2xs text-[#5f6558]">Hardware telemetry capture</span>
          </div>
        )}
      </div>
    </ReceiptDetailsFrame>
  );
}
