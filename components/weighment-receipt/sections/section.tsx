import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@/lib/utils";
import type { AppIcon } from "@/lib/icons";
import type { Direction } from "@/lib/schemas/weighments/sides";

export const PAPER_HEX = "#f7f6f2";

/** The slip’s in and out colors (the app’s matcha and terracotta) as literal hex; see ReceiptIcon. */
export const DIRECTION_HEX: Record<Direction, string> = { in: "#4a6741", out: "#9c4a2d" };
export const AMBER_HEX = "#8c5e1a";

/**
 * An icon on the slip. The color is a literal hex because html2canvas rasterizes each SVG on
 * its own, where `currentColor` does not resolve to the surrounding text color.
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
  return (
    <HugeiconsIcon
      icon={icon}
      color={color}
      aria-hidden="true"
      className={cn("size-3 shrink-0", className)}
    />
  );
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
        {icon ? <ReceiptIcon icon={icon} color={DIRECTION_HEX.in} className="size-3.5" /> : null}
        {title}
      </span>
      {children}
    </div>
  );
}

/** A field’s small heading, with its icon in the same color. */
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

/** Flat hairline-ruled band that groups a slip’s rows without nested card borders. */
export function ReceiptLedger({ children }: { children: React.ReactNode }) {
  return <div className="border-y border-paper-edge divide-y divide-paper-line">{children}</div>;
}

/** The 12-column band a section lays its fields out in, divided by rules. */
export function ReceiptColumns({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-12 items-start divide-x divide-paper-line">{children}</div>;
}

const COLUMN_PADDING = { first: "pr-3", middle: "px-3", last: "pl-3" } as const;

/** One column of a ReceiptColumns band; its position keeps the rules evenly padded. */
export function ReceiptColumn({
  position,
  children,
}: {
  position: keyof typeof COLUMN_PADDING;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5 col-span-4", COLUMN_PADDING[position])}>
      {children}
    </div>
  );
}

/**
 * A small labeled pill tinted from one hex (inline styles, as html2canvas needs literal colors).
 * `variant="neutral"` gives the gray pill used for void and split records instead of a tint.
 */
export function ReceiptPill({
  icon,
  label,
  hex,
  variant = "tinted",
  className,
}: {
  icon: AppIcon;
  label: string;
  hex: string;
  variant?: "tinted" | "neutral";
  className?: string;
}) {
  const isNeutral = variant === "neutral";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 font-heading text-2xs font-semibold leading-none",
        isNeutral && "border-paper-line bg-paper-chip",
        className,
      )}
      style={{
        color: hex,
        ...(isNeutral ? {} : { backgroundColor: `${hex}1f`, borderColor: `${hex}40` }),
      }}
    >
      <ReceiptIcon icon={icon} color={hex} />
      {label}
    </span>
  );
}
