import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Edit01Icon, Unlink02Icon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { cn } from "cn";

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
      <HugeiconsIcon icon={icon} className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-col">
        <span className="text-2xs text-muted-foreground">{label}</span>
        <span className="min-w-0 font-medium text-foreground wrap-break-word">{children}</span>
      </div>
    </div>
  );
}

/** "#id name" for a numeric id; just the name for a user, whose UUID id is never shown. */
export function IdName({ id, name }: { id: number | string; name: string }) {
  return (
    <>
      {typeof id === "number" && (
        <>
          <span className="font-mono text-2xs font-normal text-muted-foreground">#{id}</span>{" "}
        </>
      )}
      {name}
    </>
  );
}

/** Note shown on records whose plate was corrected after capture. */
export function PlateEditedNote() {
  return (
    <p className="flex items-center gap-1.5 rounded-md border border-warning/25 bg-warning/10 px-2.5 py-1.5 text-2xs text-foreground">
      <HugeiconsIcon icon={Edit01Icon} className="size-3 shrink-0 text-warning" />
      The plate on this record was corrected after it was captured.
    </p>
  );
}

/** A split weighment is kept as a record of the pair it held; its entries have moved on. */
export function WeighmentSplitNote() {
  return (
    <p className="flex items-center gap-1.5 rounded-md border border-border bg-muted px-2.5 py-1.5 text-2xs text-muted-foreground">
      <HugeiconsIcon icon={Unlink02Icon} className="size-3 shrink-0" />
      A plate correction on one of its entries split this weighment. Its entries are no longer
      paired by it; it shows the plate it had.
    </p>
  );
}

/** Small heading that separates groups inside a details view. */
export function DetailsSectionTitle({
  icon,
  children,
}: {
  icon?: AppIcon;
  children: React.ReactNode;
}) {
  return (
    <h3 className="flex items-center gap-1.5 text-xs font-medium text-foreground">
      {icon && <HugeiconsIcon icon={icon} className="size-3.5 shrink-0 text-muted-foreground" />}
      {children}
    </h3>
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
