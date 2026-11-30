import { HugeiconsIcon } from "@hugeicons/react";
import { DetailsTimestamps } from "@/components/record-details";
import { appIcons } from "@/lib/icons";
import type { Center } from "./types";

export function CenterDetails({ center }: { center: Center }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary"
        >
          <HugeiconsIcon icon={appIcons.centers} className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-base font-semibold tracking-tight text-foreground wrap-break-word">
            {center.name}
          </p>
          <span className="text-xs text-muted-foreground">Weighing center</span>
        </div>
      </div>

      <DetailsTimestamps createdAt={center.created_at} updatedAt={center.updated_at} />
    </div>
  );
}
