import type { ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDownRight01Icon,
  ArrowUpRight01Icon,
  Building02Icon,
  Clock01Icon,
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import { WeighmentTypeBadge } from "@/components/weighment-type-badge";
import { ChangelogList } from "@/components/changelog-dialog";
import {
  DetailLine,
  DetailsHeadline,
  DetailsSectionTitle,
  DetailsTimestamps,
  IdName,
  PhotoStrip,
  PlateEditedNote,
  StatTile,
} from "@/components/record-details";
import { isAutomaticWeighmentEdited } from "@/lib/rbac";
import { cn, formatDateTime } from "@/lib/utils";
import type { EntityMode } from "@/stores/use-mode-store";
import type { Weighment } from "./types";

const formatKg = (value: number) => Number(value).toLocaleString();

function ReadingCard({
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
  creator?: { id: number; name: string };
}) {
  const isIn = direction === "in";
  return (
    <section className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-border/75 bg-card p-3">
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
        <span className="font-mono text-2xs text-muted-foreground">Entry #{entryId}</span>
      </header>
      <p className="flex items-baseline gap-1">
        <span className="font-mono text-base font-semibold tabular-nums text-foreground">
          {formatKg(weight)}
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

export function WeighmentDetails({
  weighment,
  mode,
  printAction,
}: {
  weighment: Weighment;
  mode: EntityMode;
  printAction?: ReactNode;
}) {
  const isManual = "in_creator_id" in weighment;
  // The heavier reading is gross: for an outbound weighment the vehicle left heavier.
  const inWeight = weighment.type === "outbound" ? weighment.tare : weighment.gross;
  const outWeight = weighment.type === "outbound" ? weighment.gross : weighment.tare;

  return (
    <div className="flex flex-col gap-4">
      <DetailsHeadline
        mono
        badge={<WeighmentTypeBadge type={weighment.type} />}
        action={printAction}
      >
        {weighment.vehicle_number}
      </DetailsHeadline>

      {mode === "automatic" && isAutomaticWeighmentEdited(weighment) && <PlateEditedNote />}

      <div className="grid grid-cols-3 gap-2">
        <StatTile label="Net" value={formatKg(weighment.net)} unit="kg" emphasis />
        <StatTile label="Gross" value={formatKg(weighment.gross)} unit="kg" />
        <StatTile label="Tare" value={formatKg(weighment.tare)} unit="kg" />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <ReadingCard
          direction="in"
          entryId={weighment.in_entry_id}
          weight={inWeight}
          center={{ id: weighment.in_center_id, name: weighment.in_center_name }}
          time={weighment.in_time}
          creator={
            isManual ? { id: weighment.in_creator_id, name: weighment.in_creator_name } : undefined
          }
        />
        <ReadingCard
          direction="out"
          entryId={weighment.out_entry_id}
          weight={outWeight}
          center={{ id: weighment.out_center_id, name: weighment.out_center_name }}
          time={weighment.out_time}
          creator={
            isManual
              ? { id: weighment.out_creator_id, name: weighment.out_creator_name }
              : undefined
          }
        />
      </div>

      <div className="flex flex-col gap-2">
        <DetailsSectionTitle>Photos</DetailsSectionTitle>
        <PhotoStrip
          photos={[
            ...(weighment.in_images ?? []).map((url) => ({ url, direction: "in" as const })),
            ...(weighment.out_images ?? []).map((url) => ({ url, direction: "out" as const })),
          ]}
        />
      </div>

      {weighment.changelogs.length > 0 && (
        <div className="flex flex-col gap-2">
          <DetailsSectionTitle>Changelog</DetailsSectionTitle>
          <ChangelogList changes={weighment.changelogs} />
        </div>
      )}

      <DetailsTimestamps createdAt={weighment.created_at} updatedAt={weighment.updated_at} />
    </div>
  );
}
