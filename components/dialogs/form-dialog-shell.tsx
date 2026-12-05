"use client";

import type * as React from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import type { AppIcon } from "@/lib/icons";
import { IconDialogTitle } from "./icon-dialog-title";

interface FormDialogShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  icon: AppIcon;
  /** Width and padding of the dialog; the default suits a single-column form. */
  className?: string;
  /** The form. It mounts with the dialog, so every opening starts from fresh values. */
  children: React.ReactNode;
}

/** Dialog frame for a form dialog: an icon title and a description above the form. */
export function FormDialogShell({
  open,
  onOpenChange,
  title,
  description,
  icon,
  className = "sm:max-w-md pb-3",
  children,
}: FormDialogShellProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={className}>
        <DialogHeader>
          <IconDialogTitle icon={icon}>{title}</IconDialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
