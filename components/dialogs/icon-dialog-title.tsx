import type * as React from "react";
import { DialogTitle } from "@/components/ui/dialog";
import type { AppIcon } from "@/lib/icons";
import { DialogIconBadge } from "./dialog-icon-badge";

/** A dialog's title with its icon badge beside it. */
export function IconDialogTitle({
  icon,
  variant,
  children,
}: {
  icon: AppIcon;
  variant?: "primary" | "destructive";
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <DialogIconBadge icon={icon} variant={variant} />
      <DialogTitle>{children}</DialogTitle>
    </div>
  );
}
