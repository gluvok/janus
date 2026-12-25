"use client";

import type * as React from "react";
import { DialogContent } from "@/components/ui/dialog";
import type { AppIcon } from "@/lib/icons";
import { FormDialogRoot } from "./form-dialog-root";
import { IconDialogHeader } from "./icon-dialog-title";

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
    <FormDialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent className={className}>
        <IconDialogHeader
          icon={icon}
          title={title}
          description={description}
          descriptionClassName=""
        />
        {children}
      </DialogContent>
    </FormDialogRoot>
  );
}
