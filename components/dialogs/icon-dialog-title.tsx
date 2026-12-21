import type * as React from "react";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AppIcon } from "@/lib/icons";
import { DialogIconBadge } from "./dialog-icon-badge";

type IconDialogVariant = "primary" | "destructive";

/** A dialog's title with its icon badge beside it. */
export function IconDialogTitle({
  icon,
  variant,
  children,
}: {
  icon: AppIcon;
  variant?: IconDialogVariant;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <DialogIconBadge icon={icon} variant={variant} />
      <DialogTitle>{children}</DialogTitle>
    </div>
  );
}

/** A dialog's header: its icon title and the description under it. */
export function IconDialogHeader({
  icon,
  variant,
  title,
  description,
  descriptionClassName = "text-xs",
}: {
  icon: AppIcon;
  variant?: IconDialogVariant;
  title: React.ReactNode;
  description: React.ReactNode;
  /** Pass "" for the dialog's default description size. */
  descriptionClassName?: string;
}) {
  return (
    <DialogHeader>
      <IconDialogTitle icon={icon} variant={variant}>
        {title}
      </IconDialogTitle>
      <DialogDescription className={descriptionClassName || undefined}>
        {description}
      </DialogDescription>
    </DialogHeader>
  );
}
