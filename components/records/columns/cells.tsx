import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DetailsCellButton } from "@/components/data-table";
import {
  CenterReferenceDetails,
  UserReferenceDetails,
} from "@/components/record-details/reference-details";
import { HugeiconsIcon } from "@hugeicons/react";
import { Edit01Icon, Image01Icon } from "@hugeicons/core-free-icons";
import { loadPhotosDialog } from "@/components/photos/load-photos-dialog";
import { PlateText } from "@/components/records/plate/plate-text";
import { countOf } from "@/lib/count-of";
import { appIcons } from "@/lib/icons";
import { NO_PLATE_DETECTED } from "@/lib/schemas/entries";
import type { UserReference } from "@/lib/schemas/users";
import { cn, formatNumber } from "@/lib/utils";

/** A vehicle's plate; `edited` marks one corrected after capture. */
export function VehicleNumberCell({ value, edited = false }: { value: string; edited?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span
        className={cn(
          "font-mono text-xs",
          value === NO_PLATE_DETECTED ? "text-muted-foreground" : "font-semibold text-foreground",
        )}
      >
        <PlateText plate={value} />
      </span>
      {edited ? (
        <>
          <HugeiconsIcon
            icon={Edit01Icon}
            className="size-3 shrink-0 text-warning"
            aria-hidden="true"
          />
          <span className="sr-only">Plate corrected</span>
        </>
      ) : null}
    </span>
  );
}

/** A weight in kilograms; `emphasis` marks the figure the row is about. */
export function KgCell({ value, emphasis = false }: { value: number; emphasis?: boolean }) {
  return (
    <div className="flex items-baseline gap-1 font-mono text-xs tabular-nums">
      <span className={cn("text-foreground", emphasis ? "font-bold" : "font-medium")}>
        {formatNumber(value)}
      </span>
      <span className="text-2xs text-muted-foreground">kg</span>
    </div>
  );
}

export function CenterBadgeCell({ id, name }: { id: number; name: string }) {
  return (
    <Badge variant="secondary" className="text-xs font-normal" translate="no">
      <span className="font-mono text-muted-foreground tabular-nums">#{id}</span>
      <span>{name}</span>
    </Badge>
  );
}

/** "#id name" for the person who created or changed a record. */
export function IdNameCell({ id, name }: { id: number; name: string }) {
  return (
    <div className="flex items-center gap-1.5 whitespace-nowrap text-xs" translate="no">
      <span className="font-mono text-muted-foreground tabular-nums">#{id}</span>
      <span className="font-medium text-foreground">{name}</span>
    </div>
  );
}

/** A center's id, opening the center's details. */
export function CenterIdCell({ id, name }: { id: number; name: string }) {
  return (
    <DetailsCellButton
      title={`Center #${id}`}
      icon={appIcons.centers}
      compact
      renderDetails={() => <CenterReferenceDetails id={id} name={name} />}
    >
      #{id}
    </DetailsCellButton>
  );
}

/** A user's id, opening the user's details. */
export function UserIdCell({ user }: { user: UserReference }) {
  return (
    <DetailsCellButton
      title={`User #${user.id}`}
      icon={appIcons.users}
      compact
      renderDetails={() => <UserReferenceDetails {...user} />}
    >
      #{user.id}
    </DetailsCellButton>
  );
}

const PHOTO_PILL = "h-5 gap-1 rounded-full px-2 text-2xs";

/** How many photos a record has; opens them, or reads as inert when there are none. */
export function PhotoCountCell({ count, onOpen }: { count: number; onOpen: () => void }) {
  if (count === 0) {
    return (
      <span
        className={cn(
          PHOTO_PILL,
          "inline-flex items-center border border-border/75 text-muted-foreground tabular-nums",
        )}
        title="No photos"
      >
        <HugeiconsIcon icon={Image01Icon} className="size-3" aria-hidden="true" />
        <span aria-hidden="true">0</span>
        <span className="sr-only">No photos</span>
      </span>
    );
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="xs"
      onPointerEnter={() => void loadPhotosDialog()}
      onFocus={() => void loadPhotosDialog()}
      onClick={onOpen}
      className={cn(
        PHOTO_PILL,
        "py-0 text-muted-foreground tabular-nums hover:border-primary/40 hover:bg-primary/5 hover:text-primary transition-colors duration-150 ease-out cursor-pointer",
      )}
      title={`View ${countOf(count, "photo")}`}
      aria-label={`View ${countOf(count, "photo")}`}
    >
      <HugeiconsIcon icon={Image01Icon} className="size-3" aria-hidden="true" />
      <span>{count}</span>
    </Button>
  );
}
