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
  const { control, resetField } = useFormContext<UpdateMeInput>();
  const [open, setOpen] = useState(false);
  const usernameChanged = useWatch({ control, name: "username" }) !== currentUsername;
  const showCurrentPassword = open || usernameChanged;

  // A hidden current password would still be validated, and the schema rejects one with
  // nothing to confirm, so it is cleared as soon as it is no longer shown.
  useEffect(() => {
    if (!showCurrentPassword) resetField("currentPassword");
  }, [showCurrentPassword, resetField]);

  return (
    <PasswordChangeSection
      open={open}
      onOpenChange={setOpen}
      description="Set a new password for your account."
      fields={["password"]}
    >
      {open && <PasswordField label="New Password" placeholder="At least 6 characters" />}
      {showCurrentPassword && (
        <CurrentPasswordField
          description={
            open
              ? "Needed to confirm the change."
              : "Confirm with your current password to change your username."
          }
        />
      )}
    </PasswordChangeSection>
  );
}
