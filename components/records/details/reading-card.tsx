import { HugeiconsIcon } from "@hugeicons/react";
import { Building02Icon, Clock01Icon, UserEdit01Icon } from "@hugeicons/core-free-icons";
import { DetailLine, IdName } from "@/components/record-details";
import { appIcons } from "@/lib/icons";
import { DIRECTION_META } from "@/lib/record-types";
import type { UserReference } from "@/lib/schemas/users";
import type { Direction, WeighmentSide } from "@/lib/schemas/weighments/sides";
import { cn, formatDateTime } from "@/lib/utils";
import { KgValue } from "./kg-value";

/** One of a weighment's two readings: its weight, center, time and (manual) creator. */
export function ReadingCard({
  direction,
  side,
  creator,
}: {
  direction: Direction;
  side: WeighmentSide;
  creator: UserReference | null;
}) {
  const { label, icon } = DIRECTION_META[direction];
  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-lg border border-border/75 bg-card px-3 py-2.5">
      <header className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1 text-xs font-semibold",
            direction === "in" ? "text-primary" : "text-terracotta",
          )}
        >
          <HugeiconsIcon icon={icon} className="size-3.5" aria-hidden="true" />
          {label}
        </span>
        <span className="inline-flex items-center gap-1 font-mono text-2xs text-muted-foreground">
          <HugeiconsIcon icon={appIcons.entries} className="size-3" aria-hidden="true" />
          Entry #{side.entryId}
        </span>
      </header>
      <KgValue value={side.weight} />
      <DetailLine icon={Building02Icon} label="Center">
        <IdName id={side.center.id} name={side.center.name} />
      </DetailLine>
      <DetailLine icon={Clock01Icon} label="Recorded">
        {formatDateTime(side.time)}
      </DetailLine>
      {creator ? (
        <DetailLine icon={UserEdit01Icon} label="Created By">
          <IdName id={creator.id} name={creator.name} />
        </DetailLine>
      ) : null}
    </section>
  );
}
