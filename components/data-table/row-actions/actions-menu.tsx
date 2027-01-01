"use client";

import { UnavailableActionDialog } from "@/components/dialogs/unavailable-action-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import { useRetainedDialog } from "@/hooks/use-retained-dialog";
import { copyToClipboard } from "@/lib/copy-to-clipboard";
import type { AppIcon } from "@/lib/icons";
import { RowMenuItem, type RowMenuAction } from "./menu-items";
import { ROW_ICON_BUTTON_CLASS } from "./row-details";

interface UnavailableDialogConfig {
  icon: AppIcon;
  title: string;
  description: string;
}

export interface RowActionsMenuProps {
  /** Short record name, e.g. "Weighment #26", so each row’s menu has its own name. */
  title: string;
  copyText: string;
  /** What Copy copies, e.g. "Vehicle No.": named in the menu and in the toast. */
  copyLabel: string;
  contentClassName?: string;
  /** After Copy; unavailable ones move to a “Not Available” group below. */
  actions: Array<RowMenuAction | false | null | undefined>;
  /** Optional explanation dialog opened by unavailable actions that request it. */
  unavailableDialog?: UnavailableDialogConfig;
}

export function RowActionsMenu({
  title,
  copyText,
  copyLabel,
  contentClassName = "w-44",
  actions,
  unavailableDialog,
}: RowActionsMenuProps) {
  const info = useRetainedDialog<UnavailableDialogConfig>();

  const available: RowMenuAction[] = [];
  const unavailable: RowMenuAction[] = [];
  for (const action of actions) {
    if (!action) continue;
    if (action.tone === "unavailable") unavailable.push(action);
    else available.push(action);
  }

  return (
    <div className="flex items-center justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon-xs" className={ROW_ICON_BUTTON_CLASS}>
              <HugeiconsIcon icon={MoreHorizontalIcon} className="size-3.5" aria-hidden="true" />
              <span className="sr-only">Actions for {title}</span>
            </Button>
          }
        />
        <DropdownMenuContent align="end" className={contentClassName}>
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-xs">Actions</DropdownMenuLabel>
            <RowMenuItem
              icon={Copy01Icon}
              label={`Copy ${copyLabel}`}
              onClick={() => copyToClipboard(copyText, copyLabel)}
            />
            {available.map(({ key, ...action }) => (
              <RowMenuItem key={key} {...action} />
            ))}
          </DropdownMenuGroup>
          {unavailable.length > 0 ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-2xs font-normal text-muted-foreground">
                  Not Available
                </DropdownMenuLabel>
                {unavailable.map(({ key, onClick, ...action }) => (
                  <RowMenuItem
                    key={key}
                    {...action}
                    onClick={
                      unavailableDialog && !onClick ? () => info.show(unavailableDialog) : onClick
                    }
                  />
                ))}
              </DropdownMenuGroup>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      {info.value ? (
        <UnavailableActionDialog open={info.open} onOpenChange={info.setOpen} {...info.value} />
      ) : null}
    </div>
  );
}
