import type * as React from "react";
import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  Building02Icon,
  Clock01Icon,
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import { appIcons, type AppIcon } from "@/lib/icons";
import { cn, formatDateTime } from "@/lib/utils";
import type { UserRole } from "@/lib/schemas/users";
import { isManualEntry } from "@/lib/schemas/entries";
import { isManualWeighment } from "@/lib/schemas/weighments";
import type { WeighmentReceiptData, EntryReceiptData } from "../types";
import { ReceiptRolePill } from "./role-pill";
import { ReceiptIcon, ReceiptSection } from "./section";

interface CreatorMeta {
  id: number;
  name: string;
  username: string;
  role: UserRole;
}

function CreatorAttribution({
  creator,
  withDivider = false,
}: {
  creator: CreatorMeta;
  withDivider?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 min-w-0",
        withDivider && "mt-1.5 pt-1.5 border-t border-[#dfddd2]/80",
      )}
    >
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <div className="flex items-baseline gap-1 min-w-0">
          {/* The entry slip's "Recorded By" label carries this icon already. */}
          {withDivider && <ReceiptIcon icon={UserEdit01Icon} className="self-center" />}
          <span className="font-mono text-2xs text-[#5f6558] shrink-0">#{creator.id}</span>
          <span
            className={cn(
              "font-semibold text-[#1f241d] truncate",
              withDivider ? "text-2xs" : "text-xs",
            )}
          >
            {creator.name}
          </span>
        </div>
        <ReceiptRolePill role={creator.role} />
      </div>
      <span className="font-mono text-2xs text-[#5f6558] truncate">@{creator.username}</span>
    </div>
  );
}

function ReceiptDetailsFrame({
  title,
  icon,
  vehicleNumber,
  referenceLabel,
  children,
}: {
  title: string;
  icon: AppIcon;
  vehicleNumber: string;
  referenceLabel: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <ReceiptSection title={title} icon={icon}>
      <div className="grid grid-cols-12 divide-x divide-[#dfddd2] items-start">
        <div className="col-span-4 pr-4 flex flex-col gap-1 min-w-0">
          <span className="flex items-center gap-1 font-heading text-2xs text-[#5f6558] font-semibold">
            <ReceiptIcon icon={appIcons.weighments} />
            Vehicle No.
          </span>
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
  icon,
  accentColor,
  time,
  centerId,
  centerName,
  creator,
  isLast = false,
}: {
  label: string;
  icon: AppIcon;
  /** Hex, because slip icons need a literal colour; the label text uses it too. */
  accentColor: string;
  time: string;
  centerId: number;
  centerName: string;
  creator?: CreatorMeta;
  isLast?: boolean;
}) {
  return (
    <div className={cn("col-span-4 flex flex-col gap-1 min-w-0", isLast ? "pl-4" : "px-4")}>
      <div className="flex items-center gap-1">
        <ReceiptIcon icon={icon} color={accentColor} />
        <span className="font-heading text-2xs font-semibold" style={{ color: accentColor }}>
          {label}
        </span>
      </div>
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="flex items-center gap-1 font-mono text-xs font-bold text-[#1f241d] tabular-nums">
          <ReceiptIcon icon={Clock01Icon} />
          {formatDateTime(time)}
        </span>
        <span className="flex items-center gap-1 text-2xs text-[#5f6558] min-w-0">
          <ReceiptIcon icon={Building02Icon} />
          <span className="truncate">
            #{centerId} {centerName}
          </span>
        </span>
      </div>
      {creator && <CreatorAttribution creator={creator} withDivider />}
    </div>
  );
}

export function ReceiptTransitDetails({ weighment }: { weighment: WeighmentReceiptData }) {
  const isManual = isManualWeighment(weighment);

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
      icon={appIcons.weighments}
      vehicleNumber={weighment.vehicle_number}
      referenceLabel={
        <>
          Entries #{weighment.in_entry_id} &rarr; #{weighment.out_entry_id}
        </>
      }
    >
      <ScaleLocationColumn
        label="Scale In"
        icon={ArrowDownRight01Icon}
        accentColor="#4a6741"
        time={weighment.in_time}
        centerId={weighment.in_center_id}
        centerName={weighment.in_center_name}
        creator={inCreator}
      />

      <ScaleLocationColumn
        label="Scale Out"
        icon={ArrowUpRight01Icon}
        accentColor="#9c4a2d"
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
  const creator: CreatorMeta | undefined = isManualEntry(entry)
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
      icon={appIcons.entries}
      vehicleNumber={entry.vehicle_number}
      referenceLabel={`Entry #${entry.id}`}
    >
      <div className="col-span-4 px-4 flex flex-col gap-1 min-w-0">
        <span className="flex items-center gap-1 font-heading text-2xs text-[#5f6558] font-semibold">
          <ReceiptIcon icon={Building02Icon} />
          Scale Center
        </span>
        <span className="text-xs font-semibold text-[#1f241d] truncate">
          <span className="font-mono text-[#5f6558]">#{entry.center_id}</span> {entry.center_name}
        </span>
        <span className="flex items-center gap-1 font-mono text-2xs text-[#5f6558] tabular-nums">
          <ReceiptIcon icon={Clock01Icon} />
          {formatDateTime(entry.created_at)}
        </span>
      </div>

      <div className="col-span-4 pl-4 flex flex-col gap-1 min-w-0">
        <span className="flex items-center gap-1 font-heading text-2xs text-[#5f6558] font-semibold">
          <ReceiptIcon icon={creator ? UserEdit01Icon : appIcons.entries} />
          {creator ? "Recorded By" : "Capture Mode"}
        </span>
        {creator ? (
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
