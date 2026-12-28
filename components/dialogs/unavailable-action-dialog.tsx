"use client";

import type * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { HugeiconsIcon } from "@hugeicons/react";
import { Tick02Icon } from "@hugeicons/core-free-icons";
import type { AppIcon } from "@/lib/icons";
import { IconDialogHeader } from "./icon-dialog-title";

/** Explains why a row action is unavailable; opened from its item in the "Not available" group. */
export function UnavailableActionDialog({
  open,
  onOpenChange,
  icon,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon: AppIcon;
  title: string;
  description: React.ReactNode;
  /** Shown under the description, e.g. a list of the records it applies to. */
  children?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <IconDialogHeader
          icon={icon}
          title={title}
          description={description}
          descriptionClassName="text-xs leading-relaxed"
        />
        {children}
        <DialogFooter className="pt-2">
          <Button
            type="button"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-8 gap-1.5 text-xs"
          >
            <HugeiconsIcon
              icon={Tick02Icon}
              className="size-3.5"
              data-icon="inline-start"
              aria-hidden="true"
            />
            <span>Understood</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
