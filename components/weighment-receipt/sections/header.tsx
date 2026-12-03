import * as React from "react";
import { Calendar01Icon } from "@hugeicons/core-free-icons";
import { InkStroke } from "@/components/app-shell/ink";
import { formatDateTime, cn } from "@/lib/utils";
import type { Factory } from "@/lib/schemas/factory";
import type { WeighmentType } from "@/lib/schemas/weighments";
import type { EntityMode } from "@/stores/use-mode-store";
import { ReceiptIcon } from "./section";

const DIRECTION_CONFIG: Record<WeighmentType, { label: string; className: string }> = {
  inbound: {
    label: "Material In",
    className: "bg-[#4a6741]/12 text-[#4a6741] border-[#4a6741]/25",
  },
  outbound: {
    label: "Material Out",
    className: "bg-[#9c4a2d]/12 text-[#9c4a2d] border-[#9c4a2d]/25",
  },
  void: {
    label: "Void",
    className: "bg-[#efede5] text-[#5f6558] border-[#dfddd2]",
  },
};

const MODE_CONFIG: Record<EntityMode, { label: string; className: string }> = {
  automatic: {
    label: "Automatic",
    className: "bg-[#4a6741]/12 text-[#4a6741] border-[#4a6741]/25",
  },
  manual: {
    label: "Manual",
    className: "bg-[#8c5e1a]/12 text-[#8c5e1a] border-[#8c5e1a]/25",
  },
};

function ReceiptDirectionBadge({ type }: { type: WeighmentType }) {
  const config = DIRECTION_CONFIG[type];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border font-heading text-2xs font-semibold px-2 py-0.5 leading-none",
        config.className,
      )}
    >
      &bull; {config.label}
    </span>
  );
}

function ReceiptModeBadge({ mode }: { mode: EntityMode }) {
  const config = MODE_CONFIG[mode];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border font-heading text-2xs font-semibold px-2 py-0.5 leading-none",
        config.className,
      )}
    >
      {config.label}
    </span>
  );
}

function ReceiptBranding({
  factoryName,
  compact = false,
}: {
  factoryName: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex items-center min-w-0", compact ? "gap-2" : "gap-3")}>
      <img
        src="/logo.png"
        alt="Mesto Logo"
        crossOrigin="anonymous"
        className={cn("object-contain shrink-0", compact ? "size-6" : "size-9")}
      />
      <div className={cn("flex min-w-0", compact ? "items-baseline gap-2" : "flex-col gap-0.5")}>
        <span
          className={cn(
            "font-heading font-semibold tracking-tight text-[#1f241d] whitespace-normal",
            compact ? "text-xs" : "text-xl leading-tight",
          )}
        >
          {factoryName}
        </span>
        <span
          className={cn(
            "font-heading font-semibold text-[#5f6558] whitespace-normal",
            compact ? "text-2xs" : "text-xs leading-snug",
          )}
        >
          Mesto Automations
        </span>
      </div>
    </div>
  );
}

interface BaseReceiptHeaderProps {
  factory: Factory;
  /** Kind of document, shown in the title band, e.g. "Weighment Slip". */
  documentTitle: string;
  titleLabel: string;
  createdAt: string;
  badges: React.ReactNode;
}

function BaseReceiptHeader({
  factory,
  documentTitle,
  titleLabel,
  createdAt,
  badges,
}: BaseReceiptHeaderProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <ReceiptBranding factoryName={factory.name} />

        <div className="flex flex-col items-end text-right shrink-0 gap-1.5">
          {badges}
          <span className="flex items-center gap-1 text-2xs font-mono text-[#5f6558] tabular-nums">
            <ReceiptIcon icon={Calendar01Icon} />
            Recorded: {formatDateTime(createdAt)}
          </span>
        </div>
      </div>

      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="font-heading text-lg leading-tight font-bold tracking-tight text-[#1f241d]">
            {documentTitle}
          </span>
          <InkStroke className="w-28 text-[#4a6741]" />
        </div>
        <span className="font-mono text-sm font-bold text-[#4a6741] tabular-nums">
          {titleLabel}
        </span>
      </div>
    </div>
  );
}

interface WeighmentReceiptHeaderProps {
  id: number;
  type: WeighmentType;
  createdAt: string;
  factory: Factory;
  mode: EntityMode;
}

export function WeighmentReceiptHeader({
  id,
  type,
  createdAt,
  factory,
  mode,
}: WeighmentReceiptHeaderProps) {
  return (
    <BaseReceiptHeader
      factory={factory}
      documentTitle="Weighment Slip"
      titleLabel={`Slip #${id}`}
      createdAt={createdAt}
      badges={
        <div className="flex items-center gap-1.5">
          <ReceiptModeBadge mode={mode} />
          <ReceiptDirectionBadge type={type} />
        </div>
      }
    />
  );
}

interface EntryReceiptHeaderProps {
  id: number;
  mode: EntityMode;
  createdAt: string;
  factory: Factory;
}

export function EntryReceiptHeader({ id, mode, createdAt, factory }: EntryReceiptHeaderProps) {
  return (
    <BaseReceiptHeader
      factory={factory}
      documentTitle="Entry Slip"
      titleLabel={`Entry #${id}`}
      createdAt={createdAt}
      badges={<ReceiptModeBadge mode={mode} />}
    />
  );
}

interface CommonContinuationHeaderProps {
  id: number;
  idPrefix?: string;
  vehicleNumber: string;
  factory: Factory;
  subtitle?: string;
}

export function WeighmentReceiptContinuationHeader({
  id,
  idPrefix = "Slip",
  vehicleNumber,
  factory,
  subtitle = "Transit Photos (Cont.)",
}: CommonContinuationHeaderProps) {
  return (
    <div className="flex items-center justify-between border-b border-[#dfddd2] pb-3">
      <div className="flex items-center gap-2 min-w-0">
        <ReceiptBranding factoryName={factory.name} compact />
        <span className="text-2xs font-heading font-medium text-[#5f6558] shrink-0 flex items-center gap-1.5">
          <span className="text-[#c8c5b8]">&bull;</span>
          <span>{subtitle}</span>
        </span>
      </div>
      <div className="flex items-center gap-2 text-right shrink-0">
        <span className="font-mono text-2xs font-semibold text-[#1f241d] tabular-nums">
          {idPrefix} #{id}
        </span>
        <span className="font-mono text-2xs font-semibold text-[#1f241d] bg-[#fcfbf8] border border-[#dfddd2] px-2 py-0.5 rounded-md">
          {vehicleNumber}
        </span>
      </div>
    </div>
  );
}
