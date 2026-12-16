import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  Building02Icon,
  Clock01Icon,
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import { DetailLine, IdName } from "@/components/record-details";
import { appIcons } from "@/lib/icons";
import { cn, formatDateTime, formatNumber } from "@/lib/utils";

/** One of a weighment's two readings: its weight, center, time and (manual) creator. */
export function ReadingCard({
  direction,
  entryId,
  weight,
  center,
  time,
  creator,
}: {
  direction: "in" | "out";
  entryId: number;
  weight: number;
  center: { id: number; name: string };
  time: string;
  creator?: { id: number | string; name: string };
}) {
  const isIn = direction === "in";
  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-lg border border-border/75 bg-card px-3 py-2.5">
      <header className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1 text-xs font-semibold",
            isIn ? "text-primary" : "text-terracotta",
          )}
        >
          <HugeiconsIcon
            icon={isIn ? ArrowDownRight01Icon : ArrowUpRight01Icon}
            className="size-3.5"
          />
          {isIn ? "In" : "Out"}
        </span>
        <span className="inline-flex items-center gap-1 font-mono text-2xs text-muted-foreground">
          <HugeiconsIcon icon={appIcons.entries} className="size-3" />
          Entry #{entryId}
        </span>
      </header>
      <p className="flex items-baseline gap-1">
        <span className="font-mono text-base font-semibold tabular-nums text-foreground">
          {formatNumber(weight)}
        </span>
        <span className="text-2xs text-muted-foreground">kg</span>
      </p>
      <DetailLine icon={Building02Icon} label="Center">
        <IdName id={center.id} name={center.name} />
      </DetailLine>
      <DetailLine icon={Clock01Icon} label="Recorded">
        {formatDateTime(time)}
      </DetailLine>
      {creator && (
        <DetailLine icon={UserEdit01Icon} label="Created by">
          <IdName id={creator.id} name={creator.name} />
        </DetailLine>
      )}
    </section>
  );
}
