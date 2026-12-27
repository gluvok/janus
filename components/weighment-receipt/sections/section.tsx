import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@/lib/utils";
import type { AppIcon } from "@/lib/icons";
import type { Direction } from "@/lib/schemas/weighments/sides";

/** The slip's in and out colours (the app's matcha and terracotta) as literal hex; see ReceiptIcon. */
export const DIRECTION_HEX: Record<Direction, string> = { in: "#4a6741", out: "#9c4a2d" };

/**
 * An icon on the slip. The colour is a literal hex because html2canvas rasterises each SVG on
 * its own, where `currentColor` does not resolve to the surrounding text colour.
 */
export function ReceiptIcon({
  icon,
  color = "#5f6558",
  className,
}: {
  icon: AppIcon;
  color?: string;
  className?: string;
}) {
  return <HugeiconsIcon icon={icon} color={color} className={cn("size-3 shrink-0", className)} />;
}

/** Bordered block of the slip, with a title. */
export function ReceiptSection({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: AppIcon;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-paper-edge bg-paper p-4">
      <span className="flex items-center gap-1.5 font-heading text-xs font-bold text-paper-ink">
        {icon && <ReceiptIcon icon={icon} color="#4a6741" className="size-3.5" />}
        {title}
      </span>
      {children}
    </div>
  );
}

/** A field's small heading, with its icon in the same colour. */
export function ReceiptFieldLabel({
  icon,
  color = "#5f6558",
  bold = false,
  children,
}: {
  icon: AppIcon;
  color?: string;
  bold?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "flex items-center gap-1 font-heading text-2xs",
        bold ? "font-bold" : "font-semibold",
      )}
      style={{ color }}
    >
      <ReceiptIcon icon={icon} color={color} />
      {children}
    </span>
  );
}

/** Flat hairline-ruled band that groups a slip's rows without nested card borders. */
export function ReceiptLedger({ children }: { children: React.ReactNode }) {
  return <div className="border-y border-paper-edge divide-y divide-paper-line">{children}</div>;
}

/** The 12-column band a section lays its fields out in, divided by rules. */
export function ReceiptColumns({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-12 items-start divide-x divide-paper-line">{children}</div>;
}

const COLUMN_PADDING = { first: "pr-3", middle: "px-3", last: "pl-3" } as const;
const COLUMN_SPAN = { 4: "col-span-4", 8: "col-span-8" } as const;

/** One column of a ReceiptColumns band; its position keeps the rules evenly padded. */
export function ReceiptColumn({
  position,
  span = 4,
  children,
}: {
  position: keyof typeof COLUMN_PADDING;
  span?: keyof typeof COLUMN_SPAN;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn("flex min-w-0 flex-col gap-0.5", COLUMN_SPAN[span], COLUMN_PADDING[position])}
    >
      {children}
    </div>
  );
}

/**
 * A small labelled pill tinted from one hex (inline styles, as html2canvas needs literal colours).
 * `neutral` gives the grey pill used for void and split records instead of a tint.
 */
export function ReceiptPill({
  icon,
  label,
  hex,
  neutral = false,
  className,
}: {
  icon: AppIcon;
  label: string;
  hex: string;
  neutral?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 font-heading text-2xs font-semibold leading-none",
        neutral && "border-paper-line bg-paper-chip",
        className,
      )}
      style={{
        color: hex,
        ...(!neutral && { backgroundColor: `${hex}1f`, borderColor: `${hex}40` }),
      }}
    >
      <ReceiptIcon icon={icon} color={hex} />
      {label}
    </span>
  );
}
