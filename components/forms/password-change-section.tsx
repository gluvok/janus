"use client";

import { useEffect, useId, useRef } from "react";
import type * as React from "react";
import { useFormContext } from "react-hook-form";
import { HugeiconsIcon } from "@hugeicons/react";
import { Key01Icon } from "@hugeicons/core-free-icons";
import { Switch } from "@/components/ui/switch";

/**
 * A “Change Password” switch over the password fields, so the form stays short until a password
 * change is asked for. Turning it off resets the new password: an empty one means “keep the
 * current one” to the schemas, so a hidden field never blocks saving.
 */
export function PasswordChangeSection({
  open,
  onOpenChange,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  description: string;
  children: React.ReactNode;
}) {
  const { resetField } = useFormContext<{ password?: string }>();
  const id = useId();
  const switchId = `${id}-switch`;
  const regionId = `${id}-fields`;
  const regionRef = useRef<HTMLDivElement>(null);

  // Turning the switch on means “I want to type a password”; avoid auto-focus on touch devices
  // where popping up the keyboard hides the rest of the dialog.
  useEffect(() => {
    if (open && window.matchMedia("(pointer: fine)").matches) {
      regionRef.current?.querySelector("input")?.focus();
    }
  }, [open]);

  const onCheckedChange = (checked: boolean) => {
    if (!checked) resetField("password");
    onOpenChange(checked);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/40 px-3 py-2.5">
        <label htmlFor={switchId} className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
          <HugeiconsIcon
            icon={Key01Icon}
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-xs font-medium">Change Password</span>
            <span className="text-2xs text-muted-foreground">{description}</span>
          </span>
        </label>
        <Switch
          id={switchId}
          checked={open}
          onCheckedChange={onCheckedChange}
          aria-controls={regionId}
        />
      </div>
      <div ref={regionRef} id={regionId} className="flex flex-col gap-4 empty:hidden">
        {children}
      </div>
    </div>
  );
}
