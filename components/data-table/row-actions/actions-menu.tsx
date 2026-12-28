"use client";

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
import { copyToClipboard } from "@/lib/copy-to-clipboard";
import { RowMenuItem, type RowMenuAction } from "./menu-items";
import { ROW_ICON_BUTTON_CLASS } from "./row-details";

interface RowActionsMenuProps {
  /** Short record name, e.g. "Weighment #26", so each row's menu has its own name. */
  title: string;
  copyText: string;
  copyLabel: string;
  contentClassName?: string;
  /** After Copy; unavailable ones move to a "Not available" group below. */
  actions: Array<RowMenuAction | false | null | undefined>;
}

export function RowActionsMenu({
  title,
  copyText,
  copyLabel,
  contentClassName = "w-44",
  actions,
}: RowActionsMenuProps) {
  const available: RowMenuAction[] = [];
  const unavailable: RowMenuAction[] = [];
  for (const action of actions) {
    if (!action) continue;
    if (action.unavailable) unavailable.push(action);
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
              label={copyLabel}
              onClick={() => copyToClipboard(copyText, copyLabel)}
            />
            {available.map(({ key, ...action }) => (
              <RowMenuItem key={key} {...action} />
            ))}
          </DropdownMenuGroup>
          {unavailable.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-2xs font-normal text-muted-foreground">
                  Not available
                </DropdownMenuLabel>
                {unavailable.map(({ key, ...action }) => (
                  <RowMenuItem key={key} {...action} />
                ))}
              </DropdownMenuGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
