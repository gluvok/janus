import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Edit01Icon } from "@hugeicons/core-free-icons";
import { usePhotoZoom } from "@/components/photo-zoom";
import { cn, formatDateTime } from "@/lib/utils";

type IconType = React.ComponentProps<typeof HugeiconsIcon>["icon"];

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
  value,
  unit,
  emphasis = false,
}: {
  label: string;
  value: React.ReactNode;
  unit?: string;
  emphasis?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-0.5 rounded-lg border px-3 py-2",
        emphasis ? "border-primary/25 bg-primary/10" : "border-border/75 bg-muted/30",
      )}
    >
      <span className="text-2xs text-muted-foreground">{label}</span>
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

/** One fact about the record: icon, what it is, and its value. */
export function DetailLine({
  icon,
  label,
  children,
}: {
  icon: IconType;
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

export interface DetailPhoto {
  url: string;
  direction?: "in" | "out";
}

/**
 * Thumbnails that zoom on hover and open the full photo in a new tab; tagged In/Out when
 * relevant.
 */
export function PhotoStrip({ photos }: { photos: DetailPhoto[] }) {
  const zoom = usePhotoZoom();

  if (photos.length === 0) {
    return <p className="text-2xs text-muted-foreground">No photos were captured.</p>;
  }

  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {photos.map((photo, idx) => (
        <li key={`${photo.url}-${idx}`}>
          <a
            href={photo.url}
            target="_blank"
            rel="noreferrer"
            {...zoom.bind(photo.url)}
            className="group relative block aspect-square overflow-hidden rounded-md border border-border/75 bg-muted/30 outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
          </a>
        </li>
      ))}
      {zoom.overlay}
    </ul>
  );
}

/** Small heading that separates groups inside a details view. */
export function DetailsSectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-xs font-medium text-foreground">{children}</h3>;
}

/** Closing line with the record's created and last-updated times. */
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
    <dl className="flex flex-col gap-1 border-t border-border/60 pt-3 text-2xs text-muted-foreground sm:flex-row sm:justify-between">
      <div className="flex gap-1.5">
        <dt>{createdLabel}</dt>
        <dd className="text-foreground">{formatDateTime(createdAt)}</dd>
      </div>
      <div className="flex gap-1.5">
        <dt>Last updated</dt>
        <dd className="text-foreground">{formatDateTime(updatedAt)}</dd>
      </div>
    </dl>
  );
}
