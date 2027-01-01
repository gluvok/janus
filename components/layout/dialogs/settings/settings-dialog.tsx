"use client";

import { Factory01Icon } from "@hugeicons/core-free-icons";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import { ProfileDialogBody } from "../profile-dialog-body";
import { useMyProfile } from "../use-my-profile";
import { SettingsForm } from "./settings-form";

/**
 * Fixed height keeps loading, error, admin, and view-only states steady with zero layout shift,
 * while capping on short viewports so the dialog scrolls internally without clipping focus rings.
 */
const BODY_CLASS =
  "-m-1 flex h-[748px] max-h-[calc(100dvh-7.5rem)] flex-col overflow-y-auto overscroll-contain p-1 sm:h-[548px]";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const profile = useMyProfile("settings", open);

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Factory Settings"
      icon={Factory01Icon}
      className="sm:max-w-lg pb-3"
      description="Facility identity, pairing and receipt layout."
    >
      <ProfileDialogBody
        className={BODY_CLASS}
        profile={profile}
        errorFallback="Couldn’t load factory settings. Try again in a moment."
      >
        {(data) => (
          <SettingsForm
            factory={data.factory}
            userRole={data.user.role}
            onClose={() => onOpenChange(false)}
          />
        )}
      </ProfileDialogBody>
    </FormDialogShell>
  );
}
