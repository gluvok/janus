"use client";

import type * as React from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import { copyToClipboard } from "./copy-to-clipboard";

function ActionsTrigger() {
  return (
    <DropdownMenuTrigger
      render={
        <Button
          variant="ghost"
          size="icon-xs"
          className="size-7 text-muted-foreground hover:text-foreground"
        >
          <HugeiconsIcon icon={MoreHorizontalIcon} className="size-3.5" />
          <span className="sr-only">Open actions menu</span>
        </Button>
      }
    />
  );
}

interface RowActionsMenuProps {
  copyText: string;
  copyLabel: string;
  contentClassName?: string;
  children?: React.ReactNode;
  unavailableItems?: React.ReactNode[];
}

export function RowActionsMenu({
  copyText,
  copyLabel,
  contentClassName = "w-44",
  children,
  unavailableItems,
}: RowActionsMenuProps) {
  return (
    <div className="flex items-center justify-end">
      <DropdownMenu>
        <ActionsTrigger />
        <DropdownMenuContent align="end" className={contentClassName}>
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-xs">Actions</DropdownMenuLabel>
            <DropdownMenuItem
              onClick={() => copyToClipboard(copyText, copyLabel)}
              className="gap-2 text-xs cursor-pointer"
            >
              <HugeiconsIcon icon={Copy01Icon} className="size-3.5 text-muted-foreground" />
              <span>{copyLabel}</span>
            </DropdownMenuItem>
            {children}
          </DropdownMenuGroup>
          {unavailableItems && unavailableItems.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-2xs font-normal text-muted-foreground">
                  Not available
                </DropdownMenuLabel>
                {unavailableItems}
              </DropdownMenuGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
