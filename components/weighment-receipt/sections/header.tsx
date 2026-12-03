import type * as React from "react";
import { Calendar01Icon } from "@hugeicons/core-free-icons";
import { InkStroke } from "@/components/app-shell/ink";
import { formatDateTime } from "@/lib/utils";
import type { Factory } from "@/lib/schemas/factory";
import type { WeighmentType } from "@/lib/schemas/weighments";
import type { EntityMode } from "@/stores/use-mode-store";
import { ReceiptDirectionBadge, ReceiptModeBadge } from "./badges";
import { ReceiptBranding } from "./branding";
import { ReceiptIcon } from "./section";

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
