"use client";

import { useEffect, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { PasswordChangeSection } from "@/components/forms/password-change-section";
import { CurrentPasswordField, PasswordField } from "@/components/forms/user-fields";
import type { UpdateMeInput } from "@/lib/schemas/users";

/**
 * The password part of the account form. The current password is asked for only when it is
 * needed: with a new password, or when the username has changed.
 */
export function AccountPasswordFields({ currentUsername }: { currentUsername: string }) {
  const { control, resetField, subscribe } = useFormContext<UpdateMeInput>();
  const [open, setOpen] = useState(false);
  const usernameChanged = useWatch({ control, name: "username" }) !== currentUsername;
  const showCurrentPassword = open || usernameChanged;

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next && !usernameChanged) resetField("currentPassword");
  };

  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ name, values }) => {
          if (name !== "username" || open) return;
          if (values.username === currentUsername && values.currentPassword) {
            resetField("currentPassword");
          }
        },
      }),
    [currentUsername, open, resetField, subscribe],
  );

  return (
    <PasswordChangeSection
      open={open}
      onOpenChange={handleOpenChange}
      description="Set a new password for your account."
    >
      {open ? <PasswordField label="New Password" /> : null}
      {showCurrentPassword ? (
        <CurrentPasswordField
          description={
            open
              ? "Needed to confirm the change."
              : "Confirm with your current password to change your username."
          }
        />
      ) : null}
    </PasswordChangeSection>
  );
}
