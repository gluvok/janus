"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { ViewIcon } from "@hugeicons/core-free-icons";
import { RowDetailsDialog, type RowDetailsButtonProps } from "./row-details-dialog";

/** The row's icon buttons: View details and the actions menu. */
export const ROW_ICON_BUTTON_CLASS = "size-7 text-muted-foreground hover:text-foreground";

function DetailsTrigger({
  trigger,
  ...props
}: RowDetailsButtonProps & { trigger: (open: () => void) => React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  // A table has several of these on every row, so each dialog mounts on its first opening.
  const [hasOpened, setHasOpened] = React.useState(false);
  return (
    <>
      {trigger(() => {
        setHasOpened(true);
        setOpen(true);
      })}
      {hasOpened && <RowDetailsDialog open={open} onOpenChange={setOpen} {...props} />}
    </>
  );
}

/** Eye button that opens a read-only details dialog for the row. */
export function RowDetailsButton(props: RowDetailsButtonProps) {
  return (
    <DetailsTrigger
      {...props}
      trigger={(open) => (
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={open}
          className={ROW_ICON_BUTTON_CLASS}
          title={`View ${props.title} details`}
        >
          <HugeiconsIcon icon={ViewIcon} className="size-3.5" aria-hidden="true" />
          <span className="sr-only">View {props.title} details</span>
        </Button>
      )}
    />
  );
}

/**
 * A cell value that opens a read-only details dialog on click, e.g. an ID. `pill` is for Entry
 * and Weighment references; every other ID is `plain` text.
 */
export function DetailsCellButton({
  variant = "plain",
  children,
  ...props
}: RowDetailsButtonProps & { variant?: "plain" | "pill"; children: React.ReactNode }) {
  return (
    <DetailsTrigger
      {...props}
      trigger={(open) => (
        <button
          type="button"
          onClick={open}
          title={`View ${props.title}`}
          className={cn(
            "cursor-pointer font-mono tabular-nums outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring",
            variant === "pill"
              ? "inline-flex h-5 items-center rounded-full border border-border px-2 text-2xs hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
              : "rounded-sm text-xs underline-offset-2 hover:text-primary hover:underline",
          )}
        >
          {children}
        </button>
      )}
    />
  );
}
