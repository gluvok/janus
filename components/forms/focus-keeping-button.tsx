import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A button that turns itself off when pressed, e.g. while what it started runs. The browser takes
 * the focus from a disabled button; this one only looks and acts disabled, so it keeps it.
 */
export function FocusKeepingButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      focusableWhenDisabled
      className={cn("data-disabled:pointer-events-none data-disabled:opacity-50", className)}
      {...props}
    />
  );
}
