"use client";

import type { AppIcon } from "@/lib/icons";
import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { FieldLabel } from "@/components/ui/field";

interface RequiredFieldLabelProps {
  htmlFor: string;
  icon?: AppIcon;
  required?: boolean;
  children: React.ReactNode;
}

/**
 * Form field label with optional leading icon and required asterisk indicator.
 */
export function RequiredFieldLabel({
  htmlFor,
  icon,
  required = true,
  children,
}: RequiredFieldLabelProps) {
  return (
    <FieldLabel htmlFor={htmlFor}>
      {icon && <HugeiconsIcon icon={icon} className="size-3.5 text-muted-foreground" />}
      <span>{children}</span>
      {required && (
        <span className="font-semibold text-destructive" aria-hidden="true">
          *
        </span>
      )}
    </FieldLabel>
  );
}
