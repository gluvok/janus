import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Edit01Icon, Unlink02Icon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";

/** One fact about the record: icon, what it is, and its value. */
export function DetailLine({
  icon,
  label,
  children,
}: {
  icon: AppIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5 text-xs">
      <HugeiconsIcon
        icon={icon}
        className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
      <div className="flex min-w-0 flex-col">
        <span className="text-2xs text-muted-foreground">{label}</span>
        <span className="min-w-0 font-medium text-foreground wrap-break-word">{children}</span>
      </div>
    </div>
  );
}

/** "#id name" pairing used for centers and people. */
export function IdName({ id, name }: { id: number; name: string }) {
  return (
    <span translate="no">
      <span className="font-mono text-2xs font-normal tabular-nums text-muted-foreground">
        #{id}
      </span>{" "}
      {name}
    </span>
  );
}

/** Note shown on records whose plate was corrected after capture. */
export function PlateEditedNote() {
  return (
    <p className="flex items-center gap-1.5 rounded-md border border-warning/25 bg-warning/10 px-2.5 py-1.5 text-2xs text-foreground">
      <HugeiconsIcon
        icon={Edit01Icon}
        className="size-3 shrink-0 text-warning"
        aria-hidden="true"
      />
      The plate on this record was corrected after it was captured.
    </p>
  );
}

/** A split weighment is kept as a record of the pair it held; its entries have moved on. */
export function WeighmentSplitNote() {
  return (
    <p className="flex items-center gap-1.5 rounded-md border border-border bg-muted px-2.5 py-1.5 text-2xs text-muted-foreground">
      <HugeiconsIcon icon={Unlink02Icon} className="size-3 shrink-0" aria-hidden="true" />
      A plate correction on one of its entries split this weighment. Its entries are no longer
      paired by it; it shows the plate it had.
    </p>
  );
}

/** A group inside a details view, under a small heading. */
export function DetailsSection({
  icon,
  title,
  children,
}: {
  icon?: AppIcon;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-1.5 text-xs font-medium text-foreground">
        {icon && (
          <HugeiconsIcon
            icon={icon}
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        )}
        {title}
      </h3>
      {children}
    </div>
  );
}

/** Bordered group of `DetailLine`s. */
export function DetailsFieldGroup({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-lg border border-border/75 bg-muted/30 px-3 py-2",
        className,
      )}
    >
      {children}
    </div>
  );
}
