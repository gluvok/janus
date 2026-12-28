"use client";

import { createColumnHelper } from "@tanstack/react-table";
import { HugeiconsIcon } from "@hugeicons/react";
import { DetailsCellButton, type DataTableFeatures } from "@/components/data-table";
import { columnLabel } from "@/components/data-table/columns/column-metadata";
import { EntryDetails } from "@/components/records/details/entry-details";
import { WeighmentDetails } from "@/components/records/details/weighment-details";
import { ArrowRight02Icon } from "@hugeicons/core-free-icons";
import { appIcons } from "@/lib/icons";
import { recordLabel } from "@/lib/record-kind";
import type { Changes } from "@/lib/schemas/changes";
import { PlateText } from "@/components/records/plate/plate-text";
import type { Weighment } from "@/lib/schemas/weighments";

export const helper = createColumnHelper<DataTableFeatures, Changes>();

/** The changed entry, opening its details. */
export const entryColumn = helper.accessor((row) => row.entry_id, {
  ...columnLabel("entry_id"),
  cell: ({ row }) => {
    const { entry } = row.original;
    return (
      <DetailsCellButton
        variant="pill"
        title={recordLabel("entry", entry.id)}
        icon={appIcons.entries}
        renderDetails={() => <EntryDetails entry={entry} />}
      >
        #{entry.id}
      </DetailsCellButton>
    );
  },
});

/** A weighment from a change row, opening its details from the embedded view row. */
function WeighmentPill({ weighment }: { weighment: Weighment }) {
  return (
    <DetailsCellButton
      variant="pill"
      title={recordLabel("weighment", weighment.id)}
      icon={appIcons.weighments}
      renderDetails={() => <WeighmentDetails weighment={weighment} />}
    >
      #{weighment.id}
    </DetailsCellButton>
  );
}

function OptionalWeighment({ weighment }: { weighment: Weighment | null }) {
  return weighment === null ? (
    <span className="text-2xs text-muted-foreground">Unlinked</span>
  ) : (
    <WeighmentPill weighment={weighment} />
  );
}

/**
 * The weighment the entry was in before the change and the one it is in after, both openable.
 * A void or plate correction of a weighment keeps it, so its rows show it once.
 */
export const weighmentColumn = helper.accessor((row) => row.weighment_id, {
  ...columnLabel("weighment_id"),
  cell: ({ row }) => {
    const { weighment, new_weighment: newWeighment } = row.original;
    if (weighment?.id === newWeighment?.id) return <OptionalWeighment weighment={weighment} />;
    return (
      <span className="relative flex items-center gap-1 whitespace-nowrap">
        <OptionalWeighment weighment={weighment} />
        <HugeiconsIcon
          icon={ArrowRight02Icon}
          className="size-3 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <span className="sr-only">{" to "}</span>
        <OptionalWeighment weighment={newWeighment} />
      </span>
    );
  },
});

/** The weighment the entry is in after the change, on its own so it can be sorted and filtered. */
export const newWeighmentColumn = helper.accessor((row) => row.new_weighment_id, {
  ...columnLabel("new_weighment_id"),
  cell: ({ row }) => <OptionalWeighment weighment={row.original.new_weighment} />,
});

/**
 * A plate before or after a correction. Voids and splits don't change the plate, so their rows
 * show the entry's plate greyed out in both columns.
 */
export function plateColumn(id: "old_vehicle_number" | "new_vehicle_number") {
  return helper.accessor((row) => row[id], {
    ...columnLabel(id),
    cell: ({ row }) =>
      row.original[id] === null ? (
        <span
          className="font-mono text-xs text-muted-foreground"
          title="Not changed: voids and splits keep the plate"
        >
          <PlateText plate={row.original.vehicle_number} />
        </span>
      ) : (
        <span
          className={
            id === "old_vehicle_number"
              ? "font-mono text-xs text-muted-foreground line-through"
              : "font-mono text-xs font-semibold text-foreground"
          }
        >
          <PlateText plate={row.original[id]} />
        </span>
      ),
  });
}
