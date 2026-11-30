"use client";

import type * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { FieldLabel } from "@/components/ui/field";

export interface RequiredFieldLabelProps {
  htmlFor: string;
  icon?: Parameters<typeof HugeiconsIcon>[0]["icon"];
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
