import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Calendar01Icon,
  Clock01Icon,
  Edit01Icon,
  PackageOpenIcon,
  ScaleIcon,
} from "@hugeicons/core-free-icons";
import { usePhotoZoom } from "@/components/photos/photo-zoom";
import { cn, formatDateTime, formatKg } from "@/lib/utils";
import { appIcons, type AppIcon } from "@/lib/icons";

/** Large headline for a record (plate, person or place name) with an optional badge. */
export function DetailsHeadline({
  children,
  badge,
  action,
  mono = false,
}: {
  children: React.ReactNode;
  badge?: React.ReactNode;
  /** Pinned on the right of the headline, e.g. a Print PDF button; the badge wraps first. */
  action?: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
        <p
          className={cn(
            "min-w-0 text-xl leading-8 font-semibold tracking-tight text-foreground wrap-break-word",
            mono && "font-mono",
          )}
        >
          {children}
        </p>
        {badge}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** A labelled figure, e.g. a weight. `emphasis` marks the one the record is about. */
export function StatTile({
  label,
  icon,
  value,
  unit,
  emphasis = false,
}: {
  label: string;
  icon?: AppIcon;
  value: React.ReactNode;
  unit?: string;
  emphasis?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-0.5 rounded-lg border px-2.5 py-2 sm:px-3",
        emphasis ? "border-primary/25 bg-primary/10" : "border-border/75 bg-muted/30",
      )}
    >
      <span className="flex min-w-0 items-center gap-1 text-2xs text-muted-foreground">
        {icon && (
          <HugeiconsIcon
            icon={icon}
            className={cn("size-3 shrink-0", emphasis && "text-primary")}
          />
        )}
        <span className="truncate">{label}</span>
      </span>
      <span className="flex flex-wrap items-baseline gap-x-1">
        <span
          className={cn(
            "min-w-0 font-mono text-sm font-semibold tabular-nums",
            emphasis ? "text-primary" : "text-foreground",
          )}
        >
          {value}
        </span>
        {unit && <span className="text-2xs text-muted-foreground">{unit}</span>}
      </span>
    </div>
  );
}

/** A weighment's net, gross and tare weights, net first as the figure that matters. */
export function WeighmentWeights({
  weighment,
}: {
  weighment: { net: number; gross: number; tare: number };
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <StatTile label="Net" icon={ScaleIcon} value={formatKg(weighment.net)} unit="kg" emphasis />
      <StatTile label="Gross" icon={appIcons.gross} value={formatKg(weighment.gross)} unit="kg" />
      <StatTile label="Tare" icon={PackageOpenIcon} value={formatKg(weighment.tare)} unit="kg" />
    </div>
  );
}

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

/** "#id name" pairing used for centers and people. */
export function IdName({ id, name }: { id: number; name: string }) {
  return (
    <>
      <span className="font-mono text-2xs font-normal text-muted-foreground">#{id}</span> {name}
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

interface DetailPhoto {
  url: string;
  direction?: "in" | "out";
}

/** Thumbnails that open the enlarged photo on click; tagged In/Out when relevant. */
export function PhotoStrip({ photos }: { photos: DetailPhoto[] }) {
  const zoom = usePhotoZoom(photos);

  if (photos.length === 0) {
    return <p className="text-2xs text-muted-foreground">No photos were captured.</p>;
  }

  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {photos.map((photo, idx) => (
        <li key={`${photo.url}-${idx}`}>
          <button
            type="button"
            onClick={() => zoom.open(idx)}
            className="group relative block aspect-video w-full cursor-zoom-in overflow-hidden rounded-md border border-border/75 bg-muted/30 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <img
              src={photo.url}
              alt={`${photo.direction ? `${photo.direction === "in" ? "In" : "Out"} photo` : "Photo"} ${idx + 1}`}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-110 group-focus-visible:scale-110 motion-reduce:transition-none"
            />
            {photo.direction && (
              <span
                className={cn(
                  "absolute bottom-1 left-1 rounded px-1 text-[10px] font-medium",
                  photo.direction === "in"
                    ? "bg-primary text-primary-foreground"
                    : "bg-terracotta text-white",
                )}
              >
                {photo.direction === "in" ? "In" : "Out"}
              </span>
            )}
          </button>
        </li>
      ))}
      {zoom.dialog}
    </ul>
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

/** Opening block for a person or place: an icon or initials tile beside the name. */
export function DetailsHero({
  icon,
  initials,
  title,
  children,
}: {
  icon?: AppIcon;
  /** Shown in a round tile when there is no icon. */
  initials?: string;
  title: React.ReactNode;
  /** Line under the title, e.g. a username and role badge. */
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className={cn(
          "flex size-12 shrink-0 items-center justify-center border border-primary/25 bg-primary/10 text-sm font-semibold text-primary",
          icon ? "rounded-lg" : "rounded-full",
        )}
      >
        {icon ? <HugeiconsIcon icon={icon} className="size-5" /> : initials}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-base font-semibold tracking-tight text-foreground wrap-break-word">
          {title}
        </p>
        {children && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {children}
          </div>
        )}
      </div>
    </div>
  );
}

/** Closing row of a details view: two labelled facts, one at each end, at every width. */
export function DetailsFooter({ children }: { children: React.ReactNode }) {
  return (
    <dl className="flex items-start justify-between gap-3 border-t border-border/60 pt-3 *:last:items-end *:last:text-right">
      {children}
    </dl>
  );
}

export function DetailsFooterItem({
  icon,
  label,
  children,
}: {
  icon: AppIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="flex items-center gap-1.5 text-2xs text-muted-foreground">
        <HugeiconsIcon icon={icon} className="size-3 shrink-0" />
        <span className="truncate">{label}</span>
      </dt>
      <dd className="text-2xs font-medium text-foreground tabular-nums sm:text-xs">{children}</dd>
    </div>
  );
}

/** Closing row with the record's created and last-updated times. */
export function DetailsTimestamps({
  createdAt,
  updatedAt,
  createdLabel = "Created",
}: {
  createdAt: string;
  updatedAt: string;
  createdLabel?: string;
}) {
  return (
    <DetailsFooter>
      <DetailsFooterItem icon={Calendar01Icon} label={createdLabel}>
        {formatDateTime(createdAt)}
      </DetailsFooterItem>
      <DetailsFooterItem icon={Clock01Icon} label="Last updated">
        {formatDateTime(updatedAt)}
      </DetailsFooterItem>
    </DetailsFooter>
  );
}
